import { describe, expect, it } from 'vitest'
import { T } from '@/kernel/clock'
import type { World } from '@/world/ledger'
import { findThread, noOf, THREADS, USERS } from './data'
import { GOODS } from './data/goods'
import { HOOKS } from './data/hooks'
import { answerDeal, planLetter, planOff, planReply, planThread } from './engine'
import { judge } from './engine/judge'
import { fresh, forum, likes, nextNo, notices, profile, talks } from './state'
import part, { deals, type Plan } from './world'

const world = (clock: number, acts: object[] = [], flags = {}): World => ({ acts: acts as never, clock, flags, clues: {}, net: 'wlan' })
const plan = (...rows: [string, number, string][]): Plan => ({ rows: rows.map(([by, at, text]) => ({ by, at, text, to: '.' })) })
const t0 = T(1, '10:00')
const thread = (id: string, at: number, p: Plan = {}) => ({ id, at, k: 'tea.thread', no: '9' + id, board: 'geek', title: '标题' + id, text: '正文', plan: p })

describe('帖子数据', () => {
  it('编号不重复，按时间先后排，每帖的楼层时间不倒着走', () => {
    const nos = THREADS.map(noOf)
    expect(new Set(nos).size).toBe(nos.length)
    for (const t of THREADS) {
      expect(findThread(noOf(t))).toBe(t)
      for (const p of t.posts) expect(p.at >= t.posts[0].at, `${t.id} ${p.floor}`).toBe(true)
      for (const p of t.posts) if (p.to) expect(p.to < p.floor, `${t.id} ${p.floor}`).toBe(true)
    }
  })
  it('剧情四天里每天都有新帖和新回复', () => {
    for (const day of ['21', '22', '23', '24']) {
      expect(THREADS.filter((t) => t.posts[0].at.startsWith('2026-09-' + day)).length, day).toBeGreaterThan(6)
      expect(THREADS.filter((t) => !t.posts[0].at.startsWith('2026-09-' + day) && t.posts.some((p) => p.at.startsWith('2026-09-' + day))).length, day).toBeGreaterThan(3)
    }
  })
  it('搜教室号、课号，出来的还是那几帖', () => {
    const hit = (q: string) => THREADS.filter((t) => t.title.includes(q) || t.posts.some((p) => p.text.includes(q))).map((t) => t.id)
    expect(hit('4102')).toEqual(['cs1000a'])
    expect(hit('CS1000A')).toEqual(['cs1000a'])
    expect(hit('D04')).toEqual(['yeban'])
    expect(hit('228').sort()).toEqual(['tujian', 'xideng15'].sort())
  })
  it('主线用到的几帖举报不掉', () => {
    for (const id of ['cs1000a', 'yeban', 'tujian', 'sijiao19', 'dianbiao23', 'weng26']) for (const p of findThread(id)!.posts) expect(judge(p.text, 'reply'), `${id} ${p.floor}`).toBeUndefined()
  })
})

describe('各帖自己的接话', () => {
  it('帖子和人都对得上，说到点子上就有人接', () => {
    for (const [slug, hooks] of Object.entries(HOOKS)) {
      expect(findThread(slug), slug).toBeTruthy()
      for (const h of hooks) expect(Object.hasOwn(USERS, h.by), h.by).toBe(true)
    }
    const w = world(T(4, '15:00'))
    const live = forum(w).find((l) => l.id === 'buhuijia26')!
    expect(planReply(w, live, '算我一个').rows![0]).toMatchObject({ by: '阿橙_2026' })
    expect(planReply(w, live, '算我一个').rows![0].text).toContain('蓝格子')
  })
})

describe('邮件', () => {
  it('默认只发“有人回复了你”，同一帖一天一封，关掉就不发', () => {
    const a = thread('a', t0, plan(['momo', t0 + 5, '6'], ['糖醋小狗', t0 + 9, '抱抱']))
    const b = { id: 'b', at: t0 + 10, k: 'tea.reply', no: '9a', title: '标题a', text: '嗯', plan: plan(['momo', t0 + 20, '嗯']) }
    const got = part.mails!(world(t0 + 60, [a, b]))
    expect(got).toHaveLength(1)
    expect(got[0]).toMatchObject({ at: t0 + 5, subject: 'momo 回复了你的主题《标题a》' })
    expect(part.mails!(world(t0 + 60, [a, b, { id: 's', at: t0 + 1, k: 'tea.set', mail: false }]))).toEqual([])
    expect(part.mails!(world(t0 + 60, [a, { id: 'd', at: t0 + 2, k: 'tea.delete', post: 'a' }]))).toEqual([])
    expect(part.mails!(world(t0 + 60, [a, { id: 'x', at: t0 + 1, k: 'tea.block', user: 'momo', on: true }]))[0].at).toBe(t0 + 9)
  })
  it('给茶馆写信有人回', () => {
    expect(part.answer!({ id: 'm', at: t0, from: { name: '', mail: '' }, to: 'teahouse@nwst.edu.cn', subject: '不想收通知', body: '' }, world(t0))![0].body).toContain('设置')
    expect(part.answer!({ id: 'm', at: t0, from: { name: '', mail: '' }, to: 'nobody@nwst.edu.cn', subject: '', body: '' }, world(t0))).toBeUndefined()
  })
})

