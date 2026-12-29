import type { ReactNode } from 'react'
import { A } from '@/kernel/site'

const inline = (s: string): ReactNode[] =>
  s.split(/(`[^`]+`|\[[^\]]+\]\([^)]+\))/).map((x, i) => {
    if (x.startsWith('`') && x.length > 1) return <code key={i}>{x.slice(1, -1)}</code>
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x)
    return m ? <A key={i} href={m[2]}>{m[1]}</A> : x
  })

function Block({ s }: { s: string }) {
  if (s.startsWith('```')) return <pre>{s.slice(3, -3).replace(/^\n|\n$/g, '')}</pre>
  if (s.startsWith('## ')) return <h2>{s.slice(3)}</h2>
  if (s.startsWith('|')) {
    const [head, ...rows] = s.split('\n').map((l) => l.replace(/^\||\|$/g, '').split('|').map((c) => c.trim()))
    return (
      <table>
        <thead><tr>{head.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{rows.map((r) => <tr key={r[0]}>{r.map((c, i) => <td key={i}>{inline(c)}</td>)}</tr>)}</tbody>
      </table>
    )
  }
  return <p>{inline(s.replace(/\n/g, ''))}</p>
}
export const Md = ({ src }: { src: string }) => (
  <div className="hpc-text">
    {src.trim().split(/(```[\s\S]*?```)/).flatMap((b) => (b.startsWith('```') ? [b] : b.split(/\n\s*\n/))).map((b) => b.trim()).filter(Boolean).map((b, i) => <Block key={i} s={b} />)}
  </div>
)
