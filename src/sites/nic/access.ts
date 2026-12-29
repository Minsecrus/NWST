import { T } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { runsAs } from '@/sites/www/cal'
import { BLOCKS } from '@/sites/jw/courses'
import { taken } from '@/world/courses'
import { of, type World } from '@/world/ledger'
import { clockOf, dateText } from '@/world/time'

export interface Device {
  id: string
  name: string
  kind: string
  mac: string
  ip: string
  /** 随机地址：系统认不出是同一台手机 */
  random?: boolean
}
export const DEVICES: Device[] = [
  { id: 'pc', name: '电脑', kind: '笔记本', mac: '3C:9C:0F:5A:21:7E', ip: '10.36.41.17' },
  { id: 'phone', name: '手机', kind: '手机', mac: '9E:41:C7:08:B3:60', ip: '10.36.40.203', random: true },
  { id: 'old', name: '手机', kind: '手机', mac: 'DA:17:5E:92:44:0B', ip: '10.35.118.90', random: true },
  { id: 'pad', name: '平板', kind: '平板', mac: '84:A8:E4:3D:17:C9', ip: '10.36.40.66' },
]
export const LIMIT = 5
const DORM = '东区学生公寓 9 号楼四层'
const CANTEEN = '东区食堂一层'

/** 教室号 → 接入点所在的楼层 */
export function floorOf(room: string) {
  const n = ['', '一', '二', '三', '四', '五', '六']
  const m = /^3([ABC])(\d)/.exec(room)
  if (m) return `第三教学楼 ${m[1]} 座${n[+m[2]]}层`
  if (/^[125]\d{3}$/.test(room)) return `第${{ 1: '一', 2: '二', 5: '五' }[room[0]]}教学楼${n[+room[1]]}层`
  return room
}
export interface Stay {
  from: number
  to: number
  place: string
  /** 有电脑的时候：上机、实验和晚上 */
  pc: boolean
}
const mins = (hm: string) => +hm.split(':')[0] * 60 + +hm.split(':')[1]

/** 某一天人在哪儿，由课表推出来。day 为当天 0 点的时钟 */
export function stays(w: World, day: number): Stay[] {
  const date = dateText(day)
  const run = runsAs(date)
  const out: Stay[] = []
  const put = (a: number, b: number, place: string, pc = false) => b > a && out.push({ from: day + a, to: day + b, place, pc })
  const slots = run ? taken(w).flatMap((c) => c.slots.filter((s) => s.day === run && s.weeks === undefined).map((s) => ({ ...s, code: c.code }))) : []
  const class_ = slots.map((s) => {
    const a = mins(BLOCKS.find((b) => s.from >= b.from && s.from <= b.to)!.time[0])
    const z = mins(BLOCKS.find((b) => s.to >= b.from && s.to <= b.to)!.time[1])
    return { a: a - 6, z: z + 4, place: floorOf(s.room), pc: /机|实验/.test(s.note ?? '') || s.code.startsWith('CS') }
  }).sort((x, y) => x.a - y.a)
  let t = 0
  // 课与课之间：饭点去食堂，其余回宿舍；间隔不到半小时就在路上，不算
  const home = (a: number, z: number) => z - a > 12 && put(a, z, DORM, true)
  const fill = (until: number) => {
    for (const meal of [735, 1075]) {
      const a = Math.max(meal, t)
      if (a > meal + 60 || until < a + 30) continue
      home(t, a - 8)
      put(a, a + 26, CANTEEN)
      t = a + 34
    }
    if (until - t >= 30) home(t, until - 12)
    t = until
  }
  for (const c of class_) {
    fill(c.a)
    put(c.a, c.z, c.place, c.pc)
    t = c.z + 12
  }
  fill(1440 + 12)
  // 周四傍晚：先到中心绿地，下井以后什么也收不到，直到上来
  const [walk, under, up] = [T(4, '18:46'), T(4, '19:20'), T(4, '21:06')]
  if (day === T(4, '00:00')) {
    const kept = out.filter((s) => s.from < walk).map((s) => ({ ...s, to: Math.min(s.to, walk - 6) }))
    return [...kept, { from: walk, to: under, place: '中区室外 AP-M-107', pc: true }, { from: up, to: day + 1440, place: '中区室外 AP-M-107', pc: true }]
  }
  return out
}

