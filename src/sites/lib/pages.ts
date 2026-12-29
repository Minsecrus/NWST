import type { Page } from '@/world/parts'
import { BOOKS, THE_BOOK, fullTitle, respText } from './books'
import { DATABASES, NOTICES, QUESTIONS, RULES, STACK_NOTICE, TALKS } from './data'

const host = 'lib.nwst.edu.cn'
const flat = (x: string | { rows: string[][] }) => (typeof x === 'string' ? x : x.rows.flat().join(' ')).replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

/** 校内搜索收录的页面。1965 年那本和 2021 年的移库通知不收：玩家要自己到馆藏目录里查 */
export const pages: Page[] = [
  { title: '图书馆 开馆时间与楼层', url: `${host}/hours`, text: '东图 7:00–22:30 总服务台 8:00–21:00 电子阅览室 还书箱 楼层分布' },
  { title: '图书馆 借阅与座位规则', url: `${host}/rules`, text: RULES.map(([t, x]) => t + ' ' + x.join(' ')).join(' ') },
  { title: '图书馆 座位预约', url: `${host}/seat`, text: '东图自习座位 四楼靠窗 期刊室 插座 签到 暂离 占座' },
  { title: '图书馆 研讨间预约', url: `${host}/room`, text: '三楼研讨间 小组讨论 白板 投屏' },
  { title: '图书馆 荐购图书', url: `${host}/service/buy`, text: '馆里没有的书 复本不够 采购' },
  { title: '图书馆 馆际互借与文献传递', url: `${host}/service/ill`, text: '从外馆借书 论文复印件' },
  { title: '图书馆 咨询台', url: `${host}/service/ask`, text: QUESTIONS.map((x) => x.q).join(' ') },
  { title: '图书馆 数据库', url: `${host}/service/db`, text: DATABASES.map((d) => d.name).join(' ') },
  { title: '图书馆 新书通报', url: `${host}/new`, text: BOOKS.filter((b) => b.added).map((b) => b.title).join(' ') },
  ...TALKS.map((t) => ({ title: t.title, url: `${host}/service/talk/${t.id}`, text: `图书馆讲座 ${t.place} ${t.by} ${t.text}` })),
  ...NOTICES.filter((n) => n.id !== STACK_NOTICE && n.at < '2026-09-21').map((n) => ({ title: n.title, url: `${host}/notice/${n.id}`, text: n.body.map(flat).join(' ') })),
  ...BOOKS.filter((b) => b !== THE_BOOK).map((b) => ({ title: fullTitle(b), url: `${host}/book/${b.id}`, text: `馆藏图书 ${respText(b)} ${b.publisher} ${b.year} ${b.call} ${b.subjects.join(' ')}` })),
]
