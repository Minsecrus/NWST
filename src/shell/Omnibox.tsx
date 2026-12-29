import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { game, useGame } from '@/kernel/store'
import { parseUrl, prettyUrl, typed } from '@/kernel/url'
import { bookmarks } from '@/world/marks'
import * as Icon from '@/ui/icons'
import { Logo } from '@/ui/logo'
import { toggleMark } from './keys'

interface Row {
  url: string
  title: string
}

/** 去过的和收藏的里面，对得上的几条。从头对上的排前面 */
export function suggest(text: string, visits: Row[], marks: Row[]): Row[] {
  const q = text.trim().toLowerCase()
  if (!q) return []
  const seen = new Set<string>()
  const score = (r: Row) => {
    const u = r.url.toLowerCase()
    if (u.startsWith(q)) return 0
    if (u.split(/[./]/).some((p) => p.startsWith(q))) return 1
    if (r.title.toLowerCase().includes(q)) return 2
    return decodeURIComponent(u).includes(q) ? 3 : 9
  }
  return [...marks, ...visits]
    .filter((r) => r.title && !seen.has(r.url) && seen.add(r.url))
    .map((r) => ({ r, n: score(r) }))
    .filter((x) => x.n < 9)
    .sort((a, b) => a.n - b.n)
    .slice(0, 6)
    .map((x) => x.r)
}

export function Omnibox({ url }: { url: string }) {
  const [text, setText] = useState(url)
  const [open, setOpen] = useState(false)
  const [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const visits = useGame((s) => s.visits)
  const acts = useGame((s) => s.acts)
  const marks = useMemo(() => bookmarks({ acts }), [acts])
  const rows = useMemo(() => (open ? suggest(text, visits, marks) : []), [open, text, visits, marks])
  useEffect(() => setText(url), [url])
  useEffect(() => {
    if (!url) input.current?.focus()
  }, [url])

  const target = typed(text)
  const searching = target.startsWith('so.nwst.edu.cn/?q=')
  const leave = (to: string) => {
    setOpen(false)
    game().go(to)
    input.current?.blur()
  }
  const key = (e: KeyboardEvent) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!open) return
      e.preventDefault()
      setAt((at + (e.key === 'ArrowDown' ? 1 : rows.length)) % (rows.length + 1))
    } else if (e.key === 'Escape') {
      setText(url)
      setOpen(false)
      setAt(0)
    }
  }
  const saved = marks.some((m) => m.url === url)
  return (
    <form
      className="omni"
      onSubmit={(e) => {
        e.preventDefault()
        if (at && rows[at - 1]) leave(rows[at - 1].url)
        else if (text.trim()) leave(target)
      }}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}
    >
      <input
        ref={input}
        className="addr"
        value={text}
        spellCheck={false}
        autoComplete="off"
        aria-label="地址"
        onChange={(e) => (setText(e.target.value), setOpen(true), setAt(0))}
        onFocus={(e) => e.target.select()}
        onKeyDown={key}
      />
      {url && (
        <button type="button" className="omni-star" aria-pressed={saved} aria-label={saved ? '取消收藏' : '收藏此页'} title={saved ? '取消收藏' : '收藏此页'} onClick={() => toggleMark(url, game().tabs.find((t) => t.id === game().active)?.title ?? '')}>
          <Icon.Star full={saved} />
        </button>
      )}
      {open && text.trim() && (
        <ul className="omni-pop" role="listbox" onMouseDown={(e) => e.preventDefault()}>
          <li role="option" aria-selected={at === 0} onClick={() => leave(target)}>
            {searching ? <Icon.Search /> : <Logo host={parseUrl(prettyUrl(target)).host} />}
            <b>{text.trim()}</b>
            <span>{searching ? '校内搜索' : '打开'}</span>
          </li>
          {rows.map((r, i) => (
            <li key={r.url} role="option" aria-selected={at === i + 1} onClick={() => leave(r.url)}>
              <Logo host={parseUrl(r.url).host} />
              <b>{r.title}</b>
              <span>{r.url}</span>
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
