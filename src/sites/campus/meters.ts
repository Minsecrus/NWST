import { POWER } from '@/kernel/facts'
import { T } from '@/kernel/clock'

/** 每 10 分钟一个点。时间一律用游戏时钟（自 2026-09-21 00:00 起的分钟数），过去为负。 */
export const SLOT = 10
const DAY = 1440
export const at = (iso: string) => (Date.parse(iso.replace(' ', 'T') + ':00+08:00') - Date.parse('2026-09-21T00:00:00+08:00')) / 60000

const TERM = at('2026-09-07 00:00')
const MOVE_IN = at('2026-08-29 08:00')
export const WOKE = at(POWER.wokeAt)
const GATE = T(4, '19:00')

type Shape = (h: number, dow: number, t: number) => number

export interface Meter {
  id: string
  name: string
  alarm: number
  /** 基载与峰值，千瓦 */
  low: number
  high: number
  shape: Shape
  /** 停电检修等记录 */
  off?: { from: string; to: string; why: string }[]
}

const ease = (h: number, a: number, b: number, w = 1) => {
  const up = Math.min(Math.max((h - a) / w + 0.5, 0), 1)
  const down = Math.min(Math.max((b - h) / w + 0.5, 0), 1)
  return Math.min(up, down)
}
const inTerm = (t: number) => t >= TERM
const teach: Shape = (h, d, t) => {
  const day = inTerm(t) ? (d < 5 ? 1 : 0.42) : t >= MOVE_IN ? 0.3 : 0.12
  return day * (0.72 * ease(h, 7.6, 22.3, 0.9) + 0.28 * ease(h, 13.5, 17.5, 2.4) - 0.16 * ease(h, 12, 13.8, 0.6))
}
const office: Shape = (h, d) => (d < 5 ? 1 : 0.14) * ease(h, 8.2, 17.8, 1.1)
const library: Shape = (h, d, t) => (inTerm(t) ? (d < 5 ? 1 : 0.85) : 0.45) * (0.8 * ease(h, 7.8, 22.2, 0.8) + 0.2 * ease(h, 13, 18, 3))
const lab: Shape = (h, d) => 0.45 + 0.55 * (d < 5 ? 1 : 0.4) * ease(h, 9, 21.5, 2)
const canteen: Shape = (h, _d, t) => (inTerm(t) ? 1 : t >= MOVE_IN ? 0.7 : 0.22) * Math.max(0.55 * ease(h, 5.6, 8.4, 0.8), ease(h, 9.6, 12.9, 1), 0.9 * ease(h, 15.8, 18.9, 1))
const dorm: Shape = (h, d, t) => (inTerm(t) ? 1 : t >= MOVE_IN ? 0.75 : 0.1) * (h < 7 ? 0.42 : h < 17 ? (d < 5 ? 0.3 : 0.55) : h < 23.2 ? 0.55 + 0.45 * ease(h, 19, 23.2, 2.4) : 0.55)
const gym: Shape = (h, d, t) => (inTerm(t) ? 1 : 0.35) * (0.4 * ease(h, 9, 17, 1.5) + ease(h, 18, 21.6, 1) * (d < 5 ? 1 : 0.7))
const lamps: Shape = (h) => (h > 18.6 || h < 5.5 ? (h > 23 || h < 5.5 ? 0.55 : 1) : 0)
const steady: Shape = () => 0.5
const charge: Shape = (h, _d, t) => (t >= MOVE_IN ? 1 : 0.2) * (0.35 + 0.65 * ease(h, 16.5, 22.6, 1.4))
const sprinkler: Shape = (h, d) => (d % 2 ? 0 : ease(h, 5.2, 7, 0.4))

