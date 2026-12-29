import { COURSE } from '@/kernel/facts'
import { CODES } from '@/sites/jw/mapping'
import { dice } from '@/sites/teahouse/engine/dice'
import { CATALOG, type Offer } from '@/world/catalog'
import { taken } from '@/world/courses'
import { of, type Act, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { clockOf } from '@/world/time'
import { COURSES as OLD, type Course as Base, type Review, type Score } from './data'
import { MORE } from './more'
import { ASKS, TALKS } from './qa'
import { SCORES } from './scores'

export type { Score } from './data'
export interface Course extends Base {
  credit?: number
  kind?: string
  note?: string
  /** 本学期的课堂 */
  now: Offer[]
}
const bareOf = (code: string) => code.split('.')[0]
const num = (s: string) => ([...s].map(Number) as Score)

/** 目录、旧点评、补进来的点评，按课程号合到一起 */
export const COURSES: Course[] = (() => {
  const out = new Map<string, Course>()
  for (const c of OLD) {
    const marks = SCORES[c.code]?.split(' ')
    const only = c.teachers.length === 1 ? c.teachers[0] : undefined
    out.set(c.code, { ...c, now: [], reviews: c.reviews.map((r, i) => ({ ...r, teacher: r.teacher ?? only, score: marks && marks[i] !== '-' ? num(marks[i]) : undefined })) })
  }
  for (const o of CATALOG) {
    const code = bareOf(o.code)
    const c = out.get(code) ?? out.set(code, { code, name: o.name, dept: o.dept, teachers: [], reviews: [], now: [] }).get(code)!
    c.now.push(o)
    c.credit = o.credit
    c.kind = o.module ?? o.kind
    if (!c.teachers.includes(o.teacher)) c.teachers.push(o.teacher)
  }
  let c: Course | undefined
  for (const line of MORE.split('\n')) {
    const rest = line.slice(2)
    if (line.startsWith('# ')) {
      const [code, , name, dept, who] = rest.split('|')
      c = out.get(code)
      if (!c) out.set(code, (c = { code, name, dept, teachers: [], reviews: [], now: [] }))
      for (const t of who?.split('、') ?? []) if (!c.teachers.includes(t)) c.teachers.push(t)
    } else if (line.startsWith('> ')) c!.say ??= rest
    else if (line.startsWith('- ')) {
      const [who, at, marks, body] = rest.split('|')
      const m = /^@(\S+(?: Hart)?) ([\s\S]*)$/.exec(body)
      c!.reviews.push({ who, at, teacher: m?.[1] ?? (c!.teachers.length === 1 ? c!.teachers[0] : undefined), text: m?.[2] ?? body, score: marks === '000' ? undefined : num(marks) })
    }
  }
  const codes = new Map(CODES.map((x) => [x.now, x.old]))
  for (const x of out.values()) {
    x.old ??= codes.get(x.code)
    x.reviews.sort((a, b) => (a.at < b.at ? -1 : 1))
  }
  return [...out.values()]
})()
export const courseOf = (code: string) => COURSES.find((c) => c.code === code)

/** 写点评的人是哪个学期上的课 */
const TERMS: Record<string, string> = { 'CS1001A/大二回来看看': '2025 秋', 'HUM1907/理科生读了三遍': '2025 秋', 'HUM1903/蜡烛': '2025 秋', 'HUM1910/双重否定': '2025 秋', 'CHEM1901/糖醋里脊': '2025 秋', 'MGT1903/不是教你发财': '2025 秋', 'MATH1903/等公交': '2025 秋', 'ENGR1909/碳排放': '2025 秋', 'HUM1901/选课最后一周': '2025 秋', 'HUM1919/有人退了': '2025 秋', 'BIO1907/又见失眠': '2025 秋', 'BIO1903/桂花开了': '2025 秋', 'CHEM1901/中秋特别场': '2025 秋', 'ENGR1905/后轮又响了': '2025 秋', 'CS1905/旁听生': '2026 秋' }
export function termAt(at: string): string {
  const [y, m] = at.split('-').map(Number)
  return m <= 2 ? `${y - 1} 秋` : m <= 8 ? `${y} 春` : `${y} 秋`
}
export const termOf = (code: string, r: Pick<Review, 'who' | 'at'>) => TERMS[`${code}/${r.who}`] ?? termAt(r.at)
const order = (t: string) => Number(t.slice(0, 4)) * 2 + (t.endsWith('秋') ? 1 : 0)
export const byTerm = (a: string, b: string) => order(b) - order(a)
export const NOW = '2026 秋'

export interface Item {
  id: string
  code: string
  who: string
  mine: boolean
  at: number
  term: string
  teacher?: string
  text: string
  score?: Score
  /** 2018 年以前写的 */
  old: boolean
  edited?: number
}
const clocks = new Map<string, number>()
const when = (at: string) => clocks.get(at) ?? clocks.set(at, clockOf(at.length > 10 ? at : at + ' 12:00')).get(at)!

/** 一门课此刻看得到的点评，新的在前 */
export function reviews(w: World, c: Pick<Course, 'code' | 'reviews'>): Item[] {
  const out: Item[] = c.reviews
    .map((r) => ({ id: `${c.code}/${r.who}/${r.at}`, code: c.code, who: r.who, mine: false, at: when(r.at), term: termOf(c.code, r), teacher: r.teacher, text: r.text, score: r.score, old: r.at < '2018' }))
    .filter((r) => r.at <= w.clock)
  const gone = new Set(of(w, 'rate.delete').map((a) => a.item))
  for (const a of of(w, 'rate.review')) {
    if (a.code !== c.code || gone.has(a.id) || (a.axed && a.axed.at <= w.clock)) continue
    const e = of(w, 'rate.edit').findLast((x) => x.review === a.id)
    out.push({ id: a.id, code: a.code, who: ME.user, mine: true, at: a.at, term: a.term, teacher: a.teacher, text: e?.text ?? a.text, score: e?.score ?? a.score, old: false, edited: e?.at })
  }
  return out.sort((a, b) => b.at - a.at)
}
export const myReview = (w: World, code: string) => reviews(w, { code, reviews: [] })[0]

/** 说有用、没用的人数。越详细、越早写的越多 */
export function votes(w: World, r: Item): { up: number; mine: -1 | 0 | 1 } {
  const mine = of(w, 'rate.vote').findLast((a) => a.review === r.id)?.v ?? 0
  let up: number
  if (r.mine) up = of(w, 'rate.review').find((a) => a.id === r.id)?.votes.filter((t) => t <= w.clock).length ?? 0
  else {
    const d = dice(r.id)
    const age = Math.max(0, (w.clock - r.at) / 1440)
    up = Math.floor(d() ** 1.6 * ([...r.text].length / 4) * Math.min(1, age / 60))
  }
  return { up: up + (mine === 1 ? 1 : 0), mine }
}

export interface Word {
  id: string
  who: string
  mine: boolean
  at: number
  text: string
}
/** 点评下面的话 */
export function talk(w: World, r: Item): Word[] {
  const gone = new Set(of(w, 'rate.delete').map((a) => a.item))
  const out: Word[] = (TALKS[`${r.code}/${r.who}`] ?? []).map((t, i) => ({ id: `${r.id}/${i}`, who: t.who, mine: false, at: clockOf(t.at), text: t.text }))
  const put = (id: string, words: { who: string; at: number; text: string }[]) => words.forEach((x, i) => out.push({ id: `${id}.${i}`, mine: false, ...x }))
  if (r.mine) put(r.id, of(w, 'rate.review').find((a) => a.id === r.id)?.words ?? [])
  for (const a of of(w, 'rate.comment')) {
    if (a.review !== r.id) continue
    if (gone.has(a.id)) continue
    out.push({ id: a.id, who: ME.user, mine: true, at: a.at, text: a.text })
    put(a.id, a.words)
  }
  return out.filter((x) => x.at <= w.clock).sort((a, b) => a.at - b.at)
}

export interface Question extends Word {
  code: string
  answers: Word[]
}
export function questions(w: World, code: string): Question[] {
  const gone = new Set(of(w, 'rate.delete').map((a) => a.item))
  const given = of(w, 'rate.answer').filter((a) => !gone.has(a.id))
  const mine = (id: string): Word[] => given.filter((a) => a.ask === id).map((a) => ({ id: a.id, who: ME.user, mine: true, at: a.at, text: a.text }))
  const out: Question[] = ASKS.flatMap((a, i) =>
    a.code === code ? [{ id: 'q' + i, code, who: a.who, mine: false, at: clockOf(a.at), text: a.text, answers: [...a.answers.map((x, n) => ({ id: `q${i}.${n}`, who: x.who, mine: false, at: clockOf(x.at), text: x.text })), ...mine('q' + i)] }] : [],
  )
  for (const a of of(w, 'rate.ask')) if (a.code === code && !gone.has(a.id)) out.push({ id: a.id, code, who: ME.user, mine: true, at: a.at, text: a.text, answers: [...a.words.map((x, n) => ({ id: `${a.id}.${n}`, mine: false, ...x })), ...mine(a.id)] })
  return out
    .filter((q) => q.at <= w.clock)
    .map((q) => ({ ...q, answers: q.answers.filter((x) => x.at <= w.clock).sort((a, b) => a.at - b.at) }))
    .sort((a, b) => b.at - a.at)
}

// ————— 统计

export interface Stat {
  n: number
  avg: Score
  /** 5 分到 1 分各有几人 */
  bars: number[]
}
export function stat(rs: Item[]): Stat | undefined {
  const xs = rs.flatMap((r) => (r.score ? [r.score] : []))
  if (!xs.length) return
  const mean = (i: number) => xs.reduce((s, x) => s + x[i], 0) / xs.length
  return { n: xs.length, avg: [mean(0), mean(1), mean(2)], bars: [5, 4, 3, 2, 1].map((k) => xs.filter((x) => x[0] === k).length) }
}
export const GRADE = ['', '给分差', '给分偏低', '给分一般', '给分不错', '给分很好']
export const LOAD = ['', '作业很少', '作业少', '作业适中', '作业多', '作业很多']

/** 每位老师从哪学期教到哪学期 */
export function history(c: Course): { teacher: string; from: string; to: string; now: boolean; old: string[] }[] {
  return c.teachers
    .map((teacher) => {
      const terms = [...new Set(c.reviews.filter((r) => r.teacher === teacher).map((r) => termOf(c.code, r)))]
      const now = c.now.some((o) => o.teacher === teacher)
      if (now) terms.push(NOW)
      terms.sort(byTerm)
      return { teacher, from: terms.at(-1) ?? NOW, to: terms[0] ?? NOW, now, old: terms }
    })
    .sort((a, b) => Number(b.now) - Number(a.now) || byTerm(a.to, b.to))
}

export interface Teacher {
  name: string
  dept: string
  courses: Course[]
}
export const TEACHERS: Map<string, Teacher> = (() => {
  const out = new Map<string, Teacher>()
  for (const c of COURSES) for (const t of c.teachers) (out.get(t) ?? out.set(t, { name: t, dept: c.dept, courses: [] }).get(t)!).courses.push(c)
  return out
})()

// ————— 搜索

/** 大家平时怎么叫这些课 */
const NICK: [RegExp, string[]][] = [
  [/^数分|^数学分析/, ['MATH1001', 'MATH1002', 'MATH1003', 'MATH1005']],
  [/^高数|^高等数学|^微积分/, ['MATH1005', 'MATH1001', 'MATH1002']],
  [/^线代|^高代|^高等代数/, ['MATH1009', 'MATH1010', 'MATH1011']],
  [/^概统|^概率/, ['MATH1012B', 'MATH1903']],
  [/^(抽代|近世)/, ['MATH2001']],
  [/^实变/, ['MATH2002']],
  [/^复变/, ['MATH2003A']],
  [/^泛函/, ['MATH3001']],
  [/^(常微|ode|微方)/, ['MATH2005']],
  [/^数值|^计算方法/, ['MATH3004']],
  [/^大物实验|^物理实验/, ['PHYS1101L']],
  [/^大物|^大学物理/, ['PHYS1011C', 'PHYS1101L', 'PHYS1001A', 'PHYS1002A']],
  [/^电磁/, ['PHYS1002A', 'PHYS2002A']],
  [/^量子|^量力/, ['PHYS2004A']],
  [/^(固物|固体)/, ['PHYS3001']],
  [/^(程设|c语言|c 语言|c$|编程)/, ['CS1001A', 'CS1001B']],
  [/^(ics|计概|计系概|计算系统|计导|计算机导论)/, ['CS1002A']],
  [/^离散/, ['CS1003A']],
  [/^(数据结构|ds$)/, ['CS2001A']],
  [/^(数电|数字逻辑)/, ['CS2002A']],
  [/^(计组|组成原理|coa?$)/, ['CS2003A']],
  [/^(os$|操作系统)/, ['CS3001A']],
  [/^编译/, ['CS3002A']],
  [/^(计网|网络)/, ['CS3003', 'SEC1001']],
  [/^算法/, ['CS3004']],
  [/^(db$|数据库)/, ['CS3005']],
  [/^(ai$|人工智能|机器学习)/, ['CS3008', 'CS1905']],
  [/^软工/, ['CS3010']],
  [/^(密码|密码学)/, ['SEC2001', 'SEC1903']],
  [/^(微经|微观)/, ['ECON1001']],
  [/^(思修|思政|德法)/, ['MARX1001', 'MARX1003', 'MARX1006']],
  [/^马原/, ['MARX1003']],
  [/^形策/, ['MARX1006']],
  [/^(大英|英语|四级)/, ['ENGL1001', 'ENGL1002', 'ENGL2003']],
  [/^军训/, ['MIL1001']],
  [/^(心理|心理健康)/, ['PSY1901', 'PSY1903', 'PSY1905']],
  [/^体育/, ['PE1001', 'PE1003', 'PE1004', 'PE1005', 'PE1006', 'PE1007', 'PE1008', 'PE1009', 'PE1010', 'PE1012']],
  [/^太极/, ['PE1001', 'PE1003']],
  [/^(信号|信系)/, ['INFO2001', 'INFO3001']],
  [/^(有机|有化)/, ['CHEM2001']],
  [/^(生化|生物化学)/, ['BIO2001']],
  [/^(材力|材料力学)/, ['MECH2001']],
  [/^红楼/, ['HUM1907']],
  [/^(交响|古典音乐)/, ['HUM1915']],
  [/^(看星星|天文)/, ['GEO1901', 'ASTR2001']],
  [/^(修自行车|自行车)/, ['ENGR1905']],
]
const SCHOOL: Record<string, string> = { 数院: '数学', 物院: '物理', 计院: '计算机', 计科: '计算机', 化院: '化学', 生科: '生命', 工院: '工程', 地空: '地球', 信院: '信息', 网安: '网络空间', 管院: '管理', 外院: '外语' }
const bare = (q: string) => q.trim().toUpperCase().replace(/\.[0-9H]*$/, '')
export const exact = (q: string) => COURSES.find((c) => c.code === bare(q) || c.old === bare(q))

/** 找老师：全名、姓，带不带“老师”“教授”都行 */
export function findTeachers(q: string): Teacher[] {
  const k = q.trim().replace(/\s*(老师|教授|老头|先生)$/, '')
  if (!k) return []
  const polite = k !== q.trim()
  return [...TEACHERS.values()].filter((t) => (polite && [...k].length <= 2 ? t.name.startsWith(k) : t.name.toLowerCase().includes(k.toLowerCase())))
}
export function find(q: string): Course[] {
  const one = exact(q)
  if (one) return [one]
  const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean)
  // 每个词都要对得上：课名、俗称、课号、老师、模块
  const sets = words.map((k) => {
    const nick = NICK.find(([re]) => re.test(k))?.[1] ?? []
    const who = new Set(findTeachers(k).flatMap((t) => t.courses.map((c) => c.code)))
    const rank = new Map<string, number>()
    for (const c of COURSES) {
      const at = nick.indexOf(c.code)
      const n = at >= 0 ? 90 - at : c.name.toLowerCase().includes(k) ? 60 - c.name.length : who.has(c.code) ? 40 : c.code.toLowerCase().startsWith(k) || c.old?.startsWith(k) ? 30 : k.length > 1 && (c.kind?.includes(k) || c.dept.includes(k) || c.dept.includes(SCHOOL[k] ?? '无')) ? 10 : 0
      if (n) rank.set(c.code, n)
    }
    return rank
  })
  if (!sets.length) return []
  return COURSES.filter((c) => sets.every((s) => s.has(c.code))).sort((a, b) => sets.reduce((s, x) => s + x.get(b.code)! - x.get(a.code)!, 0) || a.code.localeCompare(b.code))
}

