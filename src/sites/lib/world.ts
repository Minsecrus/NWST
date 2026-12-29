import { T } from '@/kernel/clock'
import { BOOK, MINGCHE, SHENNIAN } from '@/kernel/facts'
import { f, say, type Beat } from '@/story/kit'
import { of, type Act, type World } from '@/world/ledger'
import { addr, type Addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Page, Part, Txn } from '@/world/parts'
import { clockOf, dateText, dayName, hm, monthDay, office } from '@/world/time'

export interface Mate {
  id: string
  name: string
  /** 对方点确认的时刻，null 是一直没点 */
  ok: number | null
}
/** 要出现在通知、邮件里的书目信息。跟着账走，别处不用加载馆藏目录 */
export interface Slip {
  book: string
  copy: string
  title: string
  call: string
}
export type SeatDo = 'in' | 'away' | 'back' | 'off'

declare module '@/world/ledger' {
  interface ActMap {
    /** 要一册书。fetch 馆员到架上取，queue 等别人还，ill 从外馆借。ready 是书到预约架的时刻，提交时就定下来 */
    'lib.hold': Slip & { way: 'fetch' | 'queue' | 'ill'; place: string; days: number; ready: number }
    'lib.unhold': { hold: string }
    /** 从预约架取走，办好借出 */
    'lib.take': Slip & { hold: string; days: number }
    'lib.renew': { loan: string; title: string }
    /** 投进还书箱 */
    'lib.return': { loan: string; title: string }
    'lib.pay': { fees: string[]; amount: number }
    'lib.list': { list: string; book: string; title: string; by: string; call: string; on: boolean }
    'lib.unlist': { list: string }
    'lib.pref': Partial<Prefs> & { news?: string[] }
    'lib.seat': { seat: string; from: number; to: number }
    'lib.seat.do': { ref: string; what: SeatDo }
    'lib.room': { room: string; from: number; to: number; min: number; use: string; mates: Mate[] }
    'lib.room.do': { ref: string; what: 'in' | 'off' }
    /** 荐购。have 是馆里已有这种书，荐的是复本 */
    'lib.buy': { title: string; author: string; press: string; year: string; n: number; why: string; have: boolean }
    /** 从外馆要一篇文章 */
    'lib.paper': { title: string; from: string; where: string; pages: number; found: boolean }
    'lib.paper.take': { ref: string }
    /** 密集书库调阅。newer 是架上能借到的新版 */
    'lib.stack': Slip & { use: string; days: string; newer: string; frail: boolean }
    'lib.stack.off': { ref: string }
    'lib.ask': { topic: string; text: string }
    'lib.talk': { talk: string; title: string; when: number; place: string; wait: number }
    'lib.talk.off': { talk: string }
  }
}

export const LIB = addr('图书馆', 'lib')
export const FEI = addr('费慧', 'hfei')
export const ZHUANG = addr('庄敏', 'mzhuang')
export const GENG = addr('耿树声', 'shsgeng')

const DAY = 1440
export const dayOf = (c: number) => Math.floor(c / DAY)
export const RULE = { max: 30, days: 60, more: 30, short: 14, keep: 3, fine: 0.1, checkin: 30, away: 45, strikes: 3, ban: 7 } as const

/** 总服务台开着的时间：每天 8:00–21:00，中秋 9:00–17:00 */
const DESK = (day: number): [number, number] => (day === 4 ? [540, 1020] : [480, 1260])
export const deskOpen = (at: number) => {
  const [a, b] = DESK(dayOf(at))
  const t = at - dayOf(at) * DAY
  return t >= a && t < b
}
/** 从 at 起，服务台再忙 mins 分钟之后的时刻 */
export function desk(at: number, mins: number) {
  let c = at
  let left = mins
  for (;;) {
    const day = dayOf(c)
    const [a, b] = DESK(day)
    const start = Math.max(c, day * DAY + a)
    const room = day * DAY + b - start
    if (room > left) return start + left
    if (room > 0) left -= room
    c = (day + 1) * DAY
  }
}

// ————— 借阅 —————
export interface Loan extends Slip {
  id: string
  from: number
  /** 14 天是短借 */
  days: number
  /** 应还那天的 0 点 */
  due: number
  renewed: boolean
  /** 投进还书箱的时刻 */
  back?: number
}
type Start = Pick<Loan, 'id' | 'from' | 'days' | 'back'> & Slip
/** 开学时就在手上的三本，和开学后已经还掉的两本。条码要和目录一致，测试里核对 */
export const START: Start[] = [
  { id: 'l1', book: '721972', copy: 'NW02219361', title: '数学分析教程（上册）', call: 'O17 / C35 / 2012', from: clockOf('2026-09-06 15:12'), days: 60 },
  { id: 'l2', book: '336326', copy: 'NW08358521', title: 'C程序设计语言', call: 'TP312 / K39 / 2004', from: clockOf('2026-09-08 12:31'), days: 60 },
  { id: 'l3', book: '429645', copy: 'NW06295624', title: '力学与理论力学（上册）', call: 'O3 / Y24 / 2008', from: clockOf('2026-09-09 17:46'), days: 14 },
  { id: 'l4', book: '566067', copy: 'NW06655121', title: '鸟哥的Linux私房菜 基础学习篇', call: 'TP316.89 / N56 / 2010', from: clockOf('2026-08-23 10:20'), days: 60, back: clockOf('2026-09-05 11:03') },
  { id: 'l5', book: '203481', copy: 'NW09033660', title: '银河系搭车客指南', call: 'I561.45 / A21 / 2011', from: clockOf('2026-08-23 10:21'), days: 60, back: clockOf('2026-09-13 20:36') },
]
export const MECH = 'l3'

