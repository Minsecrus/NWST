import { useGame } from '@/kernel/store'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { cn } from './cal'
import { live } from './home'
import { NEWS, NEWS_KINDS } from './news'
import { NOTICE_KINDS, NOTICES, type Post } from './notices'
import { Blocks, textOf } from './rich'
import { Pager } from './parts'

const PAGE = 15
const SETS = {
  news: { base: '/news', name: '学校新闻', list: NEWS as Post[], kinds: NEWS_KINDS as string[] },
  notice: { base: '/notice', name: '通知公告', list: NOTICES as Post[], kinds: NOTICE_KINDS as string[] },
}
export type SetKey = keyof typeof SETS

export function PostList({ set }: { set: SetKey }) {
  const { base, name, list, kinds } = SETS[set]
  const { query } = useSite()
  const clock = useGame((s) => s.clock)
  const kind = kinds.find((k) => k === query.get('c'))
  const all = live(list, clock).filter((p) => !kind || p.kind === kind)
  const last = Math.max(1, Math.ceil(all.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = all.slice((page - 1) * PAGE, page * PAGE)
  useTitle(kind ? `${name} ${kind}` : name)
  usePageShot({ title: kind ? `${name} ${kind}` : name, lines: rows.slice(0, 8).map((n) => `${n.at.slice(0, 10)} ${n.title}`) })
  const q = (c?: string, p = 1) => {
    const s = [c && 'c=' + c, p > 1 && 'p=' + p].filter(Boolean).join('&')
    return s ? `${base}?${s}` : base
  }
  return (
    <>
      <nav className="www-kinds">
        <A href={base} aria-current={kind ? undefined : 'true'}>全部</A>
        {kinds.map((k) => <A key={k} href={q(k)} aria-current={k === kind ? 'true' : undefined}>{k}</A>)}
      </nav>
      <table className="full www-list">
        <tbody>
          {rows.map((n) => (
            <tr key={n.id}>
              <td><A href={`${base}/${n.id}`}>{n.title}</A></td>
              <td>{n.dept}</td>
              <td className="num">{n.at.slice(0, 10)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Pager page={page} last={last} href={(p) => q(kind, p)} />
    </>
  )
}

export function PostDoc({ set, id }: { set: SetKey; id: string }) {
  const { base, list } = SETS[set]
  const w = useWorld()
  const all = live(list, w.clock)
  const i = all.findIndex((p) => p.id === id)
  const n = all[i]
  useTitle(n?.title ?? '页面不存在')
  usePageShot(n ? { title: n.title, lines: [...textOf(n.body).join('\n').split('\n').slice(0, 7), `${n.dept} ${cn(n.at)}`] } : null)
  if (!n) return <p>您访问的页面不存在或已删除。</p>
  return (
    <div className="www-doc">
      <h1>{n.title}</h1>
      <Blocks body={n.body} />
      {n.files?.map((f) => (
        <p key={f.name} className="www-file">附件：<button className="www-text" onClick={() => saveFile(w, f.name, f.text, 'www.nwst.edu.cn')}>{f.name}</button></p>
      ))}
      <p className="sign">
        {n.dept}
        <br />
        {+n.at.slice(0, 4)}年{cn(n.at)}
      </p>
      <nav className="www-turn">
        {all[i - 1] && <p>上一篇：<A href={`${base}/${all[i - 1].id}`}>{all[i - 1].title}</A></p>}
        {all[i + 1] && <p>下一篇：<A href={`${base}/${all[i + 1].id}`}>{all[i + 1].title}</A></p>}
      </nav>
    </div>
  )
}
