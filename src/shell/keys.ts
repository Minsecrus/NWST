import { curUrl, game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { bookmarks } from '@/world/marks'
import { framed } from './frame'
import { zoomBy } from './prefs'

/** 刚关掉的，最近的在最后 */
export const closed: string[] = []
export function closeTab(id: string) {
  const t = game().tabs.find((x) => x.id === id)
  if (t && curUrl(t)) closed.push(curUrl(t))
  game().closeTab(id)
}
export function closeMany(keep: (id: string, i: number) => boolean) {
  game().tabs.filter((t, i) => !t.pin && !keep(t.id, i)).forEach((t) => closeTab(t.id))
}
export function duplicate(id: string) {
  const t = game().tabs.find((x) => x.id === id)
  if (t) game().open(curUrl(t))
}
export function togglePin(id: string) {
  const { tabs } = game()
  const next = tabs.map((t) => (t.id === id ? { ...t, pin: !t.pin } : t))
  game().set({ tabs: [...next.filter((t) => t.pin), ...next.filter((t) => !t.pin)] })
}
/** 拖动排序。固定的只能和固定的换 */
export function moveTab(id: string, to: number) {
  const { tabs } = game()
  const from = tabs.findIndex((t) => t.id === id)
  const pins = tabs.filter((t) => t.pin).length
  const t = tabs[from]
  if (!t || to === from || (t.pin ? to >= pins : to < pins)) return
  const rest = tabs.filter((x) => x !== t)
  rest.splice(to, 0, t)
  game().set({ tabs: rest })
}
const step = (d: number) => {
  const { tabs, active } = game()
  const i = tabs.findIndex((t) => t.id === active)
  game().activate(tabs[(i + d + tabs.length) % tabs.length].id)
}
export function toggleMark(url: string, title: string) {
  if (bookmarks(worldNow()).some((m) => m.url === url)) act('mark.remove', { url })
  else act('mark.add', { url, title: title || url })
}
export const focusAddress = () => document.querySelector<HTMLInputElement>('.addr')?.focus()

/** 和真浏览器一样的快捷键。网页版里有几个会被外面的浏览器先拿走，桌面版都能用 */
export function shortcuts() {
  const on = (e: KeyboardEvent) => {
    const g = game()
    const cmd = e.ctrlKey || e.metaKey
    const k = e.key.toLowerCase()
    const run = (f: () => void) => {
      e.preventDefault()
      f()
    }
    if (e.altKey && !cmd && k === 'arrowleft') return run(g.back)
    if (e.altKey && !cmd && k === 'arrowright') return run(g.forward)
    if (framed && k === 'f5') return run(g.reload)
    if (!cmd || e.altKey) return
    if (k === 'tab') return run(() => step(e.shiftKey ? -1 : 1))
    if (e.shiftKey) return k === 't' && closed.length ? run(() => g.open(closed.pop()!)) : undefined
    // 在终端里，Ctrl 加字母是给终端用的
    if (e.ctrlKey && (e.target as HTMLElement).closest?.('.term')) return
    if (k === 't') run(() => g.open(''))
    else if (k === 'w') run(() => closeTab(g.active))
    else if (k === 'l') run(focusAddress)
    else if (k === 'h') run(() => g.open('历史记录'))
    else if (k === 'j') run(() => g.open('下载内容'))
    else if (k === 'd') run(() => {
      const t = g.tabs.find((x) => x.id === g.active)!
      if (curUrl(t)) toggleMark(curUrl(t), t.title)
    })
    else if (framed && k === 'r') run(g.reload)
    else if (k === '=' || k === '+') run(() => zoomBy(1))
    else if (k === '-') run(() => zoomBy(-1))
    else if (k === '0') run(() => zoomBy(0))
    else if (/^[1-9]$/.test(k)) {
      const t = k === '9' ? g.tabs.at(-1) : g.tabs[+k - 1]
      if (t) run(() => g.activate(t.id))
    }
  }
  window.addEventListener('keydown', on)
  return () => window.removeEventListener('keydown', on)
}
