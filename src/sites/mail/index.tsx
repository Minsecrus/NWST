import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { Modern } from '@/ui/modern'
import { files, saveFile } from '@/world/files'
import { act, useWorld, type World } from '@/world/ledger'
import { inbox, isRead, marks, outbox, type Mail, type Marks } from '@/world/mail'
import { ME } from '@/world/me'
import { brief, stamp } from '@/world/time'
import './mail.css'

const BOXES = [['/', '收件箱'], ['/star', '星标'], ['/sent', '已发送'], ['/drafts', '草稿'], ['/trash', '已删除']] as const
type Item = Mail & { sent?: boolean }
interface Draft {
  to: string
  subject: string
  body: string
  re?: string
}
const EMPTY: Draft = { to: '', subject: '', body: '' }
/** 写到一半的信。只留一封，和存档一起 */
const DRAFT = 'mail.draft'
const draftOf = (w: World) => w.flags[DRAFT] as Draft | undefined
const keep = (d: Draft | undefined) => game().set({ flags: { ...game().flags, [DRAFT]: d } })

function boxOf(w: World, box: string, m: Record<string, Marks>): Item[] {
  const all: Item[] = [...inbox(w), ...outbox(w)].sort((a, b) => b.at - a.at)
  if (box === '/trash') return all.filter((x) => m[x.id]?.trash)
  const live = all.filter((x) => !m[x.id]?.trash)
  if (box === '/star') return live.filter((x) => m[x.id]?.star)
  if (box === '/sent') return live.filter((x) => x.sent)
  return live.filter((x) => !x.sent)
}
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

export default function Site() {
  const { path, query, go } = useSite()
  const w = useWorld()
  const m = marks(w)
  const seg = path.split('/')[1] ?? ''
  const reading = seg === 'm' ? [...inbox(w), ...outbox(w)].find((x) => x.id === decodeURIComponent(path.slice(3))) : undefined
  const box = BOXES.some(([p]) => p === '/' + seg) ? '/' + seg : '/'
  const q = (query.get('q') ?? '').trim()
  const fresh = boxOf(w, '/', m).filter((x) => !isRead(x, m)).length
  const [find, setFind] = useState(q)
  useEffect(() => setFind(q), [q])
  return (
    <Modern
      name="南梧邮箱"
      accent="#1c6b72"
      bare
      tools={
        <form className="mail-find" onSubmit={(e) => (e.preventDefault(), go(find.trim() ? '/?q=' + encodeURIComponent(find.trim()) : '/'))}>
          <input type="search" aria-label="搜索邮件" placeholder="搜索" value={find} onChange={(e) => setFind(e.target.value)} />
        </form>
      }
    >
      <div className="mail">
        <aside>
          <A className="btn" href="/write">写信</A>
          <ul>
            {BOXES.map(([p, label]) => {
              const n = p === '/' ? fresh : p === '/drafts' && draftOf(w) ? 1 : 0
              return <li key={p}><A href={p} aria-current={!reading && seg !== 'write' && !q && box === p ? 'page' : undefined}>{label}{n > 0 && <b>{n}</b>}</A></li>
            })}
          </ul>
        </aside>
        <div className="mail-main">
          {seg === 'write' ? <Write key={query.toString()} w={w} /> : seg === 'm' ? reading ? <Read x={reading} w={w} marks={m} /> : <p className="mail-none">这封邮件不存在。</p> : box === '/drafts' ? <Drafts w={w} /> : <List w={w} box={box} q={q} marks={m} />}
        </div>
      </div>
    </Modern>
  )
}

