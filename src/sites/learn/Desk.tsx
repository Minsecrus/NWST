import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { BLOCKS } from '@/sites/jw/courses'
import { feast, held, swapOf } from '@/sites/jw/calendar'
import { INTRO } from '@/sites/jw/intro'
import { CATALOG } from '@/world/catalog'
import { taken } from '@/world/courses'
import { act, useWorld } from '@/world/ledger'
import { brief, clockOf, dateText, dayName, monthDay, weekday, weekOf } from '@/world/time'
import { STAFF, STUDENTS, type Staff } from './directory'
import { dues, feed, grades, spaces, unseen } from './spaces'
import type { Due } from './term'
import { clock, num, when } from './ui'
import { handed, pref, PREFS, type Pref } from './world'

// ---- 日历 ----

const pad = (n: number) => String(n).padStart(2, '0')
/** 格子窄，写大家平时叫的名字 */
const SHORT: Record<string, string> = { 'MATH1001.03': '数分', 'PHYS1001A.01': '力学', 'CS1001A.02': '程设', 'CS1002A.01': '概论', 'MARX1001.07': '思政', 'ENGL1001.18': '英语', 'PE1001.26': '体育' }
const dayStart = (text: string) => clockOf(text)

export function Calendar() {
  const w = useWorld()
  const { query } = useSite()
  const today = dateText(w.clock)
  const day = /^\d{4}-\d\d-\d\d$/.test(query.get('d') ?? '') ? query.get('d')! : today
  const m = /^\d{4}-\d\d$/.test(query.get('m') ?? '') ? query.get('m')! : day.slice(0, 7)
  const [y, mo] = m.split('-').map(Number)
  const first = dayStart(`${m}-01`)
  const from = first - (weekday(first) - 1) * 1440
  const last = dayStart(mo === 12 ? `${y + 1}-01-01` : `${y}-${pad(mo + 1)}-01`)
  const weeks = Math.ceil((last - from) / 10080)
  const all = dues(w)
  const on = (d: number) => all.filter((x) => Math.floor(x.due / 1440) === Math.floor(d / 1440))
  const to = (k: number) => `?m=${mo + k < 1 ? `${y - 1}-12` : mo + k > 12 ? `${y + 1}-01` : `${y}-${pad(mo + k)}`}`
  useTitle('日历')
  usePageShot({ title: `日历 ${y} 年 ${mo} 月`, lines: all.filter((d) => d.due >= first && d.due < last).map((d) => `${when(d.due)}  ${d.name} ${d.title}`) })
  const inTerm = m >= '2026-09' && m <= '2027-01'
  return (
    <>
      <h1>{y} 年 {mo} 月</h1>
      <nav className="learn-tabs">
        {m > '2026-09' && <A href={to(-1)}>上个月</A>}
        {m < '2027-01' && <A href={to(1)}>下个月</A>}
        {(m !== today.slice(0, 7) || day !== today) && <A href="/calendar">今天</A>}
      </nav>
      <div className="learn-month" role="table">
        <div role="row">{['一', '二', '三', '四', '五', '六', '日'].map((x) => <b key={x} role="columnheader">{x}</b>)}</div>
        {Array.from({ length: weeks }, (_, k) => (
          <div role="row" key={k}>
            {Array.from({ length: 7 }, (_, i) => {
              const d = from + (k * 7 + i) * 1440
              const date = dateText(d)
              const off = feast(date)
              const swap = swapOf(date)
              return (
                <A key={i} role="cell" href={`?m=${m}&d=${date}`} className={[date.slice(0, 7) !== m && 'out', date === today && 'now'].filter(Boolean).join(' ') || undefined} aria-current={date === day ? 'date' : undefined}>
                  <span>{Number(date.slice(8))}{off ? <i>{off.replace(/节$/, '')}</i> : swap && <i>补周{'一二三四五六日'[weekday(clockOf(swap)) - 1]}</i>}</span>
                  {on(d).map((x) => <em key={x.course + x.item} className={handed(w, x) ? 'done' : undefined}>{SHORT[x.course] ?? x.name} {x.title}</em>)}
                </A>
              )
            })}
          </div>
        ))}
      </div>
      {inTerm && day.slice(0, 7) === m && <Day date={day} list={on(dayStart(day))} />}
    </>
  )
}
function Day({ date, list }: { date: string; list: Due[] }) {
  const w = useWorld()
  const d = clockOf(date)
  const week = weekOf(d)
  const classes = week >= 1 && week <= 16 ? held(taken(w), week, weekday(d)).sort((a, b) => a.s.from - b.s.from) : []
  const off = feast(date)
  return (
    <section>
      <h2>{monthDay(d)}，{['周一', '周二', '周三', '周四', '周五', '周六', '周日'][weekday(d) - 1]}，第 {week} 周</h2>
      {off && <p>{off}放假。</p>}
      {classes.length + list.length > 0 ? (
        <table className="learn-table">
          <tbody>
            {classes.map(({ c, s }) => (
              <tr key={c.code + s.from}><td className="nowrap">{BLOCKS.find((b) => b.from === s.from)!.time.join('–')}</td><td><A href={`/course/${c.code}`}>{c.name}</A>{s.note ? ` ${s.note}` : ''}</td><td className="nowrap">{s.room}</td></tr>
            ))}
            {list.map((x) => (
              <tr key={x.course + x.item}><td className="nowrap">{clock(x.due)} 截止</td><td><A href={x.href}>{x.name} {x.title}</A></td><td className="nowrap">{handed(w, x) ? '已交' : x.due <= w.clock ? '缺交' : ''}</td></tr>
            ))}
          </tbody>
        </table>
      ) : !off && <p className="soft">没有课，也没有截止的作业。</p>}
    </section>
  )
}
// ---- 成绩册 ----

