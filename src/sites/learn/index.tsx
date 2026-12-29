import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { BOOK, COURSE, PLAYER, SHENNIAN } from '@/kernel/facts'
import { dateText, hm } from '@/kernel/clock'
import { A, useFlag, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import { emit } from '@/story/events'
import { Modern } from '@/ui/modern'
import { ARCHIVE, D04_ID, D04_IPS, YEARS, type Archived } from './archive'
import { STAFF, STUDENTS } from './directory'
import { render } from './doc'
import { ics } from './ics'
import { LAB0_BODY, LAB0_TITLE, SHEET } from './lab0'
import { math } from './math'
import { phys } from './phys'
import { prog } from './prog'
import type { Course, Post } from './types'
import './learn.css'

const COURSES: Course[] = [math, phys, prog, ics]
const stampOf = (c: number) => `${dateText(c)} ${hm(c)}`
const useNow = () => stampOf(useGame((s) => s.clock))
const shortDate = (at: string) => `${+at.slice(5, 7)} 月 ${+at.slice(8, 10)} 日`

export default function Site() {
  const { path } = useSite()
  return (
    <Modern
      name="蓝鲸教学网"
      accent="#2a5f9e"
      nav={[
        { href: '/', label: '课程', match: (p) => p === '/' || p.startsWith('/course') },
        { href: '/archive', label: '历史归档', match: (p) => p.startsWith('/archive') },
        { href: '/directory', label: '通讯录', match: (p) => p.startsWith('/directory') },
      ]}
      tools={<span className="learn-me">{PLAYER.name} {PLAYER.id}</span>}
      bare={path === '/'}
    >
      <Route />
    </Modern>
  )
}

function Route() {
  const { path } = useSite()
  const ending = useFlag<string>('ending')
  const lab0 = useFlag<boolean>('lab0')
  const [, top, id, kind, n] = path.split('/')
  if (!top) return <Home />
  if (top === 'archive') {
    if (!id) return <ArchiveSearch />
    const a = ARCHIVE.find((x) => x.id === id)
    return a ? <ArchivePage a={a} /> : <Missing />
  }
  if (top === 'directory' && !kind && (!id || id === 'cs2026')) return <Directory />
  if (top !== 'course' || !id) return <Missing />
  if (id === COURSE.code) {
    if (ending === 'HALT') return <Missing />
    if (!kind) return <Ghost />
    return kind === 'lab0' && !n && lab0 ? <Lab0 /> : <Missing />
  }
  const c = COURSES.find((x) => x.id === id)
  if (!c) return <Missing />
  if (!kind) return <CoursePage c={c} />
  const w = c.weeks[Number(n) - 1]
  if (w && kind === 'week') return <Lecture c={c} n={Number(n)} />
  if (w && kind === 'hw') return <HomeworkPage c={c} n={Number(n)} />
  return <Missing />
}

function Missing() {
  useTitle('页面不存在')
  return <p>页面不存在，或者你没有选这门课。</p>
}

function Doc({ src }: { src: string }) {
  const html = useMemo(() => render(src), [src])
  return <div className="learn-doc" dangerouslySetInnerHTML={{ __html: html }} />
}

// ---- 课程 ----

function Home() {
  const now = useNow()
  const lab0 = useFlag<boolean>('lab0')
  const ending = useFlag<string>('ending')
  useTitle('课程')
  usePageShot({
    title: '蓝鲸教学网 课程',
    lines: [...COURSES.map((c) => `${c.name} ${c.id}`), ...(ending === 'HALT' ? [] : [COURSE.code])],
  })
  return (
    <ul className="learn-covers">
      {COURSES.map((c) => {
        const k = c.weeks.findIndex((w) => w.hw.due > now)
        const [bg, art] = COVER[c.id.slice(0, 7)] ?? COVER.PHYS100
        return (
          <li key={c.id}>
            <A href={`/course/${c.id}`} style={{ background: bg }}>
              <i aria-hidden>{art}</i>
              <b>{c.name}</b>
              <span>{c.teacher}</span>
              {k >= 0 && <em>作业 {k + 1}，{c.weeks[k].hw.dueText}</em>}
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
  )
}

/** 课程封面：底色与图案 */
const COVER: Record<string, [string, string]> = {
  MATH100: ['#214a7d', '∀ε > 0'],
  PHYS100: ['#8a3b26', 'F = ma'],
  CS1001A: ['#2c6150', 'for (;;)'],
  CS1002A: ['#4f3f7d', '0101'],
}

function CoursePage({ c }: { c: Course }) {
  const now = useNow()
  const notices = c.notices.filter((x) => x.at <= now)
  const talks = c.talks.filter((t) => t.posts[0].at <= now)
  useTitle(c.name)
  usePageShot({ title: c.name, lines: [`${c.id} ${c.teacher}`, ...notices.slice(0, 2).map((x) => x.text)] })
  return (
    <>
      <h1>{c.name}</h1>
      <p className="learn-meta"><span>{c.id}</span><span>{c.teacher}</span></p>
      <h2>通知</h2>
      <ul className="learn-notices">
        {notices.map((x) => <li key={x.at}><time>{shortDate(x.at)}</time>{x.text}</li>)}
      </ul>
      <h2>课件与作业</h2>
      <table className="learn-table">
        <thead><tr><th>周</th><th>课件</th><th>作业</th><th>截止</th><th>得分</th></tr></thead>
        <tbody>
          {c.weeks.map((w, i) => (
            <tr key={w.title}>
              <td>{i + 1}</td>
              <td><A href={`/course/${c.id}/week/${i + 1}`}>{w.title}</A></td>
              <td className="nowrap"><A href={`/course/${c.id}/hw/${i + 1}`}>作业 {i + 1}</A></td>
              <td className="nowrap">{w.hw.dueText}</td>
              <td className="nowrap">{w.hw.score}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h2>讨论</h2>
      <div className="rows">
        {talks.map((t) => (
          <article key={t.title}>
            <h3 style={{ marginTop: 0 }}>{t.title}</h3>
            {t.posts.filter((p) => p.at <= now).map((p) => <PostView key={p.at} p={p} />)}
          </article>
        ))}
      </div>
    </>
  )
}

const PostView = ({ p }: { p: Post }) => (
  <div className="learn-post">
    <b>{p.who}</b><time>{p.at}</time>
    <p>{p.text}</p>
  </div>
)

function Lecture({ c, n }: { c: Course; n: number }) {
  const w = c.weeks[n - 1]
  useTitle(w.title)
  usePageShot({ title: w.title, lines: [`${c.name} 第 ${n} 周`, w.body.trim().split('\n')[0].replace(/[$\\]/g, '')] })
  return (
    <article className="learn-narrow">
      <h1>{w.title}</h1>
      <p className="learn-meta"><A href={`/course/${c.id}`}>{c.name}</A><span>第 {n} 周</span></p>
      <Doc src={w.body} />
    </article>
  )
}

function HomeworkPage({ c, n }: { c: Course; n: number }) {
  const { hw } = c.weeks[n - 1]
  useTitle(`${c.name} 作业 ${n}`)
  usePageShot({ title: `${c.name} 作业 ${n}`, lines: [`${hw.dueText}截止`, hw.how] })
  return (
    <article className="learn-narrow">
      <h1>作业 {n}</h1>
      <p className="learn-meta"><A href={`/course/${c.id}`}>{c.name}</A><span>{hw.dueText}截止</span></p>
      <p className="learn-note">{hw.how}</p>
      <Doc src={hw.body} />
      {hw.score && (
        <>
          <h2>批改</h2>
          <p>{hw.score}</p>
          <p>{hw.remark}</p>
        </>
      )}
    </article>
  )
}

// ---- 那门没有名字的课 ----

interface Reply {
  who: string
  text: string
  /** 游戏时钟分钟数，或现成的时间文字 */
  at: number | string
}
const NICK: Record<string, string> = { me: PLAYER.name, shennian: SHENNIAN.name }

const FIRST: Post = {
  who: SHENNIAN.name,
  at: '2026-09-21 07:31',
  text: '查过了，不是教务处历史表迁移错行。错行会留下原来的课名，这门没有。\n人数写着 4/4。除了我，还有谁？',
}

function Ghost() {
  const lab0 = useFlag<boolean>('lab0')
  const passed = useFlag<string>('ending') === 'PASS'
  const posts = useFlag<Reply[]>('learn.posts') ?? []
  const [text, setText] = useState('')
  const title = passed ? COURSE.name : COURSE.code
  useTitle(title)
  usePageShot({ title: `${title} 讨论区`, lines: [`${FIRST.who} ${FIRST.at}`, ...FIRST.text.split('\n'), ...posts.map((p) => `${NICK[p.who] ?? p.who}：${p.text}`)] })

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    const g = game()
    const old = (g.flags['learn.posts'] as Reply[] | undefined) ?? []
    g.flag('learn.posts', [...old, { who: PLAYER.name, text: t, at: g.clock }])
    setText('')
    emit('learn:reply', t)
  }

  return (
    <>
      <h1>{title}</h1>
      {passed && <p className="learn-meta">{COURSE.code}</p>}
      {lab0 && <p className="learn-note"><A href={`/course/${COURSE.code}/lab0`}>{LAB0_TITLE}</A></p>}
      <h2>讨论</h2>
      <PostView p={FIRST} />
      {posts.map((p, i) => (
        <PostView key={i} p={{ who: NICK[p.who] ?? p.who, text: p.text, at: typeof p.at === 'number' ? stampOf(p.at) : p.at }} />
      ))}
      {passed ? (
        <p className="soft learn-reply">讨论区已关闭。</p>
      ) : (
        <form className="learn-reply" onSubmit={send}>
          <textarea aria-label="回复" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={!text.trim()}>回复</button>
        </form>
      )}
    </>
  )
}

function Lab0() {
  useTitle('实验 0')
  useSeen('lab0')
  usePageShot({ title: '实验 0 接入配置', lines: SHEET.map(([k, v]) => `${k} ${v}`), tag: 'lab0', student: PLAYER.id })
  useEffect(() => {
    document.cookie = `nwst_uid=${PLAYER.id}; path=/`
    document.cookie = 'd04_lab_slot=A; path=/'
    fetch(import.meta.env.BASE_URL + 'api/learn/lab0/sheet.json').catch(() => {})
  }, [])
  return (
    <article className="learn-narrow">
      <h1>{LAB0_TITLE}</h1>
      <p className="learn-meta"><A href={`/course/${COURSE.code}`}>{COURSE.code}</A></p>
      <Doc src={LAB0_BODY} />
      <h2>你的接入配置</h2>
      <table className="learn-sheet">
        <tbody>{SHEET.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody>
      </table>
      <p className="learn-note">会话种子在主机每次开机时重置，旧的随即作废。接入时在浏览器地址栏输入“主机:端口”。</p>
    </article>
  )
}

// ---- 历史归档 ----

function ArchiveSearch() {
  const { query, go } = useSite()
  const y = query.get('year') ?? ''
  const q = (query.get('code') ?? '').trim()
  const asked = query.has('year') || query.has('code')
  const [year, setYear] = useState(y)
  const [code, setCode] = useState(q)
  useEffect(() => {
    setYear(y)
    setCode(q)
  }, [y, q])
  const key = q.toUpperCase().replace(/\.\d*$/, '')
  const hits = asked ? ARCHIVE.filter((a) => (!y || a.year === Number(y)) && (!key || a.code.startsWith(key) || a.name.includes(q))) : []
  useTitle(asked ? `归档 ${[y, q].filter(Boolean).join(' ')}` : '历史归档')
  usePageShot(hits.length ? { title: '历史归档', lines: hits.slice(0, 6).map((a) => `${a.year} ${a.term} ${a.code} ${a.name}`) } : null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = new URLSearchParams()
    if (year) p.set('year', year)
    if (code.trim() || !year) p.set('code', code.trim())
    go('?' + p)
  }
  return (
    <>
      <h1>历史归档</h1>
      <form className="learn-form" onSubmit={submit}>
        <select aria-label="学年" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">全部年份</option>
          {YEARS.map((v) => <option key={v}>{v}</option>)}
        </select>
        <input type="text" aria-label="课号" placeholder="课号或课名" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">查询</button>
      </form>
      {asked && !hits.length && <p className="learn-note">没有查到。这里只有计算机学院的归档。</p>}
      {hits.length > 0 && (
        <table className="learn-table" style={{ marginTop: 24 }}>
          <thead><tr><th>学期</th><th>课号</th><th>课程</th><th>教师</th></tr></thead>
          <tbody>
            {hits.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{a.year} {a.term}</td>
                <td className="nowrap">{a.code}</td>
                <td><A href={`/archive/${a.id}`}>{a.name}</A></td>
                <td className="nowrap">{a.teacher}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

function ArchivePage({ a }: { a: Archived }) {
  const d04 = a.id === D04_ID
  useTitle(`${a.year} ${a.name}`)
  useSeen('ip2014', d04)
  const last = a.rows[a.rows.length - 1]
  usePageShot({
    title: `${a.year} ${a.term} ${a.name} 提交记录`,
    lines: [
      `${a.code} ${a.name}`,
      `教室 ${a.room}`,
      `来源 IP ${d04 ? D04_IPS.join('、') : last.ip}`,
      `最后一次提交 ${last.at}，来源 ${last.ip}，${last.result}`,
    ],
    ...(d04 ? { tag: 'ip2014' } : {}),
  })
  return (
    <>
      <h1>{a.name}</h1>
      <p className="learn-meta">
        <span>{a.year} 年{a.term}</span><span>{a.code}</span><span>{a.teacher}</span>{a.ta && <span>助教 {a.ta}</span>}<span>教室 {a.room}</span>
      </p>
      <h2>课程大纲</h2>
      {a.outline.map((l) => <p key={l} style={{ marginTop: 0 }}>{l}</p>)}
      {a.book && <p>参考书：{a.book}</p>}
      <h2>提交记录</h2>
      <table className="learn-table">
        <thead><tr><th>提交时间</th><th>作业</th><th>提交人</th><th>来源 IP</th><th>结果</th></tr></thead>
        <tbody>
          {a.rows.map((r, i) => (
            <tr key={i}>
              <td className="nowrap">{r.at}</td>
              <td>{r.task}</td>
              <td className="nowrap">{r.group}</td>
              <td className="mono nowrap">{r.ip}</td>
              <td>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

// ---- 通讯录 ----

function Directory() {
  const { path, query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const cs = path === '/directory/cs2026'
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  const k = q.toLowerCase()
  const staff = q ? STAFF.filter((s) => (s.name + ' ' + s.unit + ' ' + s.mail).toLowerCase().includes(k)) : cs ? [] : STAFF
  const students = q ? STUDENTS.filter((s) => s.name.includes(q) || s.id.toLowerCase().includes(k) || s.mail.toLowerCase().includes(k)) : cs ? STUDENTS : []
  const other = /^pb\d{2}(\d{2})/i.exec(q)
  useTitle(q ? `通讯录 ${q}` : '通讯录')
  usePageShot(
    q
      ? { title: `通讯录 ${q}`, lines: staff.length + students.length ? [...staff.map((s) => `${s.name} ${s.unit} ${s.mail}`), ...students.map((s) => `${s.name} ${s.id}`)].slice(0, 6) : [`没有找到“${q}”`] }
      : null,
  )
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    go(t ? '/directory?q=' + encodeURIComponent(t) : '/directory')
  }
  let tables: ReactNode = (
    <>
      {staff.length > 0 && (
        <table className="learn-table">
          <thead><tr><th>姓名</th><th>单位</th><th>邮箱</th></tr></thead>
          <tbody>{staff.map((s) => <tr key={s.mail}><td className="nowrap">{s.name}</td><td>{s.unit}</td><td>{s.mail}</td></tr>)}</tbody>
        </table>
      )}
      {students.length > 0 && (
        <table className="learn-table">
          <thead><tr><th>姓名</th><th>学号</th><th>邮箱</th></tr></thead>
          <tbody>{students.map((s) => <tr key={s.id}><td className="nowrap">{s.name}</td><td>{s.id}</td><td>{s.mail}</td></tr>)}</tbody>
        </table>
      )}
    </>
  )
  if (q && !staff.length && !students.length)
    tables = <p className="learn-note">没有找到“{q}”。{other && other[1] !== '11' ? '该学号不属于计算机学院。' : ''}通讯录仅支持检索教职工与本院系同学。</p>
  return (
    <>
      <h1>通讯录</h1>
      <form className="learn-form" onSubmit={submit}>
        <input type="search" aria-label="检索" placeholder="姓名、单位、学号或邮箱" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn">检索</button>
      </form>
      {!q && (
        <nav className="learn-tabs">
          <A href="/directory" aria-current={cs ? undefined : 'page'}>教职工</A>
          <A href="/directory/cs2026" aria-current={cs ? 'page' : undefined}>计算机学院 2026 级</A>
        </nav>
      )}
      {tables}
    </>
  )
}
