import { useEffect, useState } from 'react'
import { BLOCKS, GHOST, type Slot } from '@/sites/jw/courses'
import { taken } from '@/world/courses'
import type { Offer } from '@/world/catalog'
import type { World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { cn, runsAs, termOf, weekIn } from './cal'
import type { Lecture } from './lectures'
import { bookings, signOf } from './world'

/** 全校开课目录很大，用到才取 */
export function useCatalog(): Offer[] {
  const [list, set] = useState<Offer[]>([])
  useEffect(() => void import('@/world/catalog').then((m) => set(m.CATALOG)), [])
  return list
}

/** 单双周和起止周 */
const inWeek = (s: Slot, week: number) => {
  if (!s.weeks) return true
  if (s.weeks.startsWith('单')) return week % 2 === 1
  if (s.weeks.startsWith('双')) return week % 2 === 0
  const m = /(\d+)\s*[–-]\s*(\d+)/.exec(s.weeks)
  return !m || (week >= +m[1] && week <= +m[2])
}
/** 这一天按哪一天、第几周的课表上课 */
const plan = (date: string) => {
  const term = termOf(date)
  return { day: runsAs(date), week: term ? weekIn(term, term.swap[date] ?? date) : 0 }
}
/** 我这学期的课，和教务课表上的一样 */
const mine = (w: World) => (w.flags.ending === 'HALT' ? taken(w) : [...taken(w), GHOST])

const mins = (hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return h * 60 + m
}
const timeOf = (s: Slot) => {
  const a = BLOCKS.find((b) => s.from >= b.from && s.from <= b.to)!
  const z = BLOCKS.find((b) => s.to >= b.from && s.to <= b.to)!
  // 每节 45 分钟，大节里连着上
  return [mins(a.time[0]) + (s.from - a.from) * 50, mins(z.time[1]) - (z.to - s.to) * 50] as const
}
const meets = (a: readonly [number, number], b: readonly [number, number]) => a[0] < b[1] && b[0] < a[1]

/** 和这一段时间撞上的课、讲座和预约 */
export function clashes(w: World, lectures: Lecture[], date: string, from: string, to: string, self?: string): string[] {
  const span = [mins(from), mins(to)] as const
  const { day, week } = plan(date)
  const out: string[] = []
  for (const c of mine(w))
    for (const s of c.slots) if (s.day === day && inWeek(s, week) && meets(span, timeOf(s))) out.push(`${s.from}–${s.to}节的${c.name || c.code}`)
  for (const l of lectures) if (l.id !== self && l.date === date && signOf(w, l.id) && meets(span, [mins(l.from), mins(l.to)])) out.push(`已报名的讲座“${l.title}”`)
  for (const b of bookings(w)) if (b.id !== self && b.date === date && clockOf(`${b.date} ${b.from}`) > w.clock && meets(span, [mins(b.from), mins(b.to)])) out.push(`${b.from}的${b.name}预约`)
  return out
}
export const clashText = (date: string, list: string[]) => `和你${cn(date)}${list.join('、')}时间冲突。`

/** 周一至周四晚上固定的答疑，不在开课目录里 */
const HELP: [room: string, what: string][] = [['2104', '数学答疑'], ['2106', '力学答疑']]

/** 某一天每间教室的占用：教室 → 五个大节里各是什么 */
export function occupied(catalog: Offer[], lectures: Lecture[], date: string): Map<string, (string | undefined)[]> {
  const out = new Map<string, (string | undefined)[]>()
  const put = (room: string, i: number, what: string) => {
    const row = out.get(room) ?? []
    row[i] = row[i] ? `${row[i]}、${what}` : what
    out.set(room, row)
  }
  const { day, week } = plan(date)
  if (day) for (const o of catalog) for (const s of o.slots) if (s.day === day && inWeek(s, week)) BLOCKS.forEach((b, i) => s.from <= b.to && s.to >= b.from && put(s.room, i, o.name))
  if (day >= 1 && day <= 4) for (const [room, what] of HELP) put(room, 4, what)
  for (const l of lectures) if (l.date === date) BLOCKS.forEach((b, i) => meets([mins(l.from), mins(l.to)], [mins(b.time[0]), mins(b.time[1])]) && put(l.room, i, `讲座：${l.title}`))
  return out
}