/** 9 月 25 日到期的顺延到 28 日 */
const shift = (day: number) => (day === 4 ? 7 : day)
export const dueDay = (from: number, days: number) => shift(dayOf(from) + days) * DAY
const till = <A extends Act>(list: A[], t: number) => list.filter((a) => a.at <= t)

/** t 时刻看到的全部借阅，含已还的 */
export function borrowed(w: Pick<World, 'acts'>, t: number): Loan[] {
  const more = till(of(w, 'lib.renew'), t)
  const back = till(of(w, 'lib.return'), t)
  const taken: Start[] = till(of(w, 'lib.take'), t).map((a) => ({ id: a.id, book: a.book, copy: a.copy, title: a.title, call: a.call, from: a.at, days: a.days }))
  return [...START, ...taken].map((l) => {
    const renewed = more.some((a) => a.loan === l.id)
    const due = dueDay(l.from, l.days)
    return { ...l, renewed, due: renewed ? shift(dayOf(due) + (l.days === RULE.short ? RULE.short : RULE.more)) * DAY : due, back: l.back ?? back.find((a) => a.loan === l.id)?.at }
  })
}
export const loans = (w: World, t = w.clock) => borrowed(w, t).filter((l) => l.back === undefined || l.back > t).sort((a, b) => a.due - b.due)
/** 关掉“保留借阅历史”时，已有的也一并清掉；再打开，只从那以后重新记 */
export const history = (w: World) => {
  const off = of(w, 'lib.pref').filter((a) => a.keepHistory === false)
  return borrowed(w, w.clock)
    .filter((l) => l.back !== undefined && prefs(w, l.back).keepHistory && !off.some((a) => a.at >= l.back!))
    .sort((a, b) => b.back! - a.back!)
}
export const isLate = (l: Loan, t: number) => t >= l.due + DAY
/** 逾期几天。还书箱全天能投，按投箱那天算 */
export const lateDays = (l: Loan, t: number) => Math.max(0, dayOf(l.back ?? t) - dayOf(l.due))
/** 开箱清点：每天 8:00、13:00、18:00 */
export function cleared(back: number) {
  const d = dayOf(back) * DAY
  return [480, 780, 1080, DAY + 480].map((x) => d + x).find((x) => x > back)!
}

// ————— 欠费 —————
export interface Fee {
  id: string
  at: number
  what: string
  amount: number
  paid?: number
}
export const yuan = (n: number) => n.toFixed(2)
export function fees(w: World, t = w.clock): Fee[] {
  const pay = till(of(w, 'lib.pay'), t)
  const late = borrowed(w, t)
    .filter((l) => l.back !== undefined && lateDays(l, t) > 0)
    .map((l) => ({ id: 'late.' + l.id, at: l.back!, what: `逾期 ${lateDays(l, t)} 天：${l.title}`, amount: lateDays(l, t) * RULE.fine }))
  const post = till(of(w, 'lib.take'), t)
    .filter((a) => of(w, 'lib.hold').find((h) => h.id === a.hold)?.way === 'ill')
    .map((a) => ({ id: 'post.' + a.id, at: a.at, what: `馆际互借运费：${a.title}`, amount: ILL_FEE }))
  return [...late, ...post].map((x) => ({ ...x, paid: pay.find((p) => p.fees.includes(x.id))?.at })).sort((a, b) => b.at - a.at)
}
export const ILL_FEE = 15
/** 借不了、续不了的原因 */
export function barred(w: World) {
  if (loans(w).some((l) => isLate(l, w.clock))) return '您有逾期未还的图书，归还后才能办理。'
  if (fees(w).some((x) => !x.paid)) return '您有未缴的费用，缴清后才能办理。'
  if (loans(w).length + holds(w).filter((h) => h.live).length >= RULE.max) return `在借和预约的图书合计已满 ${RULE.max} 册。`
}
export function renewBar(l: Loan, w: World) {
  if (l.copy.startsWith('ILL')) return '外馆图书不能续借'
  if (l.renewed) return '已续借过一次'
  if (isLate(l, w.clock)) return '已逾期，不能续借'
}

// ————— 委托、预约 —————
export interface Hold {
  id: string
  a: Act<'lib.hold'>
  state: '馆员取书中' | '排队等候' | '外馆寄送中' | '已到预约架' | '已取' | '已取消' | '逾期未取'
  live: boolean
  /** 保留到什么时候 */
  keep: number
}
const keepTill = (ready: number) => {
  const day = dayOf(ready) + RULE.keep
  return day * DAY + DESK(day)[1]
}
export function holds(w: World, t = w.clock): Hold[] {
  const off = till(of(w, 'lib.unhold'), t)
  const got = till(of(w, 'lib.take'), t)
  return till(of(w, 'lib.hold'), t)
    .map((a): Hold => {
      const keep = keepTill(a.ready)
      const state = got.some((x) => x.hold === a.id) ? '已取' : off.some((x) => x.hold === a.id) ? '已取消' : t >= keep ? '逾期未取' : t >= a.ready ? '已到预约架' : a.way === 'fetch' ? '馆员取书中' : a.way === 'ill' ? '外馆寄送中' : '排队等候'
      return { id: a.id, a, keep, state, live: !['已取', '已取消', '逾期未取'].includes(state) }
    })
    .reverse()
}
/** 预约架按学号末两位分格 */
export const PIGEON = `${ME.id.slice(-2)} 格`

