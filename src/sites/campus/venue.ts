import { of, type World } from '@/world/ledger'
import { between, DAY, roll, workday } from './util'

export interface Venue {
  id: string
  name: string
  courts: number
  /** 每场一小时 */
  from: number
  to: number
  /** 白天和晚上（18 点后）的价 */
  price: [number, number]
}
export const VENUES: Venue[] = [
  { id: 'ymq', name: '羽毛球', courts: 8, from: 9, to: 22, price: [10, 20] },
  { id: 'wq', name: '网球', courts: 3, from: 7, to: 21, price: [10, 15] },
  { id: 'ppq', name: '乒乓球', courts: 10, from: 9, to: 22, price: [4, 6] },
]
export const venueOf = (id: string) => VENUES.find((v) => v.id === id)
export const priceOf = (v: Venue, hour: number) => v.price[hour >= 18 ? 1 : 0]
/** 前一天中午 12 点放号 */
export const opensAt = (d: number) => (d - 1) * DAY + 720
export const startOf = (d: number, hour: number) => d * DAY + hour * 60

/** 下午是体育课 */
export const lesson = (v: Venue, court: number, d: number, hour: number) =>
  workday(d) && hour >= 14 && hour < 18 && (v.id === 'ymq' ? court <= 6 : v.id === 'wq' ? court <= 2 : court <= 6) && !(hour === 16 && court % 2 === 0)
/** 放号后多少分钟被别人订走。热门时段以秒计 */
function goes(v: Venue, court: number, d: number, hour: number) {
  const key = `${v.id}${court}.${d}.${hour}`
  const hot = v.id === 'ppq' ? 0.35 : v.id === 'wq' ? 0.6 : 1
  const r = roll(key)
  if (hour >= 18 && hour < 21) return hot === 1 ? 0.2 + r * 3.5 : r < hot ? r * 90 : Infinity
  if (hour === 21 || hour >= 16) return hot === 1 ? 2 + r * 40 : r < hot ? 30 + r * 300 : Infinity
  if (!workday(d)) return r < hot ? 1 + r * 60 : Infinity
  return r < 0.55 * hot ? 40 + r * 1100 : Infinity
}

export interface Booking {
  id: string
  at: number
  venue: string
  court: number
  day: number
  hour: number
  price: number
  /** 候补排到的 */
  wait: boolean
  cancelled?: number
  refund: number
}
export interface Waiting {
  id: string
  at: number
  venue: string
  day: number
  hour: number
  /** 有结果的时刻 */
  done: number
  won: boolean
}
export function waiting(w: Pick<World, 'acts'>): Waiting[] {
  return of(w, 'campus.venue.wait').map((a) => {
    const start = startOf(a.day, a.hour)
    const won = roll(a.id) < 0.4 && start - a.at > 180
    return { id: a.id, at: a.at, venue: a.venue, day: a.day, hour: a.hour, won, done: won ? Math.min(start - 120, a.at + between(a.id, 25, 400)) : Math.max(a.at + 1, start - 60) }
  })
}
export function bookings(w: Pick<World, 'acts' | 'clock'>): Booking[] {
  const undo = new Map(of(w, 'campus.venue.cancel').map((a) => [a.booking, a.at]))
  const list = [
    ...of(w, 'campus.venue.book').map((a) => ({ id: a.id, at: a.at, venue: a.venue, court: a.court, day: a.day, hour: a.hour, price: a.price, wait: false })),
    ...waiting(w).filter((x) => x.won && x.done <= w.clock).map((x) => {
      const v = venueOf(x.venue)!
      return { id: 'w.' + x.id, at: x.done, venue: x.venue, court: between(x.id + 'c', 1, v.courts), day: x.day, hour: x.hour, price: priceOf(v, x.hour), wait: true }
    }),
  ]
  return list
    .map((b): Booking => {
      const c = undo.get(b.id)
      return { ...b, cancelled: c, refund: c !== undefined && startOf(b.day, b.hour) - c >= 120 ? b.price : 0 }
    })
    .sort((a, b) => b.day * 24 + b.hour - (a.day * 24 + a.hour))
}
/** 周四傍晚到晚上我不在地面上 */
const AWAY: [number, number] = [3 * DAY + 17 * 60 + 30, 3 * DAY + 21 * 60 + 10]
export function stateOf(b: Booking, clock: number) {
  if (b.cancelled !== undefined) return b.refund ? '已取消，已退款' : '已取消'
  const s = startOf(b.day, b.hour)
  if (clock < s) return '待使用'
  if (s >= AWAY[0] && s < AWAY[1]) return clock < s + 10 ? '待签到' : '未到场'
  return clock < s + 60 ? '使用中' : '已使用'
}
export type Cell = '可预约' | '已订' | '我的' | '体育课' | '已过' | '未放号'
export function cell(v: Venue, court: number, d: number, hour: number, w: Pick<World, 'acts' | 'clock'>, mine: Booking[]): Cell {
  if (mine.some((b) => b.cancelled === undefined && b.venue === v.id && b.court === court && b.day === d && b.hour === hour)) return '我的'
  if (w.clock >= startOf(d, hour)) return '已过'
  if (lesson(v, court, d, hour)) return '体育课'
  if (w.clock < opensAt(d)) return '未放号'
  return w.clock - opensAt(d) >= goes(v, court, d, hour) ? '已订' : '可预约'
}
