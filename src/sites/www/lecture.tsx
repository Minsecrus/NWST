import { useGame } from '@/kernel/store'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { act, useWorld, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { cn, dayOf } from './cal'
import { LECTURES, type Lecture } from './lectures'
import { Missing, Sure } from './parts'
import { clashes, clashText } from './slots'
import { seated, signOf } from './world'

/** 报名数：开放后先快后慢地涨，days 天报满 */
export function counted(l: Lecture, clock: number) {
  const k = Math.min(1, Math.max(0, (clock - clockOf(l.open)) / (l.days * 1440)))
  return Math.floor(l.cap * k ** 0.7)
}
const start = (l: Lecture) => clockOf(`${l.date} ${l.from}`)
const end = (l: Lecture) => clockOf(`${l.date} ${l.to}`)
const when = (l: Lecture) => `${cn(l.date)}（${dayOf(l.date)}）${l.from}–${l.to}`

function state(w: World, l: Lecture) {
  const mine = signOf(w, l.id)
  if (end(l) <= w.clock) return '已结束'
  if (start(l) <= w.clock) return '进行中'
  if (mine) return seated(mine, w.clock) ? '已报名' : '候补中'
  if (clockOf(l.open) > w.clock) return `${cn(l.open)}${l.open.slice(11)}开放报名`
  return counted(l, w.clock) >= l.cap ? '已报满' : '可报名'
}

export function Lectures() {
  const { query } = useSite()
  const w = useWorld()
  const past = query.get('past') === '1'
  const mineOnly = query.get('mine') === '1'
  const list = LECTURES.filter((l) => (mineOnly ? !!signOf(w, l.id) : past ? end(l) <= w.clock : end(l) > w.clock))
  if (!past) list.sort((a, b) => start(a) - start(b))
  useTitle('讲座与活动')
  usePageShot({ title: '讲座与活动', lines: list.slice(0, 8).map((l) => `${when(l)} ${l.title} ${l.room}`) })
  return (
    <>
      <nav className="www-kinds">
        <A href="/lectures" aria-current={!past && !mineOnly ? 'true' : undefined}>未开始</A>
        <A href="/lectures?past=1" aria-current={past ? 'true' : undefined}>往期</A>
        <A href="/lectures?mine=1" aria-current={mineOnly ? 'true' : undefined}>我报名的</A>
      </nav>
      {!list.length ? <p>{mineOnly ? '还没有报名任何讲座。' : '近期没有安排。'}</p> : (
        <table className="full www-lectures">
          <thead><tr><th>时间</th><th>题目</th><th>主讲</th><th>地点</th><th>{past ? '资料' : '报名'}</th></tr></thead>
          <tbody>
            {list.map((l) => (
              <tr key={l.id}>
                <td className="num">{l.date.slice(5)} {dayOf(l.date)} {l.from}</td>
                <td><A href={`/lectures/${l.id}`}>{l.title}</A></td>
                <td>{l.who}</td>
                <td>{l.room}</td>
                <td>{past ? (l.after && end(l) + 90 <= w.clock ? '有' : '') : state(w, l)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

export function LecturePage({ id }: { id: string }) {
  const l = LECTURES.find((x) => x.id === id)
  return l ? <One key={id} l={l} /> : <Missing />
}
function One({ l }: { l: Lecture }) {
  const w = useWorld()
  const now = useGame((s) => s.clock)
  const mine = signOf(w, l.id)
  const n = counted(l, now)
  const full = n >= l.cap
  const open = clockOf(l.open) <= now && start(l) > now
  const hit = clashes(w, LECTURES, l.date, l.from, l.to, l.id)
  const st = state(w, l)
  const file = l.after && end(l) + 90 <= now ? l.after : undefined
  const sign = () => act('www.sign', { lecture: l.id, title: l.title, date: l.date, from: l.from, to: l.to, room: l.room, ...(full ? { wait: true, spare: l.spare } : {}), ...(l.after ? { notes: true } : {}) })
  useTitle(l.title)
  usePageShot({ title: l.title, lines: [`主讲 ${l.who}`, when(l), l.room, `报名 ${st}`] })
  return (
    <div className="www-doc">
      <h1>{l.title}</h1>
      <table className="www-form">
        <tbody>
          <tr><th>主讲</th><td>{l.who}</td></tr>
          <tr><th>时间</th><td>{when(l)}</td></tr>
          <tr><th>地点</th><td>{l.room}</td></tr>
          <tr><th>主办</th><td>{l.host}</td></tr>
          <tr><th>名额</th><td>{l.cap}{end(l) > now && clockOf(l.open) <= now && `，已报 ${Math.min(l.cap, n + (mine && !mine.wait ? 1 : 0))}`}</td></tr>
        </tbody>
      </table>
      {l.intro.map((p) => <p key={p}>{p}</p>)}
      {file && <p className="www-file">资料：<button className="www-text" onClick={() => saveFile(w, file.name, file.text, 'www.nwst.edu.cn')}>{file.name}</button></p>}
      <div className="www-act">
        {mine && start(l) > now ? (
          <>
            <p>{seated(mine, now) ? '你已报名，确认信在学生邮箱里。' : '你在候补名单里，有名额会发邮件通知。'}{hit.length > 0 && clashText(l.date, hit)}</p>
            <Sure label={seated(mine, now) ? '取消报名' : '退出候补'} ask={full ? '名额会马上放给别人，确定取消？' : '确定取消？'} onYes={() => act('www.unsign', { lecture: l.id })} />
          </>
        ) : open ? (
          hit.length ? <Sure label={full ? '候补' : '报名'} ask={`${clashText(l.date, hit)}仍然${full ? '候补' : '报名'}？`} onYes={sign} /> : <button onClick={sign}>{full ? '候补' : '报名'}</button>
        ) : (
          <p>{st === '已结束' ? '讲座已经结束。' : st === '进行中' ? '讲座正在进行，有空位可以直接进场。' : `${st}。`}</p>
        )}
      </div>
    </div>
  )
}