// ————— 偏好 —————
export interface Prefs {
  /** 提前几天提醒到期 */
  remind: 1 | 3 | 7
  /** 保留借阅历史 */
  keepHistory: boolean
  /** 订阅新书通报的大类 */
  classes: string[]
}
export function prefs(w: Pick<World, 'acts'>, t = Infinity): Prefs {
  const out: Prefs = { remind: 3, keepHistory: true, classes: [] }
  for (const { remind, keepHistory, classes } of till(of(w, 'lib.pref'), t)) {
    if (remind) out.remind = remind
    if (keepHistory !== undefined) out.keepHistory = keepHistory
    if (classes) out.classes = classes
  }
  return out
}

// ————— 书单 —————
export interface Listed {
  book: string
  title: string
  by: string
  call: string
}
export const WISH = '想看的书'
export function lists(w: Pick<World, 'acts'>): Map<string, Listed[]> {
  const out = new Map<string, Listed[]>()
  for (const a of of(w, 'lib.list', 'lib.unlist')) {
    if (a.k === 'lib.unlist') out.delete(a.list)
    else {
      const rest = (out.get(a.list) ?? []).filter((x) => x.book !== a.book)
      out.set(a.list, a.on ? [...rest, { book: a.book, title: a.title, by: a.by, call: a.call }] : rest)
    }
  }
  return out
}

// ————— 座位 —————
export interface Sitting {
  id: string
  seat: string
  from: number
  to: number
  state: '已预约' | '使用中' | '暂离' | '已结束' | '已取消' | '未签到，已释放' | '暂离超时，已释放'
  live: boolean
  /** 实际空出来的时刻 */
  end: number
  /** 暂离到几点 */
  until?: number
}
export function sittings(w: Pick<World, 'acts'>, t: number): Sitting[] {
  const all = till(of(w, 'lib.seat.do'), t)
  return till(of(w, 'lib.seat'), t).map((a): Sitting => {
    const base = { id: a.id, seat: a.seat, from: a.from, to: a.to }
    const mine = all.filter((x) => x.ref === a.id)
    const come = mine.find((x) => x.what === 'in')
    const off = mine.find((x) => x.what === 'off')
    const late = a.from + RULE.checkin
    if (!come) {
      if (off) return { ...base, state: '已取消', live: false, end: off.at }
      return t >= late ? { ...base, state: '未签到，已释放', live: false, end: late } : { ...base, state: '已预约', live: true, end: a.to }
    }
    let away: number | undefined
    for (const x of mine) {
      if (away !== undefined && x.at >= away + RULE.away) break
      if (x.what === 'away') away = x.at
      if (x.what === 'back') away = undefined
      if (x.what === 'off') return { ...base, state: '已结束', live: false, end: x.at }
    }
    const lost = away === undefined ? Infinity : away + RULE.away
    if (t >= lost && lost < a.to) return { ...base, state: '暂离超时，已释放', live: false, end: lost }
    if (t >= a.to) return { ...base, state: '已结束', live: false, end: a.to }
    return { ...base, state: away === undefined ? '使用中' : '暂离', live: true, end: a.to, ...(away === undefined ? {} : { until: lost }) }
  })
}
export interface Strike {
  id: string
  at: number
  what: string
}
/** 违约：座位未签到、暂离超时，研讨间成团后没人来 */
export function strikes(w: World, t = w.clock): Strike[] {
  const seat = sittings(w, t).filter((s) => s.state.includes('释放')).map((s) => ({ id: s.id, at: s.end, what: `${seatText(s.seat)}，${s.state}` }))
  const room = rooms(w, t).filter((r) => r.state === '未签到，已释放').map((r) => ({ id: r.id, at: r.a.from + 15, what: `研讨间 ${r.a.room}，${r.state}` }))
  return [...seat, ...room].sort((a, b) => b.at - a.at)
}
/** 三十天内违约满三次，从最后一次起停用七天 */
export function banned(w: World, t = w.clock) {
  const near = strikes(w, t).filter((s) => s.at > t - 30 * DAY)
  if (near.length < RULE.strikes) return
  const till = near[0].at + RULE.ban * DAY
  return t < till ? till : undefined
}
const AREA: Record<string, string> = { W: '靠窗', C: '中排', D: '自习区', Q: '期刊室', R: '阅览室' }
/** 4-W09 → 四楼靠窗 09 */
export const seatText = (seat: string) => `${'一二三四'[Number(seat[0]) - 1]}楼${AREA[seat[2]]} ${seat.slice(3)} 号`

// ————— 研讨间 —————
export interface Booking {
  id: string
  a: Act<'lib.room'>
  state: '待同伴确认' | '已成团' | '使用中' | '已结束' | '已取消' | '人数不足，已取消' | '未签到，已释放'
  live: boolean
  /** 凑够人数的时刻 */
  full: number
}
export function rooms(w: Pick<World, 'acts'>, t: number): Booking[] {
  const all = till(of(w, 'lib.room.do'), t)
  return till(of(w, 'lib.room'), t)
    .map((a): Booking => {
      const oks = a.mates.map((m) => m.ok).filter((x): x is number => x !== null).sort((x, y) => x - y)
      const full = oks[a.min - 2] ?? Infinity
      const off = all.find((x) => x.ref === a.id && x.what === 'off')
      const come = all.find((x) => x.ref === a.id && x.what === 'in')
      const at = (state: Booking['state'], live = false): Booking => ({ id: a.id, a, state, live, full })
      if (off && !come) return at('已取消')
      if (full > a.from - 30) return t >= a.from - 30 ? at('人数不足，已取消') : at('待同伴确认', true)
      if (come) return off || t >= a.to ? at('已结束') : at('使用中', true)
      if (t >= a.from + 15) return at('未签到，已释放')
      return t >= full ? at('已成团', true) : at('待同伴确认', true)
    })
    .reverse()
}

