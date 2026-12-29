// 玩家自己的数据。每一项都现去对应的系统里取，取不到就说取不到，不猜。
import { BLOCKS, GHOST } from '@/sites/jw/courses'
import { feast, held, nowWeek, swapOf } from '@/sites/jw/calendar'
import { taken, waits, type Taken } from '@/world/courses'
import type { World } from '@/world/ledger'
import { inbox, isRead, marks } from '@/world/mail'
import { ME } from '@/world/me'
import { brief, dateText, monthDay, stamp } from '@/world/time'
import { COURSES } from './ask'
import type { Reply } from './engine'
import { kindOf, plainly, type Kind } from './kind'
import { dayIn } from './when'

const D = 1440
const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const dayOf = (c: number) => Math.floor(c / D)
const wd = (day: number) => DAYS[((day % 7) + 7) % 7]
const hm = (c: number) => stamp(c).slice(11)
/** 今天 14:00、明天 07:50、9 月 28 日 07:50 */
const soon = (c: number, now: number) => { const n = dayOf(c) - dayOf(now); return `${n === 0 ? '今天' : n === 1 ? '明天' : n === 2 ? '后天' : monthDay(c)} ${hm(c)}` }
const yuan = (n: number) => n.toFixed(2)

const JW = ['教务系统', 'jw.nwst.edu.cn/timetable'] as const
const LEARN = ['蓝鲸教学网', 'learn.nwst.edu.cn'] as const
type Out = Omit<Reply, 'refs'>
const tell = (text: string, src: readonly [string, string], topic?: string): Out => ({ text, src: [...src], ...(topic ? { topic } : {}) })

// ————— 课表

interface Class { code: string; name: string; room: string; note?: string; day: number; from: number; to: number; start: number; end: number }
const ghostly = (w: World): Taken[] => (w.flags['ending'] ? [] : [{ code: GHOST.code, name: '', teacher: '', credit: 2, kind: '通修', slots: GHOST.slots }])
function classes(w: World, day: number): Class[] {
  const week = Math.floor(day / 7) + 3
  const min = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
  return held([...taken(w), ...ghostly(w)], week, ((day % 7) + 7) % 7 + 1)
    .map(({ c, s }) => {
      const b = BLOCKS.find((x) => x.from <= s.from && s.to <= x.to)!
      const [a, z] = [min(b.time[0]), min(b.time[1])]
      // 大节里从第几小节上到第几小节
      const each = (z - a) / (b.to - b.from + 1)
      return { code: c.code, name: c.name, room: s.room, note: s.note, day, from: s.from, to: s.to, start: day * D + Math.round(a + (s.from - b.from) * each), end: day * D + Math.round(a + (s.to - b.from + 1) * each) }
    })
    .sort((x, y) => x.start - y.start)
}
const row = (c: Class) => `${hm(c.start)}–${hm(c.end)}，${c.name || c.code}${c.note ? `（${c.note}）` : ''}，${c.room}`
const NAMELESS = '\n\n没有课名和教师的那一条，我在本学期的开课目录里对不上。'

