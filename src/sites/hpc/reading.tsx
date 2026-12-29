import { A, usePageShot, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { dateText } from '@/world/time'
import { ABOUT, DOCS, NEWS } from './guide'
import { Md } from './md'

const lines = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/[`#]/g, '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 14)

export function Docs({ slug }: { slug: string }) {
  const d = slug === 'about' ? { slug, title: '关于一〇八', body: ABOUT } : DOCS.find((x) => x.slug === slug)
  useTitle(d ? `${d.title} - 一〇八` : '一〇八')
  usePageShot(d ? { title: d.title, lines: lines(d.body) } : null)
  return (
    <div className="hpc-docs">
      <nav>
        {DOCS.map((x) => <A key={x.slug} href={`/docs${x.slug && '/' + x.slug}`} aria-current={x === d ? 'page' : undefined}>{x.title}</A>)}
        <A href="/about" aria-current={slug === 'about' ? 'page' : undefined}>关于一〇八</A>
      </nav>
      {d ? <article><h1>{d.title}</h1><Md src={d.body} /></article> : <p>没有这一页。</p>}
    </div>
  )
}

export function News() {
  const w = useWorld()
  const list = NEWS.filter((n) => n.at <= w.clock)
  useTitle('公告 - 一〇八')
  usePageShot({ title: '一〇八公告', lines: list.map((n) => `${dateText(n.at)}　${n.title}`) })
  return (
    <table className="hpc-list">
      <tbody>{list.map((n) => <tr key={n.id}><td><A href={`/news/${n.id}`}>{n.title}</A></td><td className="t">{dateText(n.at)}</td></tr>)}</tbody>
    </table>
  )
}

export function Notice({ id }: { id: string }) {
  const w = useWorld()
  const n = NEWS.find((x) => x.id === id && x.at <= w.clock)
  useTitle(n ? `${n.title} - 一〇八` : '一〇八')
  usePageShot(n ? { title: n.title, lines: lines(n.body) } : null)
  if (!n) return <p>没有这条公告。</p>
  return <><h1>{n.title}</h1><p className="hpc-by"><time>{dateText(n.at)}</time></p><Md src={n.body} /></>
}
