import { of, type World } from '@/world/ledger'
import { outbox } from '@/world/mail'
import { ME } from '@/world/me'
import { clockOf, office } from '@/world/time'
import { between, dayNo, dayOf, minOf, roll } from './util'

export const ROOM = '9 号楼 412'
export const MATES = ['何宇轩', '邓皓天', '方景明']
export const FREE_POWER = 40
export const POWER_PRICE = 0.56
export const FREE_WATER = 12
export const WATER_PRICE = 3.2
const IN = dayNo('2026-08-22')
const FIRST = dayNo('2026-09-01')

/** 某天用了多少度。八月底热，空调整夜开；军训时白天没人 */
export function powerOf(d: number) {
  if (d < IN) return 0
  const heat = d < FIRST ? 4.4 : d < dayNo('2026-09-12') ? 4.4 : d < 0 ? 3.6 : 3.1
  return +(heat * (0.78 + 0.44 * roll('power' + d)) + (((d % 7) + 7) % 7 >= 5 ? 0.6 : 0)).toFixed(2)
}
export const waterOf = (d: number) => (d < IN ? 0 : +(0.3 * (0.7 + 0.6 * roll('water' + d))).toFixed(2))
/** 当天到此刻用掉的比例：夜里和晚上多，白天少 */
const part = (m: number) => (m < 480 ? 0.38 * (m / 480) : m < 1080 ? 0.38 + 0.17 * ((m - 480) / 600) : 0.55 + 0.45 * ((m - 1080) / 360))

export interface Usage {
  /** 本月到此刻 */
  power: number
  water: number
  /** 预存款余额 */
  left: number
  /** 按近一周的用法还能用几天 */
  days: number
}
export interface Paid {
  at: number
  who: string
  amount: number
}
const PAID: Paid[] = [
  { at: clockOf('2026-08-30 21:14'), who: MATES[0], amount: 20 },
  { at: clockOf('2026-09-12 19:47'), who: ME.name, amount: 20 },
]
/** 室友看见快没电了会交，前提是我没有交 */
const RESCUE = clockOf('2026-09-23 20:31')

export function payments(w: Pick<World, 'acts' | 'clock'>): Paid[] {
  const mine = of(w, 'campus.dorm.pay').map((a) => ({ at: a.at, who: ME.name as string, amount: a.amount }))
  const all = [...PAID, ...mine]
  if (!mine.some((p) => p.at < RESCUE)) all.push({ at: RESCUE, who: MATES[2], amount: 30 })
  return all.filter((p) => p.at <= w.clock).sort((a, b) => b.at - a.at)
}
/** 每月先扣免费的 40 度，超出部分从预存款里扣 */
function spent(at: number) {
  let cost = 0
  let month = 0
  let sum = 0
  for (let d = IN; d <= dayOf(at); d++) {
    if (d === IN || d === FIRST) month = 0
    const use = powerOf(d) * (d === dayOf(at) ? part(minOf(at)) : 1)
    const over = Math.max(0, month + use - FREE_POWER) - Math.max(0, month - FREE_POWER)
    month += use
    cost += over * POWER_PRICE
    sum = month
  }
  return { cost, month: sum }
}
export function usage(w: Pick<World, 'acts' | 'clock'>, at = w.clock): Usage {
  const { cost, month } = spent(at)
  const paid = payments({ ...w, clock: at }).reduce((n, p) => n + p.amount, 0)
  let water = 0
  for (let d = Math.max(IN, FIRST); d <= dayOf(at); d++) water += waterOf(d) * (d === dayOf(at) ? part(minOf(at)) : 1)
  const week = Array.from({ length: 7 }, (_, i) => powerOf(dayOf(at) - 1 - i)).reduce((a, b) => a + b) / 7
  const left = paid - cost
  return { power: month, water, left, days: Math.max(0, Math.floor(left / POWER_PRICE / week)) }
}

/** 9 号楼门禁记下的晚归 */
export const LATE = [
  { id: 'late.0911', at: clockOf('2026-09-11 22:46') },
  { id: 'late.0917', at: clockOf('2026-09-17 22:52') },
]

export type Away = '留校' | '离校' | '外出过夜'
export interface Trip {
  id: string
  at: number
  kind: Away
  where: string
  from: string
  to: string
  by: string
  /** 报备之后辅导员看到的时刻 */
  ok: number
  state: '待辅导员确认' | '已登记' | '已撤回'
}
/** 中秋离校登记。直接回了辅导员邮件的，辅导员会代录进来 */
export function trips(w: World): Trip[] {
  const gone = new Set(of(w, 'campus.trip.undo').map((a) => a.trip))
  const mine: Trip[] = of(w, 'campus.trip.new').map((a) => {
    const ok = a.kind === '留校' ? a.at : office(a.at, between(a.id, 18, 75))
    return { id: a.id, at: a.at, kind: a.kind, where: a.where, from: a.from, to: a.to, by: '本人', ok, state: gone.has(a.id) ? '已撤回' : ok <= w.clock ? '已登记' : '待辅导员确认' }
  })
  for (const m of outbox(w)) {
    if (!m.to.includes('xlfang@') || !(m.re === 'leave' || /留校|离校|中秋/.test(m.subject + m.body))) continue
    const ok = office(m.at, 35)
    if (ok > w.clock) continue
    const stay = /留校|不回|不走/.test(m.body)
    mine.push({ id: 'mail.' + m.id, at: ok, kind: stay ? '留校' : '离校', where: stay ? '' : m.body.replace(/\s+/g, ' ').slice(0, 40), from: stay ? '' : '2026-09-25', to: stay ? '' : '2026-09-27', by: `${ME.counselor}代录`, ok, state: '已登记' })
  }
  // 在校聊里跟辅导员说过的
  const told = w.flags.leave as { at: number; kind: '留校' | '离校'; where: string } | undefined
  if (told) mine.push({ id: 'chat.leave', at: told.at, kind: told.kind, where: told.where, from: told.kind === '留校' ? '' : '2026-09-25', to: told.kind === '留校' ? '' : '2026-09-27', by: `${ME.counselor}代录`, ok: told.at, state: '已登记' })
  return mine.sort((a, b) => b.at - a.at)
}
