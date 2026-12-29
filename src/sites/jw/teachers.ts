import { STAFF } from '@/sites/learn/directory'
import { CATALOG, type Offer } from '@/world/catalog'
import { EXTRA } from './staff'

export interface Teacher {
  name: string
  unit: string
  title: string
  mail: string
  offers: Offer[]
}
// 没有列出的是讲师
const RANK: Record<string, string> = {
  教授: '罗建平 顾怀谨 潘一鸣 杜志谦 唐志强 严立新 聂振东 葛春和 贺维 安知夏 宋砚 邵明 樊立群 俞国栋 黎敏 夏雨生 边晓川 岳中天 宓秋云 庾清源 石砚秋 岑远志 司马恪 关若海 戴永强 温如海 苏明哲 申屠兰 胡秀兰 曹国庆 倪雪',
  副教授: '曾令仪 苗春雷 郭峻 鄢敬之 冉清波 秦越 裴少峰 翟立平 魏承中 陶可 闻波 彭涛 冯琪 石沛 漆国华 荣慧敏 辛若兰 尚文斌 卞少华 计红梅 纪明朗 蒲建业 阮思齐 邹莉 常俊 包文娟 梅知秋 闵行之 岑可望 佟立军 查静 桑晓岚 成国梁 冯婧 秋若华 武建军 仇大勇 康丽',
  高级实验师: '姚静',
  主任医师: '柏青',
  外籍教师: 'Daniel_Hart',
}
const TITLE = new Map(Object.entries(RANK).flatMap(([t, list]) => list.split(' ').map((n) => [n.replace('_', ' '), t] as const)))

/** 本学期有课的教师，按单位排 */
export const TEACHERS: Teacher[] = (() => {
  const people = [...STAFF, ...EXTRA]
  const seen = new Map<string, Teacher>()
  for (const o of CATALOG) {
    const t = seen.get(o.teacher)
    if (t) t.offers.push(o)
    else {
      const p = people.find((x) => x.name === o.teacher)!
      seen.set(o.teacher, { name: o.teacher, unit: p.unit, mail: p.mail, title: TITLE.get(o.teacher) ?? '讲师', offers: [o] })
    }
  }
  const order = [...new Set(people.map((p) => p.unit))]
  return [...seen.values()].sort((a, b) => order.indexOf(a.unit) - order.indexOf(b.unit))
})()
