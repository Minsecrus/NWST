import { useEffect, useState, type FormEvent } from 'react'
import { COURSE } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { COURSES, type Course, type Review } from './data'
import './rate.css'

const bare = (q: string) => q.trim().toUpperCase().replace(/\.[0-9H]*$/, '')
const exact = (q: string) => COURSES.find((c) => c.code === bare(q) || c.old === bare(q))

function find(q: string) {
  const one = exact(q)
  if (one) return [one]
  const k = q.trim().toLowerCase()
  return COURSES.filter((c) => c.name.toLowerCase().includes(k) || c.teachers.some((t) => t.toLowerCase().includes(k)) || c.code.toLowerCase().startsWith(k) || c.old?.startsWith(k))
}

function Search() {
  const { query, go } = useSite()
  const q = query.get('q') ?? ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) go('/?q=' + encodeURIComponent(text.trim()))
  }
  return (
    <form className="rate-search" onSubmit={submit}>
      <input type="search" aria-label="搜索" placeholder="课号、课名或教师" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn">搜索</button>
    </form>
  )
}

export default function Site() {
  const { path, query } = useSite()
  const q = (query.get('q') ?? '').trim()
  const home = path === '/' && !q
  const id = /^\/course\/([^/]+)$/.exec(path)?.[1]
  const c = id && COURSES.find((x) => x.code === id)
  return (
    <Modern name="评课驿站" accent="#97431f" tools={home ? undefined : <Search />}>
      {home ? <Home /> : path === '/' ? <Results q={q} /> : c ? <CoursePage key={c.code} c={c} /> : <Missing />}
    </Modern>
  )
}

function Missing() {
  useTitle('没有这个页面')
  return <p>没有这个页面。</p>
}

const RECENT = COURSES.flatMap((c) => c.reviews.map((r) => ({ c, r })))
  .sort((a, b) => (a.r.at < b.r.at ? 1 : -1))
  .slice(0, 12)

function Home() {
  useTitle('评课驿站')
  usePageShot({ title: '评课驿站', lines: RECENT.slice(0, 3).map(({ c, r }) => `${c.name}：${r.text}`) })
  return (
    <div className="rate-home">
      <Search />
      <h2>最近的点评</h2>
      <ul className="rows rate-list">
        {RECENT.map(({ c, r }) => (
          <li key={c.code + r.who}>
            <A href={`/course/${c.code}`}>{c.name}</A>
            <p>{r.text}</p>
            <By r={r} />
          </li>
        ))}
      </ul>
    </div>
  )
}

const By = ({ r }: { r: Review }) => (
  <p className="rate-by"><span>{r.who}</span><span>{r.at}</span>{r.teacher && <span>{r.teacher}</span>}</p>
)

function Results({ q }: { q: string }) {
  const hits = find(q)
  if (hits.length === 1) return <CoursePage key={hits[0].code} c={hits[0]} />
  return <List q={q} hits={hits} />
}

function List({ q, hits }: { q: string; hits: Course[] }) {
  useTitle(`搜索 ${q}`)
  const none = `没有找到 ${q}。2018 年教务改版前的课程请用 6 位旧课号检索。`
  usePageShot({ title: `搜索 ${q}`, lines: hits.length ? hits.slice(0, 6).map((c) => `${c.code} ${c.name} ${c.teachers.join('、')}`) : [none] })
  if (!hits.length) return <p>{none}</p>
  return (
    <ul className="rows rate-list">
      {hits.map((c) => (
        <li key={c.code}>
          <A className="rate-name" href={`/course/${c.code}`}>{c.name}</A>
          <p className="rate-by"><span>{c.code}</span><span>{c.teachers.join('、')}</span></p>
          {c.say && <p>{c.say}</p>}
        </li>
      ))}
    </ul>
  )
}

function CoursePage({ c }: { c: Course }) {
  const [open, setOpen] = useState(false)
  const lab = c.code === COURSE.oldCode
  const old = c.reviews.filter((r) => r.at < '2018')
  const recent = c.reviews.slice(old.length)
  useTitle(c.name)
  useSeen('course2014', lab)
  const by = `教师 ${c.teachers.join('、')}`
  const dept = `开课单位 ${c.dept}`
  usePageShot({
    title: `${c.name} 点评`,
    lines: [`${c.code} ${c.name}`, by + (c.term ? `，${c.term}` : ''), dept, ...(lab ? (open ? [old[old.length - 1].text] : []) : c.say ? [c.say] : [])],
    ...(lab ? { tag: 'course2014' } : {}),
  })
  return (
    <>
      <h1>{c.name}</h1>
      <p className="rate-by rate-facts">
        <span>{c.code}{c.old && `（旧 ${c.old}）`}</span><span>{by}</span><span>{dept}</span>{c.term && <span>{c.term}</span>}
      </p>
      {c.book && <p className="rate-facts" style={{ marginTop: 2 }}>参考书 {c.book}</p>}
      {c.say && <p className="rate-say">{c.say}</p>}
      <ul className="rows rate-list" style={{ marginTop: 14 }}>
        {old.length > 0 && !open && (
          <li><button className="btn plain" onClick={() => setOpen(true)}>展开 2018 年以前的 {old.length} 条点评</button></li>
        )}
        {(open ? c.reviews : recent).map((r) => (
          <li key={r.who + r.at}>
            <p style={{ marginTop: 0 }}>{r.text}</p>
            <By r={r} />
          </li>
        ))}
      </ul>
    </>
  )
}
