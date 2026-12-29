import type { CSSProperties } from 'react'
import { COURSE, PLAYER } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { useWorld } from '@/world/ledger'
import { Archive } from './ArchiveView'
import { Calendar, Directory, Grades, Notices, Person, Settings } from './Desk'
import { Ghost, Lab0 } from './Ghost'
import { Oj } from './Oj'
import { Files, Group, People, Quizzes, SignIn } from './Parts'
import { dues, grades, notices, pending, space, spaces, unseen, type Space } from './spaces'
import { Talks } from './Talk'
import { DUES } from './term'
import { Crumb, Doc, Head, Missing, num, soon, useDrafts, when } from './ui'
import { Homework, LabPage } from './Work'
import './learn.css'

export default function Site() {
  const { path } = useSite()
  const fresh = unseen(useWorld()).length
  return (
    <div className="learn-site">
    <Modern
      name="蓝鲸教学网"
      accent="#2a5f9e"
      nav={[
        { href: '/', label: '课程', match: (p) => p === '/' || p.startsWith('/course') },
        { href: '/calendar', label: '日历', match: (p) => p.startsWith('/calendar') },
        { href: '/grades', label: '成绩', match: (p) => p.startsWith('/grades') },
        { href: '/notices', label: fresh ? `通知 ${fresh}` : '通知', match: (p) => p.startsWith('/notices') },
        { href: '/archive', label: '历史归档', match: (p) => p.startsWith('/archive') },
        { href: '/directory', label: '通讯录', match: (p) => p.startsWith('/directory') },
      ]}
      tools={<span className="learn-me">{PLAYER.name} {PLAYER.id}</span>}
      bare={path === '/'}
    >
      <Route />
    </Modern>
    </div>
  )
}

const plain = (x: string) => {
  try {
    return decodeURIComponent(x)
  } catch {
    return x
  }
}

function Route() {
  const { path } = useSite()
  const w = useWorld()
  const ending = useFlag<string>('ending')
  const lab0 = useFlag<boolean>('lab0')
  const [, top, id, kind, n, extra] = path.split('/').map(plain)
  if (!top) return <Home />
  if (top === 'archive' && !kind) return <Archive id={id} />
  if (top === 'directory') return id === 'p' && kind && !n ? <Person user={kind} /> : !kind && (!id || id === 'cs2026') ? <Directory /> : <Missing />
  if (top === 'calendar' && !id) return <Calendar />
  if (top === 'grades' && !id) return <Grades />
  if (top === 'notices') return !id ? <Notices /> : id === 'settings' && !kind ? <Settings /> : <Missing />
  if (top !== 'course' || !id) return <Missing />
  if (id === COURSE.code) {
    if (ending === 'HALT') return <Missing />
    if (!kind) return <Ghost />
    return kind === 'lab0' && !n && lab0 ? <Lab0 /> : <Missing />
  }
  const s = space(w, id)
  if (!s || extra) return <Missing />
  if (!kind) return <CoursePage s={s} />
  if (kind === 'week' && s.main?.weeks[Number(n) - 1]) return <Lecture s={s} n={Number(n)} />
  if (kind === 'hw' && n) return <Homework key={n} s={s} n={Number(n)} />
  if (kind === 'lab' && n) return <LabPage key={n} s={s} n={Number(n)} />
  if (kind === 'oj' && n) return <Oj s={s} id={n} />
  if (kind === 'talk') return <Talks s={s} id={n} />
  if (kind === 'quiz') return <Quizzes s={s} n={n} />
  if (kind === 'files') return <Files s={s} name={n} />
  if (n) return <Missing />
  if (kind === 'people') return <People s={s} />
  if (kind === 'sign') return <SignIn s={s} />
  if (kind === 'group' && s.main?.labs) return <Group s={s} />
  return <Missing />
}

// ---- 首页 ----

/** 课程封面：底色与图案 */
const COVER: Record<string, [string, string]> = {
  MATH100: ['#214a7d', '∀ε > 0'],
  PHYS100: ['#8a3b26', 'F = ma'],
  CS1001A: ['#2c6150', 'for (;;)'],
  CS1002A: ['#4f3f7d', '0101'],
  ENGL100: ['#7b4a6d', 'Aa'],
  PE1001: ['#5a6b2f', '24 式'],
}
const HUES = ['#7a5a2b', '#2f6673', '#6b3f4f', '#4b5a86', '#3f6b4a', '#85492f']
const cover = (s: Space): [string, string] => COVER[s.code.slice(0, 7)] ?? COVER[s.code.split('.')[0]] ?? [HUES[[...s.code].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length], s.name.replace(/[《》]/g, '')[0]]

