import { CHENYU, MINGCHE, QINGHE, SHENNIAN } from '@/kernel/facts'
import { of, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { clockOf } from '@/world/time'
import { noOf, PRIME, serialAt, THREADS, USERS, type Board } from './data'
import { LATE } from './data/ending'
import { GOODS } from './data/goods'
import { dice } from './engine/dice'
import { MEAN } from './engine/judge'
import type { Good } from './engine/trade'
import { blocked, deals, type Deal, type Letter, type Offer, type Plan, type Said } from './world'

/** 页面上的一楼。key 不变，楼层号按时间现排 */
export interface Row {
  key: string
  by: string
  at: number
  text: string
  to?: string
  ask?: string
  edited?: number
  /** 被版主删掉了 */
  axed?: string
}
export interface Live {
  /** 自带的帖子才有的内部代号 */
  id?: string
  no: string
  board: Board
  title: string
  rows: Row[]
  prime: boolean
  sold: boolean
}
export const ROOT = '0'
const MINE = ME.user

/** 存档里旧版本留下的回帖 */
interface Old {
  thread: string
  at: string
  text: string
  to?: string
}

/** 自带的帖子换算好时间，只做一次 */
const BASE = THREADS.map((t) => ({ t, no: noOf(t), rows: t.posts.map((p): Row => ({ key: String(p.floor), by: p.by, at: clockOf(p.at), text: p.text, to: p.to ? String(p.to) : undefined })) }))
export const TAKEN = new Set(BASE.map((b) => b.no))
/** 玩家的新帖用什么编号：和别人的接着排，撞上了往后挪 */
export function nextNo(w: World): string {
  const used = new Set([...TAKEN, ...of(w, 'tea.thread').map((a) => a.no)])
  let n = serialAt(w.clock)
  while (used.has(String(n))) n++
  return String(n)
}

function expand(rows: Row[], id: string, plan: Plan | undefined, until: number) {
  plan?.rows?.forEach((r: Said, i) => {
    if (r.at >= until) return
    rows.push({ key: `${id}.${i}`, by: r.by, at: r.at, text: r.text, to: r.to === '.' ? id : typeof r.to === 'number' ? `${id}.${r.to}` : r.to, ask: r.ask })
  })
}

/** 此刻能看到的全部帖子 */
export function forum(w: World): Live[] {
  const now = w.clock
  const edits = of(w, 'tea.edit')
  const gone = new Map(of(w, 'tea.delete').map((a) => [a.post, a.at]))
  const axed = new Map<string, string>()
  for (const r of of(w, 'tea.report')) if (r.ok && r.at2 <= now) axed.set(`${r.no}/${r.post}`, r.mod)
  const shut = blocked(w)
  const done = deals(w)
  const out = new Map<string, Live>()

  for (const { t, no, rows } of BASE) {
    if (rows[0].at > now) continue
    const good = GOODS.find((g) => g.slug === t.id)
    const deal = done.find((d) => d.no === no && (d.state === 'set' || d.state === 'done'))
    const soldAway = good?.gone !== undefined && !deal && clockOf(good.gone) <= now
    out.set(no, {
      id: t.id, no, board: t.board, title: t.title, prime: PRIME.has(t.id), sold: soldAway || deal?.state === 'done',
      // 已经约给玩家的东西，卖家不会再说“出掉了”
      rows: rows.filter((r) => !(good && deal && r.at >= deal.act.at && r.by === good.by && /^(已出|出掉了|没了)/.test(r.text))).map((r) => ({ ...r })),
    })
    if (deal?.state === 'done') out.get(no)!.rows.push({ key: 'sold', by: deal.with, at: deal.when + 25, text: '已出' })
    if (w.flags.ending) LATE[t.id]?.[w.flags.ending as 'HALT' | 'PASS']?.forEach(([by, at, text, to], i) => out.get(no)!.rows.push({ key: 'z' + i, by, at: clockOf(at), text, to }))
  }

  ;((w.flags['tea.posts'] as Old[] | undefined) ?? []).forEach((m, i) => {
    const l = BASE.find((b) => b.t.id === m.thread)
    if (l) out.get(l.no)?.rows.push({ key: 'm' + i, by: MINE, at: clockOf(m.at), text: m.text, to: m.to })
  })

  for (const a of of(w, 'tea.thread', 'tea.reply')) {
    const mine = edits.filter((e) => e.post === a.id)
    const rulings = [a, ...mine].flatMap((x) => x.plan?.ruling ?? [])
    const kill = rulings.find((r) => r.kind === 'remove')
    const move = rulings.findLast((r) => r.kind === 'move' && r.at <= now)
    const cut = Math.min(gone.get(a.id) ?? Infinity, kill?.at ?? Infinity)
    const last = mine.at(-1)
    const row: Row = { key: a.id, by: MINE, at: a.at, text: last?.text ?? a.text, to: a.k === 'tea.reply' ? a.to : undefined, edited: last?.at, axed: kill && kill.at <= now ? kill.by : undefined }
    if (a.k === 'tea.thread') {
      if ((gone.get(a.id) ?? Infinity) <= now) continue
      const deal = done.find((d) => d.no === a.no && d.state === 'done')
      const flag = of(w, 'tea.sold').findLast((s) => s.no === a.no)
      const live: Live = { no: a.no, board: move?.board ?? a.board, title: mine.findLast((e) => e.title)?.title ?? a.title, prime: false, sold: flag ? flag.on : !!deal, rows: [row] }
      expand(live.rows, a.id, a.plan, cut)
      if (deal?.act.answer.after) live.rows.push({ key: 'after', by: deal.with, at: deal.when + 50, text: deal.act.answer.after })
      out.set(a.no, live)
    } else {
      const live = out.get(a.no)
      if (!live) continue
      if ((gone.get(a.id) ?? Infinity) > now) live.rows.push(row)
      expand(live.rows, a.id, a.plan, cut)
    }
    for (const e of mine) expand(out.get(a.no)?.rows ?? [], e.id, e.plan, cut)
  }

  const list: Live[] = []
  for (const l of out.values()) {
    l.rows = l.rows.filter((r) => r.at <= now && !shut.has(r.by))
    // 主楼被屏蔽或删掉，整帖都不显示
    const root = l.rows[0]
    if (!root || (l.id && root.key !== '1')) continue
    for (const r of l.rows) r.axed ??= axed.get(`${l.no}/${r.key}`)
    if (l.rows[0].axed) continue
    l.rows = [root, ...l.rows.slice(1).sort((a, b) => a.at - b.at)]
    list.push(l)
  }
  return list.sort((a, b) => b.rows.at(-1)!.at - a.rows.at(-1)!.at)
}

/** 有多少人点了赞。旧帖子的按楼层内容定，新帖随时间涨；自己点的加一 */
export function likes(w: World, l: Pick<Live, 'no' | 'prime'>, r: Row): { n: number; mine: boolean } {
  const id = `${l.no}/${r.key}`
  const mine = !!of(w, 'tea.like').findLast((a) => a.post === id)?.on
  let n = 0
  if (r.by === MINE) n = planOf(w, r.key)?.likes?.filter((x) => x.at <= w.clock).length ?? 0
  else {
    const d = dice(id)
    const top = r.key === '1' ? (l.prime ? 46 : 9) : l.prime ? 14 : 5
    // 多数楼没人点，少数几楼很多
    n = Math.floor(Math.max(0, d() ** 3 * top * 1.4 - 0.35))
    n = Math.floor(n * Math.min(1, (w.clock - r.at) / 900))
  }
  return { n: n + (mine ? 1 : 0), mine }
}
export const planOf = (w: World, key: string) => of(w, 'tea.thread', 'tea.reply').find((a) => a.id === key)?.plan

/** 热门：看回复多不多、新不新 */
export const hot = (l: Live, now: number) => {
  const recent = l.rows.filter((r) => now - r.at < 2880).length
  return (recent * 3 + Math.min(l.rows.length, 30)) / ((now - l.rows.at(-1)!.at) / 1440 + 1.5) ** 1.2
}

// ————— 禁言

/** 现在是不是在禁言，到什么时候 */
export function muted(w: World): { until: number; by: string } | undefined {
  let out: { until: number; by: string } | undefined
  for (const a of w.acts as { k: string; plan?: Plan }[]) {
    const r = a.plan?.ruling
    if (!r || r.at > w.clock) continue
    if (r.kind === 'free') out = undefined
    else if (r.until) out = { until: r.until, by: r.by }
  }
  return out && out.until > w.clock ? out : undefined
}

// ————— 通知

export interface Notice {
  id: string
  at: number
  kind: 'reply' | 'at' | 'like' | 'remove' | 'move' | 'report'
  by: string[]
  no?: string
  key?: string
  title: string
  text: string
}
export function notices(w: World): Notice[] {
  const now = w.clock
  const shut = blocked(w)
  const out: Notice[] = []
  const live = forum(w)
  const mine = new Set(of(w, 'tea.thread', 'tea.reply').map((a) => a.id))
  for (const l of live) {
    const own = l.rows[0].by === MINE
    for (const r of l.rows.slice(1)) {
      if (r.by === MINE || r.axed) continue
      const hits = r.to ? mine.has(r.to) || /^m\d+$/.test(r.to) : own
      const called = r.text.includes('@' + MINE)
      if (hits || called) out.push({ id: `${l.no}/${r.key}`, at: r.at, kind: called && !hits ? 'at' : 'reply', by: [r.by], no: l.no, key: r.key, title: l.title, text: r.text })
    }
    for (const r of l.rows) {
      if (r.by !== MINE) continue
      const got = planOf(w, r.key)?.likes?.filter((x) => x.at <= now && !shut.has(x.by)) ?? []
      if (got.length) out.push({ id: `like/${l.no}/${r.key}`, at: Math.max(...got.map((x) => x.at)), kind: 'like', by: [...got].sort((a, b) => b.at - a.at).map((x) => x.by), no: l.no, key: r.key, title: l.title, text: r.text })
    }
  }
  for (const a of of(w, 'tea.thread', 'tea.reply')) {
    const r = a.plan.ruling
    if (!r || r.at > now) continue
    out.push({ id: 'mod/' + a.id, at: r.at, kind: r.kind === 'move' ? 'move' : 'remove', by: [r.by], no: r.kind === 'move' ? a.no : undefined, title: a.title, text: r.why })
  }
  for (const a of of(w, 'tea.report')) if (a.at2 <= now) out.push({ id: 'rep/' + a.id, at: a.at2, kind: 'report', by: [a.mod], no: a.no, title: a.title, text: a.text })
  return out.sort((a, b) => b.at - a.at)
}
export const seenAt = (w: World, what: string) => of(w, 'tea.seen').findLast((a) => a.what === what)?.at ?? -Infinity
export const fresh = (w: World) => notices(w).filter((n) => n.at > seenAt(w, 'notice')).length

// ————— 私信

export interface Note {
  id: string
  at: number
  mine: boolean
  text: string
  offer?: Offer
}
export interface Talk {
  who: string
  notes: Note[]
  unread: number
}
export function talks(w: World): Talk[] {
  const out = new Map<string, Note[]>()
  const put = (who: string, n: Note) => void (n.at <= w.clock && (out.get(who) ?? out.set(who, []).get(who)!).push(n))
  const letters = (id: string, xs: Letter[] | undefined) => xs?.forEach((l, i) => put(l.by, { id: `${id}.${i}`, at: l.at, mine: false, text: l.text, offer: l.offer }))
  const gone = new Map(of(w, 'tea.delete').map((a) => [a.post, a.at]))
  for (const a of of(w, 'tea.thread', 'tea.reply', 'tea.edit', 'tea.pm', 'tea.deal', 'tea.dealoff')) {
    if (a.k === 'tea.pm') put(a.with, { id: a.id, at: a.at, mine: true, text: a.text })
    if (a.k === 'tea.deal') {
      put(a.with, { id: a.id, at: a.at, mine: true, text: '', offer: a })
      put(a.with, { id: a.id + '.a', at: a.answer.at, mine: false, text: a.answer.text, offer: a.answer.alt })
    } else if (a.k === 'tea.dealoff') {
      put(a.with, { id: a.id, at: a.at, mine: true, text: '不好意思，这次先算了。' })
      letters(a.id, a.plan.letters)
    } else {
      const cut = a.k === 'tea.thread' ? gone.get(a.id) ?? Infinity : Infinity
      letters(a.id, a.plan?.letters?.filter((l) => l.at < cut))
    }
  }
  const all = deals(w)
  for (const d of all) if (d.state === 'done') put(d.with, { id: d.act.id + '.b', at: d.when + 6, mine: false, text: d.side === 'buy' ? (goodOf(d.no)?.facts.find(([re]) => re.test('拿到'))?.[1] ?? '东西拿好，有问题再找我') : d.pay === 'card' ? '拿到了，钱转过去了，你看一下' : '拿到了，谢谢' })
  const shut = blocked(w)
  return [...out]
    .filter(([who]) => !shut.has(who))
    .map(([who, notes]) => {
      const seen = seenAt(w, 'pm:' + who)
      notes.sort((a, b) => a.at - b.at)
      return { who, notes, unread: notes.filter((n) => !n.mine && n.at > seen).length }
    })
    .sort((a, b) => b.notes.at(-1)!.at - a.notes.at(-1)!.at)
}
export const goodOf = (no: string): Good | undefined => {
  const b = BASE.find((x) => x.no === no)
  return b && GOODS.find((g) => g.slug === b.t.id)
}
export const dealWith = (w: World, no: string, who: string): Deal | undefined => deals(w).find((d) => d.no === no && d.with === who)

/** 骂过两次的人会把你拉黑 */
export const shunned = (w: World, who: string) => of(w, 'tea.pm').filter((a) => a.with === who && MEAN.test(a.text)).length >= 2

// ————— 人

export interface Profile {
  since: string
  sign: string
  /** 账号没了 */
  closed: boolean
}
export function profile(w: World, id: string): Profile | undefined {
  if (id === MINE) return { since: '2026-08-30', sign: signOf(w), closed: false }
  const u = Object.hasOwn(USERS, id) ? USERS[id] : undefined
  if (!u || clockOf(u.since) > w.clock) return
  return { ...u, closed: id === QINGHE.bbs && w.flags.ending === 'HALT' }
}
const signOf = (w: World) => of(w, 'tea.set').findLast((a) => a.sign !== undefined)?.sign ?? ''
/** 这些人现在不会回话：走了的、不在线的 */
export function silent(w: World, id: string): boolean {
  if (id === CHENYU.bbs) return true
  if (id === QINGHE.bbs) return !!w.flags.ending || w.clock >= 3 * 1440 + 17 * 60 + 40
  if (id === MINGCHE.bbs || id === SHENNIAN.bbs) return !w.flags.ending && w.clock >= 3 * 1440 + 17 * 60 + 40
  return false
}
