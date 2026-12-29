import { rng } from '@/scenes/paint'
import { BOOK } from '@/kernel/facts'
import type { World } from '@/world/ledger'
import { clockOf, dateText } from '@/world/time'
import { floorOf, hash, THE_BOOK, type Book, type Copy } from './books'
import { RULE, borrowed, cleared, desk, dueDay, holds, loans } from './world'

// 别的读者的借阅。每一册按条码生成一条固定的时间线：借出、还回、在架，再借出。
// 什么时候来看都一样，时钟往前走，书就真的会还回来、又被借走。
interface Trip {
  from: number
  back: number
  due: number
}
const DAY = 1440
const FROM = -170 * DAY
const TO = 300 * DAY
const lines = new Map<string, Trip[]>()
function trips(c: Copy): Trip[] {
  let out = lines.get(c.barcode)
  if (out) return out
  lines.set(c.barcode, (out = []))
  if (!c.hot || c.use === 'read' || c.use === 'stack') return out
  const r = rng(hash(c.barcode))
  const short = c.use === 'short'
  const open = () => 480 + Math.floor(r() * 760)
  for (let t = c.since ? clockOf(c.since) + r() * 9 * DAY : FROM - r() * 60 * DAY; t < TO; ) {
    const len = short ? 5 + Math.floor(r() * 10) : 9 + Math.floor(r() * 62)
    // 抢着借的书，前脚还后脚就被借走
    const from = c.hot > 0.95 ? Math.floor(t) : Math.floor(t / DAY) * DAY + open()
    const back = (Math.floor(t / DAY) + len) * DAY + open()
    out.push({ from, back, due: dueDay(from, short ? RULE.short : RULE.days) })
    t = back + (0.4 + r() * 1.2) * len * DAY * ((1 - c.hot) / c.hot)
  }
  return out
}
const tripAt = (c: Copy, at: number) => trips(c).find((x) => at >= x.from && at < x.back)
/** 超过六十天还没还的，大多是续借过的 */
const dueNow = (c: Copy, x: Trip, at: number) => (c.use === 'lend' && at > x.due - 4 * DAY && hash(c.barcode) % 4 ? x.due + RULE.more * DAY : x.due)

/** 2026 年旧书普查，按楼层进行，正在清点的书架暂停取书 */
export const CENSUS: Record<number, [number, number]> = { 2: [0, 10], 3: [18, 26], 4: [28, 40] }
export const counting = (b: Book, c: Copy, at: number) => {
  const span = CENSUS[floorOf(c.place)]
  return b.year < 1980 && !!span && at >= span[0] * DAY && at < span[1] * DAY
}

export interface Status {
  text: string
  /** 此刻能让馆员去取 */
  free: boolean
}
export function statusOf(b: Book, c: Copy, w: World): Status {
  const at = w.clock
  const no = (text: string): Status => ({ text, free: false })
  if (c.use === 'stack') return no('不外借、不开架')
  if (c.use === 'read') return no('仅供阅览')
  const mine = borrowed(w, at).filter((l) => l.copy === c.barcode).at(-1)
  if (mine && mine.back === undefined) return no(`您已借出，应还 ${dateText(mine.due)}`)
  if (mine?.back && at < cleared(mine.back)) return no('已还，待清点')
  const held = holds(w).find((h) => h.live && h.a.copy === c.barcode)
  if (held?.state === '已到预约架') return no('在预约架，待您取书')
  if (held?.state === '馆员取书中') return no('馆员取书中')
  if (counting(b, c, at)) return { text: '清点中，请到总服务台登记', free: true }
  const x = tripAt(c, at)
  if (x) {
    const due = dueNow(c, x, at)
    return no(at >= due + DAY ? '借出，已逾期' : `借出，应还 ${dateText(due)}`)
  }
  if (trips(c).some((x) => at >= x.back && at < x.back + 90)) return no('已还，待上架')
  return { text: '在架', free: true }
}

/** 检索结果里那一格 */
export function holding(b: Book, w: World) {
  if (b.stack) return '密集书库，不外借'
  const all = b.copies.map((c) => statusOf(b, c, w))
  const n = all.filter((s) => s.text === '在架').length
  if (n) return `在架 ${n}`
  if (all.some((s) => s.text.startsWith('清点中'))) return '清点中'
  if (b.copies.every((c) => c.use === 'read')) return '仅供阅览'
  return '全部借出'
}
export const canGet = (b: Book, w: World) => b.copies.some((c) => statusOf(b, c, w).free)

