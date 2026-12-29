import { describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { CATALOG } from '@/world/catalog'
import type { World } from '@/world/ledger'
import { planAsk, planComment, planReview } from './engine'
import { canAnswer, canReview, courseOf, COURSES, exact, find, findTeachers, history, news, questions, reviews, stat, talk, termAt, unread, votes, type Course } from './model'
import { ASKS, TALKS } from './qa'
import part from './world'

const world = (over: Partial<World> = {}): World => ({ acts: [], clock: T(1, '10:00'), flags: {}, clues: {}, net: 'wlan', ...over })
const of = (code: string): Course => courseOf(code)!
const w = world()

describe('课程库', () => {
  it('本学期开的课都有页面，教师和目录一致', () => {
    for (const o of CATALOG) {
      const c = of(o.code.split('.')[0])
      expect(c, o.code).toBeTruthy()
      expect(c.teachers).toContain(o.teacher)
    }
    expect(COURSES.filter((c) => !c.reviews.length).map((c) => c.name)).toEqual([])
  })
  it('2018 年以后的点评都有分，以前的没有；说得出是哪位老师', () => {
    for (const c of COURSES) for (const r of c.reviews) {
      const id = `${c.code} ${r.who}`
      expect(!!r.score, id).toBe(r.at >= '2018')
      if (r.score) for (const n of r.score) expect(n >= 1 && n <= 5, id).toBe(true)
      if (r.teacher) expect(c.teachers, id).toContain(r.teacher)
      else expect(c.teachers.length === 1, id).toBe(false)
    }
  })
  it('同一门课下面没有重名的人，问答和回复里的人都写过点评', () => {
    for (const c of COURSES) {
      const names = c.reviews.map((r) => r.who + r.at)
      expect(new Set(names).size).toBe(names.length)
    }
    for (const a of ASKS) for (const x of a.answers) expect(of(a.code).reviews.some((r) => r.who === x.who), `${a.code} ${x.who}`).toBe(true)
    for (const key of Object.keys(TALKS)) { const [code, who] = key.split('/'); expect(of(code)?.reviews.some((r) => r.who === who), key).toBe(true) }
  })
  it('学期算得对', () => {
    expect(['2026-01-14', '2025-12-20', '2026-06-24', '2014-11-20', '2026-09-08'].map(termAt)).toEqual(['2025 秋', '2025 秋', '2026 春', '2014 秋', '2026 秋'])
    expect(history(of('MATH3004'))[0].teacher).toBeTruthy()
    expect(history(of('MATH1001')).filter((h) => h.now).map((h) => h.teacher).sort()).toEqual(['罗建平', '顾怀谨'].sort())
  })
})

describe('搜索', () => {
  it.each([['林老师', '011400'], ['数分', 'MATH1001'], ['顾老师', 'MATH1001'], ['线代', 'MATH1009'], ['ics', 'CS1002A'], ['CS1001A.02', 'CS1001A'], ['011400', '011400'], ['大物', 'PHYS1011C'], ['周老师', 'MATH3004'], ['温如海', 'HUM1903'], ['001303', 'MATH3004'], ['军训', 'MIL1001']])('%s 能搜到 %s', (q, code) => {
    expect(find(q).slice(0, 4).map((c) => c.code)).toContain(code)
  })
  it('几个词一起搜，要都对得上', () => {
    expect(find('数分 顾老师')[0].code).toBe('MATH1001')
    expect(find('数分 秦老师')).toEqual([])
    expect(findTeachers('林老师').map((t) => t.name)).toEqual(['林知远'])
    expect(exact('4102')).toBeUndefined()
    expect(find('不存在的课')).toEqual([])
  })
})

describe('写点评', () => {
  it('只有修过的才能写', () => {
    expect(canReview(w, of('MIL1001'))).toMatchObject({ term: '2026 秋' })
    expect(canReview(w, of('MATH1001'))).toContain('正在修')
    expect(canReview(w, of('HUM1903'))).toContain('没有修过')
    expect(canReview(w, of('011400'))).toContain('没有修过')
    expect(canReview(world({ flags: { ending: 'HALT' } }), of('011400'))).toContain('没有修过')
    expect(canReview(world({ flags: { ending: 'PASS' } }), of('011400'))).toMatchObject({ teacher: '林知远' })
    expect(canAnswer(w, of('MATH1001'))).toBe(true)
  })
  it('写、改、删，分数跟着变', () => {
    const c = of('MIL1001')
    const p = planReview(w, c, [2, 3, 3], '脚后跟磨破了两次，鞋垫真的要垫两层，别学我省那六块钱。')
    expect(p.words[0].who).toBe('晒成分界线')
    const before = stat(reviews(w, c))!.n
    const a = { id: 'r1', at: w.clock, k: 'rate.review', code: c.code, name: c.name, teacher: '军训团', term: '2026 秋', score: [2, 3, 3], text: '脚后跟', ...p }
    const w1 = world({ acts: [a], clock: p.words[0].at })
    expect(stat(reviews(w1, c))!.n).toBe(before + 1)
    const mine = reviews(w1, c).find((r) => r.mine)!
    expect(talk(w1, mine)).toHaveLength(1)
    expect(votes({ ...w1, clock: w1.clock + 9000 }, mine).up).toBe(p.votes.length)
    expect(news(w1)).toHaveLength(1)
    expect(unread(w1)).toBe(1)
    expect(part.mails!(w1)[0]).toMatchObject({ id: 'rate.r1', at: p.words[0].at })
    const w2 = { ...w1, acts: [a, { id: 'e', at: w1.clock, k: 'rate.edit', review: 'r1', score: [4, 4, 2], text: '改了' }] }
    expect(reviews(w2, c).find((r) => r.mine)).toMatchObject({ text: '改了', score: [4, 4, 2] })
    const w3 = { ...w2, acts: [...w2.acts, { id: 'd', at: w1.clock, k: 'rate.delete', item: 'r1' }] }
    expect(reviews(w3, c).some((r) => r.mine)).toBe(false)
  })
  it('骂老师的点评会被删掉，并且说明原因', () => {
    const c = of('MIL1001')
    const p = planReview(w, c, [1, 1, 5], '教官是傻逼')
    expect(p.axed?.why).toContain('第 1 条')
    const a = { id: 'r1', at: w.clock, k: 'rate.review', code: c.code, name: c.name, teacher: '', term: '', score: [1, 1, 5], text: 'x', ...p }
    expect(reviews(world({ acts: [a], clock: p.axed!.at }), c).some((r) => r.mine)).toBe(false)
  })
  it('归档以后给 011400 写一条，十二年前的人会来接话', () => {
    const p = planReview(world({ flags: { ending: 'PASS' } }), of('011400'), [5, 5, 3], '我们也找了很久教室。')
    expect(p.words.map((x) => x.who)).toEqual(['晚自习钉子户', '铁皮暖瓶'])
  })
})

it('关注的课来了新点评，动态里看得到；没关注的不打扰', () => {
  const f = { id: 'f', at: T(1, '10:00'), k: 'rate.follow', code: 'CHEM1901', on: true }
  expect(news(world({ acts: [f], clock: T(1, '20:00') }))).toEqual([])
  expect(news(world({ acts: [f], clock: T(1, '20:30') }))[0]).toMatchObject({ kind: 'new', who: '糖醋里脊' })
  expect(part.mails!(world({ acts: [f], clock: T(1, '20:30') }))).toEqual([])
  expect(find('数院').length).toBeGreaterThan(8)
})

describe('问答', () => {
  it('问得具体，上过的人会答，同一个问题答案不变', () => {
    const c = of('MATH1001')
    const a = planAsk(w, c, '顾老师给分怎么样')
    expect(a.length).toBeGreaterThan(0)
    expect(planAsk(w, c, '顾老师给分怎么样')).toEqual(a)
    for (const x of a) expect(c.reviews.find((r) => r.who === x.who)!.teacher).toBe('顾怀谨')
    expect(planAsk(w, c, '两个老师选哪个')[0].text).toMatch(/顾怀谨|罗建平/)
  })
  it('答案都在几小时到半天里到，不会在半夜', () => {
    for (const q of ['作业多吗', '期末怎么考', '点名吗', '零基础跟得上吗', '用什么教材']) for (const code of ['HUM1919', 'CS1001A', 'PHYS1001A', 'BIO1907']) for (const x of planAsk(world({ clock: T(1, '23:30') }), of(code), q)) {
      expect(x.at).toBeGreaterThan(T(1, '23:30'))
      expect((x.at % 1440) / 60).toBeGreaterThanOrEqual(9)
    }
  })
  it('现成的提问随时间出现', () => {
    expect(questions(world({ clock: T(1, '09:00') }), 'HUM1903').length + 1).toBe(questions(world({ clock: T(1, '14:00') }), 'HUM1903').length)
  })
  it('在点评下面说话，写的人可能回', () => {
    const c = of('CS1001A')
    const r = reviews(w, c).find((x) => x.who === '计科 0 基础')!
    let n = 0
    for (let i = 0; i < 20; i++) n += planComment({ ...w, clock: w.clock + i }, c, r, '期末怎么考的').length
    expect(n).toBeGreaterThan(8)
  })
})
