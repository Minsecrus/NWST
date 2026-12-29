import type { ReactNode } from 'react'
import { A } from '@/kernel/site'

export interface TableBlock {
  head: string[]
  rows: string[][]
}
/** 一段正文，或一张表。以“# ”开头的是小标题，以“- ”开头的连续几行是列表 */
export type Block = string | TableBlock

/** [文字](地址) 是链接，写法和邮件正文一样 */
export function Rich({ text }: { text: string }) {
  return text.split(/(\[[^\]]+\]\([^)]+\))/).map((s, i): ReactNode => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s)
    return m ? <A key={i} href={m[2]}>{m[1]}</A> : s
  })
}
export const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^[#-] /, '')

export function Table({ head, rows, num }: TableBlock & { num?: number[] }) {
  return (
    <div className="www-wide">
      <table>
        {head.length > 0 && <thead><tr>{head.map((h, i) => <th key={i}>{h}</th>)}</tr></thead>}
        <tbody>
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={[num?.includes(j) && 'num', c.length < 9 && 'www-nw'].filter(Boolean).join(' ') || undefined}><Rich text={c} /></td>)}</tr>)}
        </tbody>
      </table>
    </div>
  )
}

export function Blocks({ body }: { body: Block[] }) {
  const out: ReactNode[] = []
  for (let i = 0; i < body.length; i++) {
    const b = body[i]
    if (typeof b !== 'string') out.push(<Table key={i} {...b} />)
    else if (b.startsWith('# ')) out.push(<h2 key={i}>{b.slice(2)}</h2>)
    else if (b.startsWith('- ')) {
      const items = [b]
      while (typeof body[i + 1] === 'string' && (body[i + 1] as string).startsWith('- ')) items.push(body[++i] as string)
      out.push(<ul key={i}>{items.map((x) => <li key={x}><Rich text={x.slice(2)} /></li>)}</ul>)
    } else out.push(<p key={i}><Rich text={b} /></p>)
  }
  return out
}
/** 截屏和搜索用的纯文字 */
export const textOf = (body: Block[]) => body.map((b) => (typeof b === 'string' ? plain(b) : [b.head, ...b.rows].map((r) => r.map(plain).join(' ')).join('\n')))