// ————— 荐购、互借、调阅、咨询 —————
export interface Step {
  at: number
  text: string
}
const past = (steps: Step[], t: number) => steps.filter((s) => s.at <= t)

/** 采编部怎么处理一条荐购 */
export function buying(a: Act<'lib.buy'>): (Step & { state: string })[] {
  const got = office(a.at, 45)
  const verdict = office(a.at, 460)
  const text = `${a.title} ${a.why}`
  const latin = !/[一-鿿]/.test(a.title)
  const year = Number(a.year)
  const no = (t: string) => [{ at: got, state: '已受理', text: '采编部已受理。' }, { at: verdict, state: '不予采购', text: t }]
  if (/习题全解|课后答案|答案|真题|押题|题库|速成/.test(text)) return no('习题答案、真题汇编类图书不在采购范围内。教材本身需要增加复本的，可以另行荐购。')
  if (/漫画|轻小说|手账/.test(text)) return no('此类图书以市馆收藏为主，我馆经费优先保证教学科研用书。可持校园卡到市图书馆办理借阅。')
  if (year && year < 2006) return no(`${a.year} 年版已无现货，向三家书商询价均无结果。建议改走馆际互借。`)
  if (latin) return [{ at: got, state: '已受理', text: '采编部已受理，外文原版需学院会签。' }, { at: verdict, state: '待会签', text: `外文原版图书单价较高，采购单已转${ME.college}图书委员会，每月最后一周集中会签一次。` }]
  const n = a.have ? Math.min(3, Math.max(1, a.n)) : Math.min(3, a.n + 1)
  return [
    { at: got, state: '已受理', text: '采编部已受理。' },
    { at: verdict, state: '已订购', text: a.have ? `已加订复本 ${n} 册，随 10 月第一批订单发出。` : `已列入 10 月第一批订单，订 ${n} 册，预计四周后到馆，到馆后优先通知您。` },
    { at: office(a.at, 460 * 20), state: '已到馆', text: '图书已到馆，编目后上新书架，您可以优先预约。' },
  ]
}
export const buyNow = (a: Act<'lib.buy'>, t: number) => past(buying(a), t).at(-1) as (Step & { state: string }) | undefined

export function paper(a: Act<'lib.paper'>): (Step & { state: string })[] {
  const got = office(a.at, 50)
  if (!a.found) return [{ at: got, state: '已受理', text: '已向外馆发出请求。' }, { at: office(a.at, 500), state: '未找到', text: '已查询四家外馆，按您填写的卷期没有找到这篇文章。请核对刊名、年份和页码后重新提交，或在咨询台留言，由馆员协助查找。' }]
  return [
    { at: got, state: '已受理', text: '已向外馆发出请求。' },
    { at: office(a.at, 420), state: '可领取', text: `外馆已传来复印件，A4 共 ${a.pages} 页，放在总服务台，凭校园卡领取，保留十天。复印件供个人学习使用。` },
  ]
}
export const paperNow = (w: World, a: Act<'lib.paper'>, t = w.clock) => {
  const s = past(paper(a), t).at(-1) as (Step & { state: string }) | undefined
  return s?.state === '可领取' && of(w, 'lib.paper.take').some((x) => x.ref === a.id && x.at <= t) ? { ...s, state: '已领取' } : s
}

const isOld = (a: Act<'lib.stack'>) => a.call === BOOK.call
export function stackAnswer(a: Act<'lib.stack'>): string {
  const body = isOld(a)
    ? '这一册出版于 1965 年，全馆只有这一本，书脊已经开裂，纸张酸化，平摊扫描会散页，所以不外借，也不能扫描。\n\n可以在密集书库旁的阅览桌上看，由馆员在场取放。需要任课教师在调阅单上签字，交到总服务台，我们再安排出库、除尘、静置，全程约五个工作日。'
    : a.newer
      ? `馆里有${a.newer}在架，内容是同一部书，可以直接借走，建议先看这一版。\n\n如果确实要核对旧版原文，请任课教师在调阅单上签字，交到总服务台，约五个工作日后可以在馆内阅览。`
      : a.frail
        ? '这一册纸张发脆，不外借，也不宜扫描。请任课教师在调阅单上签字后交到总服务台，约五个工作日后可以在馆内阅览。'
        : '这一册可以在馆内阅览，不外借。请任课教师在调阅单上签字后交到总服务台，约五个工作日后通知您来看。只需要其中一两章的，也可以在调阅单上写明页码，由馆员扫描后发到您的邮箱。'
  return body
}
export const stackOff = (w: World, a: Act<'lib.stack'>) => of(w, 'lib.stack.off').find((x) => x.ref === a.id)
export const stackAt = (a: Act<'lib.stack'>) => office(a.at, 75)
export const stackForm = (a: Act<'lib.stack'>) => `南梧科学技术大学图书馆
密集书库文献调阅单

读者：${ME.name}　${ME.id}　${ME.college}
题名：${a.title}
索书号：${a.call}
条码：${a.copy}
用途：${a.use}
希望阅览日期：${a.days}

阅览方式：馆内阅览，不外借

任课教师（签字）：________________
课程名称：________________
日期：________________

馆员（经办）：________________
出库日期：________________
归库日期：________________
`

