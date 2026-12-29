import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { T } from './clock'
import type { ChatId, Draft, Msg, PageShot, QueueItem, RawAct, Shot, Tab } from './types'
import { INNER, prettyUrl, resolveUrl } from './url'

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

export interface Visit {
  url: string
  title: string
  at: number
}

export interface Save {
  started: boolean
  clock: number
  /** 当前阶段时钟能走到的上限 */
  cap: number
  net: 'wlan' | 'lab'
  /** 玩家在各站做过的每件事，只增不改。各站从它推出自己该显示什么 */
  acts: RawAct[]
  /** 去过的页面，新的在前。地址栏补全和历史记录用 */
  visits: Visit[]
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
  push(chat: ChatId, msg: Draft): Msg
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
    acts: [],
    visits: [],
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
const CHATTER = /^(ask:|idle|mute:|q\.|grp\.|learn\.|tea\.|llm\.|dm:|said:|lab\.told|lab\.nudge)/

const KEY = 'nwst-save'
/** 9 月 27 日，周日 23:59 */
const AFTER = T(7, '23:59')
let replaced = false
let full = false
const fullListeners = new Set<() => void>()
const tell = (v: boolean) => {
  if (full === v) return
  full = v
  fullListeners.forEach((f) => f())
}
/** 存档空间是不是满了 */
export const fullStore = { subscribe: (f: () => void) => (fullListeners.add(f), () => void fullListeners.delete(f)), get: () => full }
/** 换上另一份存档之后就不再写盘，不然刷新前正在走的剧情会把刚换上的盖掉 */
const disk = {
  getItem: (k: string) => localStorage.getItem(k),
  setItem: (k: string, v: string) => {
    if (replaced) return
    try {
      localStorage.setItem(k, v)
      tell(false)
    } catch {
      // 浏览器给的空间写满了（大约五百万字）。游戏照常，只是这之后的进度存不下
      tell(true)
    }
  },
  removeItem: (k: string) => localStorage.removeItem(k),
}
/** 换成这份存档并重新打开。不是本游戏的存档返回 false */
export function replaceSave(text: string): boolean {
  try {
    if (!JSON.parse(text).state?.tabs) return false
  } catch {
    return false
  }
  replaced = true
  localStorage.setItem(KEY, text)
  location.reload()
  return true
}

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
        set((s) => {
          const tab = s.tabs.find((t) => t.id === tabId)
          if (!tab) return s
          const url = curUrl(tab)
          const [last] = s.visits
          const visits = !url || INNER.includes(url) || (last?.url === url && last.title === title) ? s.visits : [{ url, title, at: s.clock }, ...s.visits.filter((v) => v.url !== url)].slice(0, 400)
          return { visits, ...(tab.title !== title ? { tabs: s.tabs.map((t) => (t.id === tabId ? { ...t, title } : t)) } : {}) }
        }),
      tick: (min = 1) =>
        set((s) => {
          if (!s.flags.done || !s.fired.includes('credits')) return { clock: Math.max(s.clock, Math.min(s.clock + min, s.cap)) }
          // 演完以后还能接着逛：时间走得快些，夜里跳到第二天早上，到周日晚上为止
          const next = s.clock + min * 10
          const late = next % 1440 >= 1410
          return { clock: Math.max(s.clock, Math.min(late ? (Math.floor(next / 1440) + 1) * 1440 + 480 : next, AFTER)) }
        }),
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
        const msg: Msg = { ...m, id: uid(), at: m.at ?? get().clock }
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
      name: KEY,
      version: 1,
      storage: createJSONStorage(() => (only !== null || typeof localStorage === 'undefined' ? memory : disk)),
      partialize: (s) => {
        const { started, clock, cap, net, acts, visits, clues, flags, tabs, active, shots, chats, unread, queue, fired, chat, chatOpen, progressAt } = s
        return { started, clock, cap, net, acts, visits, clues, flags, tabs, active, shots, chats, unread, queue, fired, chat, chatOpen, progressAt }
      },
    },
  ),
)

export const game = () => useGame.getState()