function List({ w, box, q, marks: m }: { w: World; box: string; q: string; marks: Record<string, Marks> }) {
  const [picked, pick] = useState<string[]>([])
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const all = q ? [...boxOf(w, '/', m), ...boxOf(w, '/sent', m)].filter((x) => words.every((k) => `${x.subject} ${x.body} ${x.from.name} ${x.from.mail} ${x.to}`.toLowerCase().includes(k))) : boxOf(w, box, m)
  const label = q ? `搜索 ${q}` : BOXES.find(([p]) => p === box)![1]
  useTitle(label)
  usePageShot({ title: `${label} ${ME.mail}`, lines: all.slice(0, 8).map((x) => `${brief(x.at, w.clock)}  ${x.sent ? '给 ' + x.to : x.from.name}  ${x.subject}`) })
  const mark = (data: Marks) => {
    picked.forEach((id) => act('mail.mark', { mail: id, ...data }))
    pick([])
  }
  if (!all.length) return <p className="mail-none">{q ? `没有找到和“${q}”有关的邮件。` : box === '/' ? '收件箱是空的。' : '这里没有邮件。'}</p>
  return (
    <>
      <div className="mail-bar">
        <input type="checkbox" aria-label="全选" checked={picked.length === all.length} onChange={(e) => pick(e.target.checked ? all.map((x) => x.id) : [])} />
        {picked.length > 0 && (
          <>
            <button onClick={() => mark({ read: true })}>标为已读</button>
            <button onClick={() => mark({ read: false })}>标为未读</button>
            <button onClick={() => mark({ trash: box !== '/trash' })}>{box === '/trash' ? '还原' : '删除'}</button>
          </>
        )}
      </div>
      <ul className="mail-list">
        {all.map((x) => (
          <li key={x.id} className={x.sent || isRead(x, m) ? undefined : 'new'}>
            <input type="checkbox" aria-label={`选中 ${x.subject}`} checked={picked.includes(x.id)} onChange={(e) => pick(e.target.checked ? [...picked, x.id] : picked.filter((i) => i !== x.id))} />
            <Star id={x.id} on={!!m[x.id]?.star} />
            <A href={'/m/' + encodeURIComponent(x.id)}>
              <span>{x.sent ? '给 ' + x.to : x.from.name}</span>
              <b>{x.subject || '（无主题）'}</b>
              <i>{plain(x.body).replace(/\s+/g, ' ').slice(0, 90)}</i>
              <time>{brief(x.at, w.clock)}</time>
            </A>
          </li>
        ))}
      </ul>
    </>
  )
}

const Star = ({ id, on }: { id: string; on: boolean }) => (
  <button className="mail-star" aria-pressed={on} aria-label={on ? '取消星标' : '加星标'} onClick={() => act('mail.mark', { mail: id, star: !on })}>
    <svg width="17" height="17" viewBox="0 0 24 24" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden><path d="m12 3.6 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" /></svg>
  </button>
)

/** 正文：空行分段，[文字](地址) 是链接 */
function Body({ text }: { text: string }) {
  return text.split(/\n{2,}/).map((p, i) => (
    <p key={i}>
      {p.split(/(\[[^\]]+\]\([^)]+\))/).map((s, j): ReactNode => {
        const k = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(s)
        return k ? <A key={j} href={k[2]}>{k[1]}</A> : s
      })}
    </p>
  ))
}

function Read({ x, w, marks: m }: { x: Item; w: World; marks: Record<string, Marks> }) {
  const { go } = useSite()
  useTitle(x.subject || '（无主题）')
  usePageShot({ title: x.subject || '（无主题）', lines: [`${x.from.name} <${x.from.mail}>`, `${stamp(x.at)}`, ...plain(x.body).split('\n').filter(Boolean).slice(0, 8)] })
  useEffect(() => {
    if (!x.sent && !isRead(x, m)) act('mail.mark', { mail: x.id, read: true })
  }, [x.id])
  // 往来的几封串在一起
  const all: Item[] = [...inbox(w), ...outbox(w)]
  const chain: Item[] = []
  for (let c = x.re ? all.find((y) => y.id === x.re) : undefined; c; c = c.re ? all.find((y) => y.id === c!.re) : undefined) chain.push(c)
  return (
    <article className="mail-read">
      <div className="mail-bar">
        <button onClick={() => go('/write?re=' + encodeURIComponent(x.id))}>回复</button>
        <button onClick={() => go('/write?fwd=' + encodeURIComponent(x.id))}>转发</button>
        <button onClick={() => (act('mail.mark', { mail: x.id, trash: !m[x.id]?.trash }), go(x.sent ? '/sent' : '/'))}>{m[x.id]?.trash ? '还原' : '删除'}</button>
        {!x.sent && <button onClick={() => (act('mail.mark', { mail: x.id, read: false }), go('/'))}>标为未读</button>}
        <Star id={x.id} on={!!m[x.id]?.star} />
      </div>
      <h1>{x.subject || '（无主题）'}</h1>
      <header>
        <b>{x.from.name}</b> <span>{x.from.mail}</span>
        <time>{stamp(x.at)}</time>
        <div>给 {x.to === ME.mail ? '我' : x.to}</div>
      </header>
      <Body text={x.body} />
      {x.files?.map((f) => (
        <button key={f.name} className="mail-file" onClick={() => saveFile(w, f.name, f.text, 'mail.nwst.edu.cn')}>{f.name}</button>
      ))}
      {chain.map((c) => (
        <blockquote key={c.id}>
          <cite>{stamp(c.at)}，{c.from.name} 写道：</cite>
          <Body text={c.body} />
        </blockquote>
      ))}
    </article>
  )
}