// ————— 咨询台 —————
const has = (text: string, re: RegExp) => re.test(text)
/** 咨询台的答复。邮件和网上留言是同一拨人在回 */
export function reply(raw: string, files: string[] = []): { from: Addr; mins: number; body: string } {
  const text = raw.replace(/图书馆/g, '馆里')
  const r = (from: Addr, mins: number, body: string) => ({ from, mins, body })
  const dig = /帮我在(.+?)里查[：:]\s*([^\n]*)/.exec(raw)
  if (dig) {
    const [, where, what] = dig
    if (what.trim().length < 2) return r(FEI, 40, `要查什么没有写上。把题目或者几个关键词发给我，我在${where}里替你查。\n\n费慧`)
    const n = 12 + ([...what].reduce((s, c) => s + c.codePointAt(0)!, 0) % 380)
    const words = what.trim().replace(/[。？?！!]/g, '').replace(/的/g, ' ').split(/[\s，、,]+/).filter(Boolean)
    return r(FEI, 110, `在${where}里查过了，检索式是：\n${words.map((x) => `主题=“${x}”`).join(' AND ')}\n\n命中 ${n} 条，近五年的 ${Math.ceil(n * 0.22)} 条。${n > 150 ? '范围偏宽，建议加上年份，或者把关键词换得再具体一点。' : '数量合适，可以从被引次数最高的几篇看起。'}题录清单打印好放在总服务台，报学号来取。\n\n要其中哪一篇的全文，把题名发给我，走文献传递，不收费。10 月 8 日账号开通以后，用上面的检索式可以自己接着查。\n\n费慧`)
  }
  if (files.some((n) => n.includes('调阅单')))
    return r(GENG, 60, '调阅单收到了，但“任课教师”一栏是空的。\n\n签字要老师手写，打印出来请老师签好，交到一楼总服务台就行。没有签字的我们不能开库。')
  if (has(text, new RegExp(`${BOOK.title}|${BOOK.author}|A84`)))
    return r(GENG, 90, `您问的是 ${BOOK.call} 这一册，2021 年旧书普查时移进了地下密集书库，不外借，也不开架。普查以后没有出过库。\n\n要看原书，在书目页上提交调阅申请，请任课教师签字，馆内阅览，大约五个工作日。\n\n典藏部 耿树声`)
  if (has(text, /密集书库|旧书|老书|调阅|普查|移库/))
    return r(GENG, 80, 'O 类和 TP 类 1980 年以前出版的书，2021 年都移进了地下密集书库，不外借。需要的话在那本书的页面上提交调阅申请，写明用途。\n\n今年的普查只清点二至四楼开架的旧书：二楼 9 月 21 日到 30 日，三楼 10 月 9 日到 16 日，四楼 10 月 19 日到 30 日。清点中的书到总服务台登记，一般当天能取到。\n\n典藏部 耿树声')
  if (has(text, /W ?0?7\b|(靠窗|座位).{0,8}\b0?7\b/) || (has(text, /靠窗/) && has(text, /一直|没人|空着|总是|每天/)))
    return r(FEI, 70, '四楼靠窗 07 号我们也注意到了。这个座位从 9 月 3 日起每天都有人约，每半小时约一次，一次也没有签到，系统按规定释放，马上又约上。\n\n我们按预留的电话打过去，是空号。值班的同学去看过几次，那里没有人。\n\n您要用的话直接坐，真有人来再让。后台的事我们已经报给网信中心了。\n\n费慧')
  if (has(text, /占座|占位|书包/)) return r(FEI, 40, '拿东西占座的，离座超过 45 分钟我们会收走，放在一楼总服务台，水杯和书包都有地方放。\n\n看到长时间没人的座位，告诉楼层值班的同学，或者把座位号发给我们。\n\n费慧')
  if (has(text, /座位|选座|签到|违约|暂离|自习/)) return r(FEI, 40, '座位在[座位预约](/seat)里约，当天和次日的都行，开始后 30 分钟内签到。中途离开点一下“暂离”，45 分钟以内回来，座位还在。\n\n约了不来记一次违约，30 天内满三次停用七天。来不了提前取消，不算违约。\n\n费慧')
  if (has(text, /研讨间|讨论室|小组/)) return r(FEI, 40, '研讨间在三楼，一共四间，网上预约。要填同伴的学号，同伴在开始前半小时之前确认，人数够了才算约上。有屏幕的是 304。\n\n费慧')
  if (has(text, /丢|遗失|弄湿|破损|赔|撕|污/) && has(text, /书/)) return r(FEI, 60, '书丢了或者弄坏了，先别急。买一本同样版次的来赔，我们收两块钱加工费，书就算还上了。买不到的，按定价的两倍赔。\n\n带校园卡到一楼总服务台办。在应还日期以前来，不会算逾期。\n\n费慧')
  if (has(text, /水杯|雨伞|耳机|钥匙|捡到|失物|落在|丢了/)) return r(FEI, 30, '馆里捡到的东西都在一楼总服务台，水杯在最下面两层。来的时候说一下大概哪天、哪个位置丢的，不用带证明。\n\n每周五下午集中清一次座位，那之后再来问一遍也行。\n\n费慧')
  if (has(text, /逾期|欠费|罚|超期/)) return r(FEI, 40, '逾期每册每天一角，还书那天就停。先把书投进还书箱，清点以后费用会出现在[我的图书馆](/mine)里，从校园卡扣，缴清就能继续借。\n\n9 月 25 日中秋到期的，顺延到 28 日，不算逾期。\n\n费慧')
  if (has(text, /续借|延期|到期/)) return r(FEI, 40, '普通图书 60 天，可以续一次，再加 30 天。教学参考书和新书短借 14 天，也能续一次，加 14 天。在[我的图书馆](/mine)里点“续借”就行，逾期以后就续不了了。\n\n费慧')
  if (has(text, /买|荐购|采购|没有这本|复本不够/)) return r(ZHUANG, 60, '欢迎荐购。在[荐购图书](/service/buy)里填书名和作者，一般一个工作日有答复，订到以后四周左右到馆，到了先通知荐购的同学。\n\n习题答案和真题我们不买。\n\n采编部 庄敏')
  if (has(text, /互借|外馆|别的(学校|图书馆)|外校/)) return r(ZHUANG, 60, '馆里没有的书可以走[馆际互借](/service/ill)，外馆寄来大约一周，运费 15 元，从校园卡扣。只要其中一篇文章的，选文献传递，不收费。\n\n庄敏')
  if (has(text, /知网|数据库|期刊|论文|文献|检索|校外|vpn/i)) return r(FEI, 60, '2026 级本科生的数据库账号 10 月 8 日开通，在那之前可以到一楼电子阅览室用馆里的机器查，或者把题目发给我，我替你查。\n\n想学怎么查文献，[讲座与培训](/service/talk)里有给新生的专场。\n\n费慧')
  if (has(text, /几点|开门|关门|开馆|闭馆|中秋|国庆|放假/)) return r(FEI, 30, '每天 7:00 到 22:30 开馆，总服务台 8:00 到 21:00。9 月 25 日中秋只开 9:00 到 17:00，26、27 日照常。国庆的安排月底前会发公告。\n\n费慧')
  if (has(text, /能借(几|多少)|借多久|多少本|几本|期限/)) return r(FEI, 30, '本科生最多 30 册，60 天，可以续一次，再加 30 天。教学参考书和新书架上的只借 14 天。\n\n费慧')
  if (has(text, /打印|复印|扫描/)) return r(FEI, 30, '自助打印机在一楼电子阅览室门口，黑白一角一面，扫码传文件。要复印馆里的书，不能超过全书的三分之一。\n\n费慧')
  if (has(text, /找不到|不在架|架上没有/)) return r(GENG, 50, '状态是“在架”却找不到的，多半是有人看完放错了地方。把索书号发来，我们去顺架，找到以后放在预约架上通知您。急用的话直接点“委托取书”，由馆员去找。\n\n典藏部 耿树声')
  if (has(text, /志愿|勤工|兼职|整理书架|招人/)) return r(FEI, 80, '这学期书架整理还缺人，每周两次，每次两小时，在四楼和二楼。愿意来的话回信写上学院和有空的时间，国庆以后安排培训。\n\n费慧')
  if (has(text, /电话|住哪|是谁|学号|谁(借|约|坐)|借给谁/)) return r(FEI, 40, '读者的借阅和预约记录不对外提供，也不能替您转告。书在别人手里的，点“预约”，还回来会通知您。\n\n费慧')
  if (has(text, /谢谢|感谢/)) return r(FEI, 60, '不客气，有事再来。\n\n费慧')
  return r(FEI, 60, '来信收到了。\n\n麻烦再说具体一点：书的题名或者索书号、座位号、大概什么时间。着急的话直接到一楼总服务台，8:00 到 21:00 都有人。\n\n费慧')
}
export const askAt = (a: Act<'lib.ask'>) => office(a.at, reply(`${a.topic} ${a.text}`).mins)

