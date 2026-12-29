import type { Page } from '@/world/parts'
import { clockOf } from '@/world/time'
import { FRESHMAN, GUIDES } from './guides'
import { LECTURES } from './lectures'
import { LETTERS } from './letters'
import { NEWS } from './news'
import { NOTICES } from './notices'
import { OPEN } from './open'
import { MERGES, UNITS } from './org'
import { textOf } from './rich'

const H = 'www.nwst.edu.cn'
/** 本站所有页面。date 只有新闻、通知这类有时间的才有 */
export type Entry = Page & { date?: string }
export function entries(clock: number): Entry[] {
  const seen = (at: string) => clockOf(at) <= clock
  return [
    ...NOTICES.filter((n) => seen(n.at)).map((n) => ({ title: n.title, url: `${H}/notice/${n.id}`, text: textOf(n.body).join(' ') + ' ' + n.dept, date: n.at.slice(0, 10) })),
    ...NEWS.filter((n) => seen(n.at)).map((n) => ({ title: n.title, url: `${H}/news/${n.id}`, text: textOf(n.body).join(' '), date: n.at.slice(0, 10) })),
    ...LECTURES.map((l) => ({ title: l.title, url: `${H}/lectures/${l.id}`, text: `讲座 ${l.who} ${l.date} ${l.room} ${l.intro.join(' ')}`, date: l.date })),
    ...LETTERS.filter((l) => seen(l.re)).map((l) => ({ title: l.title, url: `${H}/letters/${l.no}`, text: `校长信箱 ${l.body.join(' ')} ${l.dept}答复 ${l.reply.join(' ')}`, date: l.re.slice(0, 10) })),
    ...UNITS.map((u) => ({ title: u.name, url: `${H}/org/${u.slug}`, text: [u.place, '分机', u.tel, u.mail, u.about.join(' ').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'), ...u.people.map((p) => `${p.role} ${p.name} ${p.room ?? ''}`), ...(u.sections ?? []).map((s) => `${s.name} ${s.work}`), ...(u.majors ?? [])].join(' ') })),
    ...FRESHMAN.map((g, i) => ({ title: g.title, url: H + (i ? `/freshman/${g.slug}` : '/freshman'), text: textOf(g.body).join(' ') })),
    ...GUIDES.map((g, i) => ({ title: g.title, url: H + (i ? `/guide/${g.slug}` : '/guide'), text: textOf(g.body).join(' ') })),
    ...OPEN.map((o, i) => ({ title: o.title, url: H + (i ? `/open/${o.slug}` : '/open'), text: textOf(o.body).join(' ') })),
    { title: '学校简介', url: `${H}/about`, text: '南梧科学技术大学创建于1958年，初名南梧工学院。校训 勤业 求是 笃行。在校本科生 研究生 专任教师 校园面积' },
    { title: '校史年表', url: `${H}/about/history`, text: '1958年建校 1980年更名 校庆日10月18日 1974年第二教学楼 1982年第五教学楼 1984年东区图书馆 1992年第三教学楼 2025年十个学院' },
    { title: '现任领导', url: `${H}/about/leaders`, text: '校长 郦长青 党委书记 谭伯庸 副校长 仲怀瑾 闵敬之 翁立群 麻晓峰 席慧君' },
    { title: '历任校长', url: `${H}/about/past`, text: '陶景山 郑怀远 章士衡 庄若愚 仇文渊 宓怀德 阎启明 尚克勤 郦长青' },
    { title: '校区与交通', url: `${H}/about/campus`, text: '东区 鸡笼山路88号 中区 西区 学府西路6号 9路公交 梧桐大道 勤业路 求是路 笃行路' },
    { title: '校徽与校名', url: `${H}/about/logo`, text: '校徽 梧桐叶 英文缩写 NWST NWUST 南梧科大' },
    { title: '机构设置', url: `${H}/org`, text: '学院 机关 直属单位 设立与并撤记录 ' + MERGES.map((m) => m.join(' ')).join(' ') },
    { title: '公共教学楼和空教室', url: `${H}/buildings`, text: '第一教学楼 第二教学楼 第三教学楼 第五教学楼 一教 二教 三教 五教 教室占用 自习 空教室' },
    { title: '校历', url: `${H}/calendar`, text: '第几周 放假 寒假 暑假 考试周 国庆 中秋 春季学期 秋季学期' },
    { title: '讲座与活动', url: `${H}/lectures`, text: '讲座 报名 音乐会 观星' },
    { title: '窗口与咨询预约', url: `${H}/book`, text: '学生事务大厅 心理咨询 流感疫苗 预约' },
    { title: '在读证明', url: `${H}/proof`, text: '电子在读证明 开具 查验 验证码 英文' },
    { title: '校长信箱', url: `${H}/letters`, text: '写信 意见建议 求助 信息公开申请' },
  ]
}
export const pages = (clock: number): Page[] => entries(clock).map(({ title, url, text }) => ({ title, url, text }))

/** 每个词都要有；标题里有的在前，再按日期 */
export function find(list: Entry[], q: string): Entry[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  return list
    .map((e) => {
      const t = e.title.toLowerCase()
      const x = e.text.toLowerCase()
      if (!words.every((k) => t.includes(k) || x.includes(k))) return { e, n: 0 }
      return { e, n: 1 + words.reduce((s, k) => s + (t.includes(k) ? 10 : 0) + Math.min(4, x.split(k).length - 1), 0) }
    })
    .filter((r) => r.n > 0)
    .sort((a, b) => b.n - a.n || (b.e.date ?? '').localeCompare(a.e.date ?? ''))
    .map((r) => r.e)
}
