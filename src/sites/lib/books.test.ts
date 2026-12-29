import { describe, expect, it } from 'vitest'
import { BOOK } from '@/kernel/facts'
import type { World } from '@/world/ledger'
import { BOOKS, STACK_BEFORE, STACK_CLASSES, THE_BOOK, byId, editions, find, meant, names, neighbours, search, spotOf } from './books'
import { NODES, booksIn, classOf } from './clc'
import { COURSE_BOOKS, NOTICES } from './data'
import { GAP, SHELF } from './shelf'
import { canGet, fetchPlan, holding, lastOut, queuePlan, statusOf, timesOf } from './status'
import { START } from './world'

const at = (clock: number, acts: World['acts'] = []): World => ({ acts, clock, flags: {}, clues: {}, net: 'wlan' })
const PHOTO = 1440 + 18 * 60 + 20 // 沈念周二傍晚拍的照片
const book = (title: string) => BOOKS.find((b) => b.title === title)!

describe('书架照片和馆藏目录', () => {
  const [clc] = BOOK.call.split(' / ')
  const shelf = BOOKS.filter((b) => b.clc === clc && b.call.split(' / ')[1] <= SHELF.at(-1)!.no)
  it('照片里的每一本都查得到，书名、作者、年份、索书号一致', () => {
    for (const s of SHELF) {
      const [b] = search(s.title, 'title').filter((x) => x.call === `${clc} / ${s.no} / ${s.year}`)
      expect(b?.title).toBe(s.title)
      expect(names(b.author)).toEqual([s.by])
    }
  })
  it('没有一本早于 1980 年，次序就是索书号的次序', () => {
    expect(SHELF.every((s) => s.year >= STACK_BEFORE)).toBe(true)
    const calls = SHELF.map((s) => `${clc} / ${s.no} / ${s.year}`)
    expect(calls).toEqual([...calls].sort())
  })
  it('目录里这一段除了照片上的十四本，只多出 A84', () => {
    expect(shelf.map((b) => b.title)).toEqual([...SHELF.filter((s) => s.no < GAP).map((s) => s.title), BOOK.title, ...SHELF.filter((s) => s.no > GAP).map((s) => s.title)])
    expect(neighbours(THE_BOOK, 1).map((b) => b.title)).toEqual(['控制系统的稳定性', BOOK.title, '生物系统中的控制与通信'])
  })
  it('拍照那天十四本都在四楼同一层架上', () => {
    const spots = shelf.filter((b) => b !== THE_BOOK).map((b) => {
      const c = b.copies.find((x) => x.place === '东图四楼科技书库')!
      expect(statusOf(b, c, at(PHOTO)).text).toBe('在架')
      return JSON.stringify(spotOf(b, c))
    })
    expect(new Set(spots).size).toBe(1)
  })
  it('委托取走照片里的一本，四楼那一册不动', () => {
    const plan = fetchPlan(shelf[0], at(600))!
    expect(plan.copy.place).toBe('信息学院资料室')
  })
})

describe('1965 年那本', () => {
  it('在密集书库，不外借，最后一次借出是 2014 年 11 月', () => {
    expect(THE_BOOK.call).toBe(BOOK.call)
    expect(holding(THE_BOOK, at(600))).toBe('密集书库，不外借')
    expect(THE_BOOK.copies.map((c) => [c.place, statusOf(THE_BOOK, c, at(600)).text])).toEqual([['地下密集书库', '不外借、不开架']])
    expect(lastOut(THE_BOOK, THE_BOOK.copies[0], at(9999))).toBe('2014-11')
    expect(canGet(THE_BOOK, at(600))).toBe(false)
    expect(queuePlan(THE_BOOK, at(600))).toBeUndefined()
  })
  it('书名、作者、译者、索书号都搜得到，而且排在第一页', () => {
    for (const [q, f] of [['控制论导论', 'any'], ['艾什比', 'any'], ['Ashby', 'author'], ['张理京', 'author'], ['控制论', 'title'], ['O231', 'call'], ['o231/a84', 'call']] as const) expect(search(q, f).slice(0, 20)).toContain(THE_BOOK)
  })
})

describe('目录', () => {
  it('编号、条码不重复，字段齐全', () => {
    expect(BOOKS.length).toBeGreaterThan(450)
    expect(byId.size).toBe(BOOKS.length)
    const codes = BOOKS.flatMap((b) => b.copies.map((c) => c.barcode))
    expect(new Set(codes).size).toBe(codes.length)
    for (const b of BOOKS) {
      expect(b.title && b.author && b.publisher && b.subjects[0], b.title).toBeTruthy()
      expect(b.year, b.title).toBeGreaterThan(1900)
      expect(b.copies.length, b.title).toBeGreaterThan(0)
      expect(classOf(b.clc), b.title + b.clc).toBeTruthy()
    }
  })
  it('1980 年以前的 O 类、TP 类都在密集书库，其他旧书还在架上', () => {
    for (const b of BOOKS) expect(b.stack, b.title).toBe(b.year < STACK_BEFORE && STACK_CLASSES.test(b.clc))
    expect(BOOKS.some((b) => b.year < 1980 && !b.stack)).toBe(true)
  })
  it('同一位作者的著者号一样', () => {
    const seen = new Map<string, string>()
    for (const b of BOOKS) {
      const who = names(b.author)[0]
      const no = b.call.split(' / ')[1]
      expect(seen.get(who) ?? no, who).toBe(no)
      seen.set(who, no)
    }
  })
  it('覆盖二十二个大类，简表里的每一类都有书', () => {
    expect(new Set(BOOKS.map((b) => b.clc[0])).size).toBe(22)
    for (const code of NODES.keys()) expect(booksIn(code).length, code).toBeGreaterThan(0)
  })
  it('架位顺着索书号往后排', () => {
    const last: Record<number, number> = {}
    for (const b of BOOKS)
      for (const c of b.copies) {
        const s = spotOf(b, c)
        if (!s) continue
        const v = s.rack * 100 + (s.side === 'B' ? 10 : 0) + s.level
        expect(v, b.call).toBeGreaterThanOrEqual(last[s.floor] ?? 0)
        last[s.floor] = v
      }
  })
  it('开学时在借的几本，条码和目录对得上', () => {
    for (const l of START) {
      const b = byId.get(l.book)!
      expect([b.title, b.call]).toEqual([l.title, l.call])
      expect(b.copies.map((c) => c.barcode)).toContain(l.copy)
    }
  })
  it('教学参考书目里的书馆里都有', () => {
    for (const [, t] of COURSE_BOOKS) expect(BOOKS.some((b) => b.title === t), t).toBe(true)
    expect(new Set(NOTICES.map((n) => n.id)).size).toBe(NOTICES.length)
  })
})

