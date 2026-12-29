import type { ReactNode } from 'react'
import { A } from '@/kernel/site'
import './md.css'

/** 站内文章用的一小撮 Markdown：## 小标题、``` 代码块、- 和 1. 列表、`代码`、**重点**、[链接](地址) */
const INLINE = /(`[^`]+`|\*\*[^*]+\*\*|\[[^\]]+\]\([^)]+\))/

function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((s, i) => {
    if (/^`.+`$/.test(s)) return <code key={i}>{s.slice(1, -1)}</code>
    if (/^\*\*.+\*\*$/.test(s)) return <b key={i}>{s.slice(2, -2)}</b>
    const a = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s)
    if (a) return <A key={i} href={a[2]}>{a[1]}</A>
    return s
  })
}

const lines = (text: string) => text.split('\n').flatMap((l, i) => (i ? [<br key={'b' + i} />, ...inline(l)] : inline(l)))

export function Md({ children }: { children: string }) {
  const parts = children.trim().split(/^```\n?([\s\S]*?)\n?```$/m)
  return (
    <div className="lug-prose">
      {parts.flatMap((part, i) => {
        if (i % 2) return [<pre key={i}>{part}</pre>]
        return part.trim().split(/\n{2,}/).filter(Boolean).map((b, j) => {
          const key = i + '-' + j
          if (b.startsWith('## ')) return <h2 key={key}>{b.slice(3)}</h2>
          if (/^- /.test(b)) return <ul key={key}>{b.split(/\n(?=- )/).map((x, k) => <li key={k}>{lines(x.slice(2))}</li>)}</ul>
          if (/^1\. /.test(b)) return <ol key={key}>{b.split(/\n(?=\d+\. )/).map((x, k) => <li key={k}>{lines(x.replace(/^\d+\. /, ''))}</li>)}</ol>
          return <p key={key}>{lines(b)}</p>
        })
      })}
    </div>
  )
}

/** 去掉标记，按行给出正文，登记截屏用 */
export const plain = (body: string) =>
  body
    .trim()
    .split('\n')
    .filter((l) => l.trim() && !l.startsWith('```'))
    .map((l) => l.replace(/^## /, '').replace(/`([^`]+)`/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'))
