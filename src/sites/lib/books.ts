import { BOOK } from '@/kernel/facts'
import { ORIGINAL, nickname } from './names'
import { SHELF } from './shelf'
import { STOCK } from './stock'

export { ORIGINAL }

/** lend 可外借；short 教学参考书和新书，短借 14 天；read 只能在馆内看；stack 密集书库 */
export type Use = 'lend' | 'short' | 'read' | 'stack'
export interface Copy {
  barcode: string
  place: string
  use: Use
  /** 一年里大约有多少日子不在架上，0–0.85 */
  hot: number
  /** 新书上架的日子，在那之前没人借过 */
  since?: string
}
export interface Book {
  id: string
  title: string
  edition: string
  author: string
  translator: string
  publisher: string
  year: number
  clc: string
  call: string
  subjects: string[]
  copies: Copy[]
  /** 2021 年普查后移入密集书库 */
  stack: boolean
  lang: Lang
  /** 今年入藏的新书才有 */
  added?: string
}
export type Lang = '中文' | '英文' | '俄文'

/** 2021 年旧书普查：O 类、TP 类 1980 年以前出版的书移入密集书库 */
export const STACK_CLASSES = /^(O\d|TP)/
export const STACK_BEFORE = 1980
export const STACK_NOTE = '2021 年旧书普查时转入地下密集书库，不外借，不开架'

export const STACK_PLACE = '地下密集书库'
export const NEW_PLACE = '东图一楼新书架'
export const READ_PLACE = '东图一楼教学参考阅览室'
export const PLACES = ['东图四楼科技书库', '东图三楼社科书库', '东图二楼文史书库', READ_PLACE, NEW_PLACE, '信息学院资料室', STACK_PLACE]
const place = (clc: string) => PLACES[/^[A-F]/.test(clc) ? 1 : /^[G-KZ]/.test(clc) ? 2 : 0]
export const floorOf = (p: string) => Number({ 一: 1, 二: 2, 三: 3, 四: 4 }[/^东图(.)楼/.exec(p)?.[1] ?? ''] ?? 0)

export const hash = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.codePointAt(0)!, 16777619)
  return h >>> 0
}
/** 南梧入藏时间：两年内的书放新书架 */
const NEW_SINCE = '2026-09-01'

function build(row: string): Book {
  const [title, edition, author, translator, publisher, year, clc, cutter, subjects, n, added] = row.split('|')
  const y = Number(year)
  const call = `${clc} / ${cutter} / ${y}`
  // 编号和条码只跟题名、索书号走，别处改一行不会让整个目录重排
  const h = hash(`${title}|${edition}|${call}`)
  const stack = STACK_CLASSES.test(clc) && y < STACK_BEFORE
  const [all, short = 0] = n.split('s').map(Number)
  const copies = Array.from({ length: all }, (_, k): Copy => {
    const barcode = 'NW' + String(1000000 + (h % 899999) * 10 + k).padStart(8, '0')
    if (stack) return { barcode, place: STACK_PLACE, use: 'stack', hot: 0 }
    if (added && added >= NEW_SINCE) return { barcode, place: NEW_PLACE, use: 'short', hot: 0.35, since: added }
    if (clc === 'Z227' || title.includes('校史') || (k === 0 && all >= 7)) return { barcode, place: READ_PLACE, use: 'read', hot: 0 }
    // 力学 A 指定的教材，开学后一直借空
    const hot = title === '力学与理论力学（上册）' ? 0.999 : Math.min(0.85, 0.12 + all * 0.05 + ((h >>> (k * 3 + 1)) % 32) / 100)
    if (k > all - 1 - short) return { barcode, place: place(clc), use: 'short', hot: Math.max(0.8, hot) }
    return { barcode, place: place(clc), use: 'lend', hot, ...(added ? { since: added } : {}) }
  })
  const lang: Lang = /[а-яё]/i.test(title) ? '俄文' : /[一-鿿]|^\d+$/.test(title) ? '中文' : '英文'
  return { id: String(200000 + (h % 799999)), title, edition, author, translator, publisher, year: y, clc, call, subjects: subjects.split('、'), copies, stack, lang, ...(added ? { added } : {}) }
}

const [CLC, CUT] = BOOK.call.split(' / ')
const OLD = [BOOK.title, '', BOOK.author + '著', BOOK.translator + '译', BOOK.publisher, BOOK.year, CLC, CUT, '控制论', 1].join('|')