describe('自己的帖子', () => {
  const a = thread('a', t0, { ...plan(['momo', t0 + 5, '6'], ['糖醋小狗', t0 + 50, '抱抱']), likes: [{ by: 'momo', at: t0 + 6 }, { by: '苏打', at: t0 + 90 }] })
  const find = (w: World) => forum(w).find((l) => l.no === '9a')
  it('回复到点才出现，通知和未读数跟着走', () => {
    expect(find(world(t0 + 2, [a]))!.rows).toHaveLength(1)
    const w = world(t0 + 10, [a])
    expect(find(w)!.rows).toHaveLength(2)
    expect(notices(w).map((n) => n.kind).sort()).toEqual(['like', 'reply'])
    expect(fresh(w)).toBe(2)
    const seen = world(t0 + 60, [a, { id: 's', at: t0 + 11, k: 'tea.seen', what: 'notice' }])
    expect(fresh(seen)).toBe(1)
    expect(likes(w, find(w)!, find(w)!.rows[0]).n).toBe(1)
  })
  it('能改、能删；屏蔽的人看不见', () => {
    const e = { id: 'e', at: t0 + 3, k: 'tea.edit', post: 'a', text: '改过', title: '新标题' }
    expect(find(world(t0 + 10, [a, e]))).toMatchObject({ title: '新标题' })
    expect(find(world(t0 + 10, [a, e]))!.rows[0]).toMatchObject({ text: '改过', edited: t0 + 3 })
    expect(find(world(t0 + 10, [a, { id: 'd', at: t0 + 7, k: 'tea.delete', post: 'a' }]))).toBeUndefined()
    expect(find(world(t0 + 10, [a, { id: 'b', at: t0 + 7, k: 'tea.block', user: 'momo', on: true }]))!.rows).toHaveLength(1)
  })
  it('编号接着排，不撞', () => {
    const w = world(t0)
    const no = nextNo(w)
    expect(findThread(no)).toBeUndefined()
    expect(nextNo(world(t0, [{ ...a, no }]))).not.toBe(no)
  })
  it('旧版本存档里的回帖还在', () => {
    const w = world(t0, [], { 'tea.posts': [{ thread: 'cs1000a', at: '2026-09-21 09:55', text: '我也有', to: '5' }] })
    expect(forum(w).find((l) => l.id === 'cs1000a')!.rows.at(-1)).toMatchObject({ by: 'xz_lu', key: 'm0', to: '5' })
  })
})

describe('买台灯', () => {
  const no = noOf(findThread('taideng26')!)
  const offer = { no, title: '出台灯 30', item: '台灯', price: 25, when: T(1, '21:20'), place: '中区 3 栋楼下' }
  const w = world(t0)
  const deal = { id: 'd', at: t0, k: 'tea.deal', ...offer, with: 'momo', side: 'buy', pay: 'card', answer: answerDeal(w, { ...offer, with: 'momo', side: 'buy', pay: 'card' }) }
  it('约好、见面、标记已出，走一卡通', () => {
    expect(deals(world(t0, [deal]))[0].state).toBe('wait')
    expect(deals(world(t0 + 60, [deal]))[0].state).toBe('set')
    const done = world(T(1, '22:00'), [deal])
    expect(deals(done)[0].state).toBe('done')
    expect(part.txns!(world(t0 + 60, [deal]))).toEqual([])
    expect(part.txns!(done)).toEqual([{ id: 'tea.deal.d', at: T(1, '21:20'), where: '茶馆二手 台灯', amount: -25 }])
    const l = forum(done).find((x) => x.no === no)!
    expect(l.sold).toBe(true)
    expect(l.rows.at(-1)).toMatchObject({ by: 'momo', text: '已出' })
    expect(talks(done)[0].notes.at(-1)!.text).toBe('拿好')
  })
  it('付现金不走一卡通；见面以前可以不约', () => {
    expect(part.txns!(world(T(1, '22:00'), [{ ...deal, pay: 'cash' }]))).toEqual([])
    const off = { id: 'o', at: t0 + 60, k: 'tea.dealoff', no, with: 'momo', plan: planOff(world(t0 + 60), { no, with: 'momo' }) }
    const x = world(T(1, '22:00'), [deal, off])
    expect(deals(x)[0].state).toBe('off')
    expect(forum(x).find((l) => l.no === no)!.sold).toBe(false)
    expect(part.txns!(x)).toEqual([])
  })
  it('显示器没人约就被别人买走，约给玩家的就不会', () => {
    const m = GOODS.find((g) => g.slug === 'xianshiqi26')!
    const n = noOf(findThread(m.slug)!)
    const at = T(3, '10:00')
    expect(forum(world(at)).find((l) => l.no === n)).toMatchObject({ sold: true })
    const o = { no: n, title: '', item: m.item, price: 170, when: T(3, '12:20'), place: m.place }
    const mine = { id: 'm', at: T(2, '09:00'), k: 'tea.deal', ...o, with: m.by, side: 'buy', pay: 'cash', answer: { at: T(2, '09:05'), ok: true, text: '' } }
    const l = forum(world(at, [mine])).find((x) => x.no === n)!
    expect(l.sold).toBe(false)
    expect(l.rows.some((r) => r.text.startsWith('已出'))).toBe(false)
  })
  it('求购时，手里正好有的人会来找', () => {
    const p = planThread(w, { no: '1', board: 'flea', title: '求购台灯', text: '40 以内' })
    expect(p.letters![0]).toMatchObject({ by: 'momo', offer: { no, price: 30 } })
    expect(planLetter(w, 'momo', '明天中午行吗', []).letters![0].offer?.when).toBe(T(2, '12:20'))
  })
})

it('清课以后她的主页显示已注销，归档以后还在', () => {
  expect(profile(world(T(4, '21:08'), [], { ending: 'HALT' }), 'qinghe_26')!.closed).toBe(true)
  expect(profile(world(T(4, '21:08'), [], { ending: 'PASS' }), 'qinghe_26')!.closed).toBe(false)
  expect(profile(world(t0), 'xz_lu')!.since).toBe('2026-08-30')
  expect(profile(world(t0), '查无此人')).toBeUndefined()
})