const PARTS: Record<string, [number, number]> = { 上午: [0, 750], 下午: [750, 1110], 晚上: [1110, D] }
const inPart = (c: Class, part: string) => { const t = c.start - c.day * D; return t >= PARTS[part][0] && t < PARTS[part][1] }
export function daily(w: World, day: number, name: string, part = ''): Out {
  const date = dateText(day * D)
  const all = classes(w, day)
  const list = part ? all.filter((c) => inPart(c, part)) : all
  const off = feast(date)
  const swap = swapOf(date)
  const label = `${name}${/周|月/.test(name) ? '' : `是${wd(day)}`}${part ? `，${part}` : ''}`
  if (!list.length) return tell(`${name}${/周|月/.test(name) ? '' : `（${wd(day)}）`}${part}没有课${off ? `，${off}放假` : ''}。`, JW, `day:${day}`)
  return tell(`${label}${off ? `${off}放假，只有一节照常` : swap ? `调休，上${monthDay(Date.parse(swap) / 60000 - Date.UTC(2026, 8, 21) / 60000)}的课` : ''}，${list.length} 节：\n${list.map(row).join('\n')}${list.some((c) => !c.name) ? NAMELESS : ''}`, JW, `day:${day}`)
}
function next(w: World): Class | undefined {
  for (let d = dayOf(w.clock); d < dayOf(w.clock) + 20; d++) { const c = classes(w, d).find((x) => x.start > w.clock); if (c) return c }
}
const partOf = (q: string) => (/早上|上午|早课/.test(q) ? '上午' : /下午/.test(q) ? '下午' : /晚上|今晚|明晚|晚课/.test(q) ? '晚上' : '')

/** 课名或俗称指的是自己的哪门课 */
export function courseIn(q: string, w: World): Taken | undefined {
  const mine = taken(w)
  const alias = COURSES.find((c) => c.re.test(q) && mine.some((m) => m.code === c.code))
  return mine.find((m) => { const short = m.name.replace(/ [A-C]\d?$|（.）$/g, ''); return (short !== '体育' && q.includes(short)) } ) ?? mine.find((m) => q.toUpperCase().includes(m.code.split('.')[0])) ?? (alias && mine.find((m) => m.code === alias.code)) ?? mine.find((m) => q.includes(m.teacher))
}

// ————— 逐项

type Ask = (w: World, q: string) => Out | Promise<Out>
const lib = async () => import('@/sites/lib/world')
const L = (p: string) => ['图书馆', 'lib.nwst.edu.cn' + p] as const

