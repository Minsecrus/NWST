import type { FormEvent } from 'react'
import { PLAYER } from '@/kernel/facts'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { Codes } from './CodeTable'
import { Course, Find, matchLessons } from './Course'
import './jw.css'
import { Plan } from './Plan'
import { Ticket, Tickets } from './Tickets'
import { Timetable } from './Timetable'

const NAV = [
  { href: '/timetable', label: '我的课表', match: (p: string) => p === '/' || p === '/timetable' },
  { href: '/plan', label: '培养方案' },
  { href: '/codes', label: '新旧课程编号对照' },
  { href: '/ticket', label: '我的工单', match: (p: string) => p.startsWith('/ticket') },
]

function Line({ title, text }: { title: string; text: string }) {
  useTitle(title)
  usePageShot(null)
  return <p>{text}</p>
}

function Search() {
  const { path, query, go } = useSite()
  const q = path === '/course' ? query.get('q') ?? '' : ''
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const v = String(new FormData(e.currentTarget).get('q') ?? '').trim()
    const hit = matchLessons(v)
    go(hit.length === 1 ? `/course/${hit[0].code}` : `/course?q=${encodeURIComponent(v)}`)
  }
  return (
    <form className="jw-find" key={path + q} onSubmit={submit}>
      <label>
        课程号 <input type="text" name="q" defaultValue={q} spellCheck={false} />
      </label>
      <button>查询</button>
    </form>
  )
}

function route(path: string, query: URLSearchParams) {
  const [, a, b, more] = path.split('/')
  if (!a || path === '/timetable') return <Timetable />
  if (path === '/plan') return <Plan />
  if (path === '/codes') return <Codes />
  if (path === '/gpa_max') return <Line title="综合教务系统" text="同学，改前端 DOM 不能提高真绩点，回去写数分吧。" />
  if (path === '/ticket') return <Tickets />
  if (path === '/course') return <Find q={(query.get('q') ?? '').trim()} />
  if (a === 'ticket' && !more) return <Ticket id={b.toUpperCase()} />
  if (a === 'course' && !more) return <Course code={b.toUpperCase()} />
  return <Line title="页面不存在" text="您访问的页面不存在。" />
}

export default function Site() {
  const { path, query } = useSite()
  return (
    <div className="jw">
      <Legacy name="综合教务系统" user={PLAYER.name} nav={NAV}>
        <Search />
        {route(path, query)}
      </Legacy>
    </div>
  )
}
