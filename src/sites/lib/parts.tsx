import { Fragment, useState, type ReactNode } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import type { PageShot } from '@/kernel/types'
import type { World } from '@/world/ledger'
import { dateText, dayName, hm, monthDay } from '@/world/time'
import { THE_BOOK, fullTitle, respText, type Book, type Field } from './books'
import { holding } from './status'

// 地址栏里留汉字，只转义会截断查询串的符号
export const enc = (s: string) => s.replace(/[%&+#?\s]/g, encodeURIComponent)
export const q = (text: string, f: Field = 'any') => `/?q=${enc(text)}${f === 'any' ? '' : '&f=' + f}`

const minute = (c: number) => hm(((c % 1440) + 1440) % 1440)
/** 9 月 24 日 21:00；今天的只写几点 */
export const at = (c: number, now?: number) => (now !== undefined && Math.floor(c / 1440) === Math.floor(now / 1440) ? minute(c) : `${monthDay(c)} ${minute(c)}`)
export const clock = minute
export const dayText = (day: number) => `${monthDay(day * 1440)} ${dayName((((day % 7) + 7) % 7) * 1440)}`
export const date = dateText

const line = (b: Book, w: World) => `${b.title}　${respText(b)}　${b.publisher} ${b.year}　${b.call}　${holding(b, w)}`

/**
 * 列出一批书的页面，截屏截到前五行。1965 年那本在表里就算玩家看见了它的馆藏状态，
 * 不管是检索、按类浏览还是从旁边那本翻过来的。
 */
export function useBookShot(title: string, rows: Book[], w: World, more?: Partial<PageShot>) {
  const hit = rows.includes(THE_BOOK)
  useSeen('opac', hit)
  const top = rows.slice(0, 5)
  if (hit && !top.includes(THE_BOOK)) top.splice(4, 1, THE_BOOK)
  usePageShot(rows.length || more ? { title, lines: top.map((b) => line(b, w)), ...(hit ? { tag: 'opac' } : {}), ...more } : null)
}

export function BookTable({ rows, w, last }: { rows: Book[]; w: World; last?: { head: string; cell(b: Book): ReactNode } }) {
  return (
    <table className="full lib-books">
      <thead>
        <tr><th>题名</th><th>作者</th><th>出版社与年份</th><th>索书号</th><th>馆藏状态</th>{last && <th>{last.head}</th>}</tr>
      </thead>
      <tbody>
        {rows.map((b) => (
          <tr key={b.id}>
            <td><A href={`/book/${b.id}`}>{fullTitle(b)}</A></td>
            <td>{respText(b)}</td>
            <td>{b.publisher} {b.year}</td>
            <td className="num lib-nw">{b.call}</td>
            <td className="lib-state">{holding(b, w)}</td>
            {last && <td className="lib-nw">{last.cell(b)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Pages({ now, last, href }: { now: number; last: number; href(n: number): string }) {
  if (last < 2) return null
  // 页数多时只留首尾和当前页附近
  const show = Array.from({ length: last }, (_, i) => i + 1).filter((n) => n === 1 || n === last || Math.abs(n - now) < 4)
  return (
    <p className="lib-pages num">
      {show.map((n, i) => (
        <Fragment key={n}>
          {i > 0 && n - show[i - 1] > 1 && <span>…</span>}
          {n === now ? <b>{n}</b> : <A href={href(n)}>{n}</A>}
        </Fragment>
      ))}
    </p>
  )
}

/** 要先看清楚再确认的操作：点一下展开说明，再点一下才办 */
export function Sure({ label, ask, yes, onYes }: { label: string; ask: ReactNode; yes: string; onYes(): void }) {
  const [on, set] = useState(false)
  if (!on) return <button type="button" onClick={() => set(true)}>{label}</button>
  return (
    <span className="lib-sure">
      <span>{ask}</span>
      <button type="button" onClick={() => (set(false), onYes())}>{yes}</button>
      <button type="button" onClick={() => set(false)}>取消</button>
    </span>
  )
}

export function Sub({ items }: { items: [string, string][] }) {
  const { path } = useSite()
  return (
    <p className="lib-sub">
      {items.map(([href, label]) => (path === href ? <b key={href}>{label}</b> : <A key={href} href={href}>{label}</A>))}
    </p>
  )
}

/** [文字](地址) 变成链接 */
export function Rich({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((s, i) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s)
    return m ? <A key={i} href={m[2]}>{m[1]}</A> : s
  })
}
export const Paras = ({ text }: { text: string }) => text.split('\n\n').map((p, i) => <p key={i}><Rich text={p} /></p>)

export function Missing({ text }: { text: string }) {
  useTitle('图书馆')
  usePageShot(null)
  return <p>{text}</p>
}
