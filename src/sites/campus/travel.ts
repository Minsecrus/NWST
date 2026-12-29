import { of, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { DAY, dayOf, mins, minOf, roll, soon, workday } from './util'

// ───────── 班车
export const STOPS = ['东门', '第二教学楼', '东区图书馆', '中区体育馆', '西区宿舍'] as const
/** 从东门发车后几分钟到各站 */
const OFFSET = [0, 3, 5, 8, 11]
export const BUS = {
  往西区: { from: '东门', times: ['9:30', '12:15', '15:40', '18:25', '21:10'] },
  往东门: { from: '西区宿舍', times: ['7:15', '7:30', '9:10', '13:30', '15:30', '19:00'] },
} as const
export type Way = keyof typeof BUS
export const BUS_FARE = 1

/** 临时调整。日期是第几天，停开或改点 */
interface Change {
  day: number
  way: Way
  time: string
  /** 空着是停开 */
  to?: string
}
const CHANGES: Change[] = [
  { day: 1, way: '往东门', time: '15:30' },
  { day: 3, way: '往西区', time: '18:25', to: '18:40' },
]
export const BUS_NEWS = [
  { at: clockOf('2026-09-24 08:10'), text: '今天 18:25 东门发往西区的班次改为 18:40 发车，离校学生行李多，请提前到站。9 月 25 日至 27 日停运，28 日恢复。' },
  { at: clockOf('2026-09-22 07:40'), text: '今天 15:30 西区宿舍发往东门的班次停开一次，车辆年检。' },
  { at: clockOf('2026-09-18 16:30'), text: '9 月 20 日（周日）补班，班车按工作日时刻运行。' },
  { at: clockOf('2026-09-11 09:00'), text: '自 9 月 14 日起执行新时刻表。原三教站已于 2023 年 3 月撤销，去三教请在西区宿舍下车，步行约 12 分钟；或从第二教学楼步行，约 18 分钟。' },
]
export interface Run {
  way: Way
  /** 实际发车，当天的分钟数。停开为 undefined */
  at?: number
  plan: string
  /** 到各站，顺序同行驶方向 */
  stops: { name: string; at: number }[]
}
export function runs(d: number): Run[] {
  if (!workday(d)) return []
  return (Object.keys(BUS) as Way[]).flatMap((way) =>
    BUS[way].times.map((plan): Run => {
      const c = CHANGES.find((x) => x.day === d && x.way === way && x.time === plan)
      const at = c ? (c.to ? mins(c.to) : undefined) : mins(plan)
      const order = way === '往西区' ? STOPS.map((name, i) => ({ name, off: OFFSET[i] })) : STOPS.map((name, i) => ({ name, off: 11 - OFFSET[i] })).reverse()
      return { way, plan, at, stops: at === undefined ? [] : order.map((s) => ({ name: s.name, at: at + s.off })) }
    }),
  )
}
/** 某一站之后最近的一班，跨天也找 */
export function nextBus(stop: string, way: Way, clock: number): { day: number; at: number; run: Run } | undefined {
  for (let d = dayOf(clock); d < dayOf(clock) + 12; d++) {
    for (const run of runs(d).filter((r) => r.way === way)) {
      const s = run.stops.find((x) => x.name === stop)
      if (s && d * DAY + s.at >= clock) return { day: d, at: s.at, run }
    }
  }
}

// ───────── 共享单车
/** 停车框。place 是总平图上的地点 */
export const FRAMES: { name: string; place: string; cap: number }[] = [
  { name: '第一教学楼门前', place: 'e-t1', cap: 60 }, { name: '第二教学楼门前', place: 'e-t2', cap: 80 }, { name: '第五教学楼门前', place: 'e-t5', cap: 80 },
  { name: '东区图书馆门前', place: 'e-lib', cap: 100 }, { name: '东区食堂门前', place: 'e-canteen', cap: 70 }, { name: '东区 3 号楼门前', place: 'e-d3', cap: 40 },
  { name: '东区 9 号楼门前', place: 'e-d9', cap: 40 }, { name: '体育馆南侧', place: 'm-gym', cap: 60 }, { name: '中区 2 号楼门前', place: 'm-h2', cap: 40 }, { name: '中区 4 号楼门前', place: 'm-h4', cap: 40 },
  { name: '第三教学楼 A 座门前', place: 'w-t3a', cap: 50 }, { name: '第三教学楼 C 座门前', place: 'w-t3c', cap: 50 }, { name: '西区食堂门前', place: 'w-canteen', cap: 60 },
  { name: '西区 3 号楼门前', place: 'w-d3', cap: 40 }, { name: '西区 7 号楼门前', place: 'w-d7', cap: 40 },
]
/** 框里此刻有几辆。上课时间都在教学楼，夜里都在宿舍 */
export function bikes(name: string, clock: number) {
  const f = FRAMES.find((x) => x.name === name)!
  const m = minOf(clock)
  const cls = workday(dayOf(clock)) && ((m >= 470 && m < 730) || (m >= 840 && m < 1100))
  const eat = (m >= 690 && m < 780) || (m >= 1050 && m < 1130)
  const base = /教学楼|图书馆/.test(name) ? (cls ? 0.82 : m > 1300 || m < 420 ? 0.08 : 0.4) : /食堂/.test(name) ? (eat ? 0.9 : 0.25) : /体育馆/.test(name) ? (m > 1080 && m < 1300 ? 0.8 : 0.3) : cls ? 0.2 : 0.7
  return Math.round(f.cap * Math.min(1, base + 0.16 * (roll(name + Math.floor(clock / 20)) - 0.5)))
}
export interface Ride {
  id: string
  at: number
  from: string
  to: string
  mins: number
  fee: number
  note: string
}
const ride = (id: string, at: string, from: string, to: string, m: number, fee = 0, note = ''): Ride => ({ id, at: clockOf(at), from, to, mins: m, fee, note })
export const RIDES: Ride[] = [
  ride('r0909', '2026-09-09 15:46', '第三教学楼 C 座门前', '东区 9 号楼门前', 16),
  ride('r0911', '2026-09-11 18:02', '第五教学楼门前', '体育馆南侧', 6),
  ride('r0913', '2026-09-13 15:20', '东区 9 号楼门前', '东门外人行道', 5, 2, '校外还车'),
  ride('r0916', '2026-09-16 15:44', '第三教学楼 C 座门前', '东区 9 号楼门前', 17, 2, '非停车区还车'),
  ride('r0918', '2026-09-18 17:58', '第一教学楼门前', '中区 2 号楼门前', 7),
  ride('r0923', '2026-09-23 15:42', '第三教学楼 C 座门前', '东区 9 号楼门前', 16),
]
export const rides = (w: Pick<World, 'clock'>) => RIDES.filter((r) => r.at + r.mins <= w.clock).sort((a, b) => b.at - a.at)
/** 只有 9 月 16 日那一笔是定位漂移 */
const DRIFT = 'r0916'
export function appeals(w: Pick<World, 'acts' | 'clock'>) {
  return of(w, 'campus.bike.appeal').map((a) => {
    const done = soon(a.at, a.id, 60, 150)
    const good = a.ride === DRIFT
    return { ...a, done, good, open: done > w.clock, reply: good ? '还车位置在东区 9 号楼停车框内，车载定位偏了 11 米。调度费 2.00 元已退回校园卡。' : '还车位置在东门外人行道，不在校内停车框范围。调度费不退。' }
  })
}