// ————— 讲座 —————
export interface Joined {
  a: Act<'lib.talk'>
  /** 候补转正的时刻；报名就成功的等于报名时刻，排不上是 Infinity */
  in: number
}
export function joined(w: Pick<World, 'acts'>): Joined[] {
  const out = new Map<string, Joined>()
  for (const a of of(w, 'lib.talk', 'lib.talk.off')) {
    if (a.k === 'lib.talk.off') out.delete(a.talk)
    else {
      const up = office(a.at, a.wait * 70)
      out.set(a.talk, { a, in: !a.wait ? a.at : a.wait <= 4 && up < a.when - 60 ? up : Infinity })
    }
  }
  return [...out.values()]
}

// ————— 邮件 —————
const when = (c: number) => `${monthDay(c)}（${dayName(((c % 10080) + 10080) % 10080)}）${hm(((c % DAY) + DAY) % DAY)}`
const day = (c: number) => `${monthDay(c)}（${dayName(((c % 10080) + 10080) % 10080)}）`
const mail = (id: string, at: number, subject: string, body: string, from = LIB, re?: string): Mail => ({ id: 'lib.' + id, at, from, to: ME.mail, subject, body, ...(re ? { re } : {}) })
const MINE = '[我的图书馆](lib.nwst.edu.cn/mine)'

