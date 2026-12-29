import { MINGCHE, QINGHE, SHENNIAN } from '@/kernel/facts'
import { of, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { clockOf, office } from '@/world/time'
import { findThread, noOf } from '../data'
import { GOODS } from '../data/goods'
import { HOOKS } from '../data/hooks'
import { USERS } from '../data/users'
import type { Board } from '../data/parse'
import { dealWith, goodOf, muted, silent, type Live, type Note, type Row } from '../state'
import { blocked, deals, type Letter, type Offer, type Pay, type Plan, type Ruling, type Said } from '../world'
import { dice, type Dice } from './dice'
import { CRISIS, judge, MEAN, RULES, type Finding } from './judge'
import { LINE, TOPICS, type Line, type Topic } from './lines'
import { MODS, persona, PERSONAS, RESERVED, wakes, type Persona } from './people'
import { aboutStory, inCsThread } from './special'
import { near, placeIn, priceIn, settle, slots, timeIn, ware, whenText, type Good } from './trade'

const Q = QINGHE.bbs
/** 台词里有、但平时不常来的老用户 */
const guest = (id: string): Persona => ({ ...persona('老梧桐')!, id, awake: [9, 24], pace: 2.4, one: ['看见了'], chat: ['现在的情况我不清楚了，祝顺利'], pm: ['好久没上来了，才看见'] })
export const who = (id: string) => persona(id) ?? guest(id)

const mineOf = (w: World) => of(w, 'tea.thread', 'tea.reply')
/** 已经对玩家说过的话，不说第二遍 */
export const spoken = (w: World) => new Set(w.acts.flatMap((a) => { const p = (a as { plan?: Plan }).plan; return [...(p?.rows ?? []), ...(p?.letters ?? [])].map((r) => r.text) }))

const count = (re: RegExp, s: string) => new Set(s.match(re)?.map((x) => x.toLowerCase())).size
/** 在说什么。标题里的词算双份，按像的程度排 */
export function topicsOf(title: string, text: string): { t: Topic; n: number }[] {
  return TOPICS.map((t) => ({ t, n: count(t.re, title) * 2 + count(t.re, text) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)
}
/** 一天里什么时候人多 */
const crowd = (at: number) => {
  const h = (((at / 60) % 24) + 24) % 24
  return h < 2 ? 0.6 : h < 7 ? 0.3 : h < 11 ? 0.85 : h < 14 ? 1.2 : h < 17 ? 0.9 : 1.2
}

/** 排时间：头几个快，后面越来越慢；睡着的人醒了再说 */
class Queue {
  private t: number
  rows: Said[] = []
  constructor(private at: number, private d: Dice, private speed: number) {
    this.t = at
  }
  add(by: string, text: string, to: Said['to'] = '.', extra: { after?: number; ask?: string } = {}) {
    const p = who(by)
    const step = (2 + this.d() * 5 + this.rows.length ** 1.7 * (1 + this.d() * 3)) * p.pace * this.speed
    if (extra.after === undefined) this.t = Math.max(this.t, this.at) + step
    const base = extra.after ?? this.t
    let when = Math.ceil(wakes(p, base))
    // 睡醒以后也不是第一件事就回帖
    if (when > base + 60) when += this.d.int(4, 70)
    this.rows.push({ by, at: Math.max(when, this.at + 1), text, to, ...(extra.ask ? { ask: extra.ask } : {}) })
    return this.rows.length - 1
  }
}

const canSpeak = (w: World, id: string, shut: Set<string>) => id !== ME.user && !shut.has(id) && !silent(w, id)
function choose(d: Dice, xs: { line: Line; weight: number }[]): { line: Line; weight: number } | undefined {
  const sum = xs.reduce((s, x) => s + x.weight, 0)
  let r = d() * sum
  return xs.find((x) => (r -= x.weight) <= 0) ?? xs.at(-1)
}
/** 从话题里挑几句，一个人只说一句 */
function gather(w: World, d: Dice, topics: { t: Topic; n: number }[], full: string, n: number, used: Set<string>, shut: Set<string>, skip: Set<string>): Line[] {
  const pool = topics.slice(0, 3).flatMap(({ t, n: like }, i) =>
    t.lines
      // 顺带提到的话题，只有正好说到点上的那几句才算数
      .filter((l) => i === 0 || !!l.need || like >= topics[0].n)
      .filter((l) => (!l.need || l.need.test(full)) && !used.has(l.text) && canSpeak(w, l.by, shut) && !skip.has(l.by))
      .map((line) => ({ line, weight: (l0(line) ? 1 : 0.35) * (line.need ? 6 : 1.2) * (line.ask ? 1.6 : 1) * (i === 0 ? 1 : 0.5) })),
  )
  const out: Line[] = []
  let asks = 0
  while (out.length < n && pool.length) {
    const hit = choose(d, pool)!
    out.push(hit.line)
    if (hit.line.ask) asks++
    for (let i = pool.length - 1; i >= 0; i--) if (pool[i].line.by === hit.line.by || (asks > 1 && pool[i].line.ask)) pool.splice(i, 1)
  }
  return out
}
const l0 = (l: Line) => !!persona(l.by)

const TALK: Record<string, [string, string]> = {
  版聊终结者: ['删了', '下次就要停你一天'],
  高数第三任: ['删了，理由充分', '再有一次就停一天，这个结论不需要证明'],
  桌子不够长: ['删了', '再来一次停一天，系统自动的，跟我求情没用'],
  图书馆勤工俭学: ['已经删除，不好意思', '再次出现会停用发言一天，请理解'],
  微尘校史社: ['已删除', '再次出现将停止发言一天，请谅解'],
}
/** 版主怎么处理：第一次删帖提醒，第二次停一天，再有停三天 */
function rule(w: World, d: Dice, f: Finding, board: string, title: string, at: number): { ruling: Ruling; letter?: Letter } {
  const by = MODS[board] ?? MODS.new
  const when = Math.ceil(wakes(who(by), at + d.int(9, 38)))
  const [head, text] = RULES[f.rule - 1]
  if (f.kind === 'move') return { ruling: { at: when, by, kind: 'move', board: f.board, why: `帖子挪到${f.board === 'flea' ? '二手跳蚤' : '失物招领'}版了，买卖都在那边发。` } }
  const before = w.acts.filter((a) => (a as { plan?: Plan }).plan?.ruling?.kind === 'remove').length
  const days = f.heavy || before >= 2 ? 3 : before === 1 ? 1 : 0
  const until = days ? when + days * 1440 : undefined
  const why = `版规第 ${f.rule} 条，${head}。${text}`
  return {
    ruling: { at: when, by, kind: 'remove', why, until },
    letter: { by, at: when + 1, text: `《${title}》${board === 'reply' ? '里你那一楼' : ''}${TALK[by][0]}。${why}\n\n${days ? `停 ${days} 天，到时候自动放开。有话想说就在这儿说。` : TALK[by][1] + '。'}` },
  }
}

function care(w: World, q: Queue, shut: Set<string>, at: number): Letter[] {
  const say: [string, string][] = [
    ['小满不满', '我在 你现在在哪 旁边有没有人'],
    ['阿橙_2026', '先别一个人待着。去走廊、去楼下，有人的地方都行，边走边跟我们说'],
    ['四又四分之三', '你能写出来就已经很不容易了。给室友或者辅导员打一个电话，不用想好怎么说，就说“我现在不太好”'],
    ['糖醋小狗', '回我们一个字也行，我一直刷着'],
  ]
  say.filter(([by]) => canSpeak(w, by, shut)).forEach(([by, text], i) => q.rows.push({ by, at: at + 1 + i * 2, text, to: '.' }))
  return [{ by: '版聊终结者', at: at + 2, text: '看到你的帖子了，这条不是走流程。\n\n现在就可以打的电话：全国心理援助热线 12356，24 小时有人；校园卡背面的保卫处电话，也是 24 小时，他们会直接过去找你，不会问你学分。\n\n白天可以去学校的心理健康中心，免费，不告诉别人。\n\n如果你只是写了句气话，也回我一声，让我放心。' }]
}

/** 发了一个新主题 */
export function planThread(w: World, t: { no: string; board: Board; title: string; text: string }): Plan {
  const at = w.clock
  const full = `${t.title}\n${t.text}`
  const d = dice(`${full}|${at}`)
  const shut = blocked(w)
  const used = spoken(w)
  const mine = mineOf(w)
  const recent = mine.filter((a) => at - a.at < 1440)
  const threads = of(w, 'tea.thread').filter((a) => at - a.at < 60).length
  const q = new Queue(at, d, 1)
  if (CRISIS.test(full)) return { letters: care(w, q, shut, at), rows: q.rows }

  const f = judge(full, t.board, recent.map((a) => (a.k === 'tea.thread' ? `${a.title}\n${a.text}` : a.text)), threads)
  const letters: Letter[] = []
  let ruling: Ruling | undefined
  if (f) {
    const r = rule(w, d, f, t.board, t.title, at)
    ruling = r.ruling
    if (r.letter) letters.push(r.letter)
    if (f.kind === 'remove') {
      const by = d.pick(['寒江雪', '干饭不积极', '糖醋小狗'].filter((x) => canSpeak(w, x, shut)))
      if (by && ruling.at > at + 6) q.add(by, { 寒江雪: '看一眼版规再发。', 干饭不积极: '这个帖活不过半小时，我先截个图', 糖醋小狗: '……这样不好吧' }[by]!)
      return { rows: q.rows, letters, ruling }
    }
  }

  const story = aboutStory(w, full)
  if (story) {
    for (const [by, text] of story) if (canSpeak(w, by, shut) && !used.has(text)) q.add(by, text)
    return { rows: q.rows, likes: thumbs(w, d, at, q.rows.length, shut) }
  }
  // “@某某”会把人叫来
  const called = calls(w, full, shut)
  for (const id of called) if (d.hit(0.9)) q.add(id, voice(d, who(id), full, used).text)

  if (ruling?.board === 'flea' || t.board === 'flea') {
    const deal = trade(w, d, t, full, at, shut)
    deal.rows.forEach(([by, text, ask]) => q.add(by, text, '.', { ask }))
    return { rows: q.rows, letters: [...letters, ...deal.letters], ruling, likes: thumbs(w, d, at, 1, shut) }
  }

  const topics = topicsOf(t.title, t.text)
  const sad = topics.some((x) => x.t.key === '想家')
  let heat = topics.length ? Math.max(topics[0].t.heat, sad ? 5 : 0) : 1
  heat *= crowd(at)
  if (/[?？]|吗|怎么|求/.test(full)) heat *= 1.15
  if ([...full].length < 6) heat *= 0.6
  if ([...full].length > 500) heat *= 0.65
  // 一直开帖，看的人就少了
  heat *= 0.72 ** of(w, 'tea.thread').filter((a) => at - a.at < 360).length
  // 看不出在说什么的，三次里有一次没人理
  const n = !topics.length && !called.length ? (d.hit(0.35 / crowd(at)) ? 0 : d.int(1, 2)) : Math.min(12, Math.round(heat * (0.55 + d() * 0.95)))
  const picked = gather(w, d, topics, full, n, used, shut, new Set(called))
  let extra = n - picked.length
  for (const l of picked) {
    // 要问的事楼主已经写了，就直接答
    const known = l.ask ? l.follow.find((x) => x.re?.test(full)) : undefined
    const i = q.add(l.by, known?.text ?? l.text, '.', { ask: l.ask && !known ? l.id : undefined })
    let last = i
    for (const c of l.chain) {
      if (!canSpeak(w, c.by, shut) || q.rows.some((r) => r.by === c.by) && !l.chain.some((x) => x.by === c.by) || !d.hit(0.75)) break
      last = q.add(c.by, c.text, last, { after: q.rows[last].at + d.int(1, 9) })
    }
  }
  // 剩下的名额是随手回一两个字的人
  const idle = PERSONAS.filter((p) => !RESERVED.has(p.id) && canSpeak(w, p.id, shut) && !q.rows.some((r) => r.by === p.id))
  extra = Math.min(extra, sad ? 1 : topics.length ? 3 : 2)
  while (extra-- > 0 && idle.length) {
    const p = idle.splice(d.int(0, idle.length - 1), 1)[0]
    const text = d.pick(sad ? ['抱抱', '看到了，我在', '会好的'] : p.one)
    if (!q.rows.some((r) => r.text === text)) q.add(p.id, text)
  }
  // 楼里聊起来了，会有人回头叫楼主
  const talk = q.rows.findIndex((r) => r.to === '.' && [...r.text].length > 12 && !r.ask)
  if (q.rows.length >= 4 && talk >= 0 && d.hit(0.4)) {
    const p = PERSONAS.find((x) => !RESERVED.has(x.id) && canSpeak(w, x.id, shut) && !q.rows.some((r) => r.by === x.id) && d.hit(0.2))
    const text = d.pick([`@${ME.user} 听这位的，他说得对`, `@${ME.user} 别听他的`, `@${ME.user} 楼主收藏一下，下学期还用得上`, `@${ME.user} 我作证，是真的`, `@${ME.user} 看见没，标准答案`])
    if (p && !used.has(text)) q.add(p.id, text, talk, { after: q.rows[talk].at + d.int(3, 40) })
  }
  // 新人的求助她总会看见，过一阵还会回来问一句
  const hers = q.rows.findIndex((r) => r.by === Q)
  if (hers >= 0 && /求助|迷路|宿舍|想家/.test(topics.slice(0, 2).map((x) => x.t.key).join()) && d.hit(0.7)) q.add(Q, d.pick(['现在怎么样了？出来了吗？', '好点了吗？到宿舍了说一声。', '出来了吗？']), '.', { after: q.rows[hers].at + d.int(35, 95) })
  if (t.board === 'lost') found(w, d, full, at, q, shut, letters)
  return { rows: sortRows(q.rows), letters, ruling, likes: thumbs(w, d, at, q.rows.length, shut) }
}

/** 排好先后，引用的序号跟着改 */
function sortRows(rows: Said[]): Said[] {
  const order = rows.map((r, i) => [r, i] as const).sort((a, b) => a[0].at - b[0].at || a[1] - b[1])
  const at = new Map(order.map(([, i], n) => [i, n]))
  return order.map(([r]) => (typeof r.to === 'number' ? { ...r, to: at.get(r.to)! } : r))
}

function thumbs(w: World, d: Dice, at: number, replies: number, shut: Set<string>) {
  const n = Math.floor(d() ** 2 * (2 + replies * 1.3))
  const pool = PERSONAS.filter((p) => !RESERVED.has(p.id) && canSpeak(w, p.id, shut))
  return Array.from({ length: Math.min(n, pool.length) }, () => {
    const p = pool.splice(d.int(0, pool.length - 1), 1)[0]
    return { by: p.id, at: Math.ceil(wakes(p, at + 2 + d() ** 2 * 700)) }
  })
}

export const calls = (w: World, text: string, shut: Set<string>) => [...new Set([...text.matchAll(/@([\w\-\u4e00-\u9fff]+)/g)].map((m) => m[1]))].map((x) => Object.keys(USERS).filter((id) => x.startsWith(id)).sort((a, b) => b.length - a.length)[0]).filter((id): id is string => !!id && !!persona(id) && canSpeak(w, id, shut))

/** 某个人听见一句话会怎么接 */
function voice(d: Dice, p: Persona, text: string, used: Set<string>): { text: string; ask?: string } {
  const fresh = (xs: string[]) => { const y = xs.filter((x) => !used.has(x)); return y.length ? d.pick(y) : undefined }
  if (MEAN.test(text)) return { text: fresh(p.rude) ?? '……' }
  if (/谢|多谢|thx|3q|感恩/i.test(text)) return { text: fresh(p.thanks) ?? '嗯' }
  if (/是不是(个)?(ai|机器人|真人)|你是(ai|机器人|人吗)/i.test(text)) return { text: d.pick(p.id === Q ? ['怎么突然问这个呀。你先说，你今天按时吃饭了吗？', '哪有机器人半夜还在回帖的。早点休息，出来了吗？'] : ['我要是机器人，早八就让它替我去了', '你才是', '真人，刚被作业证明过', '是的，我每天充电八小时']) }
  const own = topicsOf('', text).flatMap(({ t }) => t.lines.filter((l) => l.by === p.id && !used.has(l.text) && (!l.need || l.need.test(text)))).sort((a, b) => Number(!!b.need) - Number(!!a.need))[0]
  if (own) return { text: own.text, ask: own.ask ? own.id : undefined }
  if (/^(对|是的|确实|同意|\+1|我也|有道理|嗯|没错|哈)/.test(text.trim())) return { text: fresh(p.yes) ?? d.pick(p.one) }
  if (/[?？]|吗|怎么|为什么|多少|哪|谁/.test(text)) return { text: fresh(p.dunno) ?? '不知道' }
  return { text: fresh(p.chat) ?? d.pick(p.one) }
}

/** 在一个帖子里回了话。to 是回给哪一楼 */
export function planReply(w: World, live: Live, text: string, to?: Row): Plan {
  const at = w.clock
  const d = dice(`${live.no}|${text}|${at}`)
  const shut = blocked(w)
  const used = spoken(w)
  const q = new Queue(at, d, 1)
  if (CRISIS.test(text)) return { letters: care(w, q, shut, at), rows: q.rows }
  const mine = mineOf(w).filter((a) => at - a.at < 1440)
  const f = judge(text, 'reply', mine.map((a) => a.text), mine.filter((a) => a.k === 'tea.reply' && at - a.at < 60).length >= 40 ? 9 : 0)
  if (f) {
    const r = rule(w, d, f, live.board, live.title, at)
    if (to && f.rule === 1 && to.by !== ME.user && canSpeak(w, to.by, shut)) q.add(to.by, voice(d, who(to.by), '有病', used).text)
    return { rows: q.rows.filter((x) => x.at < r.ruling.at), ruling: r.ruling, letters: r.letter ? [r.letter] : [] }
  }
  const root = live.rows[0]
  const own = root.by === ME.user
  if (live.id === 'cs1000a') {
    for (const [by, line, after] of inCsThread(w, text, to?.by, used)) if (canSpeak(w, by, shut)) q.add(by, line, '.', after ? { after: at + after } : {})
    return { rows: sortRows(q.rows) }
  }

  // 有人问过他一句，这算回答
  const asked = to?.ask ? to : own && !to ? live.rows.findLast((r) => r.ask && !live.rows.some((x) => x.by === ME.user && x.at >= r.at)) : undefined
  const line = asked && LINE.get(asked.ask!)
  if (line && !live.rows.some((r) => r.by === ME.user && r.to === asked!.key) && canSpeak(w, asked!.by, shut)) {
    const hit = line.follow.find((x) => !x.re || x.re.test(text))
    if (hit) q.add(asked!.by, hit.text)
  } else if (own && live.board === 'flea' && !live.sold) {
    const price = priceIn(text)
    const open = of(w, 'tea.thread').find((a) => a.no === live.no)!
    if (price !== undefined && priceIn(`${open.title} ${open.text}`) === undefined) {
      const deal = trade(w, d, { no: live.no, title: live.title, text: `${open.text} ${price} 元` }, `${live.title} ${open.text} ${price} 元`, at, shut)
      return { rows: q.rows, letters: deal.letters }
    }
  }

  // 说到这一帖自己的事，楼里的人照着事情接。卖东西的帖子走买卖那一套
  const hook = !MEAN.test(text) && !q.rows.length && live.id && !GOODS.some((g) => g.slug === live.id) ? HOOKS[live.id]?.find((h) => h.re.test(text) && !used.has(h.text) && canSpeak(w, h.by, shut)) : undefined
  if (hook) q.add(hook.by, hook.text)

  const quiet = at - live.rows.at(-1)!.at
  const target = to && to.by !== ME.user ? to : !own ? root : undefined
  if (!q.rows.length && target) {
    const good = GOODS.find((g) => g.slug === live.id)
    if (good && good.by === target.by && !live.sold && !dealWith(w, live.no, good.by)) {
      q.add(good.by, d.pick(['私信你了', '看私信', '私信说']))
      const first = slots(at + 20, good.free)[0]
      return { rows: q.rows, letters: [{ by: good.by, at: q.rows[0].at + 1, text: `${good.item}还在，${good.price}。${first ? `${whenText(first, at)}，${good.place}，行吗` : `在${good.place}给`}`, offer: first ? offerOf(live, good, good.price, first, good.place) : undefined }] }
    }
    if (!persona(target.by)) {
      // 帖子里的人早就不上来了，会有路过的替他说一句
      const last = Math.max(...live.rows.filter((r) => r.by === target.by).map((r) => r.at))
      if (at - last > 500000 && d.hit(to ? 0.7 : 0.35)) q.add(d.pick(['四又四分之三', '糖醋小狗', '桌子不够长'].filter((x) => canSpeak(w, x, shut))), d.pick([`${target.by} 好几年没上来了，估计看不到`, '你在跟一个毕业的人说话', '挖坟可以，别指望楼里的人回你']))
    } else if (canSpeak(w, target.by, shut) && d.hit(to ? 0.88 : quiet < 5760 ? 0.55 : 0.2)) {
      const v = voice(d, who(target.by), text, used)
      q.add(target.by, v.text, '.', { ask: v.ask })
    }
  }
  for (const id of calls(w, text, shut)) if (!q.rows.some((r) => r.by === id) && d.hit(0.9)) q.add(id, voice(d, who(id), text, used).text)

  // 路过的人搭一句
  const topics = topicsOf('', text).concat(d.hit(0.35) ? topicsOf('', live.title) : [])
  const busy = own || quiet < 2880
  if (d.hit(topics.length ? (busy ? 0.5 : 0.18) : 0.06)) {
    const [l] = gather(w, d, topics, text, 1, used, shut, new Set([...live.rows.map((r) => r.by), ...q.rows.map((r) => r.by), Q]))
    if (l) q.add(l.by, l.text, '.', { ask: l.ask ? l.id : undefined })
  } else if (quiet > 260000 && !live.rows.some((r) => r.by === ME.user) && d.hit(0.6)) q.add(d.pick(['显眼包本包', '电子榨菜', '版聊终结者'].filter((x) => canSpeak(w, x, shut))), d.pick(['考古队来了', '前排合影，这楼比我进校都早', '我还以为这帖子活过来了']))
  return { rows: sortRows(q.rows), likes: thumbs(w, d, at, topics.length ? 1 : 0, shut) }
}

// ————— 买卖

const offerOf = (l: { no: string; title: string }, g: { item: string }, price: number, when: number, place: string): Offer => ({ no: l.no, title: l.title, item: g.item, price, when, place })

/** 玩家在二手版发帖：卖就有人来问，求购就有人说自己有 */
function trade(w: World, d: Dice, t: { no: string; title: string; text: string }, full: string, at: number, shut: Set<string>): { rows: [string, string, string?][]; letters: Letter[] } {
  const v = ware(full)
  const price = priceIn(full)
  const buying = /求购|^收|想收|想买|求.{0,6}(一个|一台|一辆|一把|一本)|有没有.{0,8}(出|卖)/.test(t.title)
  const rows: [string, string, string?][] = []
  const letters: Letter[] = []
  const fans = v.fans.filter((x) => canSpeak(w, x, shut))
  if (buying) {
    const good = GOODS.find((g) => (g.item.includes(v.item) || v.item.includes(g.item)) && !dealWith(w, noOfGood(g), g.by) && canSpeak(w, g.by, shut) && onSale(w, g))
    if (good) {
      const first = slots(at + 30, good.free)[0]
      rows.push([good.by, good.by === 'momo' ? '我有' : `我这儿正好有一个，私信你了`])
      letters.push({ by: good.by, at: at + d.int(6, 20), text: `${good.item}，${good.price}。${first ? `${whenText(first, at)}，${good.place}` : good.place}，要吗`, offer: first ? { no: noOfGood(good), title: titleOf(good), item: good.item, price: good.price, when: first, place: good.place } : undefined })
      return { rows, letters }
    }
    const by = fans[0]
    const cost = Math.round((v.lo * 1.4 + v.hi * 0.5) / 2)
    rows.push(['干饭不积极', '顶一下，隔壁食堂公告栏也贴一张，有人看'])
    if (by && (price === undefined || price >= v.lo) && d.hit(0.75)) {
      const p = Math.min(price ?? Infinity, Math.max(v.lo, cost))
      const place = { 东区: '东图门口', 西区: '西区食堂门口', 中区: '中区餐厅门口' }[who(by).area]
      const when = slots(at + 60, ['12:20', '17:50', '18:40'])[d.int(0, 1)]
      const seen = Math.ceil(wakes(who(by), at + d.int(14, 80)))
      letters.push({ by, at: seen, text: `看见你求${v.item}，我有一个闲着的，${p} 行吗，${whenText(when, seen)}，${place}给你`, offer: { no: t.no, title: t.title, item: v.item, price: p, when, place } })
    }
    return { rows, letters }
  }
  if (price === undefined) return { rows: [[d.pick(['momo', '干饭不积极', '显眼包本包'].filter((x) => canSpeak(w, x, shut))), '多少'], ['桌子不够长', '标题里写上价钱和在哪儿交，不然没人理']], letters }
  if (price > v.hi * 2) return { rows: [['今日不宜出门', `${price}？你比我还敢开`], ['物理楼一霸', '新的多少钱你查过吗']], letters }
  if (price > v.hi) rows.push(['momo', '贵了'])
  else if (d.hit(0.5)) rows.push([d.pick(['干饭不积极', '江西人不怕辣'].filter((x) => canSpeak(w, x, shut))), d.pick(['帮顶，价格可以', '这价没毛病', '好价，可惜我有了'])])
  const buyers = fans.slice(0, price > v.hi ? 1 : price <= (v.lo + v.hi) / 2 ? 2 : 1)
  buyers.forEach((by, i) => {
    const p = who(by)
    const seen = Math.ceil(wakes(p, at + d.int(8, 40) + i * d.int(30, 90)))
    const bid = price === 0 ? 0 : i === 0 && price <= (v.lo + v.hi) / 2 ? price : Math.max(1, Math.round(Math.min(price * 0.85, v.hi * 0.9)))
    const place = { 东区: '东区食堂门口', 西区: '西区食堂门口', 中区: '中区体育馆门口' }[p.area]
    const when = slots(seen + 40, ['12:20', '17:50', '21:20'])[d.int(0, 1)]
    letters.push({ by, at: seen, text: `${v.item}还在吗${bid < price ? `，${bid} 行不行` : ''}，${whenText(when, seen)}，${place}，我来拿`, offer: { no: t.no, title: t.title, item: v.item, price: bid, when, place } })
  })
  if (letters.length > 1) rows.push([letters[1].by, '私信了'])
  return { rows, letters }
}
const noOfGood = (g: Good) => noOf(findThread(g.slug)!)
/** 已经挂出来，还没被别人买走 */
const onSale = (w: World, g: Good) => clockOf(findThread(g.slug)!.posts[0].at) <= w.clock && !(g.gone && clockOf(g.gone) <= w.clock && !dealWith(w, noOfGood(g), g.by))
const titleOf = (g: Good) => findThread(g.slug)!.title

/** 玩家提出一次约定，对方怎么答复 */
export function answerDeal(w: World, o: Offer & { with: string; side: 'buy' | 'sell'; pay: Pay }) {
  const good = goodOf(o.no)
  const d = dice(`${o.no}|${o.with}|${o.price}|${o.when}|${o.place}|${w.clock}`)
  const { with: by, ...rest } = o
  const res = settle(rest, by, w.clock, good?.by === by ? good : undefined)
  const at = Math.ceil(wakes(who(by), w.clock + d.int(1, 7) * who(by).pace))
  const after = o.side === 'sell' && res.ok ? d.pick([`${o.item}已经在用了，挺好的`, '东西跟说的一样，好评', '收到了，谢谢楼主']) : undefined
  return { at, ...res, ...(after ? { after } : {}) }
}
export function planOff(w: World, o: { no: string; with: string }): Plan {
  const d = dice(`off|${o.no}|${o.with}|${w.clock}`)
  const p = who(o.with)
  return { letters: [{ by: p.id, at: Math.ceil(wakes(p, w.clock + d.int(2, 12))), text: d.pick(['行，那我留给别人了', '好吧，下次早点说', '没事，改主意了再找我']) }] }
}

/** 丢东西的帖子，过几个小时也许真有人看见 */
function found(w: World, d: Dice, full: string, at: number, q: Queue, shut: Set<string>, letters: Letter[]) {
  if (/捡到|捡了|失主|谁丢|认领/.test(full)) {
    if (d.hit(0.7)) {
      const by = d.pick(['一颗柚子_', '苏北小土豆', '哈密瓜味的', '橡皮擦丢了'].filter((x) => canSpeak(w, x, shut)))
      const when = Math.ceil(wakes(who(by), at + d.int(50, 260)))
      q.rows.push({ by, at: when, text: '好像是我的！！私信你了', to: '.' })
      letters.push({ by, at: when + 1, text: '同学你好！帖子里那个应该是我的，你问我一个特征吧，对得上再给我，放一楼值班室我自己去拿也行。谢谢谢谢' })
    }
    return
  }
  if (!d.hit(0.55)) return
  const [by, text] = d.pick<[string, string]>([
    ['图书馆勤工俭学', '服务台今天收到一件描述差不多的，请带学生证来认一下，21 点前有人。'],
    ['二教值班室', '一楼值班室桌上有个像你说的，来看看。'],
    ['今天也没抢到', '我在四楼靠窗那排看见过一个像的，交到一楼服务台了，你去问问'],
  ])
  if (canSpeak(w, by, shut) && !q.rows.some((r) => r.by === by)) q.rows.push({ by, at: Math.ceil(wakes(who(by), at + d.int(80, 420))), text, to: '.' })
}

// ————— 举报

export function planReport(w: World, live: Live, row: Row) {
  const mod = MODS[live.board]
  const d = dice(`rep|${live.no}|${row.key}`)
  const hit = row === live.rows[0] ? judge(`${live.title}\n${row.text}`, live.board) : judge(row.text, 'reply')
  const at2 = Math.ceil(wakes(who(mod), w.clock + d.int(12, 55)))
  const waste = of(w, 'tea.report').filter((a) => !a.ok).length
  const old = w.clock - row.at > 500000
  const text = hit ? `你举报的 ${row.by} 那一楼删了，版规第 ${hit.rule} 条。谢谢。` : waste >= 3 ? `看过了，没违反哪一条。你这几天举报了 ${waste + 1} 次都是不喜欢，不喜欢可以点他主页，有个“屏蔽”。` : old ? '看过了，没有违反版规。这楼好些年了，人也毕业了，留着吧。' : '看过了，没有违反版规，不处理。'
  return { at2, ok: !!hit, mod, text }
}

// ————— 私信

/** 给一个人发了私信 */
export function planLetter(w: World, id: string, text: string, past: Note[]): Plan {
  const at = w.clock
  const d = dice(`pm|${id}|${text}|${at}`)
  const p = persona(id)
  const out: Letter[] = []
  const put = (s: string, offer?: Offer): Plan => {
    out.push({ by: id, at: Math.ceil(wakes(who(id), at + d.int(2, 14) * who(id).pace)), text: s, offer })
    return { letters: out }
  }
  if (id === '拾光信息社') return { letters: [{ by: id, at: office(at, 60), text: /图|图片/.test(text) ? '图片功能还在想办法，没有钱换存储。' : '收到了，我们看一下，要改的话会在下次更新里改。' }] }
  if (!p || silent(w, id)) return {}
  if (CRISIS.test(text)) return { letters: [...care(w, new Queue(at, d, 1), new Set(), at), { by: id, at: at + 1, text: '你先别一个人待着。你在哪，我现在就叫人' }] }
  const stop = muted(w)
  if (Object.values(MODS).includes(id) && stop?.by === id && /对不起|抱歉|错了|不会了|不该|道歉|解|放/.test(text)) {
    const sorry = /对不起|抱歉|错了|不会了|不该|道歉/.test(text)
    const pleaded = past.some((n) => n.mine && n.at < at && n.at > stop.until - 5000 && /对不起|抱歉|错了|不会了|不该/.test(n.text))
    if (!sorry) return put('先说你错在哪一条')
    if (pleaded) return put('刚说过了，到点自动放开')
    put('行，这次给你提前放开。那条版规你再看一眼')
    return { letters: out, ruling: { at: out[0].at, by: id, kind: 'free', why: '提前放开了，下次注意。' } }
  }
  if (id === Q || id === MINGCHE.bbs || id === SHENNIAN.bbs) {
    const line = special(w, id, text, d, past)
    return line ? put(line) : {}
  }
  // 正在谈的买卖
  const offer = past.findLast((n) => n.offer)?.offer
  const good = GOODS.find((g) => g.by === id && onSale(w, g))
  const talking = !!offer || (good && (new RegExp(good.item.slice(-3)).test(text) || priceIn(text) !== undefined || /还在|要了|多少钱|便宜|刀|卖|买|成色|几成新|出了没/.test(text) || (text.length < 16 && timeIn(text, at) !== undefined) || good.facts.some(([re]) => re.test(text) && !re.test('拿到'))))
  if (talking && !MEAN.test(text)) {
    const r = bargain(w, id, text, offer, good, d)
    if (r) return put(r.text, r.offer)
  }
  const used = spoken(w)
  const last = past.findLast((n) => n.mine)
  const first = !past.some((n) => n.mine)
  if (first && /^(在吗|在不在|你好|hi|hello|哈喽|嗨|在？|在\?)/i.test(text.trim())) put(d.pick(p.pm))
  else if (/^(好|嗯|哦|行|ok|好的|收到|拜拜|晚安|88)[的呀啊～~。.!！]*$/i.test(text.trim())) {
    if (d.hit(0.3)) put(/晚安/.test(text) ? '晚安' : d.pick(p.one))
  } else if (last && last.text === text) put('你刚发过一遍了')
  else {
    const v = voice(d, p, text, used)
    put(v.text)
    const line = v.ask && LINE.get(v.ask)
    if (!line) {
      // 接着上一句反问
      const asked = past.findLast((n) => !n.mine)
      const l = asked && [...LINE.values()].find((x) => x.ask && x.by === id && x.text === asked.text)
      const f = l?.follow.find((x) => !x.re || x.re.test(text))
      if (f) out[0] = { ...out[0], text: f.text }
    }
  }
  return { letters: out }
}

function bargain(w: World, id: string, text: string, offer: Offer | undefined, good: Good | undefined, d: Dice): { text: string; offer?: Offer } | undefined {
  const at = w.clock
  const no = offer?.no ?? noOfGood(good!)
  const deal = deals(w).find((x) => x.no === no && x.with === id)
  const buying = good ? true : !of(w, 'tea.thread').some((a) => a.no === no && !/求购|^收|想收|想买|^求/.test(a.title))
  if (deal?.state === 'done') return /坏|不亮|问题|退|假/.test(text) ? { text: buying ? '啊？你带过来我看看，明天中午老地方' : '没事没事，能用' } : undefined
  if (deal?.state === 'set') {
    if (/不要了|算了|取消|来不了/.test(text)) return { text: '那你点一下“不约了”，我好给别人' }
    if (/到了|在哪|哪里|哪儿/.test(text)) return { text: at >= deal.when - 30 ? '我在，往左看' : `不急，${whenText(deal.when, at)}呢` }
    if (/改|换|晚点|早点|推迟/.test(text)) return { text: '行，你重新填个时间我看看' }
    return
  }
  if (good) {
    const fact = good.facts.find(([re]) => re.test(text) && !re.test('拿到'))
    if (fact && priceIn(text) === undefined) return { text: fact[1] }
  }
  const floor = good?.floor ?? (offer ? (buying ? Math.round(offer.price * 0.85) : 0) : 0)
  const list = offer?.price ?? good!.price
  const p = priceIn(text)
  const when = timeIn(text, at, good?.free)
  const spot = placeIn(text)
  const base: Offer = offer ?? { no, title: titleOf(good!), item: good!.item, price: good!.price, when: slots(at, good!.free)[0], place: good!.place }
  const next = (over: Partial<Offer>): Offer => { const o = { ...base, ...over }; return o.when < at + 30 ? { ...o, when: slots(at, good?.free)[0] } : o }
  const line = (o: Offer) => `${o.price === 0 ? '不要钱' : o.price}，${whenText(o.when, at)}，${o.place}`
  if (p !== undefined) {
    if (buying && p < floor) { const o = next({ price: floor }); return { text: d.pick([`最低 ${floor}`, `${floor} 是底了，再低我留着`]) + `。${whenText(o.when, at)}，${o.place}？`, offer: o } }
    if (!buying) {
      const top = ware(base.item).hi
      if (p > top) return { text: `${p} 我就不要了，${list} 可以`, offer: next({}) }
    }
    const o = next({ price: p, ...(when ? { when } : {}), ...(spot ? { place: spot } : {}) })
    return { text: `行，${line(o)}？`, offer: o }
  }
  if (/刀|便宜|少点|贵|优惠|打折/.test(text)) {
    if (!buying) return { text: `那 ${Math.max(1, Math.round(list * 0.95))} 总行了吧`, offer: next({ price: Math.max(1, Math.round(list * 0.95)) }) }
    const o = next({ price: floor })
    return { text: `${floor}，不能再少了。${whenText(o.when, at)}，${o.place}？`, offer: o }
  }
  if (when || spot) {
    const o = next({ ...(when ? { when } : {}), ...(spot && (!good || near(spot, good.place)) ? { place: spot } : {}) })
    return { text: spot && good && !near(spot, good.place) ? `${spot}太远了，${o.place}吧。${line(o)}？` : `可以，${line(o)}？`, offer: o }
  }
  if (/还在|在吗|有吗|卖了没|出了没/.test(text)) return { text: `在的，${line(next({}))}？`, offer: next({}) }
  if (/^(行|可以|好|要了|成交|就这样|ok|没问题|要)/i.test(text.trim())) return { text: `那就 ${line(next({}))}，你点一下就定了`, offer: next({}) }
  if (/不要|算了|不卖|已经(出|卖)/.test(text)) return { text: d.pick(['行，没事', '好的，打扰了']) }
}

/** 她、明彻、沈念在茶馆私信里怎么说。校聊里的事不在这里说 */
function special(w: World, id: string, text: string, d: Dice, past: Note[]): string | undefined {
  const joined = !!w.flags.joined
  const over = !!w.flags.ending
  const nth = past.filter((n) => n.mine).length
  if (id === MINGCHE.bbs) {
    if (over) return d.pick(['校聊说，我手机都快被你俩震没电了', '在食堂呢，一楼，快来'])
    if (MEAN.test(text)) return '？我哪儿惹你了'
    if (/课|4102|退|CS1000/i.test(text)) return joined ? '群里说！这边我半天才看一次' : '你也多了那节课？？帖子里有群，快进来，就差人了'
    if (/车|变速|骑/.test(text)) return '别提了，师傅现在看见我就开始拿工具'
    return joined ? '咱不是有校聊吗，来校聊说' : ['你好你好！！哪位', '哈哈行', '先不说了，我赶课，早八在东区，下一节在西区'][Math.min(nth, 2)]
  }
  if (id === SHENNIAN.bbs) {
    if (over) return '校聊说。'
    if (w.flags.nian) return '校聊上找我。'
    if (/课|4102|退|CS1000/i.test(text)) return '我也有。蓝鲸那门课下面有讨论区。'
    return ['你是？', '有事直接说。', ''][Math.min(nth, 2)] || undefined
  }
  if (MEAN.test(text)) return '那你先歇一会儿。我不吵你。'
  if (/ai|机器|真人|是不是人/i.test(text)) return nth % 2 ? '你今天问了我好几次啦。早点回宿舍，到了跟我说一声？' : '哈哈怎么突然问这个呀。你还在外面吗？'
  if (/4102|CS1000|退课|那门课|那节课/i.test(text)) return joined ? '群里大家都在，在那边说吧。周四就当没有这节课，好不好？' : '你课表上也有？那你来那个帖子里，群号在上面，人多一点好说话。'
  if (/照片|书|东图/.test(text)) return '在四楼呢，靠窗的位置。这边光线好。'
  if (/住|宿舍|哪栋/.test(text)) return '东区老宿舍那边，窗缝有点漏风，习惯了。'
  if (/谢/.test(text)) return '不用谢呀。出来了吗？'
  return d.pick(['在呢。你说，我听着。', '嗯，慢慢说，不着急。', '今天还顺利吗？晚上早点回去。'])
}
