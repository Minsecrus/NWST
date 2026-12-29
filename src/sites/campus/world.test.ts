import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import type { World } from '@/world/ledger'
import type { Mail } from '@/world/mail'
import { stamp } from '@/world/time'
import { VENT_TICKET } from './ticket'
import { board, TICKETS } from './tickets'
import { guess, joined, mine, parseMail, same, USED } from './repair'
import { payments, trips, usage } from './dorm'
import { claims, found, seeking } from './lost'
import { appeals, nextBus, runs } from './travel'
import { bookings, cell, stateOf, VENUES, waiting } from './venue'
import { visits } from './clinic'
import { parcels, postage, sent } from './express'
import { certificate } from './views/clinic'
import campus, { cardOk } from './world'

const w = (clock: number, acts: object[] = [], flags = {}): World => ({ clock, acts: acts as never, flags, clues: {}, net: 'wlan' })
let n = 0
const a = (k: string, at: number, data: object = {}) => ({ id: 'x' + n++, k, at, ...data })
const fix = (at: number, more: object = {}) => a('campus.repair.new', at, { place: '东区学生公寓 9 号楼', spot: '412', kind: '水暖', text: '洗手池下水慢，昨天开始完全不下去了', want: '尽快', ...more })
const before = (x: World) => campus.mails(x).filter((m) => m.at <= x.clock)
const letter = (to: string, subject: string, body: string, at = T(1, '10:00')): Mail => ({ id: 'l' + n++, at, from: { name: '陆行舟', mail: 'xz_lu@mail.nwst.edu.cn' }, to, subject, body })

