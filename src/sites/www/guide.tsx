import { A, usePageShot, useTitle } from '@/kernel/site'
import { FRESHMAN, GUIDES, type Guide } from './guides'
import { unitOf } from './org'
import { Missing, Side } from './parts'
import { Blocks, textOf } from './rich'

const SETS = { freshman: { base: '/freshman', name: '新生专栏', list: FRESHMAN }, guide: { base: '/guide', name: '办事指南', list: GUIDES } }

export function GuidePage({ set, slug }: { set: keyof typeof SETS; slug: string }) {
  const { base, list } = SETS[set]
  const g = slug ? list.find((x) => x.slug === slug) : list[0]
  if (!g) return <Missing />
  return <Side items={[...list.map((x, i): [string, string] => [i ? `${base}/${x.slug}` : base, x.title]), ...(set === 'guide' ? [['/book', '窗口与咨询预约'] as [string, string]] : [])]}><Sheet key={g.slug} g={g} /></Side>
}
function Sheet({ g }: { g: Guide }) {
  const u = g.unit ? unitOf(g.unit) : undefined
  useTitle(g.title)
  usePageShot({ title: g.title, lines: textOf(g.body).join('\n').split('\n').slice(0, 7) })
  return (
    <div className="www-doc">
      <h1>{g.title}</h1>
      <Blocks body={g.body} />
      {u && <p className="www-back">归<A href={`/org/${u.slug}`}>{u.name}</A>管，{u.place}，分机{u.tel}。</p>}
    </div>
  )
}
