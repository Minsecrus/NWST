import { dateText, dayName, hm } from '@/kernel/clock'

/** 时钟分钟数 ⇄ 文字。时钟可以是负数（开学前）或很大（学期末） */
export const stamp = (c: number) => `${dateText(c)} ${hm(((c % 1440) + 1440) % 1440)}`
const ZERO = Date.UTC(2026, 8, 21)
/** '2026-09-18 14:05' → 分钟数；不写时间按 0 点 */
export function clockOf(text: string) {
  const [d, t = '0:0'] = text.split(' ')
  const [y, m, day] = d.split('-').map(Number)
  const [h, min] = t.split(':').map(Number)
  return (Date.UTC(y, m - 1, day) - ZERO) / 60000 + h * 60 + min
}
/** 9 月 21 日 */
export const monthDay = (c: number) => {
  const [, m, d] = dateText(c).split('-').map(Number)
  return `${m} 月 ${d} 日`
}
/** 列表里的时间：今天只写几点，今年写月日，再早写年月日 */
export function brief(at: number, now: number) {
  const day = (c: number) => Math.floor(c / 1440)
  const [y, m, d] = dateText(at).split('-').map(Number)
  if (day(at) === day(now)) return hm(((at % 1440) + 1440) % 1440)
  if (day(at) === day(now) - 1) return '昨天'
  return y === 2026 ? `${m} 月 ${d} 日` : `${y}-${m}-${d}`
}
/** 学期第几周。9 月 7 日是第 1 周周一 */
export const weekOf = (c: number) => Math.floor(c / 10080) + 3
/** 1 = 周一 */
export const weekday = (c: number) => (((Math.floor(c / 1440) % 7) + 7) % 7) + 1
export { dateText, dayName, hm }
/** 办公时间（工作日 8:00–12:00、14:00–17:30）里，从 at 起过了 mins 分钟办公时间后的时刻。老师和办事员按这个回复 */
export function office(at: number, mins: number) {
  let c = at
  let left = mins
  for (let i = 0; i < 100000; i++) {
    const t = ((c % 1440) + 1440) % 1440
    // 9 月 25 日中秋放假
    const open = weekday(c) <= 5 && Math.floor(c / 1440) !== 4 && ((t >= 480 && t < 720) || (t >= 840 && t < 1050))
    if (open && left-- <= 0) return c
    c++
  }
  return c
}
