import { useGame } from '@/kernel/store'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { entries, find } from './find'
import { Pager } from './parts'

const PAGE = 12
export function Search() {
  const { query } = useSite()
  const clock = useGame((s) => s.clock)
  const q = (query.get('q') ?? '').trim()
  const all = q ? find(entries(clock), q) : []
  const last = Math.max(1, Math.ceil(all.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = all.slice((page - 1) * PAGE, page * PAGE)
  useTitle(q ? `站内搜索 ${q}` : '站内搜索')
  usePageShot(q ? { title: `站内搜索 ${q}`, lines: rows.length ? rows.slice(0, 7).map((r) => [r.date, r.title].filter(Boolean).join(' ')) : ['没有找到'] } : null)
  if (!q) return <p>请输入要查找的内容。</p>
  if (!all.length) return <p>站内没有和“{q}”有关的内容。各系统里的内容请到<A href={`so.nwst.edu.cn/?q=${encodeURIComponent(q)}`}>校内搜索</A>查找。</p>
  return (
    <>
      <ul className="www-found">
        {rows.map((r) => (
          <li key={r.url}>
            <A href={r.url}>{r.title}</A>{r.date && <time>{r.date}</time>}
            <Snip text={r.text} q={q} />
          </li>
        ))}
      </ul>
      <Pager page={page} last={last} href={(p) => `/search?q=${encodeURIComponent(q)}${p > 1 ? '&p=' + p : ''}`} />
    </>
  )
}
function Snip({ text, q }: { text: string; q: string }) {
  const words = q.split(/\s+/).filter(Boolean)
  const low = text.toLowerCase()
  const at = Math.min(...words.map((k) => low.indexOf(k.toLowerCase())).filter((i) => i >= 0), text.length)
  const from = at === text.length ? 0 : Math.max(0, at - 24)
  const s = (from ? '…' : '') + text.slice(from, from + 110) + (text.length > from + 110 ? '…' : '')
  const re = new RegExp(`(${words.map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return <p>{s.split(re).map((x, i) => (i % 2 ? <em key={i}>{x}</em> : x))}</p>
}