function Drafts({ w }: { w: World }) {
  const d = draftOf(w)
  useTitle('草稿')
  usePageShot(null)
  if (!d) return <p className="mail-none">没有草稿。</p>
  return (
    <ul className="mail-list">
      <li>
        <A href="/write">
          <span>{d.to || '（未填收件人）'}</span>
          <b>{d.subject || '（无主题）'}</b>
          <i>{d.body.replace(/\s+/g, ' ').slice(0, 90)}</i>
        </A>
        <button className="mail-drop" onClick={() => keep(undefined)}>删除</button>
      </li>
    </ul>
  )
}

const RE = /^(回复|转发|re|fwd?)[：:]\s*/i

function Write({ w }: { w: World }) {
  const { query, go } = useSite()
  const all: Item[] = [...inbox(w), ...outbox(w)]
  const src = all.find((x) => x.id === (query.get('re') ?? query.get('fwd')))
  const [d, set] = useState<Draft>(() => {
    if (src && query.has('re')) return { to: src.sent ? src.to : src.from.mail, subject: '回复：' + src.subject.replace(RE, ''), body: '', re: src.id }
    if (src) return { to: '', subject: '转发：' + src.subject.replace(RE, ''), body: `\n\n---------- 转发的邮件 ----------\n发件人：${src.from.name} <${src.from.mail}>\n时间：${stamp(src.at)}\n主题：${src.subject}\n\n${plain(src.body)}` }
    if (query.get('to')) return { ...EMPTY, to: query.get('to')!, subject: query.get('subject') ?? '' }
    return draftOf(w) ?? EMPTY
  })
  const [atts, setAtts] = useState<{ name: string; text: string }[]>([])
  const [err, setErr] = useState('')
  useTitle('写信')
  usePageShot(null)
  const edit = (p: Partial<Draft>) => {
    const next = { ...d, ...p }
    set(next)
    setErr('')
    keep(next.to || next.subject || next.body ? next : undefined)
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const to = d.to.split(/[,;，；\s]+/).filter(Boolean)
    const bad = to.find((x) => !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(x))
    if (!to.length) return setErr('请填写收件人。')
    if (bad) return setErr(`${bad} 不是一个邮箱地址。`)
    act('mail.send', { to: to.join(', '), subject: d.subject.trim(), body: d.body.trim(), ...(d.re ? { re: d.re } : {}), ...(atts.length ? { files: atts } : {}) })
    keep(undefined)
    go('/sent')
  }
  const mine = files(w).filter((f) => !atts.some((a) => a.name === f.name))
  return (
    <form className="mail-write" onSubmit={send}>
      <label>收件人<input type="text" value={d.to} spellCheck={false} onChange={(e) => edit({ to: e.target.value })} autoFocus={!d.to} /></label>
      <label>主题<input type="text" value={d.subject} onChange={(e) => edit({ subject: e.target.value })} /></label>
      <textarea aria-label="正文" value={d.body} onChange={(e) => edit({ body: e.target.value })} autoFocus={!!d.to} />
      {atts.map((a) => <p key={a.name} className="mail-att">{a.name}<button type="button" onClick={() => setAtts(atts.filter((x) => x !== a))}>移除</button></p>)}
      <div>
        <button className="btn">发送</button>
        {mine.length > 0 && (
          <select aria-label="添加附件" value="" onChange={(e) => { const f = mine.find((x) => x.id === e.target.value); if (f) setAtts([...atts, { name: f.name, text: f.text }]) }}>
            <option value="">从下载内容里添加附件</option>
            {mine.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        )}
        {err && <p role="alert">{err}</p>}
      </div>
    </form>
  )
}
