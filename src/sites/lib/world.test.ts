import { beforeEach, describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { act, worldNow, type ActMap, type Kind, type World } from '@/world/ledger'
import { inbox } from '@/world/mail'
import { ME } from '@/world/me'
import { clockOf } from '@/world/time'
import { SEATS, booked, daySlots, isFree, roomBusy } from './floors'
import lib, { MECH, RULE, banned, barred, buyNow, cleared, desk, fees, history, holds, joined, lists, loans, paperNow, prefs, renewBar, reply, rooms, sittings, stackAnswer, strikes } from './world'

const DAY = 1440
const jump = (clock: number) => game().set({ clock, cap: clock + 5000 })
const w = () => worldNow()
const put = <K extends Kind>(k: K, data: ActMap[K]) => act(k, data)
const mails = () => inbox(w()).filter((m) => m.id.startsWith('lib.'))
const got = (re: RegExp) => mails().filter((m) => re.test(m.subject))
const slip = { book: '911564', copy: 'NW07110012', title: '线性代数', call: 'O151.2 / T72 / 2014' }
const hold = (ready: number, more = {}) => put('lib.hold', { ...slip, way: 'fetch', place: '东图四楼科技书库', days: 60, ready, ...more })

beforeEach(() => {
  game().reset()
  jump(T(1, '09:40'))
})

describe('服务台时间', () => {
  it('晚上提交的第二天才办，中秋只开到五点', () => {
    expect(desk(T(1, '10:00'), 60)).toBe(T(1, '11:00'))
    expect(desk(T(1, '20:50'), 30)).toBe(T(2, '08:20'))
    expect(desk(T(2, '02:00'), 10)).toBe(T(2, '08:10'))
    expect(desk(T(5, '16:50'), 30)).toBe(5 * DAY + 480 + 20)
  })
})

describe('在借与续借', () => {
  it('开学时手上三本，力学那本周三到期', () => {
    expect(loans(w()).map((l) => [l.title, l.due])).toEqual([['力学与理论力学（上册）', T(3, '00:00')], ['数学分析教程（上册）', clockOf('2026-11-05')], ['C程序设计语言', clockOf('2026-11-07')]])
    expect(history(w()).length).toBe(2)
  })
  it('续借一次，短借加 14 天，普通书加 30 天，不能再续', () => {
    put('lib.renew', { loan: MECH, title: '' })
    put('lib.renew', { loan: 'l1', title: '' })
    const by = Object.fromEntries(loans(w()).map((l) => [l.id, l]))
    expect(by[MECH].due).toBe(clockOf('2026-10-07'))
    expect(by.l1.due).toBe(clockOf('2026-12-05'))
    expect(renewBar(by[MECH], w())).toBeTruthy()
    expect(renewBar(by.l2, w())).toBeUndefined()
  })
  it('没续的，提前三天、当天、逾期各来一封信；续过就不再催', () => {
    expect(got(/还有 3 天到期/).length).toBe(1)
    jump(T(3, '16:10'))
    expect(got(/今天到期：力学/).length).toBe(1)
    jump(T(4, '17:40'))
    expect(got(/已逾期：力学/).length).toBe(1)
    game().reset()
    jump(T(2, '12:20'))
    put('lib.renew', { loan: MECH, title: '' })
    jump(T(4, '17:40'))
    expect(got(/还有 3 天到期/).length).toBe(1)
    expect(got(/今天到期|已逾期/).length).toBe(0)
  })
  it('改提醒天数只影响还没发的信', () => {
    put('lib.pref', { remind: 1 })
    expect(prefs(w()).remind).toBe(1)
    expect(got(/还有 3 天到期/).length).toBe(1)
    jump(T(2, '12:20'))
    expect(got(/还有 1 天到期/).length).toBe(1)
  })
})

describe('还书与欠费', () => {
  it('逾期还书要交钱，交清才能再借，校园卡上留一笔', () => {
    jump(T(4, '18:00'))
    expect(barred(w())).toMatch(/逾期/)
    put('lib.return', { loan: MECH, title: '力学与理论力学（上册）' })
    expect(loans(w()).some((l) => l.id === MECH)).toBe(false)
    const [fee] = fees(w())
    expect(fee.amount).toBeCloseTo(0.1)
    expect(barred(w())).toMatch(/未缴/)
    put('lib.pay', { fees: [fee.id], amount: 0.1 })
    expect(barred(w())).toBeUndefined()
    expect(lib.txns!(w())).toMatchObject([{ where: '图书馆 自助缴费', amount: -0.1 }])
  })
  it('按投箱那天算，开箱后来信', () => {
    jump(T(3, '23:50'))
    put('lib.return', { loan: MECH, title: '力学与理论力学（上册）' })
    expect(fees(w())).toEqual([])
    expect(cleared(T(3, '23:50'))).toBe(T(4, '08:00'))
    expect(got(/已归还/).length).toBe(0)
    jump(T(4, '08:00'))
    expect(got(/已归还/).length).toBe(1)
  })
})

describe('委托取书', () => {
  it('备好后来信，取走变成在借', () => {
    const h = hold(T(1, '10:40'))
    expect(holds(w())[0].state).toBe('馆员取书中')
    expect(got(/可以取书/).length).toBe(0)
    jump(T(1, '10:40'))
    expect(holds(w())[0].state).toBe('已到预约架')
    expect(got(/可以取书/).length).toBe(1)
    put('lib.take', { ...slip, hold: h.id, days: 60 })
    expect(loans(w()).at(-1)).toMatchObject({ title: '线性代数' })
    expect(loans(w()).length).toBe(4)
    jump(T(5, '10:00'))
    expect(got(/失效/).length).toBe(0)
  })
  it('三天不取就失效；备好前取消不发信', () => {
    hold(T(1, '10:40'))
    jump(T(4, '20:59'))
    expect(holds(w())[0].live).toBe(true)
    jump(T(4, '21:00'))
    expect(holds(w())[0].state).toBe('逾期未取')
    expect(got(/失效/).length).toBe(1)
    game().reset()
    jump(T(1, '09:40'))
    const h = hold(T(1, '10:40'))
    put('lib.unhold', { hold: h.id })
    jump(T(1, '12:00'))
    expect(got(/线性代数/).length).toBe(0)
  })
  it('外馆的书借 30 天，不能续，运费走欠费', () => {
    const h = hold(T(1, '10:40'), { way: 'ill', copy: 'ILL000001', days: 30 })
    jump(T(1, '11:00'))
    put('lib.take', { ...slip, copy: 'ILL000001', hold: h.id, days: 30 })
    expect(renewBar(loans(w()).find((l) => l.copy === 'ILL000001')!, w())).toMatch(/外馆/)
    expect(fees(w())[0].amount).toBe(15)
  })
})

describe('座位', () => {
  const sit = (from: number, to: number, seat = '2-Q05') => put('lib.seat', { seat, from, to })
  const run = (ref: string, what: 'in' | 'away' | 'back' | 'off') => put('lib.seat.do', { ref, what })
  it('签到、暂离、回来、释放', () => {
    const a = sit(T(1, '10:00'), T(1, '12:00'))
    jump(T(1, '10:05'))
    run(a.id, 'in')
    expect(sittings(w(), w().clock)[0].state).toBe('使用中')
    run(a.id, 'away')
    jump(T(1, '10:40'))
    run(a.id, 'back')
    jump(T(1, '11:30'))
    expect(sittings(w(), w().clock)[0].state).toBe('使用中')
    jump(T(1, '12:00'))
    expect(sittings(w(), w().clock)[0].state).toBe('已结束')
    expect(strikes(w())).toEqual([])
  })
  it('不来记违约并来信，提前取消不记，满三次停用七天', () => {
    sit(T(1, '10:00'), T(1, '11:00'))
    const b = sit(T(1, '14:00'), T(1, '15:00'))
    run(b.id, 'off')
    jump(T(1, '10:30'))
    expect(strikes(w()).length).toBe(1)
    expect(got(/违约/).length).toBe(1)
    const c = sit(T(1, '11:00'), T(1, '14:00'))
    jump(T(1, '11:00'))
    run(c.id, 'in')
    run(c.id, 'away')
    jump(T(1, '12:00'))
    expect(sittings(w(), w().clock).find((s) => s.id === c.id)!.state).toBe('暂离超时，已释放')
    expect(banned(w())).toBeUndefined()
    sit(T(1, '15:00'), T(1, '16:00'))
    jump(T(1, '15:30'))
    expect(banned(w())).toBe(T(1, '15:30') + RULE.ban * DAY)
    jump(T(1, '15:30') + RULE.ban * DAY)
    expect(banned(w())).toBeUndefined()
  })
  it('余座稳定可复现，自己约了就不再空', () => {
    const free = (at: number) => SEATS.filter((s) => isFree(s.id, at, at + 120, w())).map((s) => s.id)
    const a = free(T(1, '14:00'))
    expect(free(T(1, '14:00'))).toEqual(a)
    expect(a.length).toBeGreaterThan(20)
    expect(a.filter((x) => x.startsWith('4-W')).length).toBeLessThan(4)
    sit(T(1, '14:00'), T(1, '16:00'), a[0])
    expect(free(T(1, '14:00'))).not.toContain(a[0])
  })
  it('四楼靠窗 07 号：整天有人约，从来没人签到，周四晚上以后停了', () => {
    const past = daySlots('4-W07', 0, w()).filter((s) => !s.live)
    expect(past.length).toBe(5)
    expect(new Set(past.map((s) => s.text))).toEqual(new Set(['未签到，已释放']))
    expect(isFree('4-W07', T(1, '09:30'), T(1, '10:30'), w())).toBe(false)
    expect(booked('4-W07', 3).at(-1)!.to).toBe(T(4, '19:30'))
    expect(booked('4-W07', 4)).toEqual([])
    expect(booked('4-W07', -20)).toEqual([])
  })
})

describe('研讨间', () => {
  const at = T(2, '14:00')
  const mates = (ok: (number | null)[]) => ok.map((x, i) => ({ id: `PB2602011${i}`, name: `同学${i}`, ok: x }))
  const ask = (ok: (number | null)[]) => put('lib.room', { room: '302', from: at, to: at + 120, min: 3, use: '讨论', mates: mates(ok) })
  it('人数够了才算约上', () => {
    ask([T(1, '10:00'), T(1, '11:00')])
    jump(T(1, '10:30'))
    expect(rooms(w(), w().clock)[0].state).toBe('待同伴确认')
    jump(T(1, '11:00'))
    expect(rooms(w(), w().clock)[0].state).toBe('已成团')
    expect(got(/研讨间预约成功/).length).toBe(1)
    expect(roomBusy('302', at, w())).toBe(true)
  })
  it('没人确认就自动取消，不算违约；成团了没去算一次', () => {
    ask([T(1, '10:00'), null])
    jump(T(2, '13:30'))
    expect(rooms(w(), w().clock)[0].state).toBe('人数不足，已取消')
    expect(got(/预约已取消/).length).toBe(1)
    jump(T(2, '15:00'))
    expect(strikes(w())).toEqual([])
    game().reset()
    jump(T(1, '09:40'))
    ask([T(1, '10:00'), T(1, '11:00')])
    jump(T(2, '14:15'))
    expect(strikes(w()).length).toBe(1)
  })
})

describe('荐购、传递、调阅、讲座', () => {
  const buy = (title: string, more = {}) => put('lib.buy', { title, author: '', press: '', year: '', n: 1, why: '需要', have: false, ...more })
  it('先受理，隔天有结果，来信署名采编部', () => {
    const a = buy('自组织临界')
    expect(buyNow(a, w().clock)).toBeUndefined()
    jump(T(1, '11:00'))
    expect(buyNow(a, w().clock)!.state).toBe('已受理')
    jump(T(2, '12:20'))
    expect(buyNow(a, w().clock)!.state).toBe('已订购')
    expect(got(/荐购已订购/)[0].from.mail).toBe('mzhuang@nwst.edu.cn')
  })
  it('答案、旧版、外文各有各的答复', () => {
    const end = T(3, '18:00')
    expect(buyNow(buy('高等数学习题全解'), end)!.state).toBe('不予采购')
    expect(buyNow(buy('某书', { year: '1987' }), end)!.text).toMatch(/馆际互借/)
    expect(buyNow(buy('Category Theory in Context'), end)!.state).toBe('待会签')
  })
  it('文献传递到了可以领', () => {
    const a = put('lib.paper', { title: '某文', from: '某刊', where: '2009', pages: 12, found: true })
    jump(T(2, '12:20'))
    expect(paperNow(w(), a)!.state).toBe('可领取')
    put('lib.paper.take', { ref: a.id })
    expect(paperNow(w(), a)!.state).toBe('已领取')
  })
  it('《控制论导论》只能馆内阅览，要教师签字，五个工作日，剧情里等不到', () => {
    const a = put('lib.stack', { book: '536340', copy: 'NW08358490', title: '控制论导论', call: 'O231 / A84 / 1965', use: '参考', days: '', newer: '', frail: false })
    expect(stackAnswer(a)).toMatch(/不外借/)
    expect(stackAnswer(a)).toMatch(/签字/)
    expect(stackAnswer(a)).toMatch(/五个工作日/)
    jump(T(4, '21:08'))
    expect(got(/调阅申请答复/).length).toBe(1)
    expect(loans(w()).length).toBe(3)
  })
  it('报满的讲座进候补，有人退就补上并来信', () => {
    put('lib.talk', { talk: 'cite', title: '参考文献怎么写', when: T(3, '15:00'), place: '培训室', wait: 3 })
    expect(joined(w())[0].in).toBeGreaterThan(w().clock)
    jump(T(2, '12:20'))
    expect(got(/候补成功/).length).toBe(1)
    put('lib.talk.off', { talk: 'cite' })
    expect(joined(w())).toEqual([])
  })
  it('订了新书通报，周四收到', () => {
    put('lib.pref', { classes: ['T'], news: ['某书'] })
    jump(T(4, '17:40'))
    expect(got(/新书通报/)[0].body).toMatch(/某书/)
  })
})

describe('书单与历史', () => {
  it('放进去、拿出来、删掉', () => {
    const row = { book: '1', title: '甲', by: '乙', call: 'O1' }
    put('lib.list', { list: '寒假', ...row, on: true })
    expect(lists(w()).get('寒假')).toEqual([row])
    put('lib.list', { list: '寒假', ...row, on: false })
    expect(lists(w()).get('寒假')).toEqual([])
    put('lib.unlist', { list: '寒假' })
    expect(lists(w()).size).toBe(0)
  })
  it('关掉历史就清空，再打开也不恢复', () => {
    put('lib.pref', { keepHistory: false })
    expect(history(w())).toEqual([])
    put('lib.pref', { keepHistory: true })
    expect(history(w())).toEqual([])
    put('lib.return', { loan: 'l2', title: 'C程序设计语言' })
    expect(history(w()).length).toBe(1)
  })
})

describe('来信与咨询', () => {
  const ask = (to: string, subject: string, body: string, files?: { name: string; text: string }[]) => put('mail.send', { to, subject, body, ...(files ? { files } : {}) })
  it('四个地址都有人回，办公时间内', () => {
    jump(T(1, '19:00'))
    for (const to of ['lib', 'hfei', 'mzhuang', 'shsgeng']) ask(`${to}@nwst.edu.cn`, '书丢了怎么办', '借的书找不到了，要赔多少')
    jump(T(2, '07:59'))
    expect(got(/^回复/).length).toBe(0)
    jump(T(2, '12:20'))
    expect(got(/^回复/).length).toBe(4)
  })
  it('答得上来，也不会把“图书馆”当成书', () => {
    const says = (t: string) => reply(t).body
    expect(says('我的水杯落在图书馆了')).toMatch(/水杯/)
    expect(says('控制论导论能不能借出来')).toMatch(/不外借/)
    expect(says('四楼靠窗 07 号一直有人约')).toMatch(/空号/)
    expect(says('9月7号借的书什么时候到期')).not.toMatch(/空号/)
    expect(says('续借几天')).toMatch(/60 天/)
    expect(says('PB26160040 是谁')).toMatch(/不对外提供/)
    expect(says('请帮我在MathSciNet里查：紧致性的历史')).toMatch(/主题=“紧致性” AND 主题=“历史”/)
    expect(says('请帮我在MathSciNet里查：')).toMatch(/没有写上/)
    expect(reply('请看附件', ['调阅单-控制论导论.txt']).body).toMatch(/空的/)
  })
  it('同一封信每次推出来都一样', () => {
    hold(T(1, '10:40'))
    ask('lib@nwst.edu.cn', '开馆时间', '国庆几点开门')
    jump(T(4, '18:00'))
    const a = mails()
    expect(mails()).toEqual(a)
    expect(new Set(a.map((m) => m.id)).size).toBe(a.length)
    expect(a.every((m) => m.to === ME.mail && !/undefined|NaN|\]\(\//.test(m.subject + m.body))).toBe(true)
  })
})

describe('支线对白', () => {
  const beat = (id: string) => lib.beats!.find((b) => b.id === id)!
  it('周明彻周三来问那本书，续过或还过就不问', () => {
    const s = () => game() as unknown as Parameters<(typeof lib.beats & {})[number]['when']>[0]
    game().flag('joined', true)
    expect(beat('lib.mech').when(s())).toBeFalsy()
    jump(T(3, '16:10'))
    expect(beat('lib.mech').when(s())).toBeTruthy()
    put('lib.renew', { loan: MECH, title: '' } as World['acts'][number] & { loan: string; title: string })
    expect(beat('lib.mech').when(s())).toBeFalsy()
  })
})
