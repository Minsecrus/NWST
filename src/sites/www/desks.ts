import { clockOf } from '@/world/time'
import { iso, runsAs } from './cal'
import type { Desk } from './world'

export interface DeskInfo {
  desk: Desk
  name: string
  place: string
  /** 一次多少分钟 */
  mins: number
  hours: [from: string, to: string][]
  items: { what: string; place?: string }[]
  tip: string
  /** 被别人约走的比例 */
  busy: number
  /** 只在这段日子开放 */
  span?: [string, string]
}
export const DESKS: DeskInfo[] = [
  {
    desk: 'hall', name: '学生事务大厅', place: '东区行政楼一层东侧', mins: 15, hours: [['08:30', '11:30'], ['14:00', '17:00']], busy: 0.3,
    items: [
      { what: '学生证补办', place: '1号窗口' }, { what: '密封成绩单、证明盖章', place: '1号窗口' }, { what: '困难认定交表', place: '2号窗口' }, { what: '助学贷款回执录入', place: '2号窗口' },
      { what: '校园卡补办', place: '3号窗口' }, { what: '医药费报销', place: '4号窗口' },
    ],
    tip: '到了在入口取号机上刷校园卡，屏幕叫到名字再过去。晚到十五分钟以上要重新排队。',
  },
  {
    desk: 'counsel', name: '心理咨询', place: '校医院三层', mins: 50, hours: [['09:00', '11:50'], ['14:00', '16:50'], ['19:00', '20:50']], busy: 0.62,
    items: [{ what: '初次咨询', place: '302' }, { what: '继续之前的咨询', place: '304' }],
    tip: '从校医院东侧小门上楼，不用挂号，不经过门诊。谈话内容不会告诉任何人。等不到那天的话，分机2141夜里也有人接。',
  },
  {
    desk: 'vaccine', name: '流感疫苗接种', place: '校医院二层接种室', mins: 30, hours: [['14:00', '17:00']], busy: 0.35, span: ['2026-09-28', '2026-10-16'],
    items: [{ what: '四价流感疫苗，118元' }],
    tip: '带校园卡，穿袖子容易卷上去的衣服。当天发烧、正在用激素或对鸡蛋严重过敏的不要打。打完坐三十分钟再走。',
  },
]
const hash = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h ^= h >>> 13
  return ((Math.imul(h, 2246822519) >>> 0) % 1000) / 1000
}
const hm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
const mins = (s: string) => +s.slice(0, 2) * 60 + +s.slice(3)

/** 从今天起五个能约的工作日 */
export function daysOf(d: DeskInfo, today: string): string[] {
  const out: string[] = []
  let t = Date.parse(d.span && d.span[0] > today ? d.span[0] : today)
  for (let i = 0; i < 40 && out.length < 5; i++, t += 86400000) {
    const date = iso(t)
    if (d.span && date > d.span[1]) break
    const run = runsAs(date)
    const dow = new Date(date).getUTCDay()
    // 周末只在调休上班那天开门
    const works = run && (dow % 6 ? true : run <= 5)
    if (works) out.push(date)
  }
  return out
}
export interface Time {
  from: string
  to: string
  free: boolean
}
export function timesOf(d: DeskInfo, what: string, date: string, clock: number): Time[] {
  const out: Time[] = []
  for (const [a, b] of d.hours) {
    for (let t = mins(a); t + d.mins <= mins(b); t += d.mins) {
      const from = hm(t)
      // 越近的日子约得越满
      const days = (clockOf(date) - clock) / 1440
      const rate = d.busy + (days < 1 ? 0.25 : days < 2 ? 0.1 : 0)
      out.push({ from, to: hm(t + d.mins), free: clockOf(`${date} ${from}`) > clock + 45 && hash(d.desk + what + date + from) > rate })
    }
  }
  return out
}