test('报修：提交后立刻有工单号，随时间派单、完成，都有邮件', () => {
  const r = fix(T(1, '10:00'))
  const now = mine(w(T(1, '10:01'), [r]))[0]
  expect(now).toMatchObject({ state: '待派单', by: '陆行舟' })
  expect(now.no).toMatch(/^WX20260921\d{3}$/)
  expect(mine(w(T(1, '12:00'), [r]))[0].state).toBe('已派单')
  const done = mine(w(T(2, '12:20'), [r]))[0]
  expect(done).toMatchObject({ no: now.no, state: '已完成', reply: '已疏通' })
  const box = before(w(T(2, '12:20'), [r])).filter((m) => m.id.startsWith('campus.repair'))
  expect(box.map((m) => m.subject.slice(0, 3))).toEqual(['已派单', '已修好'])
  expect(new Set(campus.mails(w(T(3, '0:00'), [r])).map((m) => m.id)).size).toBe(campus.mails(w(T(3, '0:00'), [r])).length)
})
test('报修：急修夜里也有人来；约了时段就按时段来', () => {
  const night = mine(w(T(3, '2:00'), [fix(T(3, '0:40'), { text: '水管爆了，水往外喷' })]))[0]
  expect(night.state).toBe('已完成')
  expect(night.steps[1][2]).toContain('钱师傅')
  const later = mine(w(T(2, '9:00'), [fix(T(1, '10:00'), { want: '2026-09-22 下午' })]))[0]
  expect(later.state).toBe('已派单')
  expect(stamp(later.visit!).slice(0, 10)).toBe('2026-09-22')
  expect(later.visit! % 1440).toBeGreaterThanOrEqual(860)
})
test('报修：催单提前，撤销停住，不满意再派一次，网络转出', () => {
  const r = fix(T(1, '14:00'))
  const no = mine(w(T(1, '14:01'), [r]))[0].no
  const plain = mine(w(T(1, '14:01'), [r]))[0]
  const urged = mine(w(T(1, '14:06'), [r, a('campus.repair.urge', T(1, '14:05'), { no })]))[0]
  expect(urged.visit!).toBeLessThanOrEqual(plain.visit!)
  const off = mine(w(T(4, '10:00'), [r, a('campus.repair.cancel', T(1, '14:03'), { no })]))[0]
  expect(off.state).toBe('已撤销')
  const at = plain.done! + 5
  const bad = [r, a('campus.repair.rate', at, { no, score: '不满意', text: '还是堵' })]
  expect(mine(w(at + 1, bad))[0].state).toBe('已完成')
  const again = mine(w(T(4, '18:00'), bad))[0]
  expect(again.reply).toContain('已复查')
  expect(again.steps.some((s) => s[2].startsWith('电话回访'))).toBe(true)
  expect(mine(w(T(1, '16:00'), [fix(T(1, '14:00'), { kind: '网络', text: '网口插上没有反应' })]))[0].state).toBe('已转出')
})
test('报修：排风亭和已有的单子会指过去，别的不会', () => {
  const list = board(w(T(1, '10:00')))
  expect(same({ place: '中区中心绿地', spot: '草坪东北角', text: '有个亭子嗡嗡响，往外冒热气' }, list)?.no).toBe(VENT_TICKET)
  expect(same({ place: '东区学生公寓 9 号楼', spot: '四层水房', text: '晚上热水不热' }, list)?.no).toBe('WX20260920008')
  expect(same({ place: '东区学生公寓 9 号楼', spot: '412', text: '椅子断了一条腿' }, list)).toBeUndefined()
  expect(same({ place: '第三教学楼', spot: 'A 座电梯', text: '电梯三楼不停' }, list)?.no).toBe('WX20260918013')
  // 修完的不拦
  expect(same({ place: '东区学生公寓 9 号楼', spot: '四层水房', text: '晚上热水不热' }, board(w(T(4, '10:00'))))).toBeUndefined()
  const x = w(T(2, '12:20'), [a('campus.repair.join', T(1, '10:00'), { no: VENT_TICKET, title: '', text: '铭牌边上能摸到热风' })])
  const vent = joined(board(x), x).find((t) => t.no === VENT_TICKET)!
  expect(vent.state).toBe('待派单')
  expect(vent.steps.some((s) => s[1] === '陆行舟（补充）')).toBe(true)
})
test('工单号不和别人的撞', () => {
  const story = TICKETS.map((t) => t.no).filter((x) => x >= 'WX20260921')
  expect([...USED].sort()).toEqual(story.sort())
  const many = Array.from({ length: 6 }, (_, i) => fix(T(1, '10:00') + i))
  const nos = mine(w(T(1, '11:00'), many)).map((t) => t.no)
  expect(new Set([...nos, ...USED]).size).toBe(nos.length + USED.length)
})
test('写信报修会录成工单；说不清地点的回信问；排风亭的报原单号', () => {
  expect(parseMail('宿舍空调\n9号楼412空调滴水，滴到桌上了')).toMatchObject({ place: '东区学生公寓 9 号楼', spot: '412', kind: '空调' })
  expect(guess('网口插上没反应')).toBe('网络')
  const at = T(1, '10:00')
  const send = { id: 'm1', k: 'mail.send', at, to: 'baoxiu@nwst.edu.cn', subject: '空调', body: '9号楼412空调滴水' }
  const x = w(T(1, '11:00'), [send])
  const [row] = mine(x)
  const back = campus.answer({ ...letter('baoxiu@nwst.edu.cn', '空调', '9号楼412空调滴水'), id: 'm1' }, x)!
  expect(back[0].body).toContain(row.no)
  expect(campus.answer(letter('baoxiu@nwst.edu.cn', '灯坏了', '灯不亮'), w(at))![0].body).toContain('在哪里')
  expect(campus.answer(letter('baoxiu@nwst.edu.cn', '排风亭', '中区草坪那个排风亭一直嗡嗡响'), w(at))![0].body).toContain(VENT_TICKET)
  expect(campus.answer(letter('someone@nwst.edu.cn', '你好', ''), w(at))).toBeUndefined()
})

