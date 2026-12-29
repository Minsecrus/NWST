import { beforeEach, describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { game, initial, useGame } from '@/kernel/store'
import { DOCS } from '@/sites/llm/kb'
import { CATALOG, MODULES, offer } from '@/world/catalog'
import { enroll, quit, taken, waits } from '@/world/courses'
import { act, worldNow, type World } from '@/world/ledger'
import { office } from '@/world/time'
import { dateOf, held, overlap, runs } from './calendar'
import { search } from './Course'
import { plan, stateOf, tickets } from './desk'
import { exams } from './exams'
import { pages } from './find'
import { grades } from './Grades'
import { ics } from './ics'
import { finals, INTRO } from './intro'
import { asTaken, credits, ghost, LIMIT, why } from './pick'
import { using } from './RoomPages'
import { RULES, ruleOf } from './rules'
import { STAGES, TOTAL } from './scheme'
import { ahead, CLOSE, left, LINE, OPEN, seats, turn } from './seats'
import { records } from './Select'
import { TEACHERS } from './teachers'
import part from './world'

const at = (clock: number) => useGame.setState({ clock, cap: 1e6 })
const flags = (f: Record<string, unknown>) => useGame.setState({ flags: { ...game().flags, ...f } })
const moduleOf = (c: string) => offer(c)?.module
const no = (code: string) => why(offer(code)!, worldNow(), moduleOf)
const add = (code: string) => enroll(asTaken(offer(code)!))
const wait = (code: string) => {
  const o = offer(code)!
  const { clock } = game()
  const n = seats(o, clock).queue
  return act('jw.wait', { ...asTaken(o), ahead: n, due: turn(o, clock, n) })
}
const got = (w: World = worldNow()) => part.mails(w).filter((m) => m.at <= w.clock)
const last = () => tickets(worldNow())[0]
const GENERAL = CATALOG.filter((o) => o.kind === '通识')

beforeEach(() => useGame.setState({ ...initial(), started: true, clock: OPEN, cap: 1e6 }))

describe('周次', () => {
  const mine = taken({ acts: [], clock: 0 })
  const names = (week: number, day: number) => held(mine, week, day).map((x) => x.c.code)
  it('中秋停课，周日的习题课照常', () => {
    expect(dateOf(3, 5)).toBe('2026-09-25')
    expect(names(3, 5)).toEqual([])
    expect(names(3, 7)).toEqual(['MATH1001.03'])
    expect(names(4, 7)).toEqual([])
  })
  it('调休上被调走那天的课', () => {
    expect(dateOf(5, 6)).toBe('2026-10-10')
    expect(names(5, 6)).toEqual(['MATH1001.03', 'ENGL1001.18'])
    expect(names(2, 7)).toEqual(['PHYS1001A.01', 'CS1001A.02', 'PE1001.26', 'MATH1001.03'])
  })
  it('第 17 周起不上课', () => expect([1, 2, 3, 4, 5].flatMap((d) => names(17, d))).toEqual([]))
  it('单双周和起止周', () => {
    expect([runs({ weeks: '单周' }, 3), runs({ weeks: '双周' }, 3), runs({ weeks: '1–8 周' }, 8), runs({ weeks: '1–8 周' }, 9)]).toEqual([true, false, true, false])
    const s = { day: 1, from: 1, to: 2, room: '1101' }
    expect(overlap({ ...s, weeks: '单周' }, { ...s, weeks: '双周' })).toBe(false)
    expect(overlap({ ...s, weeks: '1–8 周' }, s)).toBe(true)
  })
  it('日历文件里每门课都在，放假那天没有', () => {
    const text = ics([...mine, ...ghost({ flags: {} })])
    expect(text.match(/BEGIN:VEVENT/g)!.length).toBe(mine.reduce((n, c) => n + c.slots.length, 0) + 1)
    expect(text).toContain('SUMMARY:CS1000A.00')
    expect(text).not.toContain('20260925T')
    expect(text).toContain('20261010T094500')
  })
})

describe('开课查询', () => {
  const codes = (f: Parameters<typeof search>[0], ending?: string) => search(f, OPEN, ending).map((o) => o.code)
  it('4102 只查得到那一门，不指名就不列', () => {
    expect(codes({ q: '4102' })).toEqual(['CS1000A.00'])
    expect(codes({ q: 'cs1000' })).toEqual(['CS1000A.00'])
    expect(codes({})).not.toContain('CS1000A.00')
    expect(codes({ day: '4', block: '11' })).not.toContain('CS1000A.00')
    expect(codes({ q: '4102' }, 'HALT')).toEqual([])
    expect(codes({ q: 'CS1000A.00' }, 'PASS')).toEqual(['CS1000A.00'])
  })
  it('课名、教师、教室、院系、类别、时间、余量可以叠加', () => {
    expect(codes({ q: '数据结构' })).toEqual(['CS2001A.01', 'CS2001A.02'])
    expect(codes({ q: '顾怀谨' })).toEqual(['MATH1001.03', 'MATH1001.04'])
    expect(codes({ q: '顾怀谨 2104' })).toEqual(['MATH1001.03'])
    expect(codes({ q: '羽毛球', left: '1' })).toEqual([])
    const some = search({ dept: '计算机学院', kind: '通识', day: '1' }, OPEN)
    expect(some.length).toBeGreaterThan(0)
    expect(some.every((o) => o.dept === '计算机学院' && o.module && o.slots.some((s) => s.day === 1))).toBe(true)
  })
})

describe('余量', () => {
  it('任何时候看都一样，不越界', () => {
    for (const o of GENERAL)
      for (let t = OPEN; t < CLOSE; t += 97) {
        const s = seats(o, t)
        expect(s.taken).toBeLessThanOrEqual(o.cap)
        expect(s.taken).toBeGreaterThan(0)
        expect(s.queue).toBeLessThanOrEqual(LINE)
        if (s.taken < o.cap) expect(s.queue).toBe(0)
        expect(seats(o, t)).toEqual(s)
      }
  })
  it('一周里真的有变化：有的满了，有的又空出来', () => {
    const full = (t: number) => GENERAL.filter((o) => !left(o, t)).map((o) => o.code)
    expect(full(T(4, '12:00'))).not.toEqual(full(OPEN))
    expect(GENERAL.some((o) => left(o, OPEN) && !left(o, T(2, '12:20')))).toBe(true)
  })
  it('周一候补抢手课，周四晚上以前多半能轮到，也有轮不到的', () => {
    const hot = GENERAL.filter((o) => o.heat === 3 && !left(o, OPEN))
    const due = hot.map((o) => turn(o, OPEN, seats(o, OPEN).queue))
    expect(due.filter((d) => d !== null && d < T(4, '21:00')).length).toBeGreaterThan(hot.length / 3)
    expect(due.some((d) => d === null || d > T(4, '21:00'))).toBe(true)
  })
})

describe('通识选课', () => {
  it('选上以后课表、学分、邮件都跟着变，退掉就还原', () => {
    const before = credits(worldNow())
    expect(before).toBe(25)
    add('HUM1901.01')
    expect(taken(worldNow()).at(-1)).toMatchObject({ code: 'HUM1901.01', teacher: '梅知秋', credit: 2, kind: '通识' })
    expect(credits(worldNow())).toBe(27)
    expect(got().map((m) => m.subject)).toContain('选课成功：中国古代思想史')
    quit(offer('HUM1901.01')!)
    expect(taken(worldNow()).some((c) => c.code === 'HUM1901.01')).toBe(false)
    expect(credits(worldNow())).toBe(before)
    expect(records(worldNow()).map((r) => r.what)).toEqual(['退课', '选课'])
  })
  it('规矩一条条管用', () => {
    expect(no('HUM1901.01')).toBeUndefined()
    expect(no('GEO1901.01')).toBe('与 CS1000A.00 时间冲突')
    expect(no('CS1903.01')).toBe('不收计算机学院学生')
    expect(no('HUM1911.02')).toBe('限 2025 级及以前')
    expect(no('INFO1907.01')).toBe('先修课程未修完')
    add('HUM1901.01')
    expect(no('HUM1904.01')).toBe('本模块已选中国古代思想史')
    expect(no('LAW1901.01')).toBe('与 中国古代思想史 时间冲突')
    add('SOC1901.01')
    expect(no('CS1905.01')).toBe('本学期已有两门')
    flags({ ending: 'HALT' })
    expect(credits(worldNow())).toBe(27)
  })
  it('同一门课不能选两个课堂，学分不能超', () => {
    add('LANG1901.02')
    expect(no('LANG1901.01')).toBe('已选本课程的其他课堂')
    enroll({ ...asTaken(offer('MATH2001.01')!), slots: [] })
    expect(credits(worldNow())).toBe(LIMIT + 1)
    expect(no('LAW1903.01')).toMatch(/超过上限/)
  })
  it('候补：排到了自动选上并发信，撤销和退掉都算数', () => {
    const o = GENERAL.find((x) => !left(x, OPEN) && !no(x.code) && (turn(x, OPEN, seats(x, OPEN).queue) ?? 1e9) < T(4, '12:00'))!
    const a = wait(o.code)
    expect(taken(worldNow()).some((c) => c.code === o.code)).toBe(false)
    expect(no(o.code)).toBe('已选本课程的其他课堂')
    at(a.due! - 1)
    expect(ahead(o, a.at, a.ahead, a.due! - 1)).toBe(0)
    expect(got()).toEqual([])
    at(a.due!)
    expect(taken(worldNow()).some((c) => c.code === o.code)).toBe(true)
    expect(got().map((m) => m.subject)).toEqual([`候补成功：${o.name}`])
    quit(o)
    expect(taken(worldNow()).some((c) => c.code === o.code)).toBe(false)
    at(CLOSE)
    expect(taken(worldNow()).some((c) => c.code === o.code)).toBe(false)
  })
  it('撤销了的候补不会再排到', () => {
    const o = GENERAL.find((x) => !left(x, OPEN) && !no(x.code) && turn(x, OPEN, seats(x, OPEN).queue))!
    const a = wait(o.code)
    act('jw.unwait', { wait: a.id })
    at(CLOSE)
    expect(waits(worldNow())[0]).toMatchObject({ got: false, gone: true })
    expect(got()).toEqual([])
  })
})

describe('工单和申请', () => {
  const send = (data: Parameters<typeof act<'jw.ticket'>>[1]) => act('jw.ticket', data)
  const drop = (text: string, code = 'MATH1001.03') => send({ kind: '退改选申请', text, about: taken(worldNow()).find((c) => c.code === code)!.name, code })
  it('退必修课：受理、答复、发信', () => {
    drop('上课完全跟不上，作业做到半夜也写不完')
    expect(stateOf(last())).toBe('待受理')
    at(office(OPEN, 20))
    expect(stateOf(last())).toBe('处理中')
    at(T(2, '12:20'))
    expect(stateOf(last())).toBe('已退回')
    expect(last().steps.at(-1)).toMatchObject({ who: '计算机学院 钱玉琴' })
    expect(last().steps.at(-1)!.text).toContain('二教 2104')
    expect(got()[0].subject).toBe(`工单 ${last().no} 已退回：退改选申请（数学分析 A1）`)
    expect(taken(worldNow())).toHaveLength(7)
  })
  it('理由不同，答复不同', () => {
    const says = (text: string) => (drop(text), plan(worldNow()).at(-1)!.steps.at(-1)!.text)
    const all = ['不想上', '最近生病了需要住院', '想转专业去物理学院，先退掉', '高中竞赛学过一遍了', '早八起不来，想换个课堂', 'CS1000A.00 不是我选的', '和我周末的家教时间安排不开'].map(says)
    expect(new Set(all).size).toBe(all.length)
  })
  it('要补材料的，补了证明才算数', () => {
    drop('体检说心脏有问题，不能熬夜')
    at(T(1, '15:30'))
    expect(stateOf(last())).toBe('待补充材料')
    act('jw.more', { ticket: last().id, text: '材料附上', files: [{ name: '申请表.txt', text: '校医院证明另附' }] })
    at(T(2, '12:20'))
    expect(last().steps.at(-1)!.text).toContain('维持原处理意见')
    act('jw.more', { ticket: last().id, text: '', files: [{ name: '诊断证明.txt', text: '校医院' }] })
    at(T(3, '12:20'))
    expect(stateOf(last())).toBe('已办结')
  })
  it('答复以前可以撤回，撤回了就不再有下文', () => {
    const a = send({ kind: '其他', text: '四级什么时候报名' })
    act('jw.recall', { ticket: a.id })
    at(T(4, '12:00'))
    expect(last().steps.map((s) => s.state)).toEqual(['待受理', '已撤回'])
    expect(got()).toEqual([])
  })
  it('已经给出的答复不随后来的事改口', () => {
    send({ kind: '课表与选课', text: 'CS1000A.00 不是我选的，怎么在我课表上' })
    at(T(1, '15:30'))
    const first = last().steps.at(-1)!.text
    expect(first).toContain('点“退课”')
    flags({ 'jw.drop': 2, 'jw.dropAt': T(1, '16:00') })
    at(T(1, '16:10'))
    send({ kind: '课表与选课', text: 'CS1000A.00 不是我选的，怎么在我课表上' })
    at(T(2, '12:20'))
    expect(last().steps.at(-1)!.text).toContain('JW-202609-404')
    expect(tickets(worldNow())[1].steps.at(-1)!.text).toBe(first)
    flags({ ending: 'HALT' })
    expect(tickets(worldNow())[1].steps.at(-1)!.text).toBe(first)
  })
  it('工单号不重复，越晚越大', () => {
    for (let i = 0; i < 12; i++) send({ kind: '其他', text: '第几封了' + i })
    const list = plan(worldNow()).map((t) => Number(t.no.slice(10)))
    expect(new Set(list).size).toBe(12)
    expect(list).toEqual([...list].sort((a, b) => a - b))
    expect(list[0]).toBeGreaterThan(404)
  })
  it('免修考试和缓测会改到考试安排里', () => {
    send({ kind: '免修申请', text: '高中学过两年 C 语言', about: '计算机程序设计 A', code: 'CS1001A.02' })
    send({ kind: '缓考申请', text: '打球脚踝骨折', about: '体质健康测试', files: [{ name: '诊断证明.txt', text: '' }] })
    expect(exams(worldNow()).map((x) => x.kind)).not.toContain('免修考试')
    at(T(2, '12:20'))
    const list = exams(worldNow())
    expect(list[0]).toMatchObject({ kind: '免修考试', where: '5304' })
    expect(list.find((x) => x.kind === '体测')!.when).toContain('11 月 14 日')
    expect(using('5304', 5, 5, 6)?.name).toContain('免修考试')
  })
  it('体育调剂按答复那一刻的空位办', () => {
    const swap = (code: string) => {
      const o = offer(code)!
      const due = office(game().clock, 130)
      return act('jw.swap', { text: '', from: { code: 'PE1001.26', name: '体育（一）', teacher: '仇大勇' }, to: asTaken(o), due, ok: left(o, due) > 0 })
    }
    swap('PE1001.13')
    at(T(2, '18:00'))
    expect(stateOf(last())).toBe('已退回')
    swap('PE1001.13')
    at(T(3, '12:10'))
    expect(stateOf(last())).toBe('已办结')
    const now = taken(worldNow())
    expect(now.filter((c) => c.kind === '体育').map((c) => c.code)).toEqual(['PE1001.13'])
    expect(now).toHaveLength(7)
  })
  it('给值班写信有人回，新老师的信箱也收得到', () => {
    const mail = (to: string, body: string) => part.answer({ id: 'm', at: OPEN, from: { name: '', mail: '' }, to, subject: '', body }, worldNow())
    expect(mail('jw_help@nwst.edu.cn', '选课系统打不开')![0].body).toContain('扩容')
    expect(mail('jw_help@nwst.edu.cn', 'CS1000A.00 退不掉')![0].body).toContain('开课目录中没有这个课堂')
    expect(mail('fzhuo@nwst.edu.cn', '老师，还有名额吗')![0].body).toContain('卓凡')
    expect(mail('nobody@nwst.edu.cn', '')).toBeUndefined()
  })
})

describe('支线对白', () => {
  const ready = (id: string) => !!part.beats.find((b) => b.id === id)!.when(game())
  it('选上抢手课，过一阵明彻才来问', () => {
    useGame.setState({ fired: ['join'] })
    flags({ joined: true })
    enroll(asTaken(offer('HUM1901.01')!))
    at(T(2, '12:20'))
    expect(ready('jw.lucky')).toBe(false)
    const o = GENERAL.find((x) => x.heat === 3 && !left(x, OPEN))!
    const c = { ...asTaken(o), heat: 3 }
    enroll(c)
    expect(ready('jw.lucky')).toBe(false)
    at(T(2, '13:00'))
    expect(ready('jw.lucky')).toBe(true)
  })
  it('退必修课被退回以后，方老师来问一句', () => {
    act('jw.ticket', { kind: '退改选申请', text: '太难了，跟不上', about: '力学 A', code: 'PHYS1001A.01' })
    expect(ready('jw.dropping')).toBe(false)
    at(T(2, '12:20'))
    expect(ready('jw.dropping')).toBe(true)
  })
})

describe('资料', () => {
  it('每门课都有说明，每位老师都有邮箱', () => {
    expect([...new Set(CATALOG.map((o) => o.code.split('.')[0]))].filter((c) => !INTRO[c])).toEqual([])
    expect(STAGES.flatMap((s) => s.items).filter(([c]) => !INTRO[c] && !c.includes('–')).map(([c]) => c)).toEqual([])
    expect(TEACHERS.filter((t) => !/^[a-z]+@nwst\.edu\.cn$/.test(t.mail)).map((t) => t.name)).toEqual([])
    expect(new Set(TEACHERS.map((t) => t.mail)).size).toBe(TEACHERS.length)
    expect(finals('MATH1001')).toBe('笔试')
    for (const m of MODULES) expect(GENERAL.filter((o) => o.module === m && !no(o.code)).length, m).toBeGreaterThan(5)
  })
  it('毕业学分在规定范围内', () => {
    expect(TOTAL).toBeGreaterThanOrEqual(160)
    expect(TOTAL).toBeLessThanOrEqual(165)
  })
  it('大模型引用教务的每一条都有对应的页面', () => {
    const links = DOCS.map((d) => d.href ?? '').filter((h) => h.startsWith('jw.nwst.edu.cn/rules/'))
    expect(links.length).toBeGreaterThan(10)
    expect(links.filter((h) => !ruleOf(h.split('/').pop()!.split(/[?#]/)[0]))).toEqual([])
    for (const r of RULES) for (const [id, list] of Object.entries(r.ids)) for (const n of list) expect(r.body.some((b) => typeof b === 'string' && b.startsWith(n + ' ')), id + n).toBe(true)
  })
  it('归档结局以后多一门通过', () => {
    expect(grades()).toHaveLength(1)
    expect(grades('HALT')).toHaveLength(1)
    expect(grades('PASS')[1]).toMatchObject({ code: 'CS1000A.00', mark: '通过（P）' })
  })
  it('校内搜索不收录主线页面', () => {
    const text = JSON.stringify(pages())
    expect(text).not.toMatch(/CS1000|4102|011400/)
    expect(pages().some((p) => p.url.endsWith('/codes'))).toBe(false)
  })
})