export function Grades() {
  const w = useWorld()
  const all = spaces(w).map((s) => ({ s, rows: grades(w, s) })).filter((x) => x.rows.length)
  useTitle('成绩')
  usePageShot({ title: '成绩册', lines: all.flatMap(({ s, rows }) => rows.filter((r) => r.score !== undefined).map((r) => `${s.name} ${r.title} ${num(r.score!)} / ${r.full}`)).slice(0, 12) })
  return (
    <>
      <h1>成绩</h1>
      {all.map(({ s, rows }) => {
        const got = rows.filter((r) => r.score !== undefined)
        const info = INTRO[s.code.split('.')[0]]
        return (
          <section key={s.code}>
            <h2><A href={`/course/${s.code}`}>{s.name}</A></h2>
            {info && <p className="soft">{info.assess}</p>}
            <table className="learn-table learn-grades">
              <thead><tr><th>项目</th><th>截止</th><th>得分</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.href}>
                    <td><A href={r.href}>{r.title}</A></td>
                    <td className="nowrap">{when(r.due)}</td>
                    <td className="nowrap">{r.score !== undefined ? `${num(r.score)} / ${r.full}` : r.state}</td>
                  </tr>
                ))}
                {got.length > 1 && <tr><td>平时平均</td><td></td><td className="nowrap">{num((got.reduce((n, r) => n + r.score! / r.full, 0) / got.length) * 100)}</td></tr>}
              </tbody>
            </table>
          </section>
        )
      })}
    </>
  )
}

// ---- 通知 ----