test('水电：越用越少，周二提醒；自己交了就不再提醒，室友也不用垫', () => {
  const [mon, wed] = [T(1, '9:40'), T(3, '16:10')]
  expect(usage(w(wed)).left).toBeLessThan(usage(w(mon)).left)
  expect(usage(w(wed)).left).toBeGreaterThan(0)
  const low = (x: World) => before(x).some((m) => m.id === 'campus.dorm.low')
  expect(low(w(T(2, '12:20')))).toBe(true)
  const pay = a('campus.dorm.pay', T(1, '10:00'), { amount: 30 })
  expect(low(w(T(2, '12:20'), [pay]))).toBe(false)
  expect(payments(w(T(4, '10:00')))[0].who).not.toBe('陆行舟')
  expect(payments(w(T(4, '10:00'), [pay]))[0].who).toBe('陆行舟')
  expect(campus.txns(w(T(1, '10:01'), [pay]))).toMatchObject([{ amount: -30 }])
})
test('离校登记：辅导员确认后变已登记；回过邮件的会代录', () => {
  const t = a('campus.trip.new', T(1, '10:00'), { kind: '离校', where: '回家，坐火车', from: '2026-09-24', to: '2026-09-27' })
  expect(trips(w(T(1, '10:01'), [t]))[0].state).toBe('待辅导员确认')
  expect(trips(w(T(1, '14:30'), [t]))[0].state).toBe('已登记')
  expect(before(w(T(1, '14:30'), [t])).some((m) => m.from.name === '方晓岚' && m.body.includes('回家'))).toBe(true)
  const m = { id: 'm2', k: 'mail.send', at: T(1, '10:00'), to: 'xlfang@nwst.edu.cn', subject: '回复：中秋离校登记', body: '留校', re: 'leave' }
  expect(trips(w(T(1, '15:00'), [m]))[0]).toMatchObject({ kind: '留校', by: '方晓岚代录' })
})
test('失物：说对特征才能领，领走就没了；寻物会对上相似的', () => {
  const ask = (text: string) => a('campus.lost.claim', T(1, '10:00'), { item: 'SL0917-07', what: '', text })
  expect(claims(w(T(1, '10:01'), [ask('写着 412')]))[0].state).toBe('值班室核对中')
  expect(claims(w(T(1, '12:00'), [ask('写着 412')]))[0].state).toBe('描述相符，可以领取')
  expect(claims(w(T(1, '12:00'), [ask('就是我的')]))[0].state).toBe('描述对不上')
  const took = [ask('412'), a('campus.lost.take', T(1, '12:00'), { item: 'SL0917-07', what: '' })]
  expect(found(w(T(1, '12:01'), took)).some((f) => f.id === 'SL0917-07')).toBe(false)
  const seek = a('campus.lost.post', T(1, '10:00'), { what: '折叠伞', where: '食堂', when: '', text: '' })
  expect(seeking(w(T(1, '17:00'), [seek]))[0].like.map((f) => f.id)).toContain('SL0917-07')
})

test('班车：周末和中秋停运，补班日照开，临时停开和改点', () => {
  expect(runs(5)).toEqual([])
  expect(runs(4)).toEqual([])
  expect(runs(-1).length).toBe(11)
  expect(runs(1).find((r) => r.plan === '15:30')!.at).toBeUndefined()
  expect(runs(3).find((r) => r.plan === '18:25')!.at).toBe(18 * 60 + 40)
  expect(nextBus('第二教学楼', '往西区', T(1, '10:00'))).toMatchObject({ day: 0, at: 12 * 60 + 18 })
  expect(nextBus('东门', '往西区', T(4, '22:00'))!.day).toBe(7)
})
test('单车申诉：定位漂移的退钱，停到校外的不退', () => {
  const x = w(T(2, '12:20'), [a('campus.bike.appeal', T(1, '10:00'), { ride: 'r0916', from: '', to: '', fee: 2, why: '' }), a('campus.bike.appeal', T(1, '10:02'), { ride: 'r0913', from: '', to: '', fee: 2, why: '' })])
  expect(appeals(x).map((y) => [y.open, y.good])).toEqual([[false, true], [false, false]])
  expect(campus.txns(x).filter((t) => t.where.includes('单车'))).toMatchObject([{ amount: 2 }])
  expect(campus.beats[0].when({ ...x, flags: { plate: true } } as never)).toBe(true)
  expect(campus.beats[0].when({ ...x } as never)).toBeFalsy()
})