// ————— 玩家

/** 能不能给这门课写点评。能就返回是哪学期、哪位老师，不能就说为什么 */
export function canReview(w: World, c: Course): { term: string; teacher: string } | string {
  if (c.code === 'MIL1001') return { term: '2026 秋', teacher: c.teachers[0] }
  if (c.code === COURSE.oldCode) return w.flags.ending === 'PASS' ? { term: NOW, teacher: c.teachers[0] } : '没有修过的课不能点评。'
  if (taken(w).some((t) => bareOf(t.code) === c.code)) return '这学期正在修，出了成绩才能点评。'
  return '没有修过的课不能点评。'
}
/** 能回答别人的提问：同样要修过，或者正在修 */
export const canAnswer = (w: World, c: Course) => typeof canReview(w, c) !== 'string' || taken(w).some((t) => bareOf(t.code) === c.code)
export const follows = (w: World) => of(w, 'rate.follow').reduce<string[]>((s, a) => (a.on ? [a.code, ...s.filter((x) => x !== a.code)] : s.filter((x) => x !== a.code)), [])

export interface News {
  id: string
  at: number
  who: string
  text: string
  code: string
  name: string
  kind: 'ask' | 'word' | 'axed' | 'new'
}
/** 别人对我说的话 */
export function news(w: World): News[] {
  const gone = new Set(of(w, 'rate.delete').map((a) => a.item))
  // 关注以后，那门课来的新点评
  const fresh = follows(w).flatMap((code): News[] => {
    const c = courseOf(code)!
    const since = of(w, 'rate.follow').findLast((a) => a.code === code)!.at
    return reviews(w, c).filter((r) => !r.mine && r.at > since).map((r) => ({ id: 'new.' + r.id, at: r.at, who: r.who, text: r.text, code, name: c.name, kind: 'new' }))
  })
  const said = of(w, 'rate.ask', 'rate.review', 'rate.comment')
    .filter((a) => !gone.has(a.id))
    .flatMap((a): News[] => [
      ...a.words.map((x, i) => ({ id: `${a.id}.${i}`, at: x.at, who: x.who, text: x.text, code: a.code, name: a.name, kind: a.k === 'rate.ask' ? ('ask' as const) : ('word' as const) })),
      ...(a.k === 'rate.review' && a.axed ? [{ id: a.id + '.x', at: a.axed.at, who: '拾光信息社', text: a.axed.why, code: a.code, name: a.name, kind: 'axed' as const }] : []),
    ])
  return [...said, ...fresh].filter((x) => x.at <= w.clock).sort((a, b) => b.at - a.at)
}
export const unread = (w: World) => {
  const seen = of(w, 'rate.seen').at(-1)?.at ?? -Infinity
  return news(w).filter((x) => x.at > seen).length
}
export type MyAct = Act<'rate.review'>
