import { beforeEach, describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { CATALOG } from '@/world/catalog'
import { asTaken } from '@/sites/jw/pick'
import { INTRO } from '@/sites/jw/intro'
import { enroll, quit, START } from '@/world/courses'
import { act, worldNow, type World } from '@/world/ledger'
import { arriving, inbox } from '@/world/mail'
import { clockOf } from '@/world/time'
import { findArchive, D04_ID } from './archive'
import { respond } from './chatter'
import { findStaff } from './Desk'
import { STAFF, STUDENTS } from './directory'
import { EXTRAS } from './extra'
import { essay } from './essay'
import { pages } from './find'
import { ics } from './ics'
import { math } from './math'
import { board, classmates } from './people'
import { phys } from './phys'
import { prog } from './prog'
import { ICS_QUIZ, MATH_QUIZ, PHYS_QUIZ, points, PROG_QUIZ, right, total } from './quizzes'
import { answered, backAt, dues, feed, grades, papers, pending, questions, space, spaces, submission, task, threads } from './spaces'
import { DUES, lateRate, NEWS, RETURNED } from './term'
import { graded, submits, team, todo } from './world'
import { UNITS, mailOf } from '@/sites/www/org'

const now = (day: 1 | 2 | 3 | 4, hm: string) => game().set({ clock: T(day, hm), cap: 99999 })
const w = (): World => worldNow()
const mail = (re: RegExp) => inbox(w()).find((m) => re.test(m.subject))
const M = 'MATH1001.03'
const P = 'PHYS1001A.01'
const I = 'CS1002A.01'
const hand = (course: string, item: string, text: string[], files: { name: string; text: string }[] = []) => act('learn.submit', submission(task(space(w(), course)!, item)!, text, files, game().clock))
const send = (to: string, subject: string, body: string) => {
  const a = act('mail.send', { to, subject, body })
  return arriving(w()).filter((m) => m.re === a.id)
}

beforeEach(() => {
  game().reset()
  now(1, '09:40')
})

describe('课程跟着选课走', () => {
  const hum = CATALOG.find((o) => o.code === 'HUM1903.01')!
  it('选上一门，多一个空间，有通知、作业、讨论，并收到通知', () => {
    expect(spaces(w()).map((s) => s.code)).not.toContain(hum.code)
    enroll({ code: hum.code, name: hum.name, teacher: hum.teacher, credit: hum.credit, kind: hum.kind, slots: hum.slots })
    const s = space(w(), hum.code)!
    expect(s.extra!.notices.length).toBeGreaterThan(0)
    expect(dues(w()).some((d) => d.course === hum.code)).toBe(true)
    expect(threads(w(), s).length).toBeGreaterThan(0)
    now(1, '10:00')
    expect(mail(/^你已加入课程：科学史$/)).toBeTruthy()
    quit(hum)
    expect(space(w(), hum.code)).toBeUndefined()
  })
  it('每门通识课都有自己的内容，标题互不相同', () => {
    const names = [...new Set(CATALOG.filter((o) => o.kind === '通识').map((o) => o.code.split('.')[0]))]
    expect(names.filter((c) => !EXTRAS[c]?.hw || !EXTRAS[c].notices.length)).toEqual([])
    const titles = Object.entries(EXTRAS).filter(([k]) => !k.startsWith('PE1001|')).map(([, x]) => x.hw!.title)
    expect(new Set(titles).size).toBe(titles.length)
    for (const [c, x] of Object.entries(EXTRAS)) {
      expect(x.hw!.body.length, c).toBeGreaterThan(20)
      expect(clockOf(x.hw!.due), c).toBeGreaterThan(T(2, '12:00'))
      for (const t of x.talks) expect(t.posts.length, c + t.title).toBeGreaterThan(0)
    }
  })
  it('开课目录里的每一个课堂，选上了都有通知和教学大纲，不串别的老师的话', () => {
    for (const o of CATALOG) {
      const c = asTaken(o)
      const s = spaces({ clock: 700, acts: [{ id: 'a', at: 600, k: 'jw.add', ...c }] }).find((x) => x.code === o.code)!
      expect(s.main || s.extra!.notices.length > 0, o.code).toBeTruthy()
      expect(INTRO[o.code.split('.')[0]]?.text, o.code).toBeTruthy()
      const others = new Set(CATALOG.map((x) => x.teacher).filter((t) => t !== o.teacher))
      for (const t of s.extra?.talks ?? []) for (const p of t.posts) expect(others.has(p.who), `${o.code} ${p.who}`).toBe(false)
    }
  })
  it('候补排到、体育调剂不记选课的账，名单和邮件照样跟上', () => {
    const film = asTaken(CATALOG.find((o) => o.code === 'HUM1919.01')!)
    const pe = asTaken(CATALOG.find((o) => o.code === 'PE1001.13')!)
    act('jw.wait', { ...film, ahead: 2, due: T(1, '15:00') })
    act('jw.swap', { text: '', from: START.find((c) => c.code === 'PE1001.26')!, to: pe, due: T(2, '10:00'), ok: true })
    now(1, '12:00')
    expect(space(w(), film.code)).toBeUndefined()
    expect(mail(/已加入课程/)).toBeUndefined()
    now(2, '12:20')
    expect(space(w(), film.code)!.extra!.hw!.title).toContain('影评')
    expect(space(w(), 'PE1001.26')).toBeUndefined()
    expect(space(w(), pe.code)!.extra!.notices.some((n) => n.text.includes('球拍'))).toBe(true)
    expect(mail(/^你已加入课程：电影语言$/)!.at).toBe(T(1, '15:03'))
    expect(inbox(w()).filter((m) => /体育（一）$/.test(m.subject)).map((m) => m.subject).sort()).toEqual(['你已加入课程：体育（一）', '你已退出课程：体育（一）'])
    expect(feed(w()).some((x) => x.course === '电影语言' && x.text.startsWith('已加入'))).toBe(true)
  })
})

describe('课程数据', () => {
  it('截止时间两处写的一致，每项都打得开', () => {
    for (const c of [math, phys, prog, ics]) {
      c.weeks.forEach((k, i) => expect(DUES.find((d) => d.course === c.id && d.item === `hw${i + 1}`)!.due, c.id + i).toBe(clockOf(k.hw.due)))
      c.labs?.forEach((l, i) => l.due && DUES.some((d) => d.item === `lab${i + 1}`) && expect(DUES.find((d) => d.item === `lab${i + 1}`)!.due).toBe(clockOf(l.due)))
      for (const z of c.quizzes) expect(DUES.some((d) => d.course === c.id && d.item === z.item)).toBe(true)
      expect(new Set(c.talks.map((t) => t.id)).size).toBe(c.talks.length)
      for (const t of c.talks) for (const [i, p] of t.posts.entries()) if (i) expect(p.at >= t.posts[i - 1].at, t.title).toBe(true)
    }
    for (const [code, item] of [['MARX1001', 'MARX1001.07'], ['ENGL1001', 'ENGL1001.18'], ['PE1001', 'PE1001.26']]) expect(DUES.find((d) => d.course === item)!.due).toBe(clockOf(EXTRAS[code].hw!.due))
    expect(NEWS.every((n) => DUES.some((d) => d.course === n.course))).toBe(true)
  })
  it('小测答案填进去是满分，之前做过的分数和成绩册一致', () => {
    for (const [course, list] of [[M, MATH_QUIZ], [P, PHYS_QUIZ], ['CS1001A.02', PROG_QUIZ], [I, ICS_QUIZ]] as const)
      for (const z of list) {
        expect(points(z, z.questions.map((q) => q.key)), z.title).toBe(10)
        expect(total(z)).toBe(10)
        for (const q of z.questions) if (q.opts) expect([...q.key].every((c) => c.charCodeAt(0) - 65 < q.opts!.length)).toBe(true)
        if (z.mine) expect(points(z, z.mine)).toBe(RETURNED.find((r) => r.course === course && r.item === z.item)!.score)
      }
    expect(right(PHYS_QUIZ[0].questions[2], '10.2')).toBe(true)
    expect(right(PHYS_QUIZ[0].questions[1], '6')).toBe(false)
  })
  it('题面拆得开', () => {
    expect(math.weeks.map((k) => questions(k.hw.body).length)).toEqual([5, 5, 5])
    expect(questions(prog.weeks[2].hw.body)[3]).toContain('long long power')
  })
  it('资料都有真内容，名字不重复', () => {
    for (const s of spaces(w())) {
      const list = papers(s)
      expect(new Set(list.map((p) => p.name)).size).toBe(list.length)
      expect(list.every((p) => p.text.length > 100), s.code).toBe(true)
    }
    const v = papers(space(w(), I)!).find((p) => p.name === 'adder-vectors.txt')!.text
    // 0111 + 0001 = 1000，有符号溢出；0101 − 0011 = 0010
    expect(v).toContain('0111 0001 0 | 1000 0 1')
    expect(v).toContain('0101 0011 1 | 0010 1 0')
  })
})

describe('作业', () => {
  const good = ['取一小段绳，dT = μ dN，dN = T dφ，积分得证。φ = ln100/0.3 = 15.35 rad，约 2.44 圈', '不会', '', '楼高 18 m，钥匙自由落体 1.9 s，叶子 1.2 g，终极速度 1.5 m/s，约 12 s']
  it('交了立刻有回执，当天晚上才有分数和批语', () => {
    hand(P, 'hw2', good)
    expect(mail(/^已收到：力学 A 作业 2$/)!.body).toMatch(/截止前可以重新提交/)
    expect(graded(w(), P, 'hw2')).toBeUndefined()
    now(2, '12:20')
    const g = graded(w(), P, 'hw2')!
    expect([g.score, g.by]).toEqual([5, '程一诺'])
    expect(mail(/^已批改：力学 A 作业 2$/)!.body).toContain('第 3 题空着')
    expect(grades(w(), space(w(), P)!).find((r) => r.title === '作业 2')!.score).toBe(5)
    expect(feed(w()).some((x) => x.text === '作业 2 已批改，5 / 10。')).toBe(true)
  })
  it('批改前重交，只批最后一次；批过以后重交，旧分数留到新的批完', () => {
    hand(P, 'hw2', ['不会', '', '', ''])
    hand(P, 'hw2', good)
    now(2, '09:00')
    expect(graded(w(), P, 'hw2')!.score).toBe(5)
    expect(inbox(w()).filter((m) => m.subject === '已批改：力学 A 作业 2').length).toBe(1)
    hand(P, 'hw2', [...good.slice(0, 2), 'N sinθ = MA，A = mg sinθcosθ/(M + m sin²θ)，M 很大时趋于 0', good[3]])
    expect(graded(w(), P, 'hw2')!.score).toBe(5)
    now(3, '09:00')
    expect(graded(w(), P, 'hw2')!.score).toBeGreaterThan(5)
  })
  it('力学迟交八折，数分过期不收，概论一天扣一成', () => {
    now(4, '08:30')
    hand(P, 'hw2', good)
    const a = submits(w(), P, 'hw2')[0]
    expect([a.score, a.late > 0]).toEqual([4, true])
    expect(a.remark).toContain('按八折计')
    expect(lateRate(M, 10)).toBe(0)
    expect(lateRate(I, 10)).toBeCloseTo(0.9)
    expect(lateRate(I, 8 * 1440)).toBe(0)
  })
  it('到点没交，助教会来问；交了就不问', () => {
    now(4, '17:40')
    expect(mail(/^力学 A 作业 2$/)!.from.name).toBe('程一诺')
    game().reset()
    now(1, '10:00')
    hand(P, 'hw2', good)
    now(4, '17:40')
    expect(mail(/^力学 A 作业 2$/)).toBeUndefined()
  })
  it('纸上交的按期发还', () => {
    expect(grades(w(), space(w(), M)!).find((r) => r.title === '作业 2')).toMatchObject({ score: undefined, state: '待批改' })
    now(3, '16:10')
    expect(grades(w(), space(w(), M)!).find((r) => r.title === '作业 2')!.score).toBe(8.5)
  })
  it('中秋那天晚上不改作业', () => {
    expect(backAt(M, T(4, '22:00'))).toBe(clockOf('2026-09-26 21:30'))
  })
  it('程序设计上两次的成绩由评测记录算出来', () => {
    expect(grades(w(), space(w(), 'CS1001A.02')!).slice(0, 2).map((r) => r.score)).toEqual([100, 90])
  })
  it('通识课的作业看切不切题、写没写够、具不具体', () => {
    const hw = EXTRAS.ECON1901.hw!
    const say = (t: string) => essay(hw, '常俊', 'ECON1901.01', t, []).marks[0].say
    expect(say('')).toBe('没有写。')
    expect(say('今天天气很好我们去打球吧打完球回宿舍睡觉')).toContain('没有看出来')
    expect(say('排队是因为价格')).toContain('你写了 7 字')
    expect(say('随着社会的发展，价格和需求' + '排队的人在乎时间成本，'.repeat(20))).toContain('随着社会的发展')
    const j = essay(EXTRAS.ENGL1001.hw!, '冯婧', 'ENGL1001.18', '我想写宿舍楼下的配电箱', [])
    expect(j.marks[0].say).toContain('in English')
  })
})

describe('提醒', () => {
  it('早上八点列出两天内没交的，交了就不列，关掉就不发', () => {
    now(3, '09:00')
    const m = inbox(w()).find((x) => x.id === 'learn.due.2')!
    expect(m.body).toContain('力学 A，[作业 2]')
    expect(m.body).toContain('计算系统概论 A，[作业 2]')
    hand(I, 'hw2', ['C0D80000', '', '', '', ''])
    // 早上已经发出去的那封不会变
    expect(inbox(w()).find((x) => x.id === 'learn.due.2')!.body).toBe(m.body)
    act('learn.pref', { key: 'due', on: false })
    expect(inbox(w()).some((x) => x.id.startsWith('learn.due'))).toBe(false)
  })
  it('待办只列开放着、没交的', () => {
    const titles = () => todo(w()).map((d) => d.name + d.title)
    expect(titles()).toContain('力学 A小测 1')
    act('learn.quiz', { course: P, name: '力学 A', item: 'quiz1', title: '', picks: [], score: 0, full: 10 })
    expect(titles()).not.toContain('力学 A小测 1')
    expect(pending(w()).map((d) => d.due)).toEqual([...pending(w()).map((d) => d.due)].sort((a, b) => a - b))
  })
  it('同一封信每次推出来都一样，编号不重复', () => {
    hand(P, 'hw2', ['', '', '', '楼高 18 m'])
    now(4, '20:00')
    const a = inbox(w()).map((m) => m.id)
    expect(new Set(a).size).toBe(a.length)
    expect(inbox(w()).map((m) => m.id)).toEqual(a)
  })
})

describe('讨论区', () => {
  const ask = (course: string, text: string, title = '请教') => respond({ course, title, text, at: T(1, '10:00') })
  it('认得出的话题有人回，认不出的没有', () => {
    expect(ask(P, '第 1 题绕几圈怎么算').map((r) => r.who)).toEqual(['毕海洋', '助教 程一诺'])
    expect(ask(M, '第 4 题能不能断定收敛')[1].text).toContain('一半分')
    expect(ask('CS1001A.02', '月历行末空格')[0].text).toContain('周日')
    expect(ask(I, '有人组队做实验 3 吗')[0].who).toBe('赵子龙')
    expect(ask(M, '作业 3 什么时候截止')[0].text).toContain('9 月 28 日 07:50')
    expect(ask(M, '今天路上看见一只白色的鸟')).toEqual([])
    expect(ask(M, '求答案')[0].text).toContain('不发答案')
  })
  it('同一个话题不答两遍；删掉的帖子不再来信；改过的留个记号', () => {
    const s = space(w(), P)!
    const a = act('learn.thread', { course: P, name: s.name, title: '绕绳子', text: '几圈', replies: ask(P, '绕绳子几圈') })
    expect(respond({ course: P, title: '', text: '还是绕绳子', at: T(1, '10:30'), seen: answered(w(), P) })).toEqual([])
    act('learn.edit', { post: a.id, text: '到底几圈' })
    now(1, '12:00')
    const t = threads(w(), s).find((x) => x.id === a.id)!
    expect(t.posts.map((p) => p.who)).toEqual(['', '毕海洋', '助教 程一诺'])
    expect([t.posts[0].text, t.posts[0].edited]).toEqual(['到底几圈', true])
    expect(mail(/毕海洋 回复了你/)).toBeTruthy()
    act('learn.delete', { post: a.id })
    expect(threads(w(), s).some((x) => x.id === a.id)).toBe(false)
    expect(mail(/毕海洋 回复了你/)).toBeUndefined()
  })
  it('回别人的帖子，话接在后面', () => {
    const s = space(w(), I)!
    act('learn.reply', { course: I, name: s.name, thread: 'loop', title: '', text: '我也是', replies: [] })
    expect(threads(w(), s)[0].id).toBe('loop')
  })
  it('置入的那门课不在这些讨论区里走漏', () => {
    for (const c of [M, P, I]) for (const r of ask(c, '我课表多了一门 CS1000A.00，教室 4102')) expect(r.text).not.toMatch(/011400|四教|D04|林知远|茶馆|\d{6}/)
  })
})

describe('分组', () => {
  it('邀请，对方过一会儿答复；没同意的可以再找别人', () => {
    const [no, yes] = [board(game().clock).lone.find((x) => !x.ok)!, board(game().clock).lone.find((x) => x.ok)!]
    const ask = (x: typeof no) => act('learn.team', { op: 'ask', team: '', mate: x.name, reply: { at: game().clock + x.mins, ok: x.ok, text: x.re } })
    ask(no)
    expect(team(w())).toMatchObject({ mate: no.name, ok: false })
    now(1, '12:00')
    expect(team(w())).toBeUndefined()
    ask(yes)
    now(1, '14:00')
    expect(team(w())).toMatchObject({ mate: yes.name, ok: true })
    expect(mail(new RegExp(`${yes.name} 同意了`))).toBeTruthy()
    expect(todo(w()).some((d) => d.item === 'team')).toBe(false)
  })
  it('等不到我，别人会自己组起来', () => {
    expect(board(T(1, '10:00')).lone.some((x) => x.name === '李佳蔚')).toBe(true)
    const later = board(T(4, '18:00'))
    expect(later.lone.some((x) => x.name === '李佳蔚')).toBe(false)
    expect(later.teams.flat().filter((n) => n === '李佳蔚').length).toBe(1)
    expect(new Set(later.teams.flat()).size).toBe(later.teams.length * 2)
  })
  it('组员都在班级名单里', () => {
    const names = new Set(classmates(space(w(), I)!).map((x) => x.name))
    const b = board(T(1, '10:00'))
    expect([...b.teams.flat(), ...b.lone.map((x) => x.name)].filter((n) => !names.has(n))).toEqual([])
  })
})

describe('通讯录', () => {
  it('开课目录里的老师都查得到，和学校主页的机构设置一致', () => {
    const by = new Map(STAFF.map((s) => [s.mail, s]))
    expect(by.size).toBe(STAFF.length)
    expect([...new Set(CATALOG.map((o) => o.teacher))].filter((n) => !STAFF.some((s) => s.name === n))).toEqual([])
    for (const u of UNITS) {
      if (u.mail) expect(by.get(u.mail) ?? (u.mail.startsWith('learn') || undefined), u.name).toBeTruthy()
      for (const p of u.people) if (p.mail) expect([p.name, by.get(mailOf(p.mail))?.unit], p.name).toEqual([by.get(mailOf(p.mail))?.name, u.name])
    }
    expect(STAFF.some((s) => s.unit === '基建与后勤处')).toBe(false)
  })
  it('按称呼、职务找人；不在职的查不到', () => {
    expect(findStaff('钱老师').map((s) => s.name)).toEqual(['钱玉琴'])
    expect(findStaff('方晓岚老师').map((s) => s.name)).toEqual(['方晓岚'])
    expect(findStaff('辅导员').some((s) => s.name === '方晓岚')).toBe(true)
    expect(findStaff('信息学院').length).toBeGreaterThan(4)
    expect(findStaff('林知远')).toEqual([])
    expect(findStaff('林老师')).toEqual([])
  })
})

describe('归档', () => {
  it('老课照旧那样找得到，也能按教师和助教找', () => {
    expect(findArchive('', '011400').map((a) => a.id)).toEqual([D04_ID])
    expect(findArchive('2014', '').map((a) => a.code)).toEqual(['011202', '011101', '011400'])
    expect(findArchive('', '林知远').map((a) => a.id)).toEqual([D04_ID])
    expect(findArchive('', '陈屿').map((a) => a.code)).toEqual(['011101'])
    expect(findArchive('', '宋老师').every((a) => a.teacher === '宋砚')).toBe(true)
    expect(findArchive('', 'cs1001a.02').length).toBeGreaterThan(1)
  })
})

describe('写信', () => {
  const re = (to: string, subject: string, body: string) => send(to, subject, body)[0]
  it('老师按学科、按脾气回，办公时间才回', () => {
    now(1, '18:30')
    const a = re('hjgu@nwst.edu.cn', '第 3 周第 4 题', '固定 p 的时候能断定吗')
    expect(a.body).toContain('ln n')
    expect(a.at).toBeGreaterThanOrEqual(T(2, '08:00'))
    expect(re('yqin@nwst.edu.cn', '作业', '可以宽限一天吗').body).toContain('八折')
    expect(re('czwei@nwst.edu.cn', '编译错误', '不知道哪里错了').body).toContain('第一条错误')
    expect(re('zxan@nwst.edu.cn', '听不懂', '跟不上怎么办').body).toContain('别急')
    expect(re('dhart@nwst.edu.cn', '老师您好', '我想问一下写作辅导的事情可以吗').body).toContain('in English')
  })
  it('助教回得快，同学看心情，夜里都不回', () => {
    const a = re('ying_shuyao@mail.nwst.edu.cn', '加法器', '线变红了')
    expect(a.at - T(1, '09:40')).toBeLessThan(60)
    now(3, '01:20')
    expect(re('three_cows@mail.nwst.edu.cn', '组队', '一组吗').at).toBeGreaterThanOrEqual(T(3, '08:30'))
    expect(re('wudi_is_my_name@mail.nwst.edu.cn', '嗨', '在吗').body).toContain('吴迪')
    expect(send('wudi_is_my_name@mail.nwst.edu.cn', '嗨', '在吗')).toEqual([])
  })
  it('通讯录里的每个地址都送得到，没有的退信', () => {
    for (const s of STAFF) expect(send(s.mail, '问好', '您好').some((m) => /退信/.test(m.subject)), s.name).toBe(false)
    for (const s of STUDENTS.filter((x) => x.mail)) expect(send(s.mail, '问好', '你好').some((m) => /退信/.test(m.subject)), s.name).toBe(false)
    expect(re('zylin@nwst.edu.cn', '您好', '您好').subject).toMatch(/退信/)
    expect(re('nobody@nwst.edu.cn', '您好', '您好').subject).toMatch(/退信/)
  })
  it('问那门课，谁都不多说', () => {
    for (const s of [...STAFF.filter((x) => /学院$/.test(x.unit)).map((x) => x.mail), 'yuejiang@mail.nwst.edu.cn', 'three_cows@mail.nwst.edu.cn'])
      for (const m of send(s, 'CS1000A.00', '我课表上多了这门课，教室是 4102')) expect(m.body, s).not.toMatch(/011400|10\.4\.|884102|zero_index|cy_ops/)
  })
  it('撑不住的话，不管写给谁都马上有回应', () => {
    for (const to of ['hjgu@nwst.edu.cn', 'whe@nwst.edu.cn', 'yuejiang@mail.nwst.edu.cn', 'three_cows@mail.nwst.edu.cn', 'ztyue@nwst.edu.cn']) {
      const m = re(to, '老师', '我真的撑不下去了')
      expect(m.at - game().clock, to).toBeLessThan(60)
      expect(m.body, to).toMatch(/2141|校医院三层/)
    }
  })
})

describe('校内搜索', () => {
  it('收录课件和人，不收那门课和归档', async () => {
    const list = await pages()
    expect(list.some((p) => p.title === '实验 2：4 位加法器')).toBe(true)
    expect(list.filter((p) => /CS1000A|archive|lab0/.test(p.url))).toEqual([])
    expect(list.filter((p) => /10\.4\.|011400|cy_ops|林知远/.test(p.text + p.title))).toEqual([])
  })
})
