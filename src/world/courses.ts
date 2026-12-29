import type { Slot } from '@/sites/jw/courses'
import { act, of, type World } from './ledger'

export interface Taken {
  code: string
  name: string
  teacher: string
  credit: number
  kind: '通修' | '专业' | '通识' | '体育'
  slots: Slot[]
}
const at = (day: number, from: number, to: number, room: string, note?: string): Slot => ({ day, from, to, room, ...(note ? { note } : {}) })
/** 开学时已经在课表上的课。CS1000A.00 不在这里：没有人选过它 */
export const START: Taken[] = [
  { code: 'MATH1001.03', name: '数学分析 A1', teacher: '顾怀谨', credit: 5, kind: '通修', slots: [at(1, 1, 2, '2101'), at(3, 3, 5, '2101'), at(7, 11, 12, '2104', '习题课')] },
  { code: 'PHYS1001A.01', name: '力学 A', teacher: '秦越', credit: 4, kind: '通修', slots: [at(2, 1, 2, '2203'), at(4, 1, 2, '2203')] },
  { code: 'CS1001A.02', name: '计算机程序设计 A', teacher: '魏承中', credit: 4, kind: '通修', slots: [at(2, 3, 5, '5201'), at(5, 1, 2, '5304', '上机')] },
  { code: 'CS1002A.01', name: '计算系统概论 A', teacher: '安知夏', credit: 4, kind: '通修', slots: [at(1, 6, 7, '5306', '实验'), at(4, 3, 5, '5105')] },
  { code: 'MARX1001.07', name: '思想道德与法治', teacher: '胡秀兰', credit: 3, kind: '通修', slots: [at(5, 3, 5, '1203')] },
  { code: 'ENGL1001.18', name: '大学英语（一）', teacher: '冯婧', credit: 2, kind: '通修', slots: [at(3, 6, 7, '3C302')] },
  { code: 'PE1001.26', name: '体育（一）', teacher: '仇大勇', credit: 1, kind: '体育', slots: [at(2, 6, 7, '体育馆', '太极拳')] },
]

declare module './ledger' {
  interface ActMap {
    /** 候补一门满员的课。due 是排到的时刻，排不到为 null；提交时就由余量推算出来，别的站不用加载开课目录 */
    'jw.wait': Taken & { ahead: number; due: number | null }
    'jw.unwait': { wait: string }
    /** 体育项目调剂工单。due 是体育教学部答复的时刻，ok 是那时有没有空位 */
    'jw.swap': { text: string; from: Pick<Taken, 'code' | 'name' | 'teacher'>; to: Taken; due: number; ok: boolean }
    /** 撤回还没有答复的工单 */
    'jw.recall': { ticket: string }
  }
}

/** 选上一门课 */
export const enroll = (c: Taken) => act('jw.add', c)
export const quit = (c: Pick<Taken, 'code' | 'name' | 'teacher'>) => act('jw.drop', { code: c.code, name: c.name, teacher: c.teacher })

type W = Pick<World, 'acts' | 'clock'>

/** 候补着的，以及已经排到的。撤销只在排到以前有效 */
export function waits(w: W) {
  const off = of(w, 'jw.unwait')
  return of(w, 'jw.wait').map((a) => {
    const gone = off.find((x) => x.wait === a.id)
    const got = a.due !== null && a.due <= w.clock && !(gone && gone.at < a.due)
    return { ...a, got, gone: !got && !!gone }
  })
}

/** 已经办成的体育调剂 */
export const swapped = (w: W) => {
  const off = of(w, 'jw.recall')
  return of(w, 'jw.swap').filter((a) => a.ok && a.due <= w.clock && !off.some((x) => x.ticket === a.id && x.at < a.due))
}

/** 此刻选着的课 */
export function taken(w: W): Taken[] {
  // 同一分钟里先算排到的，再算自己点的
  const steps = [
    ...swapped(w).flatMap((x) => [{ at: x.due, add: false, c: x.from as Taken }, { at: x.due, add: true, c: x.to }]),
    ...waits(w).filter((x) => x.got).map((x) => ({ at: x.due!, add: true, c: x as Taken })),
    ...of(w, 'jw.add', 'jw.drop').map((a) => ({ at: a.at, add: a.k === 'jw.add', c: a as unknown as Taken })),
  ].sort((a, b) => a.at - b.at)
  let out = START
  for (const { add, c } of steps) {
    out = out.filter((x) => x.code !== c.code)
    if (add) out = [...out, { code: c.code, name: c.name, teacher: c.teacher, credit: c.credit ?? 0, kind: c.kind ?? '通识', slots: c.slots ?? [] }]
  }
  return out
}
