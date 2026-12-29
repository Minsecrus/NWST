import { CATALOG } from '@/world/catalog'
import { DAYS } from '@/sites/jw/courses'
import { INTRO } from '@/sites/jw/intro'
import { START, taken, type Taken } from '@/world/courses'
import { of, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { EXTRAS, type Extra } from './extra'
import { ics } from './ics'
import { aside, half, judgeWork, remark, type Judged } from './mark'
import { essay } from './essay'
import { math } from './math'
import { MORE } from './papers'
import { phys } from './phys'
import { PAST, PROBLEMS } from './problems'
import { prog } from './prog'
import { points, total } from './quizzes'
import { LAB2_PARTS, RUBRIC } from './rubric'
import { changes, handed, graded, quizDone, runs, submits, type Doc, type Echo } from './world'
import { DUES, lateRate, NEWS, RETURNED, TA, type Due } from './term'
import type { Course, Paper, Post } from './types'

/** 一门课的空间：四门主课有完整的内容，别的课只有开课通知和第一次作业 */
export interface Space extends Taken {
  main?: Course
  extra?: Extra
}
const MAIN: Course[] = [math, phys, prog, ics]
const bare = (code: string) => code.split('.')[0]

/** 没有专门写过内容的课：照开课目录和教学大纲给一份开头 */
function plain(c: Taken): Extra {
  const o = CATALOG.find((x) => x.code === c.code)
  const info = INTRO[bare(c.code)]
  const time = c.slots.map((s) => `${DAYS[s.day - 1]} ${s.from}–${s.to} 节，${s.room}${s.weeks ? `（${s.weeks}）` : ''}`).join('；')
  return {
    notices: [
      { at: '2026-09-11 17:40', text: `考核办法：${info?.assess ?? '见第一次课'}。教学大纲和要用的资料放在“资料”里，有问题在讨论区留言，我隔天看一次。` },
      { at: '2026-09-07 08:20', text: `${time ? `${time}。` : ''}${o?.note ? `${o.note}。` : ''}${info?.book ? `教材用${info.book}。` : ''}` },
    ].filter((n) => n.text),
    talks: [],
  }
}
const COACH = new Set(CATALOG.filter((o) => o.kind === '体育').map((o) => o.teacher))
/** 写好的内容是照某一位老师写的；同一门课别的课堂、别的体育项目不能照搬 */
function extraOf(c: Taken): Extra {
  const code = bare(c.code)
  if (code === 'PE1001') {
    const x = EXTRAS[`PE1001|${c.slots[0]?.note}`] ?? EXTRAS.PE1001
    return { ...x, talks: x.talks.map((t) => ({ ...t, posts: t.posts.map((p) => (COACH.has(p.who) ? { ...p, who: c.teacher } : p)) })) }
  }
  const first = START.find((s) => bare(s.code) === code)
  return !EXTRAS[code] || (first && first.teacher !== c.teacher) ? plain(c) : EXTRAS[code]
}

export const spaces = (w: Pick<World, 'acts' | 'clock'>): Space[] =>
  taken(w).map((c) => {
    const main = MAIN.find((m) => m.id === c.code)
    return { ...c, ...(main ? { main } : { extra: extraOf(c) }) }
  })
export const space = (w: Pick<World, 'acts' | 'clock'>, id: string) => spaces(w).find((s) => s.code === id)

/** 这门课所有的截止项目，按时间 */
export const dues = (w: Pick<World, 'acts' | 'clock'>): Due[] =>
  spaces(w)
    .flatMap((s) => {
      const known = DUES.filter((d) => d.course === s.code)
      if (known.length || !s.extra?.hw) return known
      const { title, due } = s.extra.hw
      return [{ course: s.code, name: s.name, item: 'hw1', title: title.split('：')[0], due: clockOf(due), href: `/course/${s.code}/hw/1` }]
    })
    .sort((a, b) => a.due - b.due)
export const pending = (w: World) => dues(w).filter((d) => d.due > w.clock && (d.open ?? 0) <= w.clock && !handed(w, d))

export interface Notice {
  at: number
  who: string
  text: string
}
export const notices = (s: Space, now: number): Notice[] =>
  (s.main ? NEWS.filter((n) => n.course === s.code) : (s.extra?.notices ?? []).map((n) => ({ at: clockOf(n.at), who: s.teacher, text: n.text }))).filter((n) => n.at <= now).sort((a, b) => b.at - a.at)

// ---- 讨论区 ----

export interface Said {
  id: string
  who: string
  at: number
  text: string
  /** 我说的，可以改、可以删 */
  mine?: boolean
  edited?: boolean
}
export interface Thread {
  id: string
  title: string
  posts: Said[]
}
export function threads(w: World, s: Space): Thread[] {
  const gone = new Set(of(w, 'learn.delete').map((a) => a.post))
  const text = new Map(of(w, 'learn.edit').map((a) => [a.post, a.text]))
  const live = <T extends { at: number }>(list: T[]) => list.filter((x) => x.at <= w.clock)
  const echoes = (id: string, list: Echo[]): Said[] => live(list).map((r, i) => ({ id: `${id}.${i}`, who: r.who, at: r.at, text: r.text }))
  const old: Thread[] = (s.main?.talks ?? s.extra?.talks.map((t, i) => ({ id: `x${i + 1}`, ...t })) ?? []).map((t) => ({
    id: t.id, title: t.title, posts: live(t.posts.map((p: Post, i: number) => ({ id: `${t.id}.${i}`, who: p.who, at: clockOf(p.at), text: p.text }))),
  }))
  const mine = of(w, 'learn.thread').filter((a) => a.course === s.code && !gone.has(a.id))
  const all: Thread[] = [...old, ...mine.map((a) => ({ id: a.id, title: a.title, posts: [{ id: a.id, who: '', at: a.at, text: text.get(a.id) ?? a.text, mine: true, edited: text.has(a.id) }, ...echoes(a.id, a.replies)] }))]
  for (const a of of(w, 'learn.reply')) {
    const t = a.course === s.code && all.find((x) => x.id === a.thread)
    if (!t) continue
    if (!gone.has(a.id)) t.posts.push({ id: a.id, who: '', at: a.at, text: text.get(a.id) ?? a.text, mine: true, edited: text.has(a.id) }, ...echoes(a.id, a.replies))
  }
  for (const t of all) t.posts.sort((a, b) => a.at - b.at)
  return all.filter((t) => t.posts.length).sort((a, b) => b.posts.at(-1)!.at - a.posts.at(-1)!.at)
}
/** 这门课里已经有人答过我的话题 */
export const answered = (w: World, course: string) =>
  new Set(of(w, 'learn.thread', 'learn.reply').filter((a) => a.course === course).flatMap((a) => a.replies.map((r) => r.topic ?? '')))

// ---- 作业 ----

/** 把题面拆成一道一道的，每道后面跟一个答题框 */
export function questions(body: string): string[] {
  return body.trim().split(/\n(?=\d+\. )/).map((x) => x.trim()).filter((x) => /^\d+\. /.test(x)).map((x) => x.replace(/^\d+\. /, ''))
}

/** 助教每天晚上固定时间改一批。中秋那天不改 */
const EVENING: Record<string, string> = { 'MATH1001.03': '21:30', 'PHYS1001A.01': '22:05', 'CS1001A.02': '21:00', 'CS1002A.01': '20:40' }
export function backAt(course: string, at: number): number {
  const [h, m] = (EVENING[course] ?? '20:30').split(':').map(Number)
  let t = Math.floor(at / 1440) * 1440 + h * 60 + m
  while (t < at + 60 || Math.floor(t / 1440) === 4) t += 1440
  return t
}

export interface Task {
  course: string
  name: string
  item: string
  title: string
  due: number
  by: string
  /** 每个答题框的题面 */
  parts: { n: string; body: string }[]
  grade(text: string[], files: Doc[]): Judged
}
/** 书面作业和报告。这门课没有这一次时返回 undefined */
export function task(s: Space, item: string): Task | undefined {
  const d = DUES.find((x) => x.course === s.code && x.item === item)
  const n = Number(item.replace(/\D/g, ''))
  const base = { course: s.code, name: s.name, item, by: TA[s.code]?.name ?? s.teacher }
  if (!s.main) {
    const hw = s.extra?.hw
    if (item !== 'hw1' || !hw) return
    return { ...base, title: `作业 1 ${hw.title}`, due: clockOf(hw.due), by: s.teacher, parts: [{ n: '', body: hw.body }], grade: (text, files) => essay(hw, s.teacher, s.code, text[0] ?? '', files) }
  }
  const rules = RUBRIC[`${s.code}/${item}`]
  if (!d || !rules) return
  if (item === 'lab2') return { ...base, title: d.title, due: d.due, parts: LAB2_PARTS.map((x) => ({ n: x, body: '' })), grade: (text, files) => judgeWork({ text, files, rules, questions: [], labels: LAB2_PARTS }) }
  const all = questions(s.main.weeks[n - 1].hw.body)
  // 程序设计只有最后一题是书面的
  if (s.code === prog.id) return { ...base, title: `${d.title} 书面题`, due: d.due, parts: [{ n: '第 4 题', body: all[3] }], grade: (text, files) => judgeWork({ text, files, rules, questions: [all[3]], labels: ['第 4 题'], code: true }) }
  return { ...base, title: d.title, due: d.due, parts: all.map((body, i) => ({ n: `第 ${i + 1} 题`, body })), grade: (text, files) => judgeWork({ text, files, rules, questions: all }) }
}

/** 交上去的那一刻就把批改结果算好 */
export function submission(t: Task, text: string[], files: Doc[], at: number) {
  const j = t.grade(text, files)
  const late = Math.max(0, at - t.due)
  const rate = lateRate(t.course, late)
  return {
    course: t.course, name: t.name, item: t.item, title: t.title, text, files, late, by: t.by, back: backAt(t.course, at), score: half(j.score * rate), full: j.full, marks: j.marks,
    remark: remark(t.by, j, late, rate) || '没有问题。', aside: aside(j, late, rate),
  }
}

// ---- 代码题 ----

export interface Try {
  id: string
  at: number
  v: string
  score: number
  code: string
  late?: boolean
  log?: string
  cases?: { v: string; got: string; note?: string }[]
}
/** 一道题的全部提交，新的在前 */
export const tries = (w: World, problem: string): Try[] =>
  [
    ...PAST.filter((p) => p.problem === problem).map((p, i): Try => ({
      id: `past${i}`, at: clockOf(p.at), v: p.v, score: p.score, code: p.code, log: p.log,
      cases: p.log ? [] : PROBLEMS.find((x) => x.id === problem)!.cases.map((c, k) => ({ v: p.fail?.[k] === undefined ? '通过' : p.v, got: p.fail?.[k] ?? c.out })),
    })),
    ...runs(w, problem).map((a) => ({ id: a.id, at: a.at, v: a.v, score: a.score, code: a.code, late: a.late, log: a.log, cases: a.cases })),
  ].reverse()
/** 算分的那一次：截止前的最后一次 */
export const counted = (w: World, problem: string) => tries(w, problem).find((t) => !t.late)
export const codeOf = (week: number) => PROBLEMS.filter((p) => p.week === week)

// ---- 成绩册 ----

export interface Row {
  title: string
  href: string
  due: number
  score?: number
  full: number
  /** 没有分数的时候写什么 */
  state: string
}
const WRITTEN: Record<number, number> = { 1: 30, 2: 0 }
export function grades(w: World, s: Space): Row[] {
  return dues(w).filter((d) => d.course === s.code && d.item !== 'team').map((d): Row => {
    const row = { title: d.title, href: d.href, due: d.due }
    const n = Number(d.item.replace(/\D/g, ''))
    if (d.item.startsWith('quiz')) {
      const z = s.main!.quizzes.find((q) => q.item === d.item)!
      const done = quizDone(w, d.course, d.item)
      const score = z.mine ? points(z, z.mine) : (done?.score ?? (d.due <= w.clock ? 0 : undefined))
      return { ...row, full: total(z), score, state: (d.open ?? 0) > w.clock ? '未开放' : '未做' }
    }
    if (s.code === prog.id) {
      const codes = codeOf(n)
      const paper = n === 3 ? graded(w, d.course, d.item)?.score : WRITTEN[n]
      const got = codes.map((p) => counted(w, p.id)?.score)
      const any = got.some((x) => x !== undefined) || paper !== undefined
      return { ...row, full: 100, score: any ? got.reduce<number>((a, b) => a + (b ?? 0), 0) + (paper ?? 0) : undefined, state: any ? '' : d.due <= w.clock ? '缺交' : '未交' }
    }
    const ret = RETURNED.find((r) => r.course === d.course && r.item === d.item)
    if (ret) return { ...row, full: ret.full, score: ret.at <= w.clock ? ret.score : undefined, state: '待批改' }
    const g = graded(w, d.course, d.item)
    const sent = submits(w, d.course, d.item).length > 0
    return { ...row, full: 10, score: g?.score ?? (!sent && lateRate(d.course, w.clock - d.due) === 0 ? 0 : undefined), state: sent ? '待批改' : d.due <= w.clock ? '缺交' : '未交' }
  })
}

// ---- 通知中心 ----

export interface Item {
  id: string
  at: number
  course: string
  text: string
  href: string
}
export function feed(w: World): Item[] {
  const out: Item[] = []
  const now = w.clock
  const all = spaces(w)
  for (const s of all) {
    for (const n of notices(s, now)) out.push({ id: `n.${s.code}.${n.at}`, at: n.at, course: s.name, text: n.text, href: `/course/${s.code}` })
    for (const r of RETURNED) {
      const d = DUES.find((x) => x.course === r.course && x.item === r.item)!
      if (r.course === s.code && r.by && r.at <= now) out.push({ id: `b.${r.course}.${r.item}`, at: r.at, course: s.name, text: `${d.title} 已批改，${r.score} / ${r.full}。`, href: d.href })
    }
    const subs = of(w, 'learn.submit').filter((a) => a.course === s.code && a.back <= now)
    for (const a of subs) if (graded({ ...w, clock: a.back }, a.course, a.item)?.id === a.id) out.push({ id: `g.${a.id}`, at: a.back, course: s.name, text: `${a.title} 已批改，${a.score} / ${a.full}。`, href: `/course/${a.course}/${a.item.startsWith('lab') ? 'lab' : 'hw'}/${a.item.replace(/\D/g, '')}` })
    for (const t of threads(w, s)) {
      const from = t.posts.findIndex((p) => p.mine)
      if (from < 0) continue
      const own = new Set(of(w, 'learn.thread', 'learn.reply').flatMap((a) => a.replies.map((_, i) => `${a.id}.${i}`)))
      for (const p of t.posts) if (own.has(p.id)) out.push({ id: `r.${p.id}`, at: p.at, course: s.name, text: `${p.who} 回复了“${t.title}”：${p.text}`, href: `/course/${s.code}/talk/${t.id}` })
    }
  }
  for (const { at, add, c } of changes(w)) if (at + 3 <= now) out.push({ id: `c.${at}.${c.code}.${add}`, at: at + 3, course: c.name, text: add ? '已加入课程，名单从教务系统同步。' : '已退出课程，名单从教务系统同步。', href: add && all.some((s) => s.code === c.code) ? `/course/${c.code}` : '/' })
  if (all.some((s) => s.code === ics.id))
    for (const a of of(w, 'learn.team')) if (a.op === 'ask' && a.reply && a.reply.at <= now) out.push({ id: `t.${a.id}`, at: a.reply.at, course: ics.name, text: a.reply.ok ? `${a.mate} 同意和你一组。` : `${a.mate} 没有同意和你一组：${a.reply.text}`, href: `/course/${ics.id}/group` })
  return out.sort((a, b) => b.at - a.at)
}
/** 开学到 9 月 20 日的都看过了 */
export const unseen = (w: World, list = feed(w)) => {
  const seen = new Set(of(w, 'learn.read').flatMap((a) => a.ids))
  return list.filter((x) => x.at >= clockOf('2026-09-21') && !seen.has(x.id))
}

// ---- 资料 ----

/** 课件本身也能下载 */
export const papers = (s: Space): Paper[] => [
  ...(s.main?.papers ?? (s.kind === '体育' && s.slots[0]?.note !== '太极拳' ? [] : MORE[bare(s.code)]) ?? []),
  ...(s.main?.weeks.map((k, i) => ({ name: `week${i + 1}.md`, title: k.title, at: `第 ${i + 1} 周`, text: `# ${k.title}\n\n${k.body.trim()}\n` })) ?? []),
]
/** 存到电脑上的样子：讲义里的代码记号换成反引号 */
export const plainText = (p: Paper) => p.text.replace(/⟦/g, '`').replace(/⟧/g, '`')

