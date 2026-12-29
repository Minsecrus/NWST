import type { FormEvent } from 'react'
import { PLAYER } from '@/kernel/facts'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { Legacy } from '@/ui/legacy'
import type { NavItem } from '@/ui/modern'
import { Codes } from './CodeTable'
import { Course, Find, search } from './Course'
import { Apply, APPLY, ApplyList, NewTicket, PeSwap } from './Forms'
import { Exams, Grades, Sheet } from './Grades'
import './jw.css'
import { Me } from './Me'
import { Plan, PlanItem, Progress } from './Plan'
import { FreeRooms, RoomPage } from './RoomPages'
import { Calendar, RuleList, RulePage } from './RulePages'
import { MySelect, Select } from './Select'
import { TeacherPage, Teachers } from './TeacherPages'
import { Ticket, Tickets } from './Tickets'
import { TermList, Timetable } from './Timetable'

const under = (...heads: string[]) => (p: string) => heads.some((h) => p === h || p.startsWith(h + '/'))
/** 导航分两级：上面是大类，进了大类再列出里面的几页 */
const GROUPS: (Required<NavItem> & { sub?: NavItem[] })[] = [
  {
    href: '/timetable', label: '我的课表', match: (p) => p === '/' || under('/timetable', '/exams', '/calendar')(p),
    sub: [{ href: '/timetable', label: '按周', match: (p) => p === '/' || p === '/timetable' }, { href: '/timetable/list', label: '按学期' }, { href: '/exams', label: '考试安排' }, { href: '/calendar', label: '校历' }],
  },
  { href: '/select', label: '选课', match: under('/select'), sub: [{ href: '/select', label: '补退选' }, { href: '/select/mine', label: '我的选课' }] },
  {
    href: '/course', label: '开课查询', match: under('/course', '/teachers', '/rooms', '/codes'),
    sub: [{ href: '/course', label: '课堂', match: under('/course') }, { href: '/teachers', label: '教师', match: under('/teachers') }, { href: '/rooms', label: '教室', match: under('/rooms') }, { href: '/codes', label: '新旧课程编号对照' }],
  },
  { href: '/grades', label: '我的成绩', match: under('/grades') },
  { href: '/plan', label: '培养方案', match: under('/plan'), sub: [{ href: '/plan', label: '课程', match: (p) => p !== '/plan/progress' }, { href: '/plan/progress', label: '完成进度' }] },
  { href: '/me', label: '学籍信息', match: under('/me') },
  {
    href: '/ticket', label: '我的工单', match: under('/ticket', '/apply'),
    sub: [{ href: '/ticket', label: '我的工单', match: (p) => p.startsWith('/ticket') && p !== '/ticket/new' }, { href: '/ticket/new', label: '新建工单' }, { href: '/apply', label: '办事申请', match: under('/apply') }],
  },
  { href: '/rules', label: '规章制度', match: under('/rules') },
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
    const { clock, flags } = game()
    const hit = v ? search({ q: v }, clock, flags.ending as string | undefined) : []
    go(hit.length === 1 ? `/course/${hit[0].code}` : v ? `/course?q=${encodeURIComponent(v)}` : '/course')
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

function route(path: string) {
  const [, a, b, more] = path.split('/')
  switch (path) {
    case '/':
    case '/timetable': return <Timetable />
    case '/timetable/list': return <TermList />
    case '/exams': return <Exams />
    case '/calendar': return <Calendar />
    case '/select': return <Select />
    case '/select/mine': return <MySelect />
    case '/course': return <Find />
    case '/teachers': return <Teachers />
    case '/rooms': return <FreeRooms />
    case '/codes': return <Codes />
    case '/grades': return <Grades />
    case '/grades/sheet': return <Sheet />
    case '/plan': return <Plan />
    case '/plan/progress': return <Progress />
    case '/me': return <Me />
    case '/ticket': return <Tickets />
    case '/ticket/new': return <NewTicket />
    case '/apply': return <ApplyList />
    case '/apply/pe': return <PeSwap />
    case '/rules': return <RuleList />
    case '/rules/calendar': return <Calendar />
    case '/gpa_max': return <Line title="综合教务系统" text="同学，改前端 DOM 不能提高真绩点，回去写数分吧。" />
  }
  if (b && !more) {
    const id = decodeURIComponent(b)
    if (a === 'ticket') return <Ticket id={id.toUpperCase()} />
    if (a === 'course') return <Course code={id.toUpperCase()} />
    if (a === 'teachers') return <TeacherPage name={id} />
    if (a === 'rooms') return <RoomPage key={id} room={id.toUpperCase()} />
    if (a === 'plan') return <PlanItem code={id.toUpperCase()} />
    if (a === 'rules') return <RulePage id={id} />
    if (a === 'apply' && APPLY.some((f) => f.slug === b)) return <Apply key={b} slug={b} />
  }
  return <Line title="页面不存在" text="您访问的页面不存在。" />
}

export default function Site() {
  const { path } = useSite()
  const sub = GROUPS.find((g) => g.match(path))?.sub
  return (
    <div className="jw">
      <Legacy name="综合教务系统" user={PLAYER.name} nav={GROUPS} tools={<Search />}>
        {sub && (
          <nav className="jw-sub">
            {sub.map((n) => (
              <A key={n.href} href={n.href} aria-current={(n.match ? n.match(path) : path === n.href) ? 'page' : undefined}>{n.label}</A>
            ))}
          </nav>
        )}
        {route(path)}
      </Legacy>
    </div>
  )
}
