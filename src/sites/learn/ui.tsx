import { useMemo, useState, type ReactNode } from 'react'
import { A, useFlag, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { files, saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { clockOf, dateText, dayName, hm, monthDay } from '@/world/time'
import { render } from './doc'
import type { Space } from './spaces'
import { TA } from './term'
import type { Doc as File } from './world'

/** 时钟可以是负数，取一天里的几点几分 */
export const clock = (c: number) => hm(((c % 1440) + 1440) % 1440)
export const when = (c: number) => `${monthDay(c)} ${clock(c)}`
/** 截止时间：近的写今天、明天，三天以内写星期 */
export function soon(due: number, now: number) {
  const n = Math.floor(due / 1440) - Math.floor(now / 1440)
  if (n < 0) return when(due)
  return n < 3 ? `${['今天', '明天', '后天'][n]} ${clock(due)}` : n < 7 ? `${dayName(due)} ${clock(due)}` : when(due)
}
export const dateOf = (c: number) => dateText(c)
export const at = clockOf
export const num = (n: number) => String(Math.round(n * 10) / 10)

export function Missing() {
  useTitle('页面不存在')
  return <p>页面不存在，或者你没有选这门课。</p>
}

export function Doc({ src }: { src: string }) {
  const html = useMemo(() => render(src), [src])
  return <div className="learn-doc" dangerouslySetInnerHTML={{ __html: html }} />
}
/** 题面里夹着公式的一小段 */
export function Rich({ src, tag: T = 'div' }: { src: string; tag?: 'div' | 'span' }) {
  const html = useMemo(() => (T === 'span' ? render(src).replace(/^<p>|<\/p>$/g, '') : render(src)), [src, T])
  return <T className="learn-doc learn-inline" dangerouslySetInnerHTML={{ __html: html }} />
}

/** 课程各页共用的抬头 */
export function Head({ s, children }: { s: Space; children?: ReactNode }) {
  const { path } = useSite()
  const base = `/course/${s.code}`
  const tabs: [string, string][] = [
    ['', '课程'],
    ['/talk', '讨论'],
    ...(s.main ? ([['/quiz', '小测']] as [string, string][]) : []),
    ['/files', '资料'],
    ...(s.main?.labs ? ([['/group', '分组']] as [string, string][]) : []),
    ['/people', '成员'],
    ['/sign', '签到'],
  ]
  return (
    <>
      <h1><A href={base}>{s.name}</A></h1>
      <p className="learn-meta">
        <span>{s.code}</span>
        <A href={`/directory?q=${encodeURIComponent(s.teacher)}`}>{s.teacher}</A>
        {TA[s.code] && <span>助教 {TA[s.code].name}</span>}
      </p>
      <nav className="learn-tabs">
        {tabs.map(([p, label]) => <A key={p} href={base + p} aria-current={(p ? path.startsWith(base + p) : path === base) ? 'page' : undefined}>{label}</A>)}
      </nav>
      {children}
    </>
  )
}
/** 单篇文章的抬头 */
export const Crumb = ({ s, title, children }: { s: Space; title: string; children?: ReactNode }) => (
  <>
    <h1>{title}</h1>
    <p className="learn-meta"><A href={`/course/${s.code}`}>{s.name}</A>{children}</p>
  </>
)

// ---- 草稿 ----

interface Kept {
  text: string[]
  files?: File[]
}
const DRAFT = 'learn.draft'
type Drafts = Record<string, Kept>
export const draftOf = (key: string) => (game().flags[DRAFT] as Drafts | undefined)?.[key]
export const useDrafts = () => useFlag<Drafts>(DRAFT) ?? {}
/** 边写边存，和存档一起。传 undefined 是扔掉 */
export function keep(key: string, d: Kept | undefined) {
  const { [key]: _, ...rest } = (game().flags[DRAFT] as Drafts | undefined) ?? {}
  game().flag(DRAFT, d && (d.text.some((t) => t.trim()) || d.files?.length) ? { ...rest, [key]: d } : rest)
}

// ---- 附件 ----

export function Attach({ list, set }: { list: File[]; set: (f: File[]) => void }) {
  const w = useWorld()
  const mine = files(w).filter((f) => !list.some((a) => a.name === f.name))
  return (
    <div className="learn-files">
      {list.map((f) => <p key={f.name}>{f.name}<button type="button" className="btn plain" onClick={() => set(list.filter((x) => x !== f))}>移除</button></p>)}
      <select aria-label="添加附件" value="" onChange={(e) => { const f = mine.find((x) => x.id === e.target.value); if (f) set([...list, { name: f.name, text: f.text }]) }}>
        <option value="">从下载内容里添加附件</option>
        {mine.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
        {!mine.length && <option disabled>下载内容里没有文件</option>}
      </select>
    </div>
  )
}

export function Download({ name, text, children = '下载' }: { name: string; text: string; children?: ReactNode }) {
  const w = useWorld()
  const [done, setDone] = useState(false)
  if (done) return <A href="下载内容">已在下载内容里</A>
  return <button type="button" className="btn plain" onClick={() => { saveFile(w, name, text, 'learn.nwst.edu.cn'); setDone(true) }}>{children}</button>
}

/** 就地确认一次再做 */
export function Sure({ label, ask, yes, go }: { label: string; ask: string; yes: string; go: () => void }) {
  const [open, set] = useState(false)
  if (!open) return <button type="button" className="btn plain" onClick={() => set(true)}>{label}</button>
  return (
    <span className="learn-sure">
      {ask}
      <button type="button" className="btn plain" onClick={() => { set(false); go() }}>{yes}</button>
      <button type="button" className="btn plain" onClick={() => set(false)}>算了</button>
    </span>
  )
}

/** 键盘上敲不出来的记号，插到光标所在的那个框里。按钮不抢焦点，所以当前元素就是刚才在写的框 */
export function Symbols({ list }: { list: string }) {
  const put = (c: string) => {
    const now = document.activeElement
    const el = now instanceof HTMLTextAreaElement && now.matches('.learn-answer') ? now : document.querySelector<HTMLTextAreaElement>('textarea.learn-answer')
    if (!el) return
    const [a, b] = [el.selectionStart, el.selectionEnd]
    // React 接管了 value，要用原生的写法再发一个 input
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, el.value.slice(0, a) + c + el.value.slice(b))
    el.dispatchEvent(new Event('input', { bubbles: true }))
    el.focus()
    el.setSelectionRange(a + c.length, a + c.length)
  }
  return <div className="learn-keys" role="toolbar" aria-label="符号">{list.split(' ').map((c) => <button key={c} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => put(c)}>{c}</button>)}</div>
}