test('羽毛球：中午 12 点放号，晚上的几分钟就没了', () => {
  const v = VENUES[0]
  const free = (clock: number, hour: number) => Array.from({ length: v.courts }, (_, i) => cell(v, i + 1, 1, hour, w(clock), [])).filter((c) => c === '可预约').length
  expect(free(T(1, '11:59'), 19)).toBe(0)
  expect(free(T(1, '12:00'), 19)).toBe(8)
  expect(free(T(1, '12:06'), 19)).toBe(0)
  expect(free(T(1, '12:06'), 10)).toBeGreaterThan(4)
})
test('场馆：预约扣款，提前取消退款，周四晚上订的没到场', () => {
  const b = a('campus.venue.book', T(3, '16:20'), { venue: 'ymq', name: '羽毛球', court: 2, day: 3, hour: 19, price: 20 })
  expect(stateOf(bookings(w(T(4, '21:08'), [b]))[0], T(4, '21:08'))).toBe('未到场')
  const off = a('campus.venue.cancel', T(3, '16:30'), { booking: b.id })
  expect(campus.txns(w(T(3, '16:31'), [b, off])).map((t) => t.amount)).toEqual([-20, 20])
  const late = a('campus.venue.cancel', T(4, '18:00'), { booking: b.id })
  expect(bookings(w(T(4, '18:01'), [b, late]))[0].refund).toBe(0)
  const many = Array.from({ length: 20 }, () => a('campus.venue.wait', T(2, '12:20'), { venue: 'ymq', name: '羽毛球', day: 2, hour: 19 }))
  const won = waiting(w(0, many)).filter((x) => x.won)
  expect(won.length).toBeGreaterThan(2)
  expect(won.length).toBeLessThan(18)
  expect(bookings(w(T(3, '17:00'), many)).length).toBe(won.length)
})
test('挂号：过了时间有诊断，可以开教务认的诊断证明', () => {
  const b = a('campus.clinic.book', T(1, '10:00'), { dept: '外科', doctor: '费长河', day: 0, half: 'a', no: 9, time: 620, why: '打球崴了脚踝' })
  expect(visits(w(T(1, '10:01'), [b]))[0].state).toBe('待就诊')
  const [v] = visits(w(T(1, '10:40'), [b]))
  expect(v).toMatchObject({ state: '已就诊', advice: { rest: 3 } })
  const text = certificate(v)
  for (const s of ['诊断证明', '陆行舟', 'PB26110204', '软组织损伤', '休息 3 天', '费长河', '2026-09-21']) expect(text).toContain(s)
  expect(campus.txns(w(T(1, '10:40'), [b]))).toMatchObject([{ amount: -1 }])
})
test('快递：三天不取就退回，延长和代取都管用', () => {
  const id = 'NW7302097715'
  const of = (x: World) => parcels(x).find((p) => p.id === id)!
  expect(of(w(T(1, '10:00'))).state).toBe('待取')
  expect(of(w(T(2, '12:20'))).state).toBe('已退回')
  expect(of(w(T(2, '12:20'), [a('campus.parcel.extend', T(1, '10:00'), { parcel: id })])).state).toBe('待取')
  expect(of(w(T(2, '12:20'), [a('campus.parcel.mate', T(1, '10:00'), { parcel: id, who: '方景明' })])).state).toBe('已取')
  const box = campus.mails(w(T(2, '12:20'))).filter((m) => m.id.startsWith('campus.parcel.' + id)).map((m) => m.subject)
  expect(box).toEqual(['取件通知：日用品', '还没有取：日用品', '已退回：日用品'])
  expect(postage('省外', 2.4)).toBe(20)
  const s = a('campus.parcel.send', T(1, '10:00'), { from: '东区服务点', to: '某市某路 1 号', name: '外婆', what: '月饼', zone: '省外', kg: 1, fee: 12 })
  expect(sent(w(T(1, '10:01'), [s]))[0].steps[0][1]).toBe('已下单，等待揽收')
  expect(sent(w(T(2, '12:20'), [s]))[0].steps[0][1]).toBe('已到转运中心')
})
test('挂失之后，别的站问得到', () => {
  expect(cardOk(w(T(1, '10:00')))).toBe(true)
  expect(cardOk(w(T(1, '10:00'), [a('campus.card.lose', T(1, '9:50'))]))).toBe(false)
})
test('搜索收录里没有主线页面', async () => {
  const urls = (await campus.pages()).map((p) => p.url)
  expect(urls.some((u) => /power|M0419|WX20260906014|campus\.nwst\.edu\.cn\/map(\?|$)|p=m-/.test(u))).toBe(false)
  expect(new Set(urls).size).toBeGreaterThan(60)
})
