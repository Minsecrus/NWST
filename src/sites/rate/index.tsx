import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { useWorld, type World } from '@/world/ledger'
import { COURSES, courseOf, reviews, unread } from './model'
import { Compare, Dept, Depts, Ranks, Results, TeacherPage } from './pages/browse'
import { CoursePage } from './pages/course'
import { MePage } from './pages/me'
import { dayText } from './pages/parts'
import './rate.css'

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
const decode = (s: string) => { try { return decodeURIComponent(s) } catch { return s } }

export default function Site() {
  const { path, query } = useSite()
  const w = useWorld()
  const q = (query.get('q') ?? '').trim()
  const home = path === '/' && !q
  const [, head, ...tail] = path.split('/')
  const arg = decode(tail.join('/'))
  const n = unread(w)
  const c = head === 'course' ? courseOf(arg.toUpperCase().split('.')[0]) ?? courseOf(arg) : undefined
  return (
    <div className="rate">
      <Modern
        name="评课驿站"
        accent="#97431f"
        nav={[
          { href: '/dept', label: '院系', match: (p) => p.startsWith('/dept') },
          { href: '/rank', label: '榜单' },
          { href: '/me', label: n ? `我的 ${n}` : '我的' },
        ]}
        tools={home ? undefined : <Search />}
        hero={home && <Search />}
        bare={home}
      >
        {home ? <Home w={w} />
          : path === '/' ? <Results key={q} q={q} w={w} page={(x) => <CoursePage key={x.code} c={x} w={w} />} />
          : c ? <CoursePage key={c.code} c={c} w={w} />
          : head === 'teacher' ? <TeacherPage key={arg} name={arg} w={w} />
          : path === '/dept' ? <Depts />
          : head === 'dept' ? <Dept name={arg} w={w} />
          : path === '/rank' ? <Ranks w={w} />
          : path === '/compare' ? <Compare w={w} />
          : path === '/me' ? <MePage w={w} />
          : <Missing />}
      </Modern>
    </div>
  )
}

function Missing() {
  useTitle('没有这个页面')
  usePageShot(null)
  return <p>没有这个页面。</p>
}

function Home({ w }: { w: World }) {
  useTitle('评课驿站')
  // 同一门课只放最新的一条
  const list = useMemo(
    () => COURSES.flatMap((c) => reviews(w, c).slice(0, 1).map((r) => ({ c, r }))).sort((a, b) => b.r.at - a.r.at).slice(0, 18),
    [w.acts, w.clock],
  )
  usePageShot({ title: '评课驿站', lines: list.slice(0, 3).map(({ c, r }) => `${c.name}：${r.text}`) })
  return (
    <ul className="rate-wall">
      {list.map(({ c, r }) => (
        <li key={r.id}>
          <A href={`/course/${c.code}`}>{c.name}</A>
          <p>{r.text}</p>
          <p className="rate-by"><span>{r.who}</span><span>{dayText(r.at)}</span>{r.teacher && c.teachers.length > 1 && <span>{r.teacher}</span>}</p>
        </li>
      ))}
    </ul>
  )
}