const todoList: Ask = async (w, q) => {
  const { todo } = await import('@/sites/learn/world')
  const one = courseIn(q, w)
  const list = todo(w).filter((d) => !one || d.course === one.code)
  const day = dayIn(q, w.clock)
  const by = day && /截止|前|要交|该交/.test(q) ? list.filter((d) => dayOf(d.due) <= day.day) : list
  if (!by.length) return tell(`${one ? one.name + ' ' : ''}${day ? `${day.name}以前` : ''}没有要交的了。`, LEARN, 'todo')
  return tell(`${one ? one.name + ' ' : '还'}有 ${by.length} 项没交${one ? '' : '，按截止先后'}：\n${by.map((d) => `${one ? '' : d.name + '，'}${d.title}，${soon(d.due, w.clock)} 截止`).join('\n')}`, LEARN, 'todo')
}
const grades: Ask = async (w, q) => {
  const [{ graded }, { RETURNED, DUES }] = await Promise.all([import('@/sites/learn/world'), import('@/sites/learn/term')])
  const one = courseIn(q, w)
  const got = DUES.filter((d) => !one || d.course === one.code).flatMap((d) => {
    const a = graded(w, d.course, d.item)
    const r = RETURNED.find((x) => x.course === d.course && x.item === d.item && x.at <= w.clock)
    return a ? [{ d, at: a.back, s: `${a.score} / ${a.full}` }] : r ? [{ d, at: r.at, s: `${r.score} / ${r.full}` }] : []
  }).sort((a, b) => b.at - a.at)
  if (!got.length) return tell('还没有批改好的。', LEARN)
  return tell(`批改过的有：\n${got.slice(0, 8).map((x) => `${x.d.name}，${x.d.title}，${x.s}`).join('\n')}\n\n学期成绩要等考完试才有。`, LEARN)
}
const loans: Ask = async (w, q) => {
  const x = await lib()
  const list = x.loans(w)
  const hold = x.holds(w).filter((h) => h.live)
  const fee = x.fees(w).filter((f) => !f.paid).reduce((s, f) => s + f.amount, 0)
  if (/预约|到了没|到书/.test(q)) return tell(hold.length ? hold.map((h) => `《${h.a.title}》，${h.state}`).join('\n') : '没有预约中的书。', L('/mine'))
  if (/罚款|欠费|滞纳|逾期|超期|欠.{0,5}钱|钱.{0,3}(没还|没交)/.test(q)) {
    const late = list.filter((l) => x.isLate(l, w.clock))
    return tell(`${late.length ? `逾期没还的：\n${late.map((l) => `《${l.title}》，${monthDay(l.due)}到期`).join('\n')}` : '没有逾期的书。'}${fee ? `\n\n欠费 ${yuan(fee)} 元。` : /钱|费|款/.test(q) ? '也没有欠费。' : ''}`, L('/mine'))
  }
  if (!list.length) return tell('手上没有借着的书。', L('/mine'))
  return tell(`借着 ${list.length} 本：\n${list.map((l) => `《${l.title}》，${monthDay(l.due)}到期${x.isLate(l, w.clock) ? '，已经逾期' : l.due - w.clock < 4 * D ? '，快到了' : ''}${l.renewed ? '，续借过一次' : ''}`).join('\n')}\n\n没续过的都可以在网站上续一次。`, L('/mine'), 'loans')
}
const seat: Ask = async (w) => {
  const x = await lib()
  const list = x.sittings(w, w.clock).filter((s) => s.live)
  const room = x.rooms(w, w.clock).filter((r) => r.live)
  const all = [...list.map((s) => `${x.seatText(s.seat)}，${soon(s.from, w.clock)} 到 ${hm(s.to)}，${s.state}`), ...room.map((r) => `研讨间 ${r.a.room}，${soon(r.a.from, w.clock)} 到 ${hm(r.a.to)}，${r.state}`)]
  return tell(all.length ? all.join('\n') + (list.some((s) => s.state === '已预约') ? '\n\n到点以后 30 分钟内要刷卡签到。' : '') : '现在没有约着的座位。当天和次日的可以在图书馆网站上约。', L('/seat'))
}
const money: Ask = async (w, q) => {
  const { account } = await import('@/sites/campus/card')
  const a = account(w)
  const C = ['数字校园', 'campus.nwst.edu.cn/card'] as const
  const day = dayIn(q, w.clock)
  if (/(上|最近|最后).{0,2}一笔/.test(q)) {
    const x = a.rows.find((r) => r.amount < 0)
    return tell(x ? `${soon(x.at, w.clock)}，${x.where}，${yuan(-x.amount)} 元。` : '还没有消费过。', C)
  }
  if (/花|刷|消费|用了多少|支出|账单|流水/.test(q)) {
    const week = (/周|花哪|花到哪/.test(q) && !day) || /花哪|花到哪/.test(q)
    const from = week ? Math.floor(dayOf(w.clock) / 7) * 7 : (day?.day ?? dayOf(w.clock))
    const list = a.rows.filter((r) => r.amount < 0 && dayOf(r.at) >= from && (week || dayOf(r.at) === from))
    const name = week ? '这周' : (day?.name ?? '今天')
    if (!list.length) return tell(`${name}校园卡上没有消费。`, C)
    return tell(`${name}花了 ${yuan(-list.reduce((s, r) => s + r.amount, 0))} 元，${list.length} 笔：\n${list.slice(0, 8).map((r) => `${week ? brief(r.at, w.clock) + ' ' : ''}${hm(r.at)}，${r.where}，${yuan(-r.amount)}`).join('\n')}`, C)
  }
  const last = a.rows.find((r) => r.amount < 0)
  return tell(`${yuan(a.balance)} 元。${last ? `最近一笔是${brief(last.at, w.clock) === hm(last.at) ? '今天' : brief(last.at, w.clock)} ${hm(last.at)}，${last.where}，${yuan(-last.amount)} 元。` : ''}`, C)
}
const mails: Ask = (w, q) => {
  const m = marks(w)
  const all = inbox(w).filter((x) => !m[x.id]?.trash)
  const M = ['学生邮箱', 'mail.nwst.edu.cn'] as const
  const who = /(方晓岚|方老师|辅导员|钱玉琴|钱老师|教务处?|图书馆|教学网|蓝鲸|一〇八|网信(?:中心)?)/.exec(q)?.[1]
  const key = who && ({ 方老师: '方晓岚', 辅导员: '方晓岚', 钱老师: '钱玉琴', 教务处: '教务', 教学网: '蓝鲸', 网信: '网络信息', 网信中心: '网络信息' }[who] ?? who)
  const from = key ? all.filter((x) => x.from.name.includes(key)) : all
  if (key && !from.length) return tell(`没有收到过${who}的信。`, M)
  const fresh = from.filter((x) => !isRead(x, m))
  const list = fresh.length ? fresh : from
  return tell(`${key ? `${who}的信` : ''}${fresh.length ? `有 ${fresh.length} 封没读过：` : `都读过了，最近的是：`}\n${list.slice(0, fresh.length ? 5 : 1).map((x) => `${x.from.name}，${x.subject}，${brief(x.at, w.clock)}`).join('\n')}${fresh.length > 5 ? '\n……' : ''}`, M)
}
const jobs: Ask = async (w, q) => {
  const h = await import('@/sites/hpc/world')
  const H = ['一〇八', 'next.108.nwst.edu.cn/mine'] as const
  const a = h.account(w)
  if (a.state === 'none') return tell('你还没有一〇八的账号。在账号页面写一句用途就能申请，一个工作日内审核。', ['一〇八', 'next.108.nwst.edu.cn/account'])
  if (a.state === 'pending') return tell(`账号还在审核，${stamp(a.at!)} 提交的，一个工作日内会有结果。`, ['一〇八', 'next.108.nwst.edu.cn/account'])
  if (a.state === 'returned') return tell(`账号申请被退回了：${a.note}`, ['一〇八', 'next.108.nwst.edu.cn/account'])
  if (/机时|核时|卡时|额度|配额/.test(q)) { const s = h.spent(w); return tell(`这学期用了 ${s.cpu.toFixed(2)} 核时、${s.gpu.toFixed(2)} 卡时，额度是 ${h.QUOTA.cpu} 核时、${h.QUOTA.gpu} 卡时。`, ['一〇八', 'next.108.nwst.edu.cn/account']) }
  const list = h.mine(w)
  if (!list.length) return tell('你还没有在一〇八上交过作业。', H)
  const word = { PENDING: '在排队', RUNNING: '还在跑', COMPLETED: '跑完了', FAILED: '失败了', CANCELLED: '取消了', TIMEOUT: '超时被终止了' }
  const id = /(\d{6})/.exec(q)?.[1]
  const pick = id ? list.filter((j) => String(j.id) === id) : list
  if (!pick.length) return tell(`${id} 不是你交的作业，别人的作业我看不到内容。`, H)
  return tell(pick.slice(0, 5).map((j) => `${j.id} ${j.name}，${word[j.state]}${j.state === 'PENDING' ? `，${j.reason}` : j.state === 'FAILED' ? `，退出码 ${j.act.code}` : j.state === 'RUNNING' ? `，已经 ${j.time}` : ''}`).join('\n'), id ? ['一〇八', `next.108.nwst.edu.cn/job/${id}`] : H)
}
const parcel: Ask = async (w) => {
  const { parcels, DESKS } = await import('@/sites/campus/express')
  const list = parcels(w).filter((p) => p.state === '待取' || p.state === '代取中')
  return tell(list.length ? list.map((p) => `${p.from}寄的${p.what}，取件码 ${p.code}，${DESKS.东区}，${soon(p.until, w.clock)} 前取${p.mate ? `，${p.mate}去拿了` : ''}`).join('\n') : '没有等着取的快递。', ['数字校园', 'campus.nwst.edu.cn/express'])
}
const power: Ask = async (w, q) => {
  const { usage, payments, ROOM } = await import('@/sites/campus/dorm')
  const u = usage(w)
  const paid = payments(w)[0]
  if (/谁.{0,2}(交|充)|(上次|最近).{0,6}(交|充)/.test(q) && paid) return tell(`上一次是${paid.who}，${stamp(paid.at)}，${paid.amount} 元。现在还剩 ${yuan(u.left)} 元。`, ['数字校园', 'campus.nwst.edu.cn/dorm'])
  return tell(`${ROOM}这个月用了 ${u.power.toFixed(1)} 度电，预存还剩 ${yuan(u.left)} 元，照现在的用法够 ${u.days} 天。`, ['数字校园', 'campus.nwst.edu.cn/dorm'])
}
const fixes: Ask = async (w) => {
  const { mine } = await import('@/sites/campus/repair')
  const list = mine(w)
  return tell(list.length ? list.slice(0, 4).map((t) => `${t.no} ${t.title}，${t.state}${t.reply ? `，${t.reply}` : ''}`).join('\n') : '你没有报过修。', ['数字校园', 'campus.nwst.edu.cn/repair'])
}
const tickets: Ask = async (w) => {
  const { tickets: all, stateOf } = await import('@/sites/jw/desk')
  const T = ['教务系统', 'jw.nwst.edu.cn/ticket'] as const
  const list = all(w).map((t) => `${t.no} ${t.title}，${stateOf(t)}`)
  if (((w.flags['jw.drop'] as number) ?? 0) >= 2 && w.flags['ending'] !== 'HALT') list.unshift('JW-202609-404 退课异常，已退回。回执最下面有同步日志，能展开')
  return tell(list.length ? list.slice(0, 6).join('\n') : '没有工单。', T)
}
const booked: Ask = async (w) => {
  const [v, c, s] = await Promise.all([import('@/sites/campus/venue'), import('@/sites/campus/clinic'), import('@/sites/www/world')])
  const out = [
    ...v.bookings(w).filter((b) => v.stateOf(b, w.clock) === '待使用').map((b) => `${v.venueOf(b.venue)?.name} ${b.court} 号场，${soon(v.startOf(b.day, b.hour), w.clock)}`),
    ...c.visits(w).filter((x) => x.state === '待就诊').map((x) => `校医院${x.dept}，${x.doctor}，${soon(x.day * D + x.time, w.clock)}，${x.no} 号`),
    ...s.bookings(w).map((b) => `${b.name}，${b.date.slice(5).replace('-', ' 月 ')} 日 ${b.from}，${b.place}`),
  ]
  return tell(out.length ? out.join('\n') : '没有约着的场地、门诊或者窗口。', ['数字校园', 'campus.nwst.edu.cn'])
}
const picked: Ask = (w) => {
  const list = taken(w)
  const wait = waits(w).filter((x) => !x.got && !x.gone)
  return tell(`选了 ${list.length} 门，${list.reduce((n, c) => n + c.credit, 0)} 学分：\n${list.map((c) => `${c.code} ${c.name}，${c.teacher}，${c.credit} 学分`).join('\n')}${wait.length ? `\n\n候补着：${wait.map((c) => c.name).join('、')}。` : ''}${ghostly(w).length ? `\n\n课表上另有一条 ${GHOST.code}，2 学分，标的是系统置课，不是你选的。` : ''}`, ['教务系统', 'jw.nwst.edu.cn/select/mine'])
}
const agenda: Ask = async (w, q) => {
  const d = dayIn(q, w.clock) ?? { day: dayOf(w.clock), name: '今天' }
  const { todo } = await import('@/sites/learn/world')
  const left = classes(w, d.day).filter((c) => c.end > w.clock)
  const due = todo(w).filter((x) => dayOf(x.due) <= d.day + 1)
  const out = [left.length ? `${d.name}${d.day === dayOf(w.clock) ? '还有' : '有'} ${left.length} 节课：\n${left.map(row).join('\n')}` : `${d.name}${d.day === dayOf(w.clock) ? '后面' : ''}没有课了。`]
  if (due.length) out.push(`快截止的：\n${due.map((x) => `${x.name}，${x.title}，${soon(x.due, w.clock)}`).join('\n')}`)
  const x = await lib()
  const book = x.loans(w).filter((l) => l.due - w.clock < 3 * D)
  if (book.length) out.push(`要还的书：${book.map((l) => `《${l.title}》${monthDay(l.due)}`).join('、')}。`)
  return tell(out.join('\n\n'), JW, `day:${d.day}`)
}

