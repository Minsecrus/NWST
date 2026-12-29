import { clockOf, dateText, dayName, hm, office } from '@/world/time'

export const DAY = 1440
export const dayOf = (c: number) => Math.floor(c / DAY)
/** 当天零点起的分钟数 */
export const minOf = (c: number) => ((c % DAY) + DAY) % DAY
export const mins = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return h * 60 + m
}
/** 9 月 21 日是第 0 天 */
export const dayNo = (date: string) => clockOf(date) / DAY
/** 第 n 天的 9月21日 周一 */
export const dayText = (d: number) => {
  const [, m, day] = dateText(d * DAY).split('-').map(Number)
  return `${m} 月 ${day} 日 ${dayName((((d % 7) + 7) % 7) * DAY)}`
}
/** 09-21 14:05 */
export const short = (c: number) => `${dateText(c).slice(5)} ${hm(minOf(c))}`
export const yuan = (n: number) => (n + (n < 0 ? -1e-9 : 1e-9)).toFixed(2)

/** 由一串字推出 0 到 1 之间的一个数，同样的字永远得到同一个数 */
export function roll(key: string) {
  let h = 2166136261
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const between = (key: string, a: number, b: number) => a + Math.floor(roll(key) * (b - a + 1))
export const pick = <T,>(xs: readonly T[], key: string): T => xs[Math.floor(roll(key) * xs.length)]

const HOLIDAYS = [4, 5, 6, ...Array.from({ length: 7 }, (_, i) => dayNo('2026-10-01') + i)]
const EXTRA = [-1, dayNo('2026-10-10')]
/** 工作日，含调休 */
export const workday = (d: number) => EXTRA.includes(d) || (((d % 7) + 7) % 7 < 5 && !HOLIDAYS.includes(d))
export const holiday = (d: number) => HOLIDAYS.includes(d)
/** 办公时间里过了 n 分钟，n 由 key 在 a 到 b 之间定 */
export const soon = (at: number, key: string, a: number, b: number) => office(at, between(key, a, b))
export const hhmm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
