import { taken } from '@/world/courses'
import type { World } from '@/world/ledger'
import { granted } from './desk'
import { finals } from './intro'
import { bare } from './pick'

export interface Exam {
  title: string
  kind: '期中' | '期末' | '体测' | '免修考试'
  when: string
  where: string
}
const MID: Record<string, [week: number, how: string]> = { MATH1001: [10, '笔试'], PHYS1001A: [9, '笔试'], CS1001A: [9, '机考'], CS1002A: [9, '笔试'] }
const TODO = '未排'

/** 本学期要考的。期中由任课教师排，期末第 13 周公布 */
export function exams(w: Pick<World, 'acts' | 'clock' | 'flags'>): Exam[] {
  const list = taken(w)
  const late = granted(w, '缓考申请').some((t) => /体质/.test(t.about ?? ''))
  return [
    ...(granted(w, '免修申请').some((t) => /程序设计/.test(t.about ?? '')) ? [{ title: '计算机程序设计 A 免修考试', kind: '免修考试' as const, when: '10 月 9 日（周五）14:00–16:00', where: '5304' }] : []),
    { title: '体质健康测试', kind: '体测', when: late ? '11 月 14 日（周六）补测，具体时间另行通知' : '10 月 12 日至 16 日 15:55–18:20，具体哪天由体育教师通知', where: late ? TODO : '东区田径场' },
    ...list.flatMap((c): Exam[] => {
      const mid = MID[bare(c.code)]
      return mid ? [{ title: `${c.name} 期中${mid[1] === '机考' ? '机考' : '考试'}`, kind: '期中', when: `第 ${mid[0]} 周，日期${TODO}`, where: TODO }] : []
    }),
    ...list.flatMap((c): Exam[] => {
      const how = finals(bare(c.code))
      if (!how) return []
      // 通识课随堂考，不进统一编排
      return [{ title: `${c.name} 期末${how}`, kind: '期末', when: c.kind === '通识' ? '第 16 周随堂' : `第 17–18 周，日期${TODO}`, where: c.kind === '通识' ? c.slots[0].room : TODO }]
    }),
  ]
}