/** 到期前、当天、逾期后的提醒。每个时刻都按那时的状态判断，账本后面再添什么都不会改动已经发出的信 */
function dues(w: World): Mail[] {
  const out: Mail[] = []
  const renews = of(w, 'lib.renew')
  for (const l of borrowed(w, Infinity)) {
    const first = dueDay(l.from, l.days)
    const stages = [first, ...(renews.some((a) => a.loan === l.id) ? [l.due] : [])]
    for (const due of stages) {
      const live = (t: number) => borrowed(w, t).find((x) => x.id === l.id && x.due === due && (x.back === undefined || x.back > t))
      const id = `due.${l.id}.${dayOf(due)}`
      const send = (off: number, subject: string, body: string) => {
        const t = due + off * DAY + 540
        if (t > l.from && live(t)) out.push(mail(`${id}.${off}`, t, subject, body))
      }
      const again = due === first ? `要接着看，可以在${MINE}里续借一次，再加 ${l.days === RULE.short ? RULE.short : RULE.more} 天。` : '这本已经续借过一次，不能再续，请按时归还。'
      for (const n of [1, 3, 7] as const) if (prefs(w, due - n * DAY + 540).remind === n) send(-n, `还有 ${n} 天到期：${l.title}`, `《${l.title}》（${l.call}）应于 ${day(due)}归还。\n\n${again}\n\n还书箱在东图正门和东区 9 号楼一楼，全天可以投。`)
      send(0, `今天到期：${l.title}`, `《${l.title}》（${l.call}）今天到期。\n\n${due === first ? `今天 24:00 前仍可在${MINE}里续借。` : '请在今天 24:00 前投入还书箱。'}`)
      send(1, `已逾期：${l.title}`, `《${l.title}》（${l.call}）应于 ${day(due)}归还，已经逾期。\n\n逾期每天 ${RULE.fine} 元，到还书那天为止。逾期期间不能借新书、不能续借。`)
      send(7, `逾期 7 天：${l.title}`, `《${l.title}》（${l.call}）已逾期 7 天，仍未归还。\n\n如果书丢了，请到一楼总服务台办理赔偿，不必等到更晚。`)
    }
  }
  return out
}

