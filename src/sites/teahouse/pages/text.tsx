import { useRef, useState, type ReactNode, type RefObject } from 'react'
import { A, useFlag } from '@/kernel/site'
import { game } from '@/kernel/store'
import { emit } from '@/story/events'
import { ME } from '@/world/me'
import { findThread, noOf, USERS } from '../data'

export const userHref = (id: string) => '/u/' + id
/** 去掉标记，只剩看得见的字 */
export const plain = (s: string) => s.replace(/^> .*\n?/gm, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^## /gm, '').replace(/\n?\{join\}/g, '').trim()
export function excerpt(text: string, terms: string[] = [], n = 90) {
  const s = text.replace(/\s*\n\s*/g, ' ')
  const at = Math.min(...terms.map((w) => s.toLowerCase().indexOf(w)).filter((i) => i >= 0))
  const from = Number.isFinite(at) ? Math.max(0, at - 24) : 0
  return (from ? '…' : '') + s.slice(from, from + n) + (s.length > from + n ? '…' : '')
}

/** 正文：空行分段，[文字](地址) 是链接，## 是小标题，> 是引用，@某人 链到他的主页 */
export function Body({ text }: { text: string }) {
  return text.split(/\n{2,}/).flatMap((para, i): ReactNode[] => {
    const m = /^## (.+)\n?([\s\S]*)$/.exec(para)
    if (m) return [<h2 key={i}>{m[1]}</h2>, ...(m[2] ? [<p key={i + 'p'}>{inline(m[2])}</p>] : [])]
    if (!/^> /m.test(para)) return [<p key={i}>{inline(para)}</p>]
    // 引用和正文可以写在同一段里
    const out: ReactNode[] = []
    let run: string[] = []
    let quoted = false
    const flush = () => {
      if (run.length) out.push(quoted ? <blockquote key={`${i}.${out.length}`}>{inline(run.join('\n'))}</blockquote> : <p key={`${i}.${out.length}`}>{inline(run.join('\n'))}</p>)
      run = []
    }
    for (const line of para.split('\n')) {
      const q = line.startsWith('> ')
      if (q !== quoted) flush()
      quoted = q
      run.push(q ? line.slice(2) : line)
    }
    flush()
    return out
  })
}
function inline(s: string): ReactNode[] {
  return s.split(/(\[[^\]]+\]\([^)]+\)|\{join\}|@[\w\-\u4e00-\u9fff]+)/).map((x, i) => {
    if (x === '{join}') return <Join key={i} />
    if (x.startsWith('@')) {
      const id = [ME.user, ...Object.keys(USERS)].filter((u) => x.slice(1).startsWith(u)).sort((a, b) => b.length - a.length)[0]
      return id ? [<A key={i} href={userHref(id)}>@{id}</A>, x.slice(1 + id.length)] : x
    }
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x)
    if (!m) return x
    const t = m[2].startsWith('/t/') ? findThread(m[2].slice(3)) : undefined
    return <A key={i} href={t ? '/t/' + noOf(t) : m[2]}>{m[1]}</A>
  })
}

function Join() {
  const joined = useFlag<boolean>('joined')
  return (
    <button type="button" className="btn plain tea-join" onClick={() => (joined ? game().openChat('group') : emit('teahouse:join'))}>
      {joined ? '打开群聊' : '加入群聊'}
    </button>
  )
}

export function Face({ id }: { id: string }) {
  let h = 0
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 360
  const text = /^[a-z]/i.test(id) ? id[0].toUpperCase() : [...id].at(-1)!.replace(/[_\d]/, [...id][0])
  return <i className="tea-face" style={{ background: `hsl(${h} 28% 42%)` }} aria-hidden>{text}</i>
}

/** 正文框，带几个插入标记的按钮。打 @ 时按已有的用户名给出候选 */
export function Editor({ value, onChange, box, label, people = [], placeholder, tall }: {
  value: string
  onChange(v: string): void
  box?: RefObject<HTMLTextAreaElement | null>
  label: string
  /** 优先列出的人，一般是楼里的 */
  people?: string[]
  placeholder?: string
  tall?: boolean
}) {
  const own = useRef<HTMLTextAreaElement>(null)
  const ref = box ?? own
  const [caret, setCaret] = useState(0)
  const typing = /@([\w\-\u4e00-\u9fff]*)$/.exec(value.slice(0, caret))
  const names = typing ? [...new Set([...people, ...Object.keys(USERS)])].filter((u) => u !== ME.user && u !== typing[1] && u.toLowerCase().includes(typing[1].toLowerCase())).slice(0, 5) : []
  const put = (from: number, to: number, text: string, a = from + text.length, b = a) => {
    onChange(value.slice(0, from) + text + value.slice(to))
    requestAnimationFrame(() => {
      ref.current?.focus()
      ref.current?.setSelectionRange(a, b)
      setCaret(b)
    })
  }
  const mark = (kind: 'h' | 'a' | 'q') => {
    const el = ref.current!
    const [s, e] = [el.selectionStart, el.selectionEnd]
    const sel = value.slice(s, e)
    if (kind === 'a') return put(s, e, `[${sel || '文字'}](地址)`, s + (sel || '文字').length + 3, s + (sel || '文字').length + 5)
    // 小标题和引用都要从行首开始
    const start = value.lastIndexOf('\n', s - 1) + 1
    const line = value.slice(start, Math.max(e, start))
    const lead = kind === 'h' && start > 0 && value[start - 2] !== '\n' ? '\n' : ''
    put(start, Math.max(e, start), lead + (kind === 'h' ? '## ' + line : line.split('\n').map((l) => '> ' + l).join('\n')))
  }
  return (
    <div className="tea-editor">
      <div>
        <button type="button" onClick={() => mark('h')}>小标题</button>
        <button type="button" onClick={() => mark('a')}>链接</button>
        <button type="button" onClick={() => mark('q')}>引用</button>
        {names.map((u) => (
          <button type="button" key={u} className="t-at" onMouseDown={(e) => e.preventDefault()} onClick={() => put(caret - typing![0].length, caret, `@${u} `)}>
            @{u}
          </button>
        ))}
      </div>
      <textarea
        ref={ref}
        aria-label={label}
        placeholder={placeholder}
        className={tall ? 'tall' : undefined}
        value={value}
        onChange={(e) => (onChange(e.target.value), setCaret(e.target.selectionStart))}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
      />
    </div>
  )
}

export function Pager({ page, pages, href }: { page: number; pages: number; href(n: number): string }) {
  if (pages < 2) return null
  return (
    <nav className="tea-pages" aria-label="翻页">
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <A key={n} href={href(n)} aria-current={n === page ? 'page' : undefined}>
          {n}
        </A>
      ))}
    </nav>
  )
}
/** 按下去以后原地问一遍，不弹窗 */
export function Sure({ label, ask, yes, onYes }: { label: string; ask: string; yes: string; onYes(): void }) {
  const [open, setOpen] = useState(false)
  if (!open) return <button type="button" onClick={() => setOpen(true)}>{label}</button>
  return (
    <span className="t-sure">
      {ask}
      <button type="button" onClick={onYes}>{yes}</button>
      <button type="button" onClick={() => setOpen(false)}>取消</button>
    </span>
  )
}
