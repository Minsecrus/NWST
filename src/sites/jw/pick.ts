import { COURSE } from '@/kernel/facts'
import type { Offer } from '@/world/catalog'
import { taken, waits, type Taken } from '@/world/courses'
import type { World } from '@/world/ledger'
import { ME } from '@/world/me'
import { overlap } from './calendar'
import { GHOST } from './courses'
import { CLOSE } from './seats'

/** 一学期的学分上限，见《本科生选课管理办法》第八条 */
export const LIMIT = 30
/** 已经取得学分的课程 */
export const PASSED = ['MIL1001']

type W = Pick<World, 'acts' | 'clock' | 'flags'>
export const bare = (code: string) => code.split('.')[0]

/** 置入的那一门还在课表上时，它的时间和学分都算数 */
export const ghost = (w: Pick<World, 'flags'>): Taken[] =>
  w.flags.ending ? [] : [{ code: GHOST.code, name: '', teacher: '', credit: Number(COURSE.credit), kind: '专业', slots: GHOST.slots }]

/** 候补着的课也占名额、时间和学分，免得排到了又冲突 */
export const pending = (w: W) => waits(w).filter((x) => !x.got && !x.gone)
export const credits = (w: W) => [...taken(w), ...ghost(w)].reduce((n, c) => n + c.credit, 0)
/** 自己选的通识课 */
export const picked = (w: W) => taken(w).filter((c) => c.kind === '通识')

/** 撞上了哪门课 */
export const clash = (slots: Taken['slots'], w: W, skip = '') => [...taken(w), ...pending(w), ...ghost(w)].find((c) => c.code !== skip && c.slots.some((a) => slots.some((b) => overlap(a, b))))

/** 这门通识课此刻为什么不能选；能选（或能候补）返回 undefined */
export function why(o: Offer, w: W, moduleOf: (code: string) => string | undefined): string | undefined {
  if (w.clock >= CLOSE) return '第二轮已结束'
  const mine = [...picked(w), ...pending(w)]
  if (mine.some((c) => bare(c.code) === bare(o.code))) return '已选本课程的其他课堂'
  if (o.grade && ME.grade > o.grade) return `限 ${o.grade} 级及以前`
  if (o.not?.includes(ME.college)) return `不收${ME.college}学生`
  if (o.need && !o.need.some((c) => PASSED.includes(c))) return '先修课程未修完'
  if (mine.length >= 2) return '本学期已有两门'
  const same = mine.find((c) => moduleOf(c.code) === o.module)
  if (same) return `本模块已选${same.name}`
  const hit = clash(o.slots, w)
  if (hit) return `与 ${hit.name || hit.code} 时间冲突`
  const sum = credits(w) + pending(w).reduce((n, c) => n + c.credit, 0) + o.credit
  if (sum > LIMIT) return `选上后 ${sum.toFixed(1)} 学分，超过上限`
  return undefined
}
export const asTaken = (o: Offer): Taken => ({ code: o.code, name: o.name, teacher: o.teacher, credit: o.credit, kind: o.kind, slots: o.slots })