export const VENT = 'M0419'
export const METERS: Meter[] = [
  { id: 'E0101', name: '第一教学楼', alarm: 160, low: 11, high: 104, shape: teach },
  { id: 'E0102', name: '第二教学楼', alarm: 200, low: 14, high: 138, shape: teach, off: [{ from: '2026-08-12 08:30', to: '2026-08-12 15:00', why: '低压柜检修' }] },
  { id: 'E0105', name: '第五教学楼', alarm: 260, low: 19, high: 187, shape: teach },
  { id: 'E0110', name: '东区图书馆', alarm: 320, low: 32, high: 226, shape: library },
  { id: 'E0114', name: '东区行政楼', alarm: 120, low: 8, high: 71, shape: office },
  { id: 'E0121', name: '东区食堂', alarm: 300, low: 24, high: 214, shape: canteen },
  { id: 'E0130', name: '东区学生公寓', alarm: 480, low: 40, high: 365, shape: dorm },
  { id: 'E0141', name: '东区路灯回路', alarm: 30, low: 0, high: 18.6, shape: lamps },
  { id: 'W0301', name: '第三教学楼 A 座', alarm: 180, low: 12, high: 118, shape: teach },
  { id: 'W0302', name: '第三教学楼 B 座', alarm: 180, low: 12, high: 109, shape: teach, off: [{ from: '2026-08-19 09:00', to: '2026-08-20 17:30', why: '更换电梯曳引机' }] },
  { id: 'W0303', name: '第三教学楼 C 座', alarm: 160, low: 10, high: 92, shape: teach },
  { id: 'W0310', name: '物理实验楼', alarm: 400, low: 61, high: 243, shape: lab },
  { id: 'W0312', name: '工科实验楼', alarm: 520, low: 74, high: 318, shape: lab },
  { id: 'W0321', name: '西区食堂', alarm: 260, low: 19, high: 176, shape: canteen },
  { id: 'W0330', name: '西区学生公寓', alarm: 560, low: 52, high: 421, shape: dorm, off: [{ from: '2026-09-05 13:10', to: '2026-09-05 13:50', why: '3 号楼过载跳闸' }] },
  { id: 'W0350', name: '一〇八算力机房', alarm: 900, low: 584, high: 640, shape: steady },
  { id: 'M0401', name: '体育馆', alarm: 220, low: 9, high: 148, shape: gym },
  { id: 'M0411', name: '中区本科生公寓', alarm: 420, low: 28, high: 292, shape: dorm },
  { id: 'M0415', name: '中区停车场充电桩', alarm: 90, low: 6, high: 47, shape: charge },
  { id: VENT, name: '中区人防及 4 号排风亭', alarm: POWER.alarm, low: POWER.idle, high: POWER.idle, shape: steady },
  { id: 'M0422', name: '中区绿化灌溉泵', alarm: 12, low: 0, high: 5.5, shape: sprinkler },
]

/** 确定性噪声，-1 到 1 */
const noise = (id: string, n: number) => {
  let h = 2166136261
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h = Math.imul(h ^ n, 2654435761)
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  h ^= h >>> 13
  return (h >>> 0) / 2147483648 - 1
}
/** 小时级起伏在相邻两点间插值，曲线不会跳 */
const drift = (id: string, t: number, span: number) => {
  const k = Math.floor(t / span)
  const f = t / span - k
  return noise(id + span, k) * (1 - f) + noise(id + span, k + 1) * f
}

export type Ending = 'HALT' | 'PASS' | undefined
/** 处置生效的时刻：当晚离场之后，不会晚于现在 */
const endAt = (now: number) => Math.max(GATE + 60, Math.min(T(4, '20:40'), now - 10))

export function level(m: Meter, t: number, now: number, ending: Ending): number {
  if (m.id === VENT) {
    let p: number = t < WOKE ? POWER.idle : POWER.awake
    if (t >= GATE) p = ending && t >= endAt(now) ? (ending === 'HALT' ? POWER.idle : POWER.awake) : POWER.session
    return Math.max(0, p + 0.018 * noise(m.id, t / SLOT) + 0.022 * drift(m.id, t, 180))
  }
  if (m.off?.some((o) => t >= at(o.from) && t < at(o.to))) return 0
  const dow = ((Math.floor(t / DAY) % 7) + 7) % 7
  const h = (((t % DAY) + DAY) % DAY) / 60
  const on = m.shape(h, dow, t)
  const hot = 1 + 0.09 * drift(m.id, t, 1440 * 2)
  const v = m.low + (m.high - m.low) * on * hot
  return Math.max(0, v * (1 + 0.035 * drift(m.id, t, 90) + 0.03 * noise(m.id, t / SLOT)))
}

export const nowSlot = (clock: number) => Math.floor(clock / SLOT) * SLOT

export function series(m: Meter, days: number, clock: number, ending: Ending) {
  const end = nowSlot(clock)
  const n = (days * DAY) / SLOT
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = end - (n - i) * SLOT
    return { t, v: level(m, t, clock, ending) }
  })
}

/** 某一段时间的用电量，千瓦时 */
export function energy(m: Meter, from: number, to: number, clock: number, ending: Ending) {
  let sum = 0
  for (let t = from; t < to; t += SLOT) sum += level(m, t, clock, ending)
  return (sum * SLOT) / 60
}

export interface Entry {
  t: number
  change: string
  note: string
}
const kw = (v: number) => v.toFixed(1)
export function entries(m: Meter, clock: number, ending: Ending): Entry[] {
  const out: Entry[] = (m.off ?? []).flatMap((o) => [
    { t: at(o.from), change: '断电', note: o.why },
    { t: at(o.to), change: '恢复供电', note: '' },
  ])
  if (m.id === VENT) {
    out.push({ t: WOKE, change: `${kw(POWER.idle)} → ${kw(POWER.awake)} kW`, note: `持续超过 72 小时，低于告警线 ${POWER.alarm} kW，未推送` })
    if (clock >= GATE) out.push({ t: GATE, change: `${kw(POWER.awake)} → ${kw(POWER.session)} kW`, note: `低于告警线 ${POWER.alarm} kW，未推送` })
    if (clock >= GATE && ending) out.push({ t: endAt(clock), change: `${kw(POWER.session)} → ${kw(ending === 'HALT' ? POWER.idle : POWER.awake)} kW`, note: '' })
  }
  return out.sort((a, b) => b.t - a.t)
}
