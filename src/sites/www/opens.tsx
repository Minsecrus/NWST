import { A, usePageShot, useTitle } from '@/kernel/site'
import { OPEN, type OpenDoc } from './open'
import { Missing, Side } from './parts'
import { Blocks, textOf } from './rich'

export function OpenPage({ slug }: { slug: string }) {
  const d = slug ? OPEN.find((x) => x.slug === slug) : OPEN[0]
  return d ? <Side items={[...OPEN.map((x, i): [string, string] => [i ? `/open/${x.slug}` : '/open', x.title]), ['/letters', '校长信箱']]}><Sheet key={d.slug} d={d} /></Side> : <Missing />
}
function Sheet({ d }: { d: OpenDoc }) {
  useTitle(d.title)
  usePageShot({ title: d.title, lines: textOf(d.body).join('\n').split('\n').slice(0, 10) })
  return (
    <div className="www-doc">
      <h1>{d.title}</h1>
      <Blocks body={d.body} />
      <p className="www-back">没有列出的内容，可以<A href="/letters/write">书面申请公开</A>。</p>
    </div>
  )
}
