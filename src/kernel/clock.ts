// 游戏内时钟：从 2026-09-21（周一）00:00 起算的分钟数。只由剧情和操作推进，与现实时间无关。
const EPOCH = Date.UTC(2026, 8, 20, 16, 0) // 北京时间 2026-09-21 00:00
const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export type Day = 1 | 2 | 3 | 4 | 5 | 6 | 7
export const T = (day: Day, hm: string) => {
  const [h, m] = hm.split(':').map(Number)
  return (day - 1) * 1440 + h * 60 + m
}
const pad = (n: number) => String(n).padStart(2, '0')
export const hm = (c: number) => `${pad(Math.floor((c % 1440) / 60))}:${pad(Math.floor(c % 60))}`
export const dayName = (c: number) => DAYS[Math.floor(c / 1440) % 7]
export const clockText = (c: number) => `${dayName(c)} ${hm(c)}`
export const toDate = (c: number) => new Date(EPOCH + c * 60000)
/** 2026-09-22 */
export const dateText = (c: number) => {
  const d = new Date(EPOCH + c * 60000 + 8 * 3600000)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
}
