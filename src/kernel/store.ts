import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { T } from './clock'
import type { ChatId, Msg, PageShot, QueueItem, Shot, Tab } from './types'
import { prettyUrl, resolveUrl } from './url'

/** 开发用：?only=域名/路径 单独预览一个站点，不读写存档 */
export const only = typeof location !== 'undefined' && import.meta.env.DEV ? new URLSearchParams(location.search).get('only') : null
const memory = (() => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }
})()

let seq = 0
export const uid = () => Date.now().toString(36) + (seq++).toString(36)

export const HOME = 'jw.nwst.edu.cn/timetable'
const newTab = (url: string): Tab => ({ id: uid(), hist: [prettyUrl(url)], pos: 0, title: '', rev: 0 })

export interface Save {
  started: boolean
  clock: number
  /** 当前阶段时钟能走到的上限 */
  cap: number
  net: 'wlan' | 'lab'
  clues: Record<string, boolean>
  flags: Record<string, unknown>
  tabs: Tab[]
  active: string
  shots: Shot[]
  chats: Record<ChatId, Msg[]>
  unread: Partial<Record<ChatId, number>>
  queue: QueueItem[]
  fired: string[]
  chat: ChatId | null
  chatOpen: boolean
  drawerOpen: boolean
  /** 最近一次有实质进展的现实时间，用于卡关提示 */
  progressAt: number
}

export interface Actions {
  go(url: string, tabId?: string): void
  open(url: string, background?: boolean): void
  back(): void
  forward(): void
  reload(): void
  closeTab(id: string): void
  activate(id: string): void
  setTitle(tabId: string, title: string): void
  tick(min?: number): void
  clue(id: string): void
  flag(k: string, v: unknown): void
  takeShot(): Shot | null
  push(chat: ChatId, msg: Omit<Msg, 'id' | 'at'>): Msg
  enqueue(items: QueueItem[]): void
  openChat(chat: ChatId | null): void
  set(patch: Partial<Save>): void
  reset(): void
}

const firstTab = newTab(HOME)
export const initial = (): Save => {
  const t = { ...firstTab, id: uid() }
  return {
    started: false,
    clock: T(1, '09:40'),
    cap: T(1, '17:50'),
    net: 'wlan',
    clues: {},
    flags: {},
    tabs: [t],
    active: t.id,
    shots: [],
    chats: { group: [], three: [], room: [], square: [], mingche: [], shennian: [], qinghe: [], counselor: [], office: [] },
    unread: {},
    queue: [],
    fired: [],
    chat: null,
    chatOpen: true,
    drawerOpen: false,
    progressAt: Date.now(),
  }
}

/** 各标签页当前登记的截屏内容，不进存档 */
export const pageShots = new Map<string, PageShot>()

export const curUrl = (t: Tab) => t.hist[t.pos]

/** 这些标记只记闲聊和求助，不算剧情进展，不能把卡关计时清零 */
const CHATTER = /^(ask:|idle|mute:|q\.|grp\.|learn\.|tea\.|llm\.)/

export const useGame = create<Save & Actions>()(
  persist(
    (set, get) => ({
      ...initial(),
      go(url, tabId) {
        const id = tabId ?? get().active
        set((s) => ({
          drawerOpen: false,
          tabs: s.tabs.map((t) => {
            if (t.id !== id) return t
            const next = prettyUrl(resolveUrl(curUrl(t), url))
            if (next === curUrl(t)) return { ...t, rev: t.rev + 1 }
            const hist = [...t.hist.slice(0, t.pos + 1), next].slice(-40)
            return { ...t, hist, pos: hist.length - 1 }
          }),
        }))
        get().tick()
      },
      open(url, background) {
        const t = newTab(url)
        set((s) => {
          const at = s.tabs.findIndex((x) => x.id === s.active)
          const tabs = [...s.tabs]
          tabs.splice(at + 1, 0, t)
          return { tabs, active: background ? s.active : t.id }
        })
        get().tick()
      },
      back: () => set((s) => ({ tabs: s.tabs.map((t) => (t.id === s.active && t.pos > 0 ? { ...t, pos: t.pos - 1 } : t)) })),
      forward: () =>
        set((s) => ({ tabs: s.tabs.map((t) => (t.id === s.active && t.pos < t.hist.length - 1 ? { ...t, pos: t.pos + 1 } : t)) })),
      reload: () => set((s) => ({ tabs: s.tabs.map((t) => (t.id === s.active ? { ...t, rev: t.rev + 1 } : t)) })),
      closeTab(id) {
        pageShots.delete(id)
        set((s) => {
          const at = s.tabs.findIndex((t) => t.id === id)
          let tabs = s.tabs.filter((t) => t.id !== id)
          if (!tabs.length) tabs = [newTab('')]
          const active = s.active === id ? tabs[Math.min(at, tabs.length - 1)].id : s.active
          return { tabs, active }
        })
      },
      activate: (id) => set({ active: id }),
      setTitle: (tabId, title) =>
        set((s) => (s.tabs.some((t) => t.id === tabId && t.title !== title) ? { tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, title } : t)) } : s)),
      tick: (min = 1) => set((s) => ({ clock: Math.max(s.clock, Math.min(s.clock + min, s.cap)) })),
      clue: (id) => {
        if (!get().clues[id]) set((s) => ({ clues: { ...s.clues, [id]: true }, progressAt: Date.now() }))
      },
      flag: (k, v) => {
        if (get().flags[k] === v) return
        set((s) => ({ flags: { ...s.flags, [k]: v }, ...(CHATTER.test(k) ? {} : { progressAt: Date.now() }) }))
      },
      takeShot() {
        const s = get()
        const tab = s.tabs.find((t) => t.id === s.active)
        if (!tab) return null
        const reg = pageShots.get(tab.id)
        const base = reg ?? { title: tab.title || curUrl(tab), lines: [] }
        const shot: Shot = { ...base, id: uid(), url: curUrl(tab), at: s.clock }
        const same = (x: Shot) => x.url === shot.url && x.title === shot.title && x.lines.join('\n') === shot.lines.join('\n')
        set({ shots: [shot, ...s.shots.filter((x) => !same(x))].slice(0, 60) })
        return shot
      },
      push(chat, m) {
        const msg: Msg = { ...m, id: uid(), at: get().clock }
        set((s) => {
          const seen = s.chatOpen && s.chat === chat
          return {
            chats: { ...s.chats, [chat]: [...s.chats[chat], msg] },
            unread: seen || m.from === 'me' || chat === 'room' ? s.unread : { ...s.unread, [chat]: (s.unread[chat] ?? 0) + 1 },
          }
        })
        return msg
      },
      enqueue: (items) => set((s) => ({ queue: [...s.queue, ...items] })),
      openChat: (chat) => set((s) => ({ chat, chatOpen: true, unread: chat ? { ...s.unread, [chat]: 0 } : s.unread })),
      set: (patch) => set(patch),
      reset: () => {
        pageShots.clear()
        set({ ...initial() })
      },
    }),
    {
      name: 'nwst-save',
      version: 1,
      storage: createJSONStorage(() => (only !== null || typeof localStorage === 'undefined' ? memory : localStorage)),
      partialize: (s) => {
        const { started, clock, cap, net, clues, flags, tabs, active, shots, chats, unread, queue, fired, chat, chatOpen, progressAt } = s
        return { started, clock, cap, net, clues, flags, tabs, active, shots, chats, unread, queue, fired, chat, chatOpen, progressAt }
      },
    },
  ),
)

export const game = () => useGame.getState()
