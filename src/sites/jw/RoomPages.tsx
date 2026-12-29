import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { LECTURES } from '@/sites/www/lectures'
import { CATALOG } from '@/world/catalog'
import { weekday } from '@/world/time'
import { dateOf, feast, held, LAST, nowWeek, swapOf } from './calendar'
import { BLOCKS, DAYS, type Slot } from './courses'
import { floorOf, HALLS, hallOf, isLab, seatsOf } from './rooms'

/** 排课以外固定占用的 */
const FIXED: { code: string; name: string; teacher: string; slots: Slot[] }[] = [
  { code: '', name: '数学答疑', teacher: '', slots: [1, 2, 3, 4].map((day) => ({ day, from: 11, to: 12, room: '2104' })) },
  { code: '', name: '力学答疑', teacher: '', slots: [1, 2, 3, 4].map((day) => ({ day, from: 11, to: 12, room: '2106' })) },
  { code: '', name: '力学 A 答疑', teacher: '秦越', slots: [{ day: 2, from: 11, to: 12, room: '3B205' }] },
  { code: '', name: '开物社 Linux 101', teacher: '', slots: [{ day: 7, from: 6, to: 7, room: '1201', weeks: '5–8 周' }] },
]
const mins = (hm: string) => Number(hm.split(':')[0]) * 60 + Number(hm.split(':')[1])
export interface Use {
  code: string
  name: string
  teacher: string
}
/** 这间教室这一天、这一大节在做什么 */
export function using(room: string, week: number, day: number, from: number): Use | undefined {
  const c = held([...CATALOG, ...FIXED], week, day).find(({ s }) => s.room === room && s.from === from)
  if (c) return c.c
  const b = BLOCKS.find((x) => x.from === from)!
  const date = dateOf(week, day)
  const l = LECTURES.find((x) => x.date === date && x.room === room && mins(x.from) < mins(b.time[1]) && mins(x.to) > mins(b.time[0]))
  if (l) return { code: '', name: `讲座：${l.title}`, teacher: l.who }
  if (room === '5304' && date === '2026-10-09' && from === 6) return { code: '', name: '计算机程序设计 A 免修考试', teacher: '' }
  return undefined
}

/** 此刻是第几大节，没上课时算下一节 */
const blockAt = (clock: number) => {
  const t = ((clock % 1440) + 1440) % 1440
  return (BLOCKS.find((b) => t < mins(b.time[1])) ?? BLOCKS[0]).from
}
const short = (date: string) => `${Number(date.slice(5, 7))} 月 ${Number(date.slice(8))} 日`

export function FreeRooms() {
  const clock = useGame((s) => s.clock)
  const { query, go } = useSite()
  const now = { hall: '5', week: nowWeek(clock), day: weekday(clock), block: blockAt(clock) }
  const num = (k: 'week' | 'day' | 'block', ok: (n: number) => boolean) => {
    const n = Number(query.get(k))
    return ok(n) ? n : now[k]
  }
  const hall = HALLS.find((h) => h.id === (query.get('hall') ?? now.hall)) ?? HALLS[0]
  const week = num('week', (n) => n >= 1 && n <= LAST)
  const day = num('day', (n) => n >= 1 && n <= 7)
  const block = num('block', (n) => BLOCKS.some((b) => b.from === n))
  const set = (k: string, v: string) => {
    const p = new URLSearchParams({ hall: hall.id, week: String(week), day: String(day), block: String(block), [k]: v })
    go(`/rooms?${p}`)
  }
  const date = dateOf(week, day)
  const free = hall.rooms.filter((r) => !using(r, week, day, block))
  const floors = Array.from({ length: hall.floors }, (_, i) => i + 1)
  const b = BLOCKS.find((x) => x.from === block)!
  const title = `${hall.name} ${short(date)} ${b.from}–${b.to} 节空闲教室`
  useTitle('空闲教室')
  usePageShot({ title, lines: floors.map((f) => `${f} 层 ${free.filter((r) => floorOf(r) === f).join(' ')}`) })
  const pick = (k: string, label: string, value: string | number, opts: [string | number, string][]) => (
    <select aria-label={label} value={value} onChange={(e) => set(k, e.target.value)}>
      {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
    </select>
  )
  return (
    <>
      <div className="jw-filter">
        {pick('hall', '教学楼', hall.id, HALLS.map((h) => [h.id, h.name]))}
        {pick('week', '周次', week, Array.from({ length: LAST }, (_, i) => [i + 1, `第 ${i + 1} 周`]))}
        {pick('day', '星期', day, DAYS.map((d, i) => [i + 1, d]))}
        {pick('block', '节次', block, BLOCKS.map((x) => [x.from, `${x.from}–${x.to} 节`]))}
      </div>
      <h1>{title}</h1>
      {feast(date) && <p>{feast(date)}放假。</p>}
      <table className="full jw-rooms">
        <tbody>
          {floors.map((f) => (
            <tr key={f}>
              <th>{f} 层</th>
              <td>
                {free.filter((r) => floorOf(r) === f).map((r) => (
                  <A key={r} href={`/rooms/${r}?week=${week}`}>{r}（{seatsOf(r)} 座{isLab(r) ? '，机房' : ''}）</A>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

/** 一间教室这一周谁在用 */
export function RoomPage({ room }: { room: string }) {
  const clock = useGame((s) => s.clock)
  const { query, go } = useSite()
  const asked = Number(query.get('week'))
  const week = asked >= 1 && asked <= LAST ? asked : Math.min(LAST, nowWeek(clock))
  const hall = hallOf(room)
  useTitle(hall ? `${room} 教室课表` : '没有这间教室')
  usePageShot(hall ? { title: `${room} 第 ${week} 周`, lines: DAYS.flatMap((d, i) => BLOCKS.flatMap((b) => using(room, week, i + 1, b.from)?.name ?? []).map((n) => `${d} ${n}`)) } : null)
  if (!hall) return <p>没有 {room} 这间教室。<A href="/rooms">按楼查找</A></p>
  const to = (n: number) => `/rooms/${room}?week=${n}`
  return (
    <>
      <h1>{hall.name} {room} 第 {week} 周</h1>
      <p>{seatsOf(room)} 座{isLab(room) && '，机房'}。</p>
      <table className="jw-grid">
        <thead>
          <tr>
            <th className="time">节</th>
            {DAYS.map((d, i) => (
              <th key={d}>
                {d}
                <div>{dateOf(week, i + 1).slice(5).replace(/^0/, '').replace(/-0?/, '/')}</div>
                {swapOf(dateOf(week, i + 1)) && <div>调休上课</div>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {BLOCKS.map((b) => (
            <tr key={b.from}>
              <th className="num">{b.from}–{b.to}</th>
              {DAYS.map((d, i) => {
                const u = using(room, week, i + 1, b.from)
                return (
                  <td key={d} className={u ? 'on' : undefined}>
                    {u && (u.code ? <A href={`/course/${u.code}`}>{u.name}</A> : u.name)}
                    {u?.teacher && <div>{u.teacher}</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="jw-bar">
        {week > 1 && <A href={to(week - 1)}>上一周</A>}
        <select aria-label="周次" value={week} onChange={(e) => go(to(Number(e.target.value)))}>
          {Array.from({ length: LAST }, (_, i) => <option key={i} value={i + 1}>第 {i + 1} 周</option>)}
        </select>
        {week < LAST && <A href={to(week + 1)}>下一周</A>}
        <A href="/apply/room">借用</A>
      </div>
    </>
  )
}