export function Notices() {
  const w = useWorld()
  const [more, setMore] = useState(30)
  const { go } = useSite()
  const list = feed(w)
  const fresh = new Set(unseen(w, list).map((x) => x.id))
  useTitle('通知')
  usePageShot({ title: '通知', lines: list.slice(0, 8).map((x) => `${brief(x.at, w.clock)}  ${x.course}  ${x.text.slice(0, 40)}`) })
  const open = (id: string, href: string) => {
    if (fresh.has(id)) act('learn.read', { ids: [id] })
    go(href)
  }
  return (
    <>
      <h1>通知</h1>
      <nav className="learn-tabs">
        <A href="/notices" aria-current="page">全部</A>
        <A href="/notices/settings">提醒设置</A>
        {fresh.size > 0 && <button className="btn plain" onClick={() => act('learn.read', { ids: [...fresh] })}>全部标为已读</button>}
      </nav>
      <ul className="learn-feed">
        {list.slice(0, more).map((x) => (
          <li key={x.id} className={fresh.has(x.id) ? 'new' : undefined}>
            <a href={'#' + x.href} onClick={(e) => (e.preventDefault(), open(x.id, x.href))}><b>{x.course}</b><time>{brief(x.at, w.clock)}</time><p>{x.text}</p></a>
          </li>
        ))}
      </ul>
      {list.length > more && <button className="btn plain" onClick={() => setMore(more + 30)}>更早的</button>}
    </>
  )
}
export function Settings() {
  const w = useWorld()
  useTitle('提醒设置')
  usePageShot({ title: '提醒设置', lines: (Object.keys(PREFS) as Pref[]).map((k) => `${PREFS[k]}：${pref(w, k) ? '发邮件' : '不发'}`) })
  return (
    <>
      <h1>通知</h1>
      <nav className="learn-tabs"><A href="/notices">全部</A><A href="/notices/settings" aria-current="page">提醒设置</A></nav>
      <p className="learn-note">这些事发生的时候，给我的学生邮箱发一封信：</p>
      <ul className="learn-prefs">
        {(Object.keys(PREFS) as Pref[]).map((k) => (
          <li key={k}><label><input type="checkbox" checked={pref(w, k)} onChange={(e) => act('learn.pref', { key: k, on: e.target.checked })} />{PREFS[k]}</label></li>
        ))}
      </ul>
      <p className="learn-note">提交回执和选课变动一定会发，关不掉。</p>
    </>
  )
}

// ---- 通讯录 ----

const UNITS = [...new Set(STAFF.map((s) => s.unit))]
const mailto = (mail: string) => `mail.nwst.edu.cn/write?to=${encodeURIComponent(mail)}`

/** “钱老师”按姓找，“方晓岚老师”按姓名找，“教学秘书”按职务找 */
export function findStaff(q: string): Staff[] {
  const k = q.toLowerCase()
  const called = /^(.{1,4}?)(老师|教授|院长|处长|主任|馆长|辅导员)$/.exec(q)
  const direct = STAFF.filter((s) => [s.name, s.unit, s.mail, s.post ?? ''].join(' ').toLowerCase().includes(k))
  if (!called) return direct
  const who = called[1]
  const named = STAFF.filter((s) => (who.length === 1 || s.name === who || STAFF.every((x) => x.name !== who)) && s.name.startsWith(who))
  return [...new Set([...direct, ...named])]
}