function letters(w: World): Mail[] {
  const out: Mail[] = [
    mail('open', clockOf('2026-08-22 17:00'), '你的借阅权限已经开通', `你好，${ME.name}同学：\n\n校园卡就是借书证。本科生最多借 ${RULE.max} 册，${RULE.days} 天，可以续借一次，再加 ${RULE.more} 天。\n\n东图每天 7:00 到 22:30 开馆。座位、研讨间、委托取书都在[图书馆网站](lib.nwst.edu.cn)上办，书名记不全也没关系，用俗称搜得到。\n\n找不到想要的书，写信给 lib@nwst.edu.cn，有人回。`),
    ...dues(w),
  ]
  const unhold = of(w, 'lib.unhold')
  const take = of(w, 'lib.take')
  for (const h of of(w, 'lib.hold')) {
    const gone = [...unhold, ...take].find((x) => x.hold === h.id)
    const keep = keepTill(h.ready)
    if (gone && gone.at < h.ready) continue
    out.push(mail(`ready.${h.id}`, h.ready, `可以取书了：${h.title}`, `《${h.title}》（${h.call}）已放在一楼总服务台旁的预约架 ${PIGEON}，条码 ${h.copy}。\n\n请在 ${when(keep)} 前取走，过时放回书架。取书后在${MINE}里办理借出，或者在自助借还机上刷校园卡。${h.way === 'ill' ? `\n\n这是从外馆借来的书，借期 ${h.days} 天，不能续借，运费 ${ILL_FEE} 元。` : ''}`))
    if (!gone || gone.at >= keep) out.push(mail(`gone.${h.id}`, keep, `预约已失效：${h.title}`, `《${h.title}》在预约架上放了三天没有取，已经放回书架或转给下一位读者。\n\n仍然需要的，请重新申请。`))
  }
  for (const a of of(w, 'lib.return')) {
    const at = cleared(a.at)
    const l = borrowed(w, a.at).find((x) => x.id === a.loan)
    if (!l) continue
    const n = lateDays(l, a.at)
    out.push(mail(`back.${a.id}`, at, `已归还：${a.title}`, `《${a.title}》已从还书箱取出，核对无误，归还日期 ${monthDay(a.at)}。${n ? `\n\n逾期 ${n} 天，应缴 ${yuan(n * RULE.fine)} 元，请在${MINE}里从校园卡缴纳。` : ''}`))
  }
  for (const s of strikes(w, Infinity)) out.push(mail(`strike.${s.id}`, s.at, '座位违约提醒', `${s.what}，记违约一次。\n\n30 天内违约满 ${RULE.strikes} 次，暂停预约 ${RULE.ban} 天。来不了请提前取消，临时离开请点“暂离”。`))
  for (const r of rooms(w, Infinity)) {
    const t = `研讨间 ${r.a.room}，${when(r.a.from)}至 ${hm(r.a.to % DAY)}`
    const off = of(w, 'lib.room.do').find((x) => x.ref === r.id && x.what === 'off')
    if (r.full <= r.a.from - 30) { if (!off || off.at > r.full) out.push(mail(`room.${r.id}`, r.full, `研讨间预约成功：${r.a.room}`, `${t}。\n\n${r.a.mates.filter((m) => m.ok !== null && m.ok <= r.full).map((m) => m.name).join('、')}已确认，人数够了。开始后 15 分钟内签到，过时释放。`)) }
    else if (!off) out.push(mail(`room.${r.id}`, r.a.from - 30, `研讨间预约已取消：${r.a.room}`, `${t}。\n\n${r.a.mates.filter((m) => m.ok === null || m.ok > r.a.from - 30).map((m) => m.name).join('、')}没有确认，人数不足 ${r.a.min} 人，预约自动取消，不计违约。`))
  }
  for (const a of of(w, 'lib.buy')) for (const s of buying(a).slice(1)) out.push(mail(`buy.${a.id}.${s.state}`, s.at, `荐购${s.state}：${a.title}`, `${s.text}\n\n采编部 庄敏`, ZHUANG))
  for (const a of of(w, 'lib.paper')) { const s = paper(a)[1]; out.push(mail(`paper.${a.id}`, s.at, `文献传递${s.state}：${a.title}`, `${s.text}\n\n庄敏`, ZHUANG)) }
  for (const a of of(w, 'lib.stack')) if (!stackOff(w, a) || stackOff(w, a)!.at > stackAt(a)) out.push(mail(`stack.${a.id}`, stackAt(a), `调阅申请答复：${a.title}`, `${stackAnswer(a)}\n\n调阅单在[我的申请](lib.nwst.edu.cn/mine/apply)里下载。\n\n典藏部 耿树声`, GENG))
  for (const a of of(w, 'lib.ask')) { const r = reply(`${a.topic} ${a.text}`); out.push(mail(`ask.${a.id}`, askAt(a), `咨询答复：${a.topic}`, `您问：${a.text}\n\n${links(r.body)}`, r.from)) }
  const talks = joined(w)
  for (const { a, in: ok } of talks) {
    if (ok < Infinity) out.push(mail(`talk.${a.id}`, Math.max(ok, a.at + 1), a.wait ? `候补成功：${a.title}` : `报名成功：${a.title}`, `${when(a.when)}，${a.place}。\n\n刷校园卡入场。来不了请在网站上取消，让给候补的同学。`))
    if (ok < a.when - 180) out.push(mail(`talk2.${a.id}`, a.when - 120, `两小时后开始：${a.title}`, `${when(a.when)}，${a.place}。`))
  }
  const bulletin = T(4, '10:00')
  const sub = of(w, 'lib.pref').filter((a) => a.classes && a.at < bulletin).at(-1)
  if (sub?.classes?.length && sub.news?.length) out.push(mail('news.2609', bulletin, '新书通报 2026 年第 9 期', `您订阅的类目本月入藏：\n\n${sub.news.join('\n')}\n\n都在一楼新书架，借期 14 天。[全部新书](lib.nwst.edu.cn/new)`))
  return out
}
/** 站内链接写成完整地址，信里才点得开 */
const links = (s: string) => s.replace(/\]\(\//g, '](lib.nwst.edu.cn/')

function answer(m: Mail): Mail[] | undefined {
  const who = [LIB, FEI, ZHUANG, GENG].find((x) => x.mail === m.to)
  if (!who) return undefined
  const r = reply(`${m.subject} ${m.body}`, m.files?.map((x) => x.name))
  const from = who === LIB ? r.from : who
  // 署名跟着寄信人走
  const body = links(r.body).replace(/(典藏部 |采编部 )?(费慧|庄敏|耿树声)$/, from.name)
  return [{ id: `lib.re.${m.id}.${from.mail}`, at: office(m.at, r.mins), from, to: ME.mail, re: m.id, subject: /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body }]
}

const txns = (w: World): Txn[] => of(w, 'lib.pay').map((a) => ({ id: 'lib.' + a.id, at: a.at, where: '图书馆 自助缴费', amount: -a.amount }))

// ————— 支线对白 —————
const mech = (s: World) => borrowed(s, s.clock).find((l) => l.id === MECH)!
const invited = (s: World, id: string) => of(s, 'lib.room').some((a) => a.mates.some((m) => m.id === id && m.ok !== null && m.ok <= s.clock))
const beats: Beat[] = [
  {
    id: 'lib.mech',
    when: (s) => f(s, 'joined') && s.clock >= T(3, '16:10') && s.clock < T(4, '17:00') && !mech(s).renewed && !mech(s).back,
    run: () => say('mingche', 'mingche', '杨维纮那本上册是不是在你手里', '图书馆六本全借出去了，有一本写着今天到期，我猜是你', '不急，你要续就续'),
  },
  {
    id: 'lib.mech.back',
    when: (s) => s.fired.includes('side:lib.mech') && !!mech(s).back && s.clock > cleared(mech(s).back!),
    run: () => say('mingche', 'mingche', '书我借到了，谢了', '里面夹了张草稿纸，第三题那个科里奥利力方向你写反了'),
  },
  {
    id: 'lib.room.mingche',
    when: (s) => f(s, 'joined') && invited(s, MINGCHE.id),
    run: () => say('mingche', 'mingche', '你约了研讨间？我点确认了', '三楼对吧，我从西区骑过去要十二分钟，早点说'),
  },
  {
    id: 'lib.room.shennian',
    when: (s) => f(s, 'nian') && invited(s, SHENNIAN.id),
    run: () => say('shennian', 'shennian', '研讨间我确认了。', '白板笔我带，那边的经常没水。'),
  },
]

export default {
  mails: letters,
  answer,
  txns,
  beats,
  pages: (): Promise<Page[]> => import('./pages').then((m) => m.pages),
} satisfies Part