/** 书架照片里的那十四种：四楼这一册一直在架，信息学院另存一册。委托取书先取学院那册，照片才不会和目录对不上 */
const onPhoto = SHELF.map((s): Book => {
  const b = build([s.title, '', s.by + '著', '', s.press, s.year, CLC, s.no, s.subjects, 2].join('|'))
  const [a, c] = b.copies
  return { ...b, copies: [{ ...c, place: '信息学院资料室', hot: 0 }, { ...a, hot: 0 }] }
})

export const BOOKS: Book[] = [...STOCK.trim().split('\n').filter((l) => !l.startsWith('#')).map(build), ...onPhoto, build(OLD)].sort((a, b) => (a.call < b.call ? -1 : a.call > b.call ? 1 : a.title < b.title ? -1 : 1))
export const byId = new Map(BOOKS.map((b) => [b.id, b]))
export const THE_BOOK = BOOKS.find((b) => b.call === BOOK.call)!
export const EARLIEST = Math.min(...BOOKS.map((b) => b.year))

export const names = (resp: string) => resp.replace(/(等)?(选注|选编|编译|译校|译注|校注|注释|注译|校理|校释|笺疏|整理|总主编|主译|主编|编著|修订|撰注|著|编|选|译|撰|注)$/, '').split('、').map((n) => n.replace(/(总主编|撰)$/, '')).filter(Boolean)
export const respText = (b: Book) => (b.translator ? `${b.author}；${b.translator}` : b.author)
export const fullTitle = (b: Book) => (b.edition ? `${b.title}　${b.edition}` : b.title)

// ————— 架位 —————
/** 每一类从第几架第几层开始排。四楼每架 A、B 两面，每面 6 层；末项是该楼最后一架 */
export const RACKS: [string, number][][] = [
  [['N', 1], ['O1', 2], ['O2', 11], ['O231', 13.25], ['O24', 14], ['O3', 15], ['O4', 16], ['O5', 19], ['O6', 20], ['P', 22], ['Q', 23], ['R', 25], ['T', 26], ['TP', 29], ['TP3', 30], ['TQ', 34], ['TS', 34.5], ['TU', 35], ['U', 36], ['V', 36.25], ['X', 36.75], ['', 37]],
  [['A', 1], ['B', 3], ['C', 9], ['D', 12], ['E', 16], ['F', 17], ['', 25]],
  [['G', 1], ['H', 4], ['I', 7], ['I3', 13], ['J', 18], ['K', 20], ['Z', 27], ['', 29]],
]
export const RACK_COUNT = { 4: 36, 3: 24, 2: 28 } as Record<number, number>
export interface Spot {
  floor: number
  rack: number
  side: 'A' | 'B'
  level: number
}
const LEVELS = 12
const letter = (call: string) => {
  const cut = call.split(' / ')[1]
  return (cut.charCodeAt(0) - 65 + Number(cut.slice(1)) / 100) / 26
}
export function spotOf(b: Book, c: Copy): Spot | null {
  const floor = floorOf(c.place)
  const at = RACKS[4 - floor]
  if (floor < 2 || !at) return null
  let i = 0
  while (i + 1 < at.length - 1 && b.call >= at[i + 1][0]) i++
  const [from, to] = [at[i][1] * LEVELS, at[i + 1][1] * LEVELS]
  const [lo, hi] = [at[i][0], at[i + 1][0] || '~']
  const codes = classCodes.filter((k) => k >= lo && k < hi)
  // O231 自己占一段，A–F 的书正好在同一层，和照片一致
  const pos = from + Math.floor(((codes.indexOf(b.clc) + letter(b.call)) / codes.length) * (to - from))
  return { floor, rack: Math.floor(pos / LEVELS), side: pos % LEVELS < 6 ? 'A' : 'B', level: (pos % 6) + 1 }
}
const classCodes = [...new Set(BOOKS.map((b) => b.clc))].sort()
export const spotText = (s: Spot) => `${s.rack} 架 ${s.side} 面 ${s.level} 层`

// ————— 检索 —————
export type Field = 'any' | 'title' | 'author' | 'call' | 'subject' | 'press'
export type Op = 'and' | 'or' | 'not'
export interface Term {
  op: Op
  field: Field
  text: string
}
export type Sort = 'rel' | 'new' | 'old' | 'call' | 'title' | 'hot'

