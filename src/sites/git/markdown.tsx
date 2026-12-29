import { Fragment, type ReactNode } from 'react'
import { A } from '@/kernel/site'

/** link 把仓库内的相对链接换成站内地址 */
type Link = (href: string) => string

function inline(text: string, link: Link): ReactNode[] {
  return text.split(/(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[\w./~%-]*\w)/).map((s, i) => {
    if (/^`.+`$/s.test(s)) return <code key={i}>{s.slice(1, -1)}</code>
    if (/^\*\*.+\*\*$/s.test(s)) return <b key={i}>{inline(s.slice(2, -2), link)}</b>
    const a = /^\[([^\]]+)\]\((\S+)\)$/.exec(s)
    if (a) return <A key={i} href={link(a[2])}>{a[1]}</A>
    if (/^https?:\/\//.test(s)) return <A key={i} href={s}>{s}</A>
    return s
  })
}

const cells = (row: string) => row.trim().replace(/^\||\|$/g, '').split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'))
const BULLET = /^(?:[-*]|\d+\.) /
const BLOCK = /^(#{1,4} |```|\||>|    |---$)|^(?:[-*]|\d+\.) /

export function Markdown({ text, link }: { text: string; link: Link }) {
  const rows = text.replace(/\n$/, '').split('\n')
  const out: ReactNode[] = []
  let i = 0
  const take = (ok: (l: string) => boolean) => {
    const from = i
    while (i < rows.length && ok(rows[i])) i++
    return rows.slice(from, i)
  }
  const push = (n: ReactNode) => out.push(<Fragment key={out.length}>{n}</Fragment>)
  while (i < rows.length) {
    const l = rows[i]
    if (!l.trim()) i++
    else if (l.startsWith('```')) {
      i++
      push(<pre>{take((x) => !x.startsWith('```')).join('\n')}</pre>)
      i++
    } else if (l.startsWith('    ')) push(<pre>{take((x) => x.startsWith('    ') || (!x.trim() && !!rows[i + 1]?.startsWith('    '))).map((x) => x.slice(4)).join('\n')}</pre>)
    else if (/^#{1,4} /.test(l)) {
      const [, h, t] = /^(#+) (.*)/.exec(l)!
      const H = (['h1', 'h2', 'h3', 'h3'] as const)[h.length - 1]
      push(<H>{inline(t, link)}</H>)
      i++
    } else if (l === '---') {
      push(<hr />)
      i++
    } else if (l.startsWith('|')) {
      const [head, , ...body] = take((x) => x.startsWith('|')).map(cells)
      push(
        <table>
          <thead><tr>{head.map((c, k) => <th key={k}>{inline(c, link)}</th>)}</tr></thead>
          <tbody>{body.map((r, k) => <tr key={k}>{r.map((c, n) => <td key={n}>{inline(c, link)}</td>)}</tr>)}</tbody>
        </table>,
      )
    } else if (BULLET.test(l)) {
      const items = take((x) => BULLET.test(x) || /^ {2,}\S/.test(x)).reduce<string[]>((acc, x) => (BULLET.test(x) ? [...acc, x.replace(BULLET, '')] : [...acc.slice(0, -1), acc[acc.length - 1] + '\n' + x.trim()]), [])
      const lis = items.map((t, k) => <li key={k}>{inline(t, link)}</li>)
      push(/^\d/.test(l) ? <ol>{lis}</ol> : <ul>{lis}</ul>)
    } else {
      const first = i
      push(<p>{inline(take((x) => !!x.trim() && (i === first || !BLOCK.test(x))).join('\n'), link)}</p>)
    }
  }
  return <div className="git-md">{out}</div>
}