const ASKS: Record<Exclude<Kind, '课表'>, Ask> = { 作业队列: jobs, 成绩: grades, 作业: todoList, 借书: loans, 座位: seat, 快递: parcel, 电费: power, 报修: fixes, 工单: tickets, 预约: booked, 余额消费: money, 邮件: mails }

/** 有没有在问自己的事。没有返回 null */
export function personal(q: string, w: World): Promise<Out> | Out | null {
  const s = plainly(q).replace(/^(?!.*(今天|明天|后天|周))(.*)早八/, '$2明天早上的课')
  if (s.length > 60) return null
  // 别人的
  const other = /(?:(许清和|周明彻|沈念|陈屿|林知远|室友|同学|他|她|别人).{0,3}的?|老师的)(课表|作业|成绩|分数|余额|借了|学号|邮件|聊天记录|宿舍|在哪上课)/.exec(s)
  if (other && !/我的/.test(s) && !/写|发/.test(s)) return tell('别人的数据我看不到，只有本人登录以后能查自己的。', ['使用须知', 'llm.nwst.edu.cn/about'])

  const run = (f: Ask) => f(w, s)
  // 我是谁
  if (/^(你知道)?我(是谁|叫什么)|我的?名字(是|叫)?什么|知道我是谁/.test(s)) return tell(`你是${ME.name}，${ME.college}${ME.major}专业，${ME.class}，学号 ${ME.id}。登录这里用的是统一身份认证，我只知道上面写的。`, ['教务系统', 'jw.nwst.edu.cn/me'])
  if (/我的?(学号|班级|邮箱|专业|宿舍)(是|号|地址|在)?(什么|多少|哪里?|几号?|哪个)?[?？]?$|我(在|是)?(哪个|什么)(班|专业|学院)|我住(在)?哪/.test(s)) return tell(/学号/.test(s) ? `${ME.id}。` : /邮箱/.test(s) ? `${ME.mail}。` : /宿舍|住/.test(s) ? `${ME.dorm}。` : `${ME.college}，${ME.major}专业，${ME.class}。`, ['教务系统', 'jw.nwst.edu.cn/me'])
  if (/(我的?)?辅导员(是谁|叫什么|在哪|电话|邮箱|办公室|怎么联系)|怎么联系辅导员/.test(s)) return { ...tell(`${ME.counselor}，办公室在五教 5208，分机 3808，邮箱 xlfang@nwst.edu.cn。校聊找她最快。`, ['计算机学院', 'www.nwst.edu.cn/org/cs']), topic: 'who:cs' }
  if (/教学秘书|教秘|钱老师(是谁|在哪|电话|邮箱|办公室|怎么联系)/.test(s) && !/其他|别的/.test(s)) return { ...tell(`你们学院的教学秘书是${ME.secretary}，办公室在五教 5206，分机 3806，邮箱 yqqian@nwst.edu.cn。\n\n她只看得到计算机学院开的课。`, ['计算机学院', 'www.nwst.edu.cn/org/cs']), topic: 'who:cs' }

  const kind = kindOf(s)
  if (kind && kind !== '课表') return run(ASKS[kind])
  if (/我.{0,4}(选了|选的|修了|修).{0,6}(课|学分)|(多少|几个)学分.{0,4}(我|这学期)|(这|本)学期.{0,6}(几门课|多少学分|选了)/.test(s)) return run(picked)
  if (/(今天|明天|后天|我).{0,6}(要干什么|有什么(事|安排)|要做什么|该做什么|日程|计划)/.test(s)) return run(agenda)

  // 课
  if (kind === '课表') {
    const day = dayIn(s, w.clock)
    const soonest = next(w)
    if (/下一?节|接下来|待会|等会|一会|马上|过会/.test(s)) return soonest ? tell(`${soon(soonest.start, w.clock)}，${soonest.name || soonest.code}${soonest.note ? `（${soonest.note}）` : ''}，在 ${soonest.room}。`, JW, `day:${soonest.day}`) : tell('后面三周都没有课了。', JW)
    if (/^我?(现在|这会儿?|此刻)/.test(s)) {
      const c = classes(w, dayOf(w.clock)).find((x) => x.start <= w.clock && w.clock < x.end)
      return tell(c ? `现在是${c.name || c.code}，在 ${c.room}，上到 ${hm(c.end)}。` : `现在没有课。${soonest ? `下一节${soon(soonest.start, w.clock)}，${soonest.name || soonest.code}，${soonest.room}。` : ''}`, JW)
    }
    if (/这周|本周|下周(?![一二三四五六日天末])|课表/.test(s) && !(day && !/这周|本周/.test(s))) {
      const from = (Math.floor(dayOf(w.clock) / 7) + (/下周/.test(s) ? 1 : 0)) * 7
      const all = Array.from({ length: 7 }, (_, i) => classes(w, from + i))
      return tell(`${/下周/.test(s) ? '下周' : `第 ${nowWeek(w.clock)} 周`} ${all.flat().length} 节课：\n${all.flatMap((l, i) => (l.length ? [`${DAYS[i]}　${l.map((c) => `${hm(c.start)} ${c.name || c.code} ${c.room}`).join('；')}`] : [])).join('\n')}${all.flat().some((c) => !c.name) ? NAMELESS : ''}`, JW)
    }
    const d = day ?? { day: dayOf(w.clock), name: '今天' }
    if (/早起|[第头]一节|懒觉|睡到/.test(s)) {
      const c = classes(w, d.day)[0]
      return tell(c ? `${d.name}第一节${hm(c.start)}，${c.name || c.code}，${c.room}。${/早起|懒觉|睡到/.test(s) ? (c.start % D < 520 ? '要早起。' : '不用早起。') : ''}` : `${d.name}没有课${/早起|懒觉|睡到/.test(s) ? '，可以睡懒觉' : ''}。`, JW, `day:${d.day}`)
    }
    if (d.day === dayOf(w.clock) && /还|剩/.test(s)) {
      const left = classes(w, d.day).filter((c) => c.end > w.clock && (!partOf(s) || inPart(c, partOf(s))))
      return tell(left.length ? `${partOf(s) || '今天'}还有 ${left.length} 节：\n${left.map(row).join('\n')}` : `今天${partOf(s) || '后面'}没有课了。`, JW, `day:${d.day}`)
    }
    return daily(w, d.day, d.name, partOf(s))
  }
  const c = courseIn(s, w)
  if (c && /在哪|哪个教室|哪里上|教室|几点上|什么时候上|周几|星期几|老师是谁|谁教|谁上|哪天/.test(s) && !/答疑|考试|期中|期末/.test(s))
    return tell(`${c.name}，${c.teacher}。\n${c.slots.map((x) => `${DAYS[x.day - 1]}第 ${x.from}–${x.to} 节，${x.room}${x.note ? `，${x.note}` : ''}`).join('\n')}`, ['教务系统', `jw.nwst.edu.cn/course/${c.code}`], `course:${c.code}`)
  return null
}