const norm = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[\s·:：,，、.．\-—/()（）《》'’"“”]/g, '')
const callNorm = (s: string) => s.normalize('NFKC').toUpperCase().replace(/[\s/]/g, '').replace(/^0(?=\d)/, 'O')
const people = new Map(BOOKS.map((b) => [b, norm([...names(b.author), ...names(b.translator)].map((n) => n + (ORIGINAL[n] ?? '')).join('|') + b.author + b.translator)]))

/** 0 是不相关，越大越靠前 */
function score(b: Book, { field, text }: Term) {
  const k = norm(text)
  if (!k) return 0
  const c = callNorm(text)
  const t = norm(b.title)
  const has = (f: Field) => field === 'any' || field === f
  let s = 0
  if (has('title')) s = Math.max(s, t === k ? 9 : t.startsWith(k) ? 7 : t.includes(k) ? 5 : 0)
  if (has('call')) s = Math.max(s, /^[A-Z]/.test(c) && callNorm(b.call).startsWith(c) ? 6 : 0)
  if (has('author')) s = Math.max(s, people.get(b)!.includes(k) ? 4 : 0)
  if (has('subject')) s = Math.max(s, b.subjects.some((x) => norm(x) === k) ? 4 : b.subjects.some((x) => norm(x).includes(k)) ? 3 : 0)
  if (field === 'press') s = norm(b.publisher).includes(k) ? 4 : 0
  if (has('title') && !s) {
    const real = nickname(text)
    if (real?.some((x) => (b.title + b.author).startsWith(x))) s = real.includes(b.title) ? 9 : 8
  }
  const words = text.trim().split(/\s+/).map(norm).filter(Boolean)
  if (!s && field === 'any' && words.length > 1) {
    const all = t + people.get(b)! + norm(b.edition) + norm(b.publisher) + b.year + norm(b.subjects.join('')) + norm(b.call)
    if (words.every((w) => all.includes(w))) s = 2
  }
  return s
}

export function find(terms: Term[]): Book[] {
  const live = terms.filter((t) => t.text.trim())
  if (!live.length) return []
  const rank = (b: Book) => {
    let s = live[0].op === 'not' ? (score(b, live[0]) ? 0 : 1) : score(b, live[0])
    for (const t of live.slice(1)) {
      const x = score(b, t)
      s = t.op === 'and' ? (s && x ? s + x : 0) : t.op === 'or' ? s + x : x ? 0 : s
    }
    return s
  }
  return BOOKS.map((b) => [rank(b), b] as const).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, b]) => b)
}
export const search = (q: string, field: Field) => find([{ op: 'and', field, text: q }])

/** 用俗称检索时，告诉读者按哪几种书名找的 */
export function meant(text: string) {
  const real = nickname(text)
  if (!real) return []
  const hit = real.map((x) => (BOOKS.find((b) => b.title === x) ?? BOOKS.find((b) => (b.title + b.author).startsWith(x)))?.title).filter((x): x is string => !!x)
  return hit.some((t) => norm(t).includes(norm(text))) ? [] : [...new Set(hit)]
}

const core = (b: Book) => b.title.replace(/[（(：:].*$/, '').replace(/\s/g, '')
/** 同一种书的其他版本、其他分册 */
export const editions = (b: Book) => BOOKS.filter((x) => x !== b && core(x) === core(b) && names(x.author)[0] === names(b.author)[0])
export const sameAuthor = (b: Book) => {
  const mine = names(b.author)
  const ed = new Set(editions(b))
  return BOOKS.filter((x) => x !== b && !ed.has(x) && names(x.author).some((n) => mine.includes(n) || (ORIGINAL[n] && mine.some((m) => ORIGINAL[m] === ORIGINAL[n]))))
}
export function related(b: Book, n = 6) {
  const out = new Set([...neighbours(b), ...editions(b), ...sameAuthor(b)])
  return BOOKS.filter((x) => !out.has(x))
    .map((x) => [x.subjects.filter((s) => b.subjects.includes(s)).length * 3 + (x.clc === b.clc ? 1 : 0), x] as const)
    .filter(([s]) => s >= 3)
    .sort((a, c) => c[0] - a[0] || Math.abs(a[1].year - b.year) - Math.abs(c[1].year - b.year))
    .slice(0, n)
    .map(([, x]) => x)
}
/** 架上左右相邻的几种 */
export function neighbours(b: Book, n = 3) {
  const i = BOOKS.indexOf(b)
  return BOOKS.slice(Math.max(0, i - n), i + n + 1)
}
