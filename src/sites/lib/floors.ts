import { T } from '@/kernel/clock'
import { rng } from '@/scenes/paint'
import type { World } from '@/world/ledger'
import { hash } from './books'
import { RULE, dayOf, rooms, sittings } from './world'

const DAY = 1440
export interface Seat {
  id: string
  floor: number
  x: number
  y: number
  power: boolean
}
interface Block {
  area: string
  x: number
  y: number
  cols: number
  rows: number
  dx: number
  dy: number
  /** 从南往北编号 */
  up?: boolean
  power?: (n: number) => boolean
}
// 平面图上北下南，一个单位大约 5 厘米。东墙是一排窗
export const PLAN_W = 1080
export const PLAN_H = 470
const BLOCKS: Record<number, Block[]> = {
  4: [
    { area: 'W', x: 1034, y: 34, cols: 1, rows: 12, dx: 0, dy: 35, up: true, power: (n) => [2, 3, 5, 8, 9, 12].includes(n) },
    { area: 'C', x: 440, y: 390, cols: 12, rows: 1, dx: 32, dy: 0, power: () => true },
    { area: 'D', x: 868, y: 60, cols: 4, rows: 6, dx: 32, dy: 62 },
  ],
  3: [{ area: 'D', x: 620, y: 40, cols: 4, rows: 10, dx: 34, dy: 40, power: (n) => n % 4 === 0 }],
  2: [
    { area: 'Q', x: 712, y: 62, cols: 10, rows: 4, dx: 34, dy: 36, power: (n) => n !== 21 && n !== 22 },
    { area: 'D', x: 712, y: 262, cols: 10, rows: 5, dx: 34, dy: 37 },
  ],
  1: [{ area: 'R', x: 640, y: 62, cols: 8, rows: 5, dx: 40, dy: 40, power: (n) => n > 32 }],
}
export const SEATS: Seat[] = Object.entries(BLOCKS).flatMap(([floor, blocks]) =>
  blocks.flatMap((b) =>
    Array.from({ length: b.cols * b.rows }, (_, i) => {
      const n = i + 1
      const row = Math.floor(i / b.cols)
      return { id: `${floor}-${b.area}${String(n).padStart(2, '0')}`, floor: Number(floor), x: b.x + (i % b.cols) * b.dx, y: b.y + (b.up ? b.rows - 1 - row : row) * b.dy, power: b.power?.(n) ?? false }
    }),
  ),
)
export const seatById = new Map(SEATS.map((s) => [s.id, s]))

/** 那天几点到几点开馆 */
export const hours = (day: number): [number, number] => (day === 4 ? [540, 1020] : [420, 1350])
/** 越抢手的位置，一天里空着的时候越少 */
const WANT: Record<string, number> = { '4-W': 0.95, '4-C': 0.88, '4-D': 0.62, '3-D': 0.45, '2-Q': 0.12, '2-D': 0.42, '1-R': 0.36 }

export interface Slot {
  from: number
  to: number
  /** 什么时候约的 */
  made: number
  /** 约了没来 */
  absent?: boolean
}
/** 这个座位从开学前就一直被同一个账号约着，每半小时一次，从来没人签到 */
const ODD = '4-W07'
const ODD_FROM = T(1, '00:00') - 18 * DAY
const ODD_TO = T(4, '19:30')

