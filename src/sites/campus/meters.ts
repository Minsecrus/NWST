import { POWER } from '@/kernel/facts'
import { T } from '@/kernel/clock'

/** 每 10 分钟一个点。时间一律用游戏时钟（自 2026-09-21 00:00 起的分钟数），过去为负。 */
export const SLOT = 10
const DAY = 1440
export const at = (iso: string) => (Date.parse(iso.replace(' ', 'T') + ':00+08:00') - Date.parse('2026-09-21T00:00:00+08:00')) / 60000

const TERM = at('2026-09-07 00:00')
const MOVE_IN = at('2026-08-22 08:00')
export const WOKE = at(POWER.wokeAt)
const GATE = T(4, '19:00')

type Shape = (h: number, dow: number, t: number) => number

/** 停电、跳闸。part 是只断了其中一条支路的一部分：哪条支路，断掉它的几成 */
interface Off {
  from: string
  to: string
  why: string
  part?: [sub: string, cut: number]
}
/** 下级支路和它大致占的份额 */
export interface Sub {
  id: string
  name: string
  share: number
}
export type Zone = '东区' | '西区' | '中区'
export interface Meter {
  id: string
  name: string
  zone: Zone
  alarm: number
  /** 基载与峰值，千瓦 */
  low: number
  high: number
  shape: Shape
  off?: Off[]
  subs: Sub[]
  /** 自己就是一条支路时，上级电表和份额 */
  up?: { id: string; share: number }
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

const pool: Shape = (h, d, t) => (t >= MOVE_IN ? 1 : 0.7) * (0.35 + 0.65 * ease(h, 13.5, 20.8, 1.2)) * (d < 5 ? 1 : 1.1)

const TEACH: [string, number][] = [['照明插座', 0.52], ['空调', 0.38], ['电梯、水泵', 0.1]]
const NOLIFT: [string, number][] = [['照明插座', 0.58], ['空调', 0.42]]
const LAB: [string, number][] = [['实验设备', 0.46], ['空调、通风', 0.34], ['照明插座', 0.16], ['电梯、水泵', 0.04]]
const FOOD: [string, number][] = [['灶具、蒸箱', 0.44], ['排烟风机', 0.18], ['冷库', 0.16], ['照明空调', 0.22]]
/** 每栋楼用电略有多少之分 */
const halls = (n: number, name = (i: number) => `${i} 号楼`): [string, number][] => Array.from({ length: n }, (_, i) => [name(i + 1), 1 + 0.16 * Math.sin((i + 1) * 2.4)])

export const VENT = 'M0419'
const meter = (id: string, name: string, alarm: number, low: number, high: number, shape: Shape, subs: [string, number][] = [], off?: Off[]): Meter => {
  const sum = subs.reduce((n, x) => n + x[1], 0)
  return { id, name, zone: ({ E: '东区', W: '西区', M: '中区' } as const)[id[0] as 'E'], alarm, low, high, shape, off, subs: subs.map(([n, k], i) => ({ id: `${id}-${i + 1}`, name: n, share: k / sum })) }
}
export const METERS: Meter[] = [
  meter('E0101', '第一教学楼', 160, 11, 104, teach, NOLIFT),
  meter('E0102', '第二教学楼', 200, 14, 138, teach, [['照明插座', 0.46], ['空调', 0.34], ['公共机房', 0.16], ['水泵', 0.04]], [{ from: '2026-08-12 08:30', to: '2026-08-12 15:00', why: '低压柜检修' }]),
  meter('E0105', '第五教学楼', 260, 19, 187, teach, TEACH),
  meter('E0110', '东区图书馆', 320, 32, 226, library, [['照明插座', 0.44], ['空调', 0.42], ['密集书库除湿', 0.06], ['电梯', 0.08]]),
  meter('E0114', '东区行政楼', 120, 8, 71, office, TEACH),
  meter('E0115', '文科楼', 90, 6, 48, office, TEACH),
  meter('E0116', '化学与材料楼', 340, 46, 188, lab, LAB),
  meter('E0117', '研究生活动中心', 60, 4, 31, gym, NOLIFT),
  meter('E0118', '东区新科研楼', 620, 92, 386, lab, LAB),
  meter('E0119', '数学楼', 70, 5, 36, office, NOLIFT),
  meter('E0120', '生物楼', 260, 52, 141, lab, [['实验设备', 0.4], ['低温冰箱', 0.22], ['空调、通风', 0.28], ['照明插座', 0.1]]),
  meter('E0121', '东区食堂', 300, 24, 214, canteen, FOOD),
  meter('E0122', '游泳馆', 180, 22, 104, pool, [['水处理、加热', 0.7], ['照明通风', 0.3]]),
  meter('E0123', '校医院', 110, 16, 58, office, [['照明空调', 0.62], ['医疗设备', 0.38]]),
  meter('E0130', '东区学生公寓', 480, 40, 365, dorm, halls(10)),
  meter('E0131', '研究生公寓', 160, 14, 112, dorm, halls(3)),
  meter('E0141', '东区路灯回路', 30, 0, 18.6, lamps),
  meter('W0301', '第三教学楼 A 座', 180, 12, 118, teach, TEACH),
  meter('W0302', '第三教学楼 B 座', 180, 12, 109, teach, TEACH, [{ from: '2026-08-19 09:00', to: '2026-08-20 17:30', why: '更换电梯曳引机' }]),
  meter('W0303', '第三教学楼 C 座', 160, 10, 92, teach, TEACH),
  meter('W0310', '物理实验楼', 400, 61, 243, lab, LAB),
  meter('W0312', '工科实验楼', 520, 74, 318, lab, LAB),
  meter('W0313', '信息楼', 280, 38, 166, lab, LAB),
  meter('W0314', '工程训练中心', 240, 9, 132, office, [['机床', 0.6], ['照明空调', 0.4]]),
  meter('W0315', '地空楼', 90, 7, 44, office, TEACH),
  meter('W0321', '西区食堂', 260, 19, 176, canteen, FOOD),
  meter('W0330', '西区学生公寓', 560, 52, 421, dorm, halls(12), [{ from: '2026-09-05 13:10', to: '2026-09-05 13:50', why: '3 号楼四层过载跳闸', part: ['W0330-3', 0.34] }]),
  meter('W0350', '一〇八算力机房', 900, 584, 640, steady, [['服务器', 0.74], ['精密空调', 0.24], ['照明', 0.02]]),
  meter('M0401', '体育馆', 220, 9, 148, gym, [['场馆照明', 0.5], ['空调', 0.42], ['健身房', 0.08]]),
  meter('M0411', '中区本科生公寓', 420, 28, 292, dorm, halls(4)),
  meter('M0412', '生活服务楼', 150, 14, 96, canteen, [['中区餐厅', 0.66], ['超市', 0.24], ['照明空调', 0.1]]),
  meter('M0415', '中区停车场充电桩', 90, 6, 47, charge),
  meter(VENT, '中区人防及 4 号排风亭', POWER.alarm, POWER.idle, POWER.idle, steady),
  meter('M0422', '中区绿化灌溉泵', 12, 0, 5.5, sprinkler),
]
/** 支路也能当电表用 */
export function meterOf(id: string | null): Meter | undefined {
  if (!id) return
  const m = METERS.find((x) => x.id === id.split('-')[0])
  const sub = m?.subs.find((x) => x.id === id)
  return id === m?.id ? m : m && sub ? { ...m, id: sub.id, name: `${m.name} ${sub.name}`, alarm: Math.ceil((m.alarm * sub.share * 1.2) / 5) * 5, subs: [], up: { id: m.id, share: sub.share } } : undefined
}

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
  if (m.up) {
    const top = METERS.find((x) => x.id === m.up!.id)!
    const all = top.subs.reduce((n, x) => n + x.share * wave(x.id, t), 0)
    return whole(top, t) * ((m.up.share * wave(m.id, t)) / all) * cut(m, t)
  }
  return whole(m, t) * cut(m, t)
}
const wave = (id: string, t: number) => 1 + 0.14 * drift(id, t, 240) + 0.05 * noise(id, t / SLOT)
/** 断电的时候还剩几成 */
function cut(m: Meter, t: number) {
  const o = m.off?.find((x) => t >= at(x.from) && t < at(x.to))
  if (!o) return 1
  if (!o.part) return 0
  if (m.up) return m.id === o.part[0] ? 1 - o.part[1] : 1
  return 1 - o.part[1] * m.subs.find((x) => x.id === o.part![0])!.share
}
function whole(m: Meter, t: number) {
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
  const out: Entry[] = (m.off ?? []).filter((o) => !o.part || !m.up || m.id === o.part[0]).flatMap((o) => {
    const [a, b] = [at(o.from), at(o.to)]
    if (!o.part) return [{ t: a, change: '断电', note: o.why }, { t: b, change: '恢复供电', note: '' }]
    const [before, after] = [level(m, a - SLOT, clock, ending), level(m, b, clock, ending)]
    return [
      { t: a, change: `${kw(before)} → ${kw(before * cut(m, a))} kW`, note: o.why },
      { t: b, change: `${kw(after * cut(m, a))} → ${kw(after)} kW`, note: '合闸恢复' },
    ]
  })
  if (m.id === VENT) {
    out.push({ t: WOKE, change: `${kw(POWER.idle)} → ${kw(POWER.awake)} kW`, note: `持续超过 72 小时，低于告警线 ${POWER.alarm} kW，未推送` })
    if (clock >= GATE) out.push({ t: GATE, change: `${kw(POWER.awake)} → ${kw(POWER.session)} kW`, note: `低于告警线 ${POWER.alarm} kW，未推送` })
    if (clock >= GATE && ending) out.push({ t: endAt(clock), change: `${kw(POWER.session)} → ${kw(ending === 'HALT' ? POWER.idle : POWER.awake)} kW`, note: '' })
  }
  return out.sort((a, b) => b.t - a.t)
}
