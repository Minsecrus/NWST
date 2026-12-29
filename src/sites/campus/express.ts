import { of, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { between, DAY, minOf, roll } from './util'

export const DESKS = { 东区: '东区服务点（东区食堂北侧）', 西区: '西区服务点（西区公寓 6 号楼一层）' } as const
export const OPEN: [number, number] = [540, 1260]
export const openNow = (clock: number) => minOf(clock) >= OPEN[0] && minOf(clock) < OPEN[1]
/** 到件后保管三天，能延长一次，再加三天 */
export const KEEP = 3 * DAY

export interface Parcel {
  id: string
  at: number
  from: string
  what: string
  code: string
  weight: number
}
export const PARCELS: Parcel[] = [
  { id: 'NW7302218846', at: clockOf('2026-09-24 11:18'), from: '陆先生', what: '食品', code: '3-2-7046', weight: 3.4 },
  { id: 'NW7302150093', at: clockOf('2026-09-22 14:05'), from: '城南旧书店', what: '书籍', code: '1-4-3310', weight: 0.9 },
  { id: 'NW7302097715', at: clockOf('2026-09-19 10:42'), from: '晾衣架专营', what: '日用品', code: '2-1-9027', weight: 0.6 },
  { id: 'NW7301984402', at: clockOf('2026-09-08 16:20'), from: '陆先生', what: '衣物', code: '3-1-5518', weight: 2.1 },
  { id: 'NW7301822937', at: clockOf('2026-08-27 12:33'), from: '五金日杂', what: '插线板', code: '2-3-0846', weight: 0.4 },
]
/** 前两件早就取走了 */
const OLD: Record<string, number> = { NW7301984402: clockOf('2026-09-08 18:51'), NW7301822937: clockOf('2026-08-27 19:25') }

export type ParcelState = '待取' | '已取' | '已退回' | '代取中'
export function parcels(w: Pick<World, 'acts' | 'clock'>) {
  const took = new Map(of(w, 'campus.parcel.take').map((a) => [a.parcel, a.at]))
  const more = new Set(of(w, 'campus.parcel.extend').map((a) => a.parcel))
  const mate = new Map(of(w, 'campus.parcel.mate').map((a) => [a.parcel, a]))
  return PARCELS.filter((p) => p.at <= w.clock).map((p) => {
    const until = p.at + KEEP * (more.has(p.id) ? 2 : 1)
    const m = mate.get(p.id)
    // 室友晚饭前后去拿
    const by = m && nextOpen(m.at + between(m.id, 40, 190))
    const out = took.get(p.id) ?? OLD[p.id] ?? (by !== undefined && by <= w.clock ? by : undefined)
    const state: ParcelState = out !== undefined ? '已取' : w.clock >= until ? '已退回' : m ? '代取中' : '待取'
    return { ...p, until, out, state, extended: more.has(p.id), mate: m?.who }
  })
}
const nextOpen = (t: number) => {
  const m = minOf(t)
  return m < OPEN[0] ? t - m + OPEN[0] : m >= OPEN[1] ? t - m + DAY + OPEN[0] + 5 : t
}

export const ZONES = { 省内: [8, 2], 省外: [12, 4], 偏远地区: [18, 10] } as const
export type Zone = keyof typeof ZONES
export const postage = (zone: Zone, kg: number) => ZONES[zone][0] + Math.max(0, Math.ceil(kg - 1)) * ZONES[zone][1]
/** 寄出的件一路到了哪 */
export function sent(w: Pick<World, 'acts' | 'clock'>) {
  const undo = new Set(of(w, 'campus.parcel.undo').map((a) => a.parcel))
  return of(w, 'campus.parcel.send')
    .map((a) => {
      const no = 'NW7302' + String(between(a.id, 230000, 499999))
      const got = nextOpen(a.at + between(a.id + 'g', 30, 150))
      const left = Math.floor(got / DAY) * DAY + (minOf(got) < 990 ? 1110 : DAY + 1110)
      const steps: [number, string][] = undo.has(a.id)
        ? [[a.at, '已下单，等待揽收'], [of(w, 'campus.parcel.undo').find((u) => u.parcel === a.id)!.at, '已取消，运费已退']]
        : [[a.at, '已下单，等待揽收'], [got, `${a.from}已揽收`], [left, '离开学校，发往转运中心'], [left + 400 + Math.floor(roll(a.id + 't') * 300), '已到转运中心']]
      return { ...a, no, steps: steps.filter(([t]) => t <= w.clock).reverse(), cancellable: !undo.has(a.id) && w.clock < got }
    })
    .reverse()
}
