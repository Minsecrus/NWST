import { T } from '@/kernel/clock'
import type { Offer } from '@/world/catalog'

/**
 * 通识选修第二轮的余量。每 15 分钟可能有人选、有人退，全由课堂号推出来，什么时候看都一样。
 * 满了以后再来的人排队候补，有人退就由队头补上。
 */
export const OPEN = T(1, '09:40')
/** 9 月 27 日 24:00 */
export const CLOSE = 7 * 1440
const STEP = 15
const N = Math.floor((CLOSE - OPEN) / STEP)
/** 队伍最长排这么多人 */
export const LINE = 20

function roll(text: string) {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
/** 按抢手程度：每一刻钟有人来选、有人退课的可能 */
const COME = [0.02, 0.05, 0.07, 0.09]
const LEAVE = [0.01, 0.014, 0.026, 0.036]

interface Line {
  taken: number[]
  queue: number[]
  /** 有人退课的时刻 */
  outs: number[]
}
const cache = new Map<string, Line>()
function line(o: Offer): Line {
  const old = cache.get(o.code)
  if (old) return old
  const heat = o.heat ?? 0
  let taken = o.taken
  let queue = taken >= o.cap ? 1 + Math.floor(roll(o.code + 'q') * 6) : 0
  // 班越小，越少有人退
  const leave = LEAVE[heat] * Math.min(1, Math.max(0.4, o.cap / 80))
  const out: Line = { taken: [taken], queue: [queue], outs: [] }
  for (let k = 1; k <= N; k++) {
    const t = OPEN + k * STEP
    const m = t % 1440
    if (m >= 450) {
      // 退课的多半在晚上十点以后
      if (roll(`${o.code}-${k}`) < leave * (m >= 1320 ? 5 : 1)) {
        out.outs.push(t)
        if (queue) queue--
        else taken--
      }
      if (roll(`${o.code}+${k}`) < COME[heat]) {
        if (taken < o.cap) taken++
        else if (queue < LINE) queue++
      }
    }
    out.taken.push(taken)
    out.queue.push(queue)
  }
  cache.set(o.code, out)
  return out
}
const at = (clock: number) => Math.min(N, Math.max(0, Math.floor((clock - OPEN) / STEP)))

/** 别的课补退选已经结束，人数不再变 */
export const seats = (o: Offer, clock: number) => (o.kind === '通识' ? { taken: line(o).taken[at(clock)], queue: line(o).queue[at(clock)] } : peSeats(o, clock))
export const left = (o: Offer, clock: number) => Math.max(0, o.cap - seats(o, clock).taken)

/** 从 clock 起排在 ahead 个人后面，什么时候轮到；到截止还轮不到是 null */
export const turn = (o: Offer, clock: number, ahead: number) => line(o).outs.filter((t) => t > clock)[ahead] ?? null
/** 排队以后前面还剩几个人 */
export const ahead = (o: Offer, since: number, start: number, clock: number) => Math.max(0, start - line(o).outs.filter((t) => t > since && t <= clock).length)

/** 体育第三周可以调剂。有个羽毛球班周二晚上退出一人，周三下班前又被人补上 */
const GAP: Record<string, [number, number]> = { 'PE1001.13': [T(2, '22:10'), T(3, '17:05')] }
const peSeats = (o: Offer, clock: number) => {
  const gap = GAP[o.code]
  return { taken: gap && clock >= gap[0] && clock < gap[1] ? o.cap - 1 : o.taken, queue: 0 }
}