/** 别人在这个座位上的预约。按座位和日期生成，什么时候来看都一样 */
export function booked(seat: string, day: number): Slot[] {
  const [open, close] = hours(day)
  const at = day * DAY
  const out: Slot[] = []
  if (seat === ODD) {
    for (let t = at + open; t < at + close; t += 30) if (t >= ODD_FROM && t < ODD_TO) out.push({ from: t, to: t + 30, made: t - 30, absent: true })
    return out
  }
  const r = rng(hash(`${seat}/${day}`))
  const want = WANT[seat.slice(0, 3)] * (day === 4 || day % 7 === 5 ? 0.75 : 1)
  for (let t = open + (r() < want ? 0 : Math.floor(r() * 6) * 30); t < close; ) {
    // 中午和晚饭时人少，晚上七点以后最满
    const pull = t >= 1140 ? want + 0.12 : t >= 690 && t < 780 ? want - 0.25 : want
    if (r() < pull) {
      const len = (3 + Math.floor(r() * 7)) * 30
      const to = Math.min(close, t + len)
      out.push({ from: at + t, to: at + to, made: at + t - Math.floor((0.02 + r() * (0.4 + want)) * 900), ...(r() < 0.04 ? { absent: true } : {}) })
      t = to + (r() < want ? 0 : 30)
    } else t += (1 + Math.floor(r() * 4)) * 30
  }
  return out
}
const cross = (a: { from: number; to: number }, from: number, to: number) => a.from < to && a.to > from

/** 此刻能看到的这个座位一天的预约：没到预约时间的不出现，没来签到的过了三十分钟就释放 */
export function daySlots(seat: string, day: number, w: World) {
  const mine = sittings(w, w.clock).filter((s) => s.seat === seat && dayOf(s.from) === day)
  const other = booked(seat, day)
    .filter((s) => s.made <= w.clock && !mine.some((m) => m.live && cross(m, s.from, s.to)))
    .map((s) => {
      const gone = !!s.absent && w.clock >= s.from + RULE.checkin
      const text = gone ? '未签到，已释放' : w.clock >= s.to ? '已结束' : w.clock < s.from + (s.absent ? RULE.checkin : hash(seat + s.from) % 24) ? '已预约' : hash(`${seat}${Math.floor(w.clock / 20)}`) % 9 === 0 ? '暂离' : '使用中'
      return { from: s.from, to: s.to, text, live: !gone && w.clock < s.to, mine: false }
    })
  return [...other, ...mine.map((m) => ({ from: m.from, to: m.to, text: `${m.state}（您）`, live: m.live, mine: true }))].sort((a, b) => a.from - b.from || Number(a.live) - Number(b.live))
}
export const isFree = (seat: string, from: number, to: number, w: World) => !daySlots(seat, dayOf(from), w).some((s) => s.live && cross(s, from, to))

/** 半小时一格，正在进行的那一格也能约 */
export function starts(day: number, now: number) {
  const [open, close] = hours(day)
  return Array.from({ length: (close - open) / 30 }, (_, i) => day * DAY + open + i * 30).filter((t) => t + 30 > now)
}
export const MAX_SIT = 6 * 60

// ————— 研讨间 —————
export interface Room {
  no: string
  seats: string
  min: number
  max: number
  note: string
}
export const ROOMS: Room[] = [
  { no: '301', seats: '2–4 人', min: 2, max: 4, note: '白板' },
  { no: '302', seats: '3–6 人', min: 3, max: 6, note: '白板' },
  { no: '303', seats: '3–6 人', min: 3, max: 6, note: '白板' },
  { no: '304', seats: '5–10 人', min: 5, max: 10, note: '白板、投屏' },
]
/** 研讨间开放 8:00–22:00，按整点预约 */
export const roomHours = (day: number) => {
  const [a, b] = day === 4 ? [9, 17] : [8, 22]
  return Array.from({ length: b - a }, (_, i) => day * DAY + (a + i) * 60)
}
export function roomBusy(no: string, hour: number, w: World) {
  if (rooms(w, w.clock).some((r) => r.live && r.a.room === no && cross(r.a, hour, hour + 60))) return true
  // 两小时一段地占，离得越近约得越满
  const two = Math.floor(hour / 120)
  const far = dayOf(hour) - dayOf(w.clock)
  const t = ((hour % DAY) + DAY) % DAY
  return hash(`${no}:${two}`) % 100 < (t >= 1080 ? 72 : t < 600 ? 22 : 48) - far * 14
}