export interface Session {
  dev: Device
  from: number
  /** 还连着的没有 */
  to?: number
  place: string
  ip: string
}
/** 某一天的接入记录，新的在前 */
export function sessions(w: World, day: number): Session[] {
  const [pc, phone, old, pad] = DEVICES
  const out: Session[] = []
  // 九月十九日早上换过一次随机地址，之前的手机记录都在旧地址名下
  const swap = clockOf('2026-09-19 08:12')
  for (const s of stays(w, day)) {
    if (s.from > w.clock) break
    const to = s.to <= w.clock ? s.to : undefined
    const cut = (dev: Device, from: number) => {
      const off = kicked(w, dev.id, from, to ?? w.clock)
      out.push({ dev, from, to: off ?? to, place: s.place, ip: dev.ip })
    }
    cut(s.from < swap ? old : phone, s.from)
    if (s.pc) cut(pc, s.from + 4)
  }
  if (runsAs(dateText(day)) === 3) out.push({ dev: pad, from: day + mins('13:56'), to: day + mins('15:37'), place: floorOf('3C302'), ip: pad.ip })
  if (day === T(4, '00:00') && w.clock >= T(4, '21:06')) out.push({ dev: pc, from: T(4, '19:20'), to: T(4, '21:06'), place: '有线，端口未登记', ip: LAB.oldIp })
  return out.filter((s) => s.from <= w.clock && (s.to ?? Infinity) > s.from).sort((a, b) => b.from - a.from)
}
const kicked = (w: World, dev: string, from: number, to: number) => of(w, 'nic.kick').find((k) => k.dev === dev && k.at >= from && k.at <= to)?.at

export interface Online {
  dev: Device
  name: string
  place: string
  since: number
}
/** 此刻占着名额的设备。old 是换随机地址以前留下的，没有人下线它就一直占着 */
export function online(w: World): Online[] {
  const names = new Map(of(w, 'nic.alias').map((a) => [a.dev, a.name]))
  const off = (id: string, since: number) => of(w, 'nic.kick').some((k) => k.dev === id && k.at >= since)
  const day = Math.floor(w.clock / 1440) * 1440
  const here = stays(w, day).filter((s) => s.from <= w.clock).at(-1) ?? { from: day, place: DORM, to: 0, pc: true }
  const at: Record<string, [string, number]> = {
    pc: [here.place, here.from],
    phone: [here.place, here.from],
    old: ['东区图书馆三层', clockOf('2026-09-18 19:46')],
    pad: [DORM, clockOf('2026-09-20 22:51')],
  }
  return DEVICES.filter((d) => {
    const [, since] = at[d.id]
    // 手机被下线以后，走到下一个地方会自己连上
    return !off(d.id, since) || d.id === 'pc'
  }).map((dev) => ({ dev, name: names.get(dev.id) ?? dev.name, place: at[dev.id][0], since: at[dev.id][1] }))
}

const hash = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h ^= h >>> 13
  return (Math.imul(h, 2246822519) >>> 0) / 4294967296
}
/** 每月外网用量，超过以后限速，不收费 */
export const QUOTA = 120
export interface Use {
  date: string
  /** GB */
  out: number
  up: number
  inner: number
}
export function usage(w: World, days: number): Use[] {
  const today = Math.floor(w.clock / 1440)
  return Array.from({ length: days }, (_, i) => {
    const day = (today - i) * 1440
    const date = dateText(day)
    const part = i ? 1 : (w.clock - day) / 1440
    const weekend = [0, 6].includes(new Date(date).getUTCDay())
    // 九月五日以前在军训，白天没有人上网
    const camp = date < '2026-09-06' ? 0.35 : 1
    const k = (weekend ? 1.7 : 1) * camp * part
    return { date, out: +((1.4 + 4.2 * hash('o' + date) ** 1.6) * k).toFixed(2), up: +((0.1 + 0.5 * hash('u' + date)) * k).toFixed(2), inner: +((0.2 + 9 * hash('i' + date) ** 5) * k).toFixed(2) }
  }).filter((u) => u.date >= '2026-08-22')
}