export function Directory() {
  const { path, query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const cs = path === '/directory/cs2026'
  const [text, setText] = useState(q)
  const [was, setWas] = useState(q)
  if (was !== q) {
    setWas(q)
    setText(q)
  }
  const k = q.toLowerCase()
  const staff = q ? findStaff(q) : cs ? [] : STAFF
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
  return (
    <>
      <h1>通讯录</h1>
      <form className="learn-form" onSubmit={submit}>
        <input type="search" aria-label="检索" placeholder="姓名、单位、学号或邮箱" value={text} onChange={(e) => setText(e.target.value)} />
        <button className="btn">检索</button>
        {!cs && (
          <select aria-label="单位" value={UNITS.includes(q) ? q : ''} onChange={(e) => go(e.target.value ? '/directory?q=' + encodeURIComponent(e.target.value) : '/directory')}>
            <option value="">全部单位</option>
            {UNITS.map((u) => <option key={u}>{u}</option>)}
          </select>
        )}
      </form>
      {!q && (
        <nav className="learn-tabs">
          <A href="/directory" aria-current={cs ? undefined : 'page'}>教职工</A>
          <A href="/directory/cs2026" aria-current={cs ? 'page' : undefined}>计算机学院 2026 级</A>
        </nav>
      )}
      {staff.length > 0 && (
        <table className="learn-table">
          <thead><tr><th>姓名</th><th>单位</th><th>邮箱</th></tr></thead>
          <tbody>{staff.map((s) => <tr key={s.mail}><td className="nowrap"><A href={`/directory/p/${s.mail.split('@')[0]}`}>{s.name}</A></td><td>{s.unit}{s.post ? `，${s.post}` : ''}</td><td><A href={mailto(s.mail)}>{s.mail}</A></td></tr>)}</tbody>
        </table>
      )}
      {students.length > 0 && (
        <table className="learn-table">
          <thead><tr><th>姓名</th><th>学号</th><th>邮箱</th></tr></thead>
          <tbody>{students.map((s) => <tr key={s.id}><td className="nowrap">{s.name}</td><td>{s.id}</td><td>{s.mail && <A href={mailto(s.mail)}>{s.mail}</A>}</td></tr>)}</tbody>
        </table>
      )}
      {q && !staff.length && !students.length && <p className="learn-note">没有找到“{q}”。{other && other[1] !== '11' ? '该学号不属于计算机学院。' : ''}通讯录只收在职教职工与本院系同学。</p>}
    </>
  )
}

/** 办公地点，照学校主页的机构设置 */
const ROOM: Record<string, string> = { hjgu: '数学楼 312', yqin: '物理实验楼 418', czwei: '五教 5304', zxan: '五教 5210', whe: '五教 5212', yqqian: '五教 5206', xlfang: '五教 5208', fyin: '五教 5208', jjke: '二教 2110', sylai: '二教 2112', xlhu: '一教 1405', jfeng: '3C305', dyqiu: '体育馆 203' }
const HOURS: Record<string, string> = { hjgu: '周日习题课前半小时，2104', yqin: '周二 19:00–21:00，3B205', czwei: '周三下午，5304', zxan: '周四课后，5105', xlfang: '工作日，来之前校聊说一声', yqqian: '工作日 8:00–12:00、14:00–17:30' }

export function Person({ user }: { user: string }) {
  const p = STAFF.find((s) => s.mail === `${user}@nwst.edu.cn`)
  const mine = taken(useWorld())
  useTitle(p?.name ?? '页面不存在')
  const list = CATALOG.filter((o) => o.teacher === p?.name)
  usePageShot(p ? { title: p.name, lines: [`${p.unit}${p.post ? ' ' + p.post : ''}`, p.mail, ...list.slice(0, 4).map((o) => `${o.code} ${o.name}`)] } : null)
  if (!p) return <p>页面不存在。</p>
  return (
    <>
      <h1>{p.name}</h1>
      <dl className="learn-io">
        <dt>单位</dt><dd><A href={`/directory?q=${encodeURIComponent(p.unit)}`}>{p.unit}</A>{p.post ? `，${p.post}` : ''}</dd>
        {ROOM[user] && <><dt>办公室</dt><dd>{ROOM[user]}</dd></>}
        {HOURS[user] && <><dt>答疑</dt><dd>{HOURS[user]}</dd></>}
        <dt>邮箱</dt><dd><A href={mailto(p.mail)}>{p.mail}</A></dd>
      </dl>
      {list.length > 0 && (
        <>
          <h2>本学期开课</h2>
          <table className="learn-table">
            <tbody>
              {list.map((o) => (
                <tr key={o.code}>
                  <td className="nowrap">{o.code}</td>
                  <td><A href={mine.some((c) => c.code === o.code) ? `/course/${o.code}` : `jw.nwst.edu.cn/course/${o.code}`}>{o.name}</A></td>
                  <td>{o.slots.map((s) => `${dayName((s.day - 1) * 1440)} ${s.from}–${s.to} 节 ${s.room}`).join('，')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}
