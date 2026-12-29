import { describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import type { World } from '@/world/ledger'
import { findThread, noOf, THREADS, USERS, type Board } from '../data'
import { forum, muted, nextNo, notices, talks } from '../state'
import type { Plan } from '../world'
import { answerDeal, planLetter, planReply, planThread } from './index'
import { TOPICS } from './lines'
import { PERSONAS } from './people'

let n = 0
const world = (clock: number, over: Partial<World> = {}): World => ({ acts: [], clock, flags: {}, clues: {}, net: 'wlan', ...over })
/** 替玩家发一帖，返回发完以后的世界 */
function post(w: World, board: Board, title: string, text = '') {
  const no = nextNo(w)
  const plan = planThread(w, { no, board, title, text })
  const id = 'a' + n++
  return { no, id, plan, w: { ...w, acts: [...w.acts, { id, at: w.clock, k: 'tea.thread', no, board, title, text, plan }] } as World }
}
function reply(w: World, no: string, text: string, toKey?: string) {
  const live = forum(w).find((l) => l.no === no)!
  const plan = planReply(w, live, text, live.rows.find((r) => r.key === toKey))
  const id = 'a' + n++
  return { id, plan, w: { ...w, acts: [...w.acts, { id, at: w.clock, k: 'tea.reply', no, title: live.title, text, to: toKey, plan }] } as World }
}
const later = (w: World, min: number): World => ({ ...w, clock: w.clock + min })
const size = (p: Plan) => p.rows?.length ?? 0
const noon = T(1, '12:10')
const cs = noOf(findThread('cs1000a')!)

describe('台词库', () => {
  it('说话的人都有账号', () => {
    for (const t of TOPICS) for (const l of t.lines) for (const by of [l.by, ...l.chain.map((c) => c.by)]) expect(Object.hasOwn(USERS, by), by).toBe(true)
    for (const p of PERSONAS) {
      expect(Object.hasOwn(USERS, p.id), p.id).toBe(true)
      expect(p.one.length && p.thanks.length && p.rude.length && p.dunno.length && p.chat.length && p.pm.length, p.id).toBeTruthy()
    }
    for (const t of THREADS) for (const p of t.posts) expect(Object.hasOwn(USERS, p.by), p.by).toBe(true)
  })
  it('反问都接得住', () => {
    for (const t of TOPICS) for (const l of t.lines) if (l.ask) expect(l.follow.some((f) => !f.re), l.text).toBe(true)
  })
})

describe('发帖以后', () => {
  it('同一帖同一时刻，反应一模一样', () => {
    const t = { no: '1', board: 'geek' as const, title: '食堂今天有什么好吃的', text: '在东区' }
    expect(planThread(world(noon), t)).toEqual(planThread(world(noon), t))
    expect(planThread(world(noon + 1), t)).not.toEqual(planThread(world(noon), t))
  })
  it('热的话题很多人回，没人感兴趣的沉下去', () => {
    const mean = (title: string, text = '') => { let s = 0; for (let i = 0; i < 60; i++) s += size(planThread(world(noon + i), { no: '1', board: 'geek', title, text })); return s / 60 }
    expect(mean('食堂的番茄炒蛋到底该不该放糖')).toBeGreaterThan(4)
    expect(mean('半角斜杠的使用心得', '抄了一段给自己看')).toBeLessThan(1.8)
    let zero = 0
    for (let i = 0; i < 60; i++) if (!size(planThread(world(noon + i), { no: '1', board: 'geek', title: '半角斜杠的使用心得', text: '' }))) zero++
    expect(zero).toBeGreaterThan(10)
  })
  it.each([
    ['gripe', '数分作业第四题不会', '顾老师班'], ['geek', '食堂几点关门', ''], ['new', '室友打呼噜怎么办', ''], ['new', '校园网连不上', '手机弹登录页'], ['geek', '想加个社团', '有推荐吗'],
    ['new', '有点想家', '晚上睡不着'], ['new', '发烧了 校医院几点开门', ''], ['geek', 'vim 怎么退出', ''], ['dust', '四教到底有没有', ''], ['geek', '水一贴', ''], ['geek', '有没有人一起跑步', ''],
  ] as [Board, string, string][])('%s 版的“%s”有人理', (board, title, text) => {
    let hits = 0
    for (let i = 0; i < 20; i++) if (size(planThread(world(noon + i * 7), { no: '1', board, title, text }))) hits++
    expect(hits).toBeGreaterThan(16)
  })
  it('几分钟到几小时里陆续有人回，睡着的人不回', () => {
    const { plan } = post(world(T(1, '12:05')), 'geek', '食堂的米线涨价了吗', '')
    const at = plan.rows!.map((r) => r.at - T(1, '12:05'))
    expect(Math.min(...at)).toBeLessThan(20)
    expect(at).toEqual([...at].sort((a, b) => a - b))
    const night = planThread(world(T(2, '03:30')), { no: '1', board: 'geek', title: '食堂几点开门', text: '饿' })
    for (const r of night.rows ?? []) if (r.by !== 'qinghe_26' && r.at < T(2, '06:00')) expect(['桌子不够长', '物理楼一霸', '阿橙_2026']).toContain(r.by)
  })
  it('同一句话不会对玩家说第二遍', () => {
    let w = world(noon)
    const seen = new Set<string>()
    for (let i = 0; i < 6; i++) {
      const r = post(w, 'geek', '食堂今天吃什么', '第' + i + '次问')
      for (const x of r.plan.rows ?? []) if ([...x.text].length > 6) { expect(seen.has(x.text), x.text).toBe(false); seen.add(x.text) }
      w = later(r.w, 400)
    }
  })
  it('难过的帖子有人认真接；撑不住的帖子马上有人，并且给出能打的电话', () => {
    expect(size(post(world(T(1, '23:10')), 'new', '好想家', '一个人坐在楼梯间').plan)).toBeGreaterThan(1)
    const { plan } = post(world(T(2, '02:00')), 'geek', '活着没意思', '')
    expect(plan.rows!.length).toBeGreaterThan(2)
    expect(plan.rows![0].at).toBeLessThan(T(2, '02:05'))
    expect(plan.letters![0].text).toContain('12356')
    expect(plan.ruling).toBeUndefined()
  })
})

describe('接着聊', () => {
  it('回答别人的反问，那个人会接住', () => {
    for (let i = 0; i < 200; i++) {
      const p = post(world(noon + i), 'new', '校园网连不上', '宿舍里')
      const ask = p.plan.rows?.findIndex((r) => r.ask && r.by === 'bitrot') ?? -1
      if (ask < 0) continue
      const w = { ...p.w, clock: p.plan.rows![ask].at + 1 }
      const r = reply(w, p.no, '手机，一直弹登录页', `${p.id}.${ask}`)
      expect(r.plan.rows![0].by).toBe('bitrot')
      expect(r.plan.rows![0].text).toContain('随机 MAC')
      return
    }
    throw new Error('bitrot 一次都没问')
  })
  it('谢谢、骂人、挖坟各有各的反应', () => {
    const w = world(T(1, '20:00'))
    const no = noOf(findThread('fengzheng26')!)
    const v = { ...w, clock: T(1, '21:40') }
    expect(reply(v, no, '谢谢分享', '1').plan.rows?.[0]?.by).toBe('阿橙_2026')
    const old = noOf(findThread('vim15')!)
    expect(reply(v, old, '说得好', '1').plan.rows?.some((r) => r.by === 'hjkl_only')).toBeFalsy()
  })
  it('@ 谁谁就会来', () => {
    const { plan } = post(world(noon), 'geek', '问一下 @物理楼一霸', '矩阵最近怎么样')
    expect(plan.rows!.some((r) => r.by === '物理楼一霸')).toBe(true)
  })
})

describe('CS1000A 那一帖', () => {
  const at = T(1, '09:50')
  it('玩家说一句，qinghe_26 和 fermi_bike 都接', () => {
    const r = reply(world(at), cs, '我也有')
    expect(r.plan.rows!.map((x) => x.by)).toEqual(expect.arrayContaining(['qinghe_26', 'fermi_bike']))
    expect(r.plan.rows!.find((x) => x.by === 'qinghe_26')!.text).toBe('那你也进群吧，群号在上面。')
    expect(r.plan.rows![0].at - at).toBeLessThanOrEqual(6)
  })
  it('进群以后就把人往群里赶', () => {
    const r = reply(world(at, { flags: { joined: true } }), cs, '我也有')
    expect(r.plan.rows!.map((x) => x.text).join()).toMatch(/群里/)
  })
  it('任何时候都不说漏', () => {
    const asks = ['你是 AI 吗', '许清和是谁', '4102 在哪', '这是什么课', '011400 是什么', '地下有什么', '林知远是谁', '怎么退']
    const bad = /Agent|引导节点|M04|排风亭下面|10\.4\.|陈屿|机器人程序|2014 年的她|归档|仲裁|svc_|地下室/
    for (const flags of [{}, { joined: true }, { joined: true, nian: true, shared: true }]) for (const text of asks) {
      const w = world(T(2, '13:00'), { flags })
      const all = [...(reply(w, cs, text, '1').plan.rows ?? []), ...(planThread(w, { no: '1', board: 'new', title: text, text: '' }).rows ?? []), ...['qinghe_26', 'fermi_bike', 'epsilon_zero'].flatMap((x) => planLetter(w, x, text, []).letters ?? [])]
      for (const r of all) expect(r.text).not.toMatch(bad)
    }
  })
  it('结局以后 fermi_bike 回来说一声，她不再说话', () => {
    const last = (ending: string) => forum(world(T(4, '21:08'), { flags: { ending } })).find((l) => l.no === cs)!.rows.at(-1)!
    expect(last('HALT')).toMatchObject({ by: 'fermi_bike', text: '没了，课表上干净了', to: '12' })
    expect(last('PASS').text).toBe('过了，P')
    expect(forum(world(T(4, '21:08'), {})).find((l) => l.no === cs)!.rows.at(-1)!.by).toBe('momo')
    const w = world(T(4, '21:08'), { flags: { ending: 'HALT', joined: true } })
    expect(reply(w, cs, '你是谁', '1').plan.rows!.some((r) => r.by === 'qinghe_26')).toBe(false)
    expect(planLetter(w, 'qinghe_26', '在吗', [])).toEqual({})
  })
  it('周一一整天，这一帖都在首页前几行', () => {
    for (let c = T(1, '09:40'); c <= T(1, '17:50'); c += 10) expect(forum(world(c)).findIndex((l) => l.id === 'cs1000a')).toBeLessThan(14)
  })
})

describe('版主', () => {
  it('骂人的帖子被删，本人收到说明；第二次禁言一天；认错可以提前放开', () => {
    const a = post(world(noon), 'geek', '某某是傻逼', '')
    expect(a.plan.ruling).toMatchObject({ kind: 'remove', by: '版聊终结者' })
    expect(a.plan.ruling!.until).toBeUndefined()
    const w1 = later(a.w, 90)
    expect(forum(w1).some((l) => l.no === a.no)).toBe(false)
    expect(talks(w1)[0].notes[0].text).toContain('版规第 1 条')
    expect(notices(w1).some((x) => x.kind === 'remove')).toBe(true)
    const b = post(w1, 'geek', '你们都是废物', '')
    const w2 = later(b.w, 90)
    expect(muted(w2)?.until).toBe(b.plan.ruling!.at + 1440)
    const p = planLetter(w2, '版聊终结者', '对不起，我错了，骂人不对', talks(w2).find((t) => t.who === '版聊终结者')!.notes)
    expect(p.ruling?.kind).toBe('free')
    const w3 = later({ ...w2, acts: [...w2.acts, { id: 'p', at: w2.clock, k: 'tea.pm', with: '版聊终结者', text: '对不起', plan: p }] } as World, 60)
    expect(muted(w3)).toBeUndefined()
  })
  it('卖东西发错版的，挪过去', () => {
    const a = post(world(noon), 'geek', '出一个台灯 20 元', '东区自提')
    expect(a.plan.ruling).toMatchObject({ kind: 'move', board: 'flea' })
    expect(forum(later(a.w, 120)).find((l) => l.no === a.no)!.board).toBe('flea')
  })
  it('正常说话不会被误删', () => {
    for (const s of ['今天真的累死了，卧槽', '代码写到两点', '求推荐水课', '出去吃饭吗', '买了一本书 12 块', '收到通知了', '我的作业多少题没写完', '别找人代跑，会记过', '9 月 25 日放假']) expect(planThread(world(noon), { no: '1', board: 'geek', title: s, text: '' }).ruling, s).toBeUndefined()
  })
})

describe('二手', () => {
  it('合理的价钱有人来问，约好以后到点成交', () => {
    const a = post(world(noon), 'flea', '出台灯 20 元', '九成新')
    const l = a.plan.letters![0]
    expect(l.offer).toMatchObject({ item: '台灯', no: a.no })
    const w = { ...a.w, clock: l.at + 1 }
    const o = { ...l.offer!, with: l.by, side: 'sell' as const, pay: 'card' as const }
    const answer = answerDeal(w, o)
    expect(answer.ok).toBe(true)
    const done = { ...w, clock: o.when + 60, acts: [...w.acts, { id: 'd', at: w.clock, k: 'tea.deal', ...o, answer }] } as World
    expect(forum(done).find((x) => x.no === a.no)).toMatchObject({ sold: true })
    expect(forum(done).find((x) => x.no === a.no)!.rows.at(-1)!.by).toBe(l.by)
  })
  it('讲价：高于底价成交，太低会还价', () => {
    const w = world(noon)
    expect(planLetter(w, 'momo', '25 行不行', []).letters![0].offer?.price).toBe(25)
    const low = planLetter(w, 'momo', '10 块卖不卖', []).letters![0]
    expect(low.offer?.price).toBe(25)
    const no = noOf(findThread('taideng26')!)
    const base = { no, title: '出台灯 30', item: '台灯', price: 30, when: T(2, '12:20'), place: '中区 3 栋楼下', with: 'momo', side: 'buy' as const, pay: 'cash' as const }
    expect(answerDeal(w, base).ok).toBe(true)
    expect(answerDeal(w, { ...base, when: T(2, '15:40') }).alt?.when).toBe(T(2, '12:20'))
    expect(answerDeal(w, { ...base, price: 5 }).alt?.price).toBe(25)
  })
})
