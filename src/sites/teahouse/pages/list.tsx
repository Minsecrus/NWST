import { useMemo, useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import type { World } from '@/world/ledger'
import { stamp } from '@/world/time'
import { BOARDS, USERS } from '../data'
import { hot, profile, type Live, type Row } from '../state'
import { excerpt, Pager, plain, userHref } from './text'

const PER_PAGE = 30
const ORDERS = [['', '最新回复'], ['new', '最新发布'], ['hot', '热门'], ['prime', '精华']] as const
export const shortDate = (at: number) => { const s = stamp(at); return s.startsWith('2026') ? s.slice(5) : s.slice(0, 10) }

/** solo：整张表都是同一个人发的，不用再写作者 */
export function Table({ rows, solo }: { rows: Live[]; solo?: boolean }) {
  return (
    <table className="tea-list">
      <thead>
        <tr>
          <th>主题</th>
          {!solo && <th>作者</th>}
          <th className="t-num">回复</th>
          <th className="t-when">最后回复</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((l) => (
          <tr key={l.no}>
            <td>
              <A href={'/t/' + l.no}>{l.sold && <i>已出</i>}{l.title}</A>
            </td>
            {!solo && (
              <td className="t-who">
                <A href={userHref(l.rows[0].by)}>{l.rows[0].by}</A>
              </td>
            )}
            <td className="t-num">{l.rows.length - 1}</td>
            <td className="t-when">{shortDate(l.rows.at(-1)!.at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function List({ title, board, live, w }: { title: string; board?: string; live: Live[]; w: World }) {
  const { path, query } = useSite()
  useTitle(title)
  const sort = query.get('sort') ?? ''
  const list = useMemo(() => {
    if (sort === 'new') return [...live].sort((a, b) => b.rows[0].at - a.rows[0].at)
    if (sort === 'hot') return [...live].sort((a, b) => hot(b, w.clock) - hot(a, w.clock))
    if (sort === 'prime') return live.filter((l) => l.prime).sort((a, b) => b.rows[0].at - a.rows[0].at)
    return live
  }, [live, sort, w.clock])
  const pages = Math.ceil(list.length / PER_PAGE)
  const page = Math.min(Math.max(1, Number(query.get('p')) || 1), pages || 1)
  const rows = list.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  const href = (s: string, p = 1) => path + ([s && 'sort=' + s, p > 1 && 'p=' + p].filter(Boolean).join('&').replace(/^(?=.)/, '?'))
  usePageShot({ title, lines: rows.slice(0, 6).map((l) => `${l.title}　${l.rows[0].by}`) })
  return (
    <>
      <div className="tea-bar">
        <nav aria-label="排序">
          {ORDERS.map(([s, label]) => <A key={s} href={href(s)} aria-current={sort === s ? 'page' : undefined}>{label}</A>)}
        </nav>
        <A href="/rules">版规</A>
        <A className="btn" href={board ? '/post?b=' + board : '/post'}>发帖</A>
      </div>
      {rows.length ? <Table rows={rows} /> : <p>这个版还没有精华帖。</p>}
      <Pager page={page} pages={pages} href={(n) => href(sort, n)} />
    </>
  )
}

const SPANS: [string, string, number][] = [['', '不限时间', Infinity], ['week', '一周内', 7], ['month', '一个月内', 30], ['year', '一年内', 365], ['old', '2018 年以前', -1]]
const CUT_2018 = Date.UTC(2018, 0, 1)
const inSpan = (at: number, span: string, now: number) => {
  const d = SPANS.find(([k]) => k === span)?.[2] ?? Infinity
  return d === Infinity || (d < 0 ? Date.UTC(2026, 8, 21) + at * 60000 < CUT_2018 : now - at <= d * 1440)
}
export const searchHref = (o: { q?: string; by?: string; b?: string; t?: string; p?: number }) =>
  '/?' + Object.entries(o).filter(([, v]) => v).map(([k, v]) => `${k}=${String(v).replace(/[%&+#]/g, encodeURIComponent)}`).join('&')

export function Results({ live, w }: { live: Live[]; w: World }) {
  const { query, go } = useSite()
  const get = (k: string) => query.get(k)?.trim() ?? ''
  const [q, by, b, t] = [get('q'), get('by'), get('b'), get('t')]
  const page = Math.max(1, Number(query.get('p')) || 1)
  const name = q || by
  useTitle(`搜索 ${name}`)
  const terms = useMemo(() => q.toLowerCase().split(/\s+/).filter(Boolean), [q])
  const found = useMemo(() => {
    const has = (s: string, x: string) => s.toLowerCase().includes(x)
    const text = (r: Row) => `${r.by}\n${plain(r.text)}`
    return live
      .filter((l) => !b || l.board === b)
      .map((l) => {
        // 限定了作者，就只看他说的那几楼
        const said = l.rows.filter((r) => (!by || r.by.toLowerCase() === by.toLowerCase()) && inSpan(r.at, t, w.clock) && !r.axed)
        if (!said.length) return null
        const title = !by || said[0] === l.rows[0] ? l.title : ''
        if (!terms.every((x) => has(title, x) || said.some((r) => has(text(r), x)))) return null
        const rows = terms.length ? said.filter((r) => terms.some((x) => has(text(r), x))) : said
        return { l, rows, score: terms.filter((x) => has(l.title, x)).length }
      })
      .filter((x) => x !== null)
      .sort((x, y) => y.score - x.score)
  }, [live, terms, by, b, t, w.clock])
  const people = q ? Object.keys(USERS).filter((id) => profile(w, id) && terms.some((x) => id.toLowerCase().includes(x))) : []
  usePageShot({ title: `搜索 ${name}`, lines: found.slice(0, 6).map((f) => f.l.title) })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    go(searchHref({ q, by: String(f.get('by')).trim(), b: String(f.get('b')), t: String(f.get('t')) }))
  }
  return (
    <>
      <form className="tea-filter" key={[q, by, b, t].join()} onSubmit={submit} onChange={(e) => (e.target as HTMLElement).tagName === 'SELECT' && e.currentTarget.requestSubmit()}>
        <input type="text" name="by" aria-label="作者" placeholder="作者" defaultValue={by} />
        <select name="b" aria-label="版块" defaultValue={b}>
          <option value="">全部版块</option>
          {BOARDS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <select name="t" aria-label="时间" defaultValue={t}>
          {SPANS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
        <button className="btn plain">筛选</button>
      </form>
      {people.length > 0 && page === 1 && (
        <p className="tea-people">
          用户　
          {people.slice(0, 12).map((id) => <A key={id} href={userHref(id)}>{id}</A>)}
        </p>
      )}
      {!found.length && !people.length && <p>没有找到和“{name}”有关的帖子。</p>}
      <ul className="rows">
        {found.slice((page - 1) * 20, page * 20).map(({ l, rows }) => (
          <li key={l.no}>
            <A className="tea-hit" href={'/t/' + l.no}>
              <Mark text={l.title} terms={terms} />
            </A>
            {rows.slice(0, 3).map((r) => (
              <A key={r.key} className="tea-snip" href={`/t/${l.no}#${r.key}`}>
                <Mark text={`${r.by}：${excerpt(plain(r.text), terms)}`} terms={terms} />
              </A>
            ))}
          </li>
        ))}
      </ul>
      <Pager page={page} pages={Math.ceil(found.length / 20)} href={(p) => searchHref({ q, by, b, t, p })} />
    </>
  )
}

export function Search({ q }: { q: string }) {
  const { go } = useSite()
  const [v, setV] = useState(q)
  return (
    <form
      className="tea-search"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) go(searchHref({ q: v.trim() }))
      }}
    >
      <input type="search" placeholder="搜索" aria-label="搜索帖子" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

export function Mark({ text, terms }: { text: string; terms: string[] }) {
  if (!terms.length) return text
  const re = new RegExp(`(${terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return text.split(re).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s))
}