/** 委托取书：挑一册在架的，算出什么时候能放上预约架 */
export function fetchPlan(b: Book, w: World) {
  const c = b.copies.find((x) => x.use === 'lend' && statusOf(b, x, w).free) ?? b.copies.find((x) => statusOf(b, x, w).free)
  if (!c) return
  const base = 35 + (hash(c.barcode + w.acts.length) % 40)
  // 清点中的书要到架上现翻，学院资料室的第二天随校内班车送来
  const ready = floorOf(c.place) === 0 ? desk((Math.floor(w.clock / DAY) + 1) * DAY + 600, 45) : desk(w.clock, counting(b, c, w.clock) ? base + 170 : base)
  return { copy: c, ready }
}
/** 前面已经有几个人在等 */
export const ahead = (b: Book) => (b.copies.some((c) => c.hot > 0.6) ? hash(b.id) % 3 : 0)
/** 预约已借出的书：第几个还回来的归我 */
export function queuePlan(b: Book, w: World) {
  const back = b.copies
    .filter((c) => c.use !== 'read' && c.use !== 'stack' && !loans(w).some((l) => l.copy === c.barcode))
    .flatMap((c) => {
      const x = tripAt(c, w.clock)
      return x ? [{ c, back: x.back, due: dueNow(c, x, w.clock) }] : []
    })
    .sort((a, z) => a.back - z.back)
  const x = back[Math.min(ahead(b), back.length - 1)]
  if (!x) return
  return { copy: x.c, ready: desk(x.back, 30), due: back[0].due }
}

// ————— 借阅次数。电子记录从 2003 年开始 —————
const lent = new Map<string, number>()
export function timesOf(b: Book, c: Copy) {
  if (b === THE_BOOK) return 4
  let n = lent.get(c.barcode)
  if (n === undefined) {
    const years = Math.max(0, (b.added ? 2026 : 2026 - Math.max(2003, b.year + 1)) - (b.stack ? 5 : 0))
    const rate = c.use === 'read' ? 0 : b.title === '植物分类学' ? 1.1 : b.stack ? 0.1 + (hash(c.barcode) % 30) / 100 : c.hot * 2.6 || 0.2 + (hash(c.barcode) % 40) / 100
    n = Math.round(years * rate * (0.75 + (hash(b.id + c.barcode) % 50) / 100)) + (c.use === 'read' || b.stack ? 0 : trips(c).filter((x) => x.from < 0 && x.from > FROM).length)
    lent.set(c.barcode, n)
  }
  return n
}
export const timesAll = (b: Book) => b.copies.reduce((s, c) => s + timesOf(b, c), 0)
/** 最近一次借出的年月 */
export function lastOut(b: Book, c: Copy, w: World) {
  // 和封底借书期限卡上最后一枚戳对得上
  if (b.call === BOOK.call) return '2014-11'
  if (!timesOf(b, c)) return ''
  const mine = borrowed(w, w.clock).filter((l) => l.copy === c.barcode).at(-1)
  const x = trips(c).filter((t) => t.from <= w.clock).at(-1)
  const at = Math.max(mine?.from ?? -Infinity, x?.from ?? -Infinity)
  if (at > -Infinity) return dateText(at).slice(0, 7)
  const h = hash(c.barcode)
  return b.stack || !c.hot ? `${2005 + (h % 15)}-${String(3 + (h % 4) * 3).padStart(2, '0')}` : `2026-0${3 + (h % 4)}`
}

/** 热门借阅：开学以来借出多少次 */
export function hotList(w: World, letter: string, books: Book[]) {
  const since = -14 * DAY
  return books
    .filter((b) => b.call.startsWith(letter))
    .map((b) => [b, b.copies.reduce((s, c) => s + trips(c).filter((x) => x.from >= since && x.from <= w.clock).length, 0) + borrowed(w, w.clock).filter((l) => l.book === b.id && l.from >= since).length] as const)
    .filter(([, n]) => n > 0)
    .sort((a, z) => z[1] - a[1] || timesAll(z[0]) - timesAll(a[0]))
    .slice(0, 20)
}
