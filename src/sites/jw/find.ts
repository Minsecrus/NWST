import type { Page } from '@/world/parts'
import { CATALOG } from '@/world/catalog'
import { slotText } from './courses'
import { INTRO } from './intro'
import { bare } from './pick'
import { mainId, RULES } from './rules'
import { TEACHERS } from './teachers'

const H = 'jw.nwst.edu.cn'
/** 校内搜索收录的页面。课表、退课和旧课号不收 */
export function pages(): Page[] {
  const first = new Set<string>()
  return [
    { title: '综合教务系统', url: `${H}/timetable`, text: '课表 选课 成绩 考试 培养方案 学籍' },
    { title: '通识选修课补退选', url: `${H}/select`, text: '选课 退课 候补 抢课 余量 通识 公选课 第二轮' },
    { title: '开课查询', url: `${H}/course`, text: '本学期全校课程 课号 课名 教师 教室 旁听 蹭课' },
    { title: '考试安排', url: `${H}/exams`, text: '期中 期末 体测 考试时间 考场' },
    { title: '我的成绩', url: `${H}/grades`, text: '成绩 绩点 成绩单 军事技能 英语分级考试' },
    { title: '空闲教室', url: `${H}/rooms`, text: '自习 教室课表 一教 二教 三教 五教' },
    { title: '办事申请', url: `${H}/apply`, text: '退改选 免修 缓考 成绩复核 转专业 教室借用 体育调剂' },
    { title: '新建工单', url: `${H}/ticket/new`, text: '教务 工单 反馈 系统故障' },
    { title: '学籍信息', url: `${H}/me`, text: '手机号 家庭住址 更正 学籍' },
    { title: '2026–2027 学年校历', url: `${H}/calendar`, text: '第几周 开学 放假 调休 考试周 寒假 中秋 国庆' },
    ...RULES.map((r) => ({ title: r.title, url: `${H}/rules/${mainId(r)}`, text: r.body.filter((b): b is string => typeof b === 'string').join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1') })),
    ...TEACHERS.map((t) => ({ title: `${t.name}（${t.unit}）`, url: `${H}/teachers/${encodeURIComponent(t.name)}`, text: `教师 ${t.title} ${t.mail} ${[...new Set(t.offers.map((o) => o.name))].join(' ')}` })),
    // 同一门课只收第一个课堂
    ...CATALOG.filter((o) => !first.has(bare(o.code)) && first.add(bare(o.code))).map((o) => ({ title: o.name, url: `${H}/course/${o.code}`, text: `${bare(o.code)} ${o.teacher} ${o.module ?? o.kind} ${o.dept} ${slotText(o.slots[0])} ${INTRO[bare(o.code)].text}` })),
  ]
}
