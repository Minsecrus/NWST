import { monthDay } from '@/world/time'

const WD: Record<string, number> = { 一: 0, 二: 1, 三: 2, 四: 3, 五: 4, 六: 5, 日: 6, 天: 6 }
const HOLIDAY: [RegExp, number, number][] = [[/中秋/, 4, 6], [/国庆|十一(?!节)/, 10, 16]]
const dayOf = (clock: number) => Math.floor(clock / 1440)
/** 9 月 21 日是第 0 天 */
const fromDate = (m: number, d: number) => Math.round((Date.UTC(2026, m - 1, d) - Date.UTC(2026, 8, 21)) / 86400000)

/** 话里提到的那一天，和该怎么称呼它。没提到返回 null */
export function dayIn(q: string, clock: number): { day: number; name: string } | null {
  const now = dayOf(clock)
  const rel: [RegExp, number][] = [[/大后天/, 3], [/后天/, 2], [/明天|明早|明晚|明儿/, 1], [/前天/, -2], [/昨天|昨晚/, -1], [/今天|今晚|今早|今儿|现在/, 0]]
  for (const [re, n] of rel) { const m = re.exec(q); if (m) return { day: now + n, name: { 3: '大后天', 2: '后天', 1: '明天', 0: '今天', '-1': '昨天', '-2': '前天' }[n]! } }
  if (/周末/.test(q)) return { day: Math.floor(now / 7) * 7 + (/下/.test(q) ? 12 : 5), name: /下/.test(q) ? '下周末' : '周末' }
  const w = /(下下|下|上|这|本)?个?(?:周|星期|礼拜)([一二三四五六日天])/.exec(q)
  if (w) {
    const shift = { 下下: 2, 下: 1, 上: -1 }[w[1]] ?? 0
    return { day: Math.floor(now / 7) * 7 + shift * 7 + WD[w[2]], name: `${w[1] && shift ? w[1] : ''}周${w[2] === '天' ? '日' : w[2]}` }
  }
  const d = /(?:(\d{1,2})\s*[月/.-]\s*)?(\d{1,2})\s*[日号]/.exec(q) ?? /(\d{1,2})\s*[月/]\s*(\d{1,2})/.exec(q)
  if (d) {
    const day = fromDate(d[1] ? Number(d[1]) : 9, Number(d[2]))
    if (Math.abs(day) < 400) return { day, name: monthDay(day * 1440) }
  }
  for (const [re, a] of HOLIDAY) if (re.test(q)) return { day: a, name: re.exec(q)![0] }
  return null
}
/** 一段日子，用来填请假的起止 */
export function daysIn(q: string, clock: number): number[] {
  const parts = q.split(/到|至|~|—|－/)
  const a = dayIn(q, clock)
  if (!a) return []
  if (parts.length > 1) {
    const [x, y] = [dayIn(parts[0], clock), dayIn(parts.slice(1).join(' '), clock)]
    if (x && y && y.day > x.day && y.day - x.day < 30) return Array.from({ length: y.day - x.day + 1 }, (_, i) => x.day + i)
  }
  const n = { 一: 1, 两: 2, 二: 2, 三: 3, 四: 4, 五: 5 }[/([一两二三四五])天/.exec(q)?.[1] ?? ''] ?? Number(/(\d+)\s*天/.exec(q)?.[1] ?? 1)
  return Array.from({ length: Math.min(n, 14) }, (_, i) => a.day + i)
}