function Home() {
  const w = useWorld()
  const lab0 = useFlag<boolean>('lab0')
  const ending = useFlag<string>('ending')
  const all = spaces(w)
  const list = dues(w)
  useTitle('课程')
  usePageShot({
    title: '蓝鲸教学网 课程',
    lines: [...all.map((c) => `${c.name} ${c.code}`), ...(ending === 'HALT' ? [] : [COURSE.code])],
  })
  return (
    <div className="learn-home">
      <ul className="learn-covers">
        {all.map((c) => {
          const next = list.find((d) => d.course === c.code && d.item.startsWith('hw') && d.due > w.clock)
          const [bg, art] = cover(c)
          return (
            <li key={c.code}>
              <A href={`/course/${c.code}`} style={{ background: bg } as CSSProperties}>
                <i aria-hidden>{art}</i>
                <b>{c.name}</b>
                <span>{c.teacher}</span>
                {next && <em>{next.title}，{c.main ? c.main.weeks[Number(next.item.slice(2)) - 1].hw.dueText : when(next.due)}</em>}
              </A>
            </li>
          )
        })}
        {ending !== 'HALT' && (
          <li>
            <A href={`/course/${COURSE.code}`} className="learn-ghost">
              <b>{ending === 'PASS' ? COURSE.name : COURSE.code}</b>
              {lab0 && !ending && <em>实验 0，9 月 24 日 19:30</em>}
            </A>
          </li>
        )}
      </ul>
      <Todo />
    </div>
  )
}

/** 待办：一周内截止、还没有交的 */
function Todo() {
  const w = useWorld()
  const drafts = useDrafts()
  const list = pending(w).filter((d) => d.due - w.clock <= 7 * 1440)
  if (!list.length) return null
  return (
    <aside className="learn-todo">
      <h2>待办</h2>
      <ul>
        {list.map((d) => (
          <li key={d.course + d.item}>
            <A href={d.href}>{d.title}</A>
            <span>{d.name}</span>
            <time>{soon(d.due, w.clock)}{drafts[`${d.course}/${d.item}`] ? '，有草稿' : ''}</time>
          </li>
        ))}
      </ul>
      <A href="/calendar">全部截止时间</A>
    </aside>
  )
}

// ---- 课程主页 ----

function CoursePage({ s }: { s: Space }) {
  const w = useWorld()
  const news = notices(s, w.clock)
  const book = grades(w, s)
  const mark = (item: string) => {
    const d = DUES.find((x) => x.course === s.code && x.item === item)
    const r = d ? book.find((x) => x.title === d.title) : book[0]
    return r ? (r.score !== undefined ? `${num(r.score)} / ${r.full}` : r.state) : ''
  }
  useTitle(s.name)
  usePageShot({ title: s.name, lines: [`${s.code} ${s.teacher}`, ...news.slice(0, 2).map((x) => x.text)] })
  const hw = s.extra?.hw
  return (
    <>
      <Head s={s} />
      <h2>通知</h2>
      <ul className="learn-notices">
        {news.map((x) => <li key={x.at + x.text}><time>{when(x.at).split(' ').slice(0, 4).join(' ')}</time>{x.text}</li>)}
      </ul>
      {s.main && (
        <>
          <h2>课件与作业</h2>
          <table className="learn-table">
            <thead><tr><th>周</th><th>课件</th><th>作业</th><th>截止</th><th>得分</th></tr></thead>
            <tbody>
              {s.main.weeks.map((k, i) => (
                <tr key={k.title}>
                  <td>{i + 1}</td>
                  <td><A href={`/course/${s.code}/week/${i + 1}`}>{k.title}</A></td>
                  <td className="nowrap"><A href={`/course/${s.code}/hw/${i + 1}`}>作业 {i + 1}</A></td>
                  <td className="nowrap">{k.hw.dueText}</td>
                  <td className="nowrap">{mark(`hw${i + 1}`)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {s.main?.labs && (
        <>
          <h2>实验</h2>
          <table className="learn-table">
            <thead><tr><th>实验</th><th>报告截止</th><th>得分</th></tr></thead>
            <tbody>
              {s.main.labs.map((l, i) => <tr key={l.title}><td><A href={`/course/${s.code}/lab/${i + 1}`}>{l.title}</A></td><td className="nowrap">{l.dueText}</td><td className="nowrap">{DUES.some((d) => d.course === s.code && d.item === `lab${i + 1}`) ? mark(`lab${i + 1}`) : ''}</td></tr>)}
            </tbody>
          </table>
        </>
      )}
      {hw && (
        <>
          <h2>作业</h2>
          <table className="learn-table">
            <thead><tr><th>作业</th><th>截止</th><th>得分</th></tr></thead>
            <tbody><tr><td><A href={`/course/${s.code}/hw/1`}>{hw.title}</A></td><td className="nowrap">{when(dues(w).find((d) => d.course === s.code)!.due)}</td><td className="nowrap">{mark('hw1')}</td></tr></tbody>
          </table>
        </>
      )}
    </>
  )
}

function Lecture({ s, n }: { s: Space; n: number }) {
  const k = s.main!.weeks[n - 1]
  useTitle(k.title)
  usePageShot({ title: k.title, lines: [`${s.name} 第 ${n} 周`, k.body.trim().split('\n')[0].replace(/[$\\]/g, '')] })
  return (
    <article className="learn-narrow">
      <Crumb s={s} title={k.title}><span>第 {n} 周</span><A href={`/course/${s.code}/hw/${n}`}>作业 {n}</A></Crumb>
      <Doc src={k.body} />
    </article>
  )
}