describe('检索', () => {
  const top = (q: string) => search(q, 'any')[0]?.title
  it('认得俗称', () => {
    expect(top('CSAPP')).toBe('深入理解计算机系统')
    expect(top('sicp')).toBe('计算机程序的构造和解释')
    expect(search('西瓜书', 'any').map((b) => names(b.author)[0])).toEqual(['周志华'])
    expect(top('线代')).toBe('线性代数')
    expect(search('吉米多维奇', 'any').map((b) => b.title)).toContain('数学分析习题集')
    expect(search('高数', 'any').length).toBeGreaterThan(2)
    expect(search('数分', 'any').length).toBeGreaterThan(5)
    expect(meant('CSAPP')).toContain('深入理解计算机系统')
    expect(meant('线性代数')).toEqual([])
  })
  it('每个俗称都指得到书', async () => {
    const { NICKNAMES, nickname } = await import('./names')
    for (const n of NICKNAMES) for (const t of nickname(n)!) expect(BOOKS.some((b) => (b.title + b.author).startsWith(t)), `${n} → ${t}`).toBe(true)
  })
  it('多个条件可以并且、或者、不含', () => {
    const t = (op: 'and' | 'or' | 'not', field: 'title' | 'author', text: string) => ({ op, field, text })
    const both = find([t('and', 'title', '力学'), t('and', 'author', '朗道')])
    expect(both.length).toBeGreaterThan(0)
    expect(both.every((b) => b.title.includes('力学') && b.author.includes('朗道'))).toBe(true)
    expect(find([t('and', 'title', '力学'), t('not', 'author', '朗道')])).not.toContain(both[0])
    expect(find([t('and', 'title', '控制论导论'), t('or', 'title', '史记')]).map((b) => b.title)).toEqual(expect.arrayContaining(['控制论导论', '史记']))
  })
  it('审查里点名搜不到的都有了', () => {
    for (const q of ['Python', '有机化学', '经济', '杨维纮', 'CSAPP', '植物分类学', '电磁学', '会计', '微生物']) expect(search(q, 'any').length, q).toBeGreaterThan(0)
  })
  it('分册算同一种书', () => expect(editions(book('数学分析教程（上册）')).map((b) => b.title)).toEqual(['数学分析教程（下册）']))
})

describe('馆藏状态', () => {
  it('什么时候来看都一样，时钟走了才变', () => {
    const now = BOOKS.map((b) => holding(b, at(600)))
    expect(BOOKS.map((b) => holding(b, at(600)))).toEqual(now)
    expect(BOOKS.map((b) => holding(b, at(600 + 3 * 1440)))).not.toEqual(now)
  })
  it('普查期间二楼 1980 年以前的书显示清点中，三楼四楼不变', () => {
    const old = book('人间词话')
    expect(holding(old, at(600))).toBe('清点中')
    expect(holding(old, at(10 * 1440 + 600))).not.toBe('清点中')
    expect(holding(book('植物分类学'), at(600))).toMatch(/在架|借出/)
    expect(holding(book('植物分类学'), at(29 * 1440))).toBe('清点中')
    expect(canGet(old, at(600))).toBe(true)
  })
  it('预约的书一定是真的会还回来的那一册', () => {
    const w = at(600)
    const all = BOOKS.filter((b) => holding(b, w) === '全部借出')
    expect(all.length).toBeGreaterThan(20)
    for (const b of all) {
      const p = queuePlan(b, w)
      if (!p) continue
      expect(p.ready, b.title).toBeGreaterThan(w.clock)
      expect(b.copies).toContain(p.copy)
    }
  })
  it('力学 A 的教材开学后一直借空，除非我还回去', () => {
    const b = book('力学与理论力学（上册）')
    for (let t = 580; t < 4 * 1440; t += 30) expect(holding(b, at(t)), String(t)).toBe('全部借出')
  })
  it('旧书的借阅次数不会是负的，新书没有上架前的借阅', () => {
    for (const b of BOOKS) for (const c of b.copies) expect(timesOf(b, c), b.title).toBeGreaterThanOrEqual(0)
    expect(lastOut(book('慢班车'), book('慢班车').copies[0], at(600))).toMatch(/^$|^2026-0[89]$/)
  })
})
