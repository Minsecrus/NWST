import { beforeEach, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { inbox, type Mail } from '@/world/mail'
import { ready } from '@/world/parts'
import { clockOf } from '@/world/time'
import { cn, runsAs, TERMS, weekIn } from './cal'
import { daysOf, DESKS, timesOf } from './desks'
import { entries, find } from './find'
import { FRESHMAN, GUIDES } from './guides'
import { counted } from './lecture'
import { LECTURES } from './lectures'
import { LETTERS } from './letters'
import { NEWS } from './news'
import { NOTICES } from './notices'
import { OPEN } from './open'
import { mailOf, SCHOOLS, UNITS, unitOf } from './org'
import { codeOf } from './proof'
import { clashes, occupied } from './slots'
import www, { booked, bookings, CONTACTS, letterNo, replyTo, seated, signOf } from './world'

const at = (clock: number) => game().set({ clock, cap: clock + 600 })
const mails = () => www.mails!(worldNow()).filter((m) => m.at <= game().clock)
beforeEach(() => {
  game().reset()
  at(T(1, '10:00'))
})
const sign = (id: string, extra = {}) => {
  const l = LECTURES.find((x) => x.id === id)!
  return act('www.sign', { lecture: id, title: l.title, date: l.date, from: l.from, to: l.to, room: l.room, ...extra })
}

test('讲座：报名有确认信，开场前两小时提醒，取消以后不再提醒', () => {
  sign('l0922', { notes: true })
  expect(signOf(worldNow(), 'l0922')).toBeTruthy()
  expect(mails().map((m) => m.subject)).toEqual(['报名成功：方格纸上的程序：一〇八教研组的三年'])
  expect(mails()[0].files![0].text).toContain('DTSTART;TZID=Asia/Shanghai:20260922T190000')
  at(T(2, '17:05'))
  expect(mails().some((m) => m.subject.startsWith('今天 19:00'))).toBe(true)
  at(T(2, '23:00'))
  expect(mails().some((m) => m.subject.startsWith('讲座资料'))).toBe(true)

  sign('l0924')
  at(T(3, '10:00'))
  act('www.unsign', { lecture: 'l0924' })
  expect(signOf(worldNow(), 'l0924')).toBeUndefined()
  at(T(4, '18:00'))
  expect(mails().filter((m) => m.subject.includes('量子力学')).map((m) => m.subject.slice(0, 4)).sort()).toEqual(['已取消报', '报名成功'])
})

test('讲座：满了只能候补，名额放出来以后转正', () => {
  const l = LECTURES.find((x) => x.id === 'l1010')!
  expect(counted(l, game().clock)).toBe(l.cap)
  const a = sign('l1010', { wait: true, spare: l.spare })
  expect(seated(a, game().clock)).toBe(false)
  at(clockOf(l.spare!) + 1)
  expect(seated(a, game().clock)).toBe(true)
  expect(mails().some((m) => m.subject.startsWith('候补成功'))).toBe(true)
})

test('时间冲突：课表、置入的那门课、已报名的讲座', () => {
  const hit = (id: string) => {
    const l = LECTURES.find((x) => x.id === id)!
    return clashes(worldNow(), LECTURES, l.date, l.from, l.to, l.id)
  }
  expect(hit('l0923')).toEqual(['6–7节的大学英语（一）'])
  expect(hit('l0924')).toEqual(['11–12节的CS1000A.00'])
  expect(hit('l0922')).toEqual([])
  // 中秋不上课
  expect(clashes(worldNow(), LECTURES, '2026-09-25', '08:00', '12:00')).toEqual([])
  // 10 月 10 日补周三的课
  expect(clashes(worldNow(), LECTURES, '2026-10-10', '10:00', '11:00')).toEqual(['3–5节的数学分析 A1'])
  sign('l1009')
  expect(clashes(worldNow(), LECTURES, '2026-10-09', '20:00', '21:00')).toEqual(['已报名的讲座“秋天的弦乐四重奏”'])
  game().flag('ending', 'HALT')
  expect(hit('l0924')).toEqual([])
})

test('预约：能约到、同一窗口只占一个、取消以后可以再约', () => {
  const d = DESKS.find((x) => x.desk === 'hall')!
  expect(daysOf(d, '2026-09-24').slice(0, 2)).toEqual(['2026-09-24', '2026-09-28'])
  expect(daysOf(d, '2026-10-09').slice(0, 2)).toEqual(['2026-10-09', '2026-10-10'])
  const v = DESKS.find((x) => x.desk === 'vaccine')!
  expect(daysOf(v, '2026-09-23')).toEqual(['2026-09-28', '2026-09-29', '2026-09-30', '2026-10-08', '2026-10-09'])
  for (const x of DESKS) for (const i of x.items) expect(daysOf(x, '2026-09-21').some((day) => timesOf(x, i.what, day, game().clock).some((t) => t.free))).toBe(true)

  const b = act('www.book', { desk: 'hall', name: d.name, what: '校园卡补办', date: '2026-09-23', from: '14:45', to: '15:00', place: '3号窗口', tip: d.tip })
  expect(booked(worldNow(), 'hall')!.id).toBe(b.id)
  expect(clashes(worldNow(), LECTURES, '2026-09-23', '14:30', '16:00')).toEqual(['6–7节的大学英语（一）', '14:45的学生事务大厅预约'])
  act('www.unbook', { book: b.id })
  expect(bookings(worldNow())).toEqual([])
  expect(mails().map((m) => m.subject)).toEqual(['预约成功：学生事务大厅', '已取消预约：学生事务大厅'])
  at(T(3, '14:00'))
  expect(mails().some((m) => m.subject.startsWith('今天'))).toBe(false)
})

test('校长信箱：编号、转办、答复，按时间一步步来', () => {
  const no = letterNo(worldNow(), '2026-09-21')
  expect(no).toBe('XZ20260921004')
  const a = act('www.letter', { no, kind: '求助', title: '课表多了一门课', body: '周四晚上多出来一节，教室是 4102，退不掉。', open: true })
  const r = replyTo(worldNow(), a)
  expect(r.dept).toBe('教务处')
  expect(mails()).toHaveLength(1)
  at(r.at)
  expect(mails().map((m) => m.subject)).toContain('答复：课表多了一门课')
  // 信息公开申请只给官话，不透露线索
  const g = replyTo(worldNow(), { at: a.at, kind: '信息公开申请', title: '中区4号实验附楼', body: '申请公开竣工图纸' })
  expect(g.text).toContain('没有以该名称登记的建设项目')
  expect(g.at).toBeLessThan(T(4, '17:40'))
  // 真的难受的人不等办公时间
  expect(replyTo(worldNow(), { at: T(1, '23:30'), kind: '求助', title: '睡不着', body: '觉得撑不下去了' }).at).toBeLessThan(T(1, '23:45'))
})

test('机构页上的每个邮箱都有人回信', async () => {
  await ready
  const others = new Set(['noc', 'baoxiu', 'lib', 'learn', 'yqqian', 'xlfang'])
  const all = UNITS.flatMap((u) => [u.mail, ...u.people.map((p) => p.mail)]).filter((m): m is string => !!m).map(mailOf)
  for (const to of all) {
    const user = to.split('@')[0]
    if (others.has(user)) continue
    expect(CONTACTS.has(user), user).toBe(true)
    const m: Mail = { id: 'x', at: T(1, '10:00'), from: { name: '', mail: '' }, to, subject: '请教', body: '老师好' }
    const got = www.answer!(m, worldNow())!
    expect(got).toHaveLength(1)
    expect(got[0].at).toBeGreaterThan(m.at)
  }
  expect(www.answer!({ id: 'x', at: 0, from: { name: '', mail: '' }, to: 'nobody@nwst.edu.cn', subject: '', body: '' }, worldNow())).toBeUndefined()
  // 接到整个邮箱里也收得到
  act('mail.send', { to: 'dag@nwst.edu.cn', subject: '查档', body: '想查 2014 年的档案' })
  at(T(2, '17:00'))
  expect(inbox(worldNow()).some((m) => m.from.name === '档案馆')).toBe(true)
})

test('校历：周次、调休、放假', () => {
  expect(weekIn(TERMS[0], '2026-09-21')).toBe(3)
  expect(weekIn(TERMS[0], '2027-01-10')).toBe(18)
  expect(runsAs('2026-09-20')).toBe(2)
  expect(runsAs('2026-10-10')).toBe(3)
  expect(runsAs('2026-09-25')).toBe(0)
  expect(runsAs('2026-09-27')).toBe(0)
  expect(cn('2026-09-05')).toBe('9月5日')
})

test('教室占用：调休那天按换过来的课表，讲座也算', () => {
  const offer = { code: 'X', name: '某课', teacher: '', dept: '', credit: 1, kind: '通识' as const, slots: [{ day: 3, from: 6, to: 7, room: '2106' }], cap: 1, taken: 1 }
  expect(occupied([offer], [], '2026-10-10').get('2106')![2]).toBe('某课')
  expect(occupied([offer], [], '2026-10-07').size).toBe(0)
  expect(occupied([], LECTURES, '2026-09-22').get('东图一楼报告厅')![4]).toContain('方格纸')
})

test('内容：编号不重，新的在前，数字对得上，站内链接都打得开', () => {
  for (const list of [NOTICES, NEWS]) {
    expect(new Set(list.map((n) => n.id)).size).toBe(list.length)
    list.forEach((n, i) => i && expect(clockOf(list[i - 1].at), n.id).toBeGreaterThanOrEqual(clockOf(n.at)))
  }
  expect(SCHOOLS.reduce((s, u) => s + u.freshmen!, 0)).toBe(1794)
  for (const g of [...FRESHMAN, ...GUIDES]) if (g.unit) expect(unitOf(g.unit), g.slug).toBeTruthy()
  const urls = new Set(entries(T(5, '00:00')).map((e) => e.url.replace('www.nwst.edu.cn', '') || '/'))
  for (const [base, list] of [['/freshman', FRESHMAN], ['/guide', GUIDES], ['/open', OPEN]] as const) urls.add(`${base}/${list[0].slug}`)
  for (const p of ['/news', '/notice', '/letters/write', '/letters/mine']) urls.add(p)
  const text = JSON.stringify([NOTICES, NEWS, FRESHMAN, GUIDES, OPEN, UNITS, LETTERS])
  const links = [...text.matchAll(/\]\((\/[^)]*)\)/g)].map((m) => m[1].replace(/\?.*$/, ''))
  expect(links.length).toBeGreaterThan(20)
  for (const l of links) expect(urls.has(l), l).toBe(true)
  // 还没发布的搜不到
  expect(entries(T(1, '10:00')).some((e) => e.url.endsWith('20260924-01'))).toBe(false)
  expect(find(entries(T(1, '10:00')), '转专业')[0].title).toContain('转专业')
})

test('在读证明的验证码由编号决定', () => {
  expect(codeOf('ZM202609210031')).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/)
  expect(codeOf('ZM202609210031')).not.toBe(codeOf('ZM202609210037'))
})
