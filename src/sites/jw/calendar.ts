import { TERMS } from '@/sites/www/cal'
import { clockOf, dateText } from '@/world/time'
import type { Slot } from './courses'

// 放假和调休以学校主页的校历为准，这里只管“某一天实际上什么课”
export const TERM = TERMS[0]
export const WEEKS = TERM.weeks
/** 第 17、18 周考试，不上课 */
export const LAST = 16
const START = clockOf(TERM.start)

/** 第 week 周星期 day 的 0 点 */
export const dayAt = (week: number, day: number) => START + (week - 1) * 10080 + (day - 1) * 1440
export const dateOf = (week: number, day: number) => dateText(dayAt(week, day))
const where = (date: string) => {
  const n = Math.round((clockOf(date) - START) / 1440)
  return { week: Math.floor(n / 7) + 1, day: (n % 7) + 1 }
}
const FEAST: [from: string, to: string, name: string][] = [
  ['2026-09-25', '2026-09-27', '中秋节'],
  ['2026-10-01', '2026-10-07', '国庆节'],
  ['2027-01-01', '2027-01-01', '元旦'],
]
/** 放假的名目，不放假为 undefined */
export const feast = (date: string) => (TERM.off.includes(date) ? FEAST.find(([a, b]) => date >= a && date <= b)?.[2] ?? '放假' : undefined)
/** 这一天调休上哪一天的课 */
export const swapOf = (date: string) => TERM.swap[date]

/** 单双周、起止周 */
export function runs(s: Pick<Slot, 'weeks'>, week: number) {
  if (week < 1 || week > LAST) return false
  if (!s.weeks) return true
  if (s.weeks === '单周') return week % 2 === 1
  if (s.weeks === '双周') return week % 2 === 0
  const [a, b] = s.weeks.split(/[–\s]/).map(Number)
  return week >= a && week <= b
}
/** 两个时段会不会撞上 */
export const overlap = (a: Slot, b: Slot) =>
  a.day === b.day && a.from <= b.to && b.from <= a.to && Array.from({ length: LAST }, (_, i) => i + 1).some((k) => runs(a, k) && runs(b, k))

/** 任课教师通知过、放假也照上的课 */
const KEEP: Record<string, string[]> = { 'MATH1001.03': ['2026-09-27'] }

/** 某一天真正要上的课。调休那天上的是被调走那天的课，单双周也按那天算；星期日自己的课照常 */
export function held<C extends { code: string; slots: Slot[] }>(list: C[], week: number, day: number): { c: C; s: Slot }[] {
  if (week > LAST) return []
  const date = dateOf(week, day)
  const on = (w: number, d: number, only?: (c: C) => boolean) => list.flatMap((c) => (only && !only(c) ? [] : c.slots.filter((s) => s.day === d && runs(s, w)).map((s) => ({ c, s }))))
  if (feast(date)) return on(week, day, (c) => !!KEEP[c.code]?.includes(date))
  const from = swapOf(date)
  if (!from) return on(week, day)
  const { week: w, day: d } = where(from)
  return [...on(w, d), ...on(week, day)]
}
export const nowWeek = (clock: number) => Math.min(WEEKS, Math.max(1, Math.floor((clock - START) / 10080) + 1))
