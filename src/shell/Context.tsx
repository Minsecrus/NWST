import { useEffect, useState } from 'react'
import { curUrl, game } from '@/kernel/store'
import { prettyUrl, resolveUrl } from '@/kernel/url'
import { act, worldNow } from '@/world/ledger'
import { bookmarks } from '@/world/marks'
import { closed, closeMany, closeTab, duplicate, toggleMark, togglePin } from './keys'

type Item = [string, () => void]
const copy = (s: string) => void navigator.clipboard?.writeText(s)

/** 链接、标签页、书签上的右键菜单。页面别处保留浏览器自带的，那里有“检查” */
function itemsFor(el: HTMLElement): Item[] | null {
  const g = game()
  const a = el.closest<HTMLAnchorElement>('.pages a[href^="#"]')
  if (a) {
    const url = prettyUrl(resolveUrl(curUrl(g.tabs.find((t) => t.id === g.active)!), a.getAttribute('href')!.slice(1)))
    const saved = bookmarks(worldNow()).some((m) => m.url === url)
    return [
      ['在新标签页中打开', () => g.open(url)],
      ['在后台标签页中打开', () => g.open(url, true)],
      ['复制链接地址', () => copy(url)],
      [saved ? '取消收藏' : '收藏链接', () => toggleMark(url, a.textContent?.trim().slice(0, 40) || url)],
    ]
  }
  const tab = el.closest<HTMLElement>('.tab')?.dataset.tab
  if (tab) {
    const i = g.tabs.findIndex((t) => t.id === tab)
    const t = g.tabs[i]
    return [
      ['重新加载', () => (g.activate(tab), g.reload())],
      ['复制标签页', () => duplicate(tab)],
      [t.pin ? '取消固定' : '固定', () => togglePin(tab)],
      ['关闭', () => closeTab(tab)],
      ...(g.tabs.length > 1 ? [['关闭其他标签页', () => closeMany((id) => id === tab)] as Item] : []),
      ...(i < g.tabs.length - 1 ? [['关闭右侧标签页', () => closeMany((_id, k) => k <= i)] as Item] : []),
      ...(closed.length ? [['重新打开关闭的标签页', () => g.open(closed.pop()!)] as Item] : []),
    ]
  }
  const mark = el.closest<HTMLElement>('[data-mark]')?.dataset.mark
  if (mark)
    return [
      ['在新标签页中打开', () => g.open(mark)],
      ['复制链接地址', () => copy(mark)],
      ['删除', () => act('mark.remove', { url: mark })],
    ]
  return null
}

export function Context() {
  const [menu, setMenu] = useState<{ x: number; y: number; items: Item[] } | null>(null)
  useEffect(() => {
    const on = (e: MouseEvent) => {
      const items = e.shiftKey ? null : itemsFor(e.target as HTMLElement)
      if (!items) return
      e.preventDefault()
      setMenu({ x: e.clientX, y: e.clientY, items })
    }
    window.addEventListener('contextmenu', on)
    return () => window.removeEventListener('contextmenu', on)
  }, [])
  if (!menu) return null
  return (
    <div className="ctxmenu" onMouseDown={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))}>
      <ul role="menu" style={{ left: Math.min(menu.x, innerWidth - 210), top: Math.min(menu.y, innerHeight - menu.items.length * 35 - 16) }} onMouseDown={(e) => e.stopPropagation()}>
        {menu.items.map(([label, run]) => <li key={label}><button role="menuitem" onClick={() => (setMenu(null), run())}>{label}</button></li>)}
      </ul>
    </div>
  )
}
