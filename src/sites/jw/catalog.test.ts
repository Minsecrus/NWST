import { describe, expect, it } from 'vitest'
import { COURSES } from '@/sites/rate/data'
import { CATALOG, MODULES } from '@/world/catalog'
import { START } from '@/world/courses'
import { BLOCKS, LESSONS } from './courses'
import { CODES } from './mapping'
import { ROOMS, seatsOf, VENUES } from './rooms'

const uses = CATALOG.flatMap((o) => o.slots.map((s) => ({ o, s })))
const clash = (key: (u: (typeof uses)[number]) => string) => {
  const seen = new Map<string, string>()
  return uses.flatMap((u) => {
    const k = `${key(u)} ${u.s.day}/${u.s.from}`
    const old = seen.get(k)
    seen.set(k, u.o.code)
    return old && old !== u.o.code ? [`${k} ${old} ${u.o.code}`] : []
  })
}

describe('开课目录', () => {
  it('课堂号不重复，写法正确', () => {
    expect(new Set(CATALOG.map((o) => o.code)).size).toBe(CATALOG.length)
    expect(CATALOG.filter((o) => !/^[A-Z]{2,4}\d{4}[A-Z]?\.\d\d$/.test(o.code))).toEqual([])
    expect(CATALOG.length).toBeGreaterThan(140)
  })
  it('十个学院都有专业课，四个模块的通识课都够选', () => {
    expect(new Set(CATALOG.filter((o) => o.kind === '专业').map((o) => o.dept)).size).toBe(10)
    for (const m of MODULES) expect(CATALOG.filter((o) => o.module === m).length).toBeGreaterThanOrEqual(12)
    expect(new Set(CATALOG.filter((o) => o.kind === '通识').map((o) => o.name)).size).toBeGreaterThanOrEqual(55)
  })
  it('只用真实的教室和场馆，时间落在大节上，坐得下', () => {
    expect(uses.filter(({ s }) => !ROOMS.includes(s.room) && !VENUES.includes(s.room)).map((u) => u.o.code)).toEqual([])
    expect(uses.filter(({ s }) => !BLOCKS.some((b) => b.from === s.from && b.to === s.to)).map((u) => u.o.code)).toEqual([])
    expect(uses.filter(({ o, s }) => ROOMS.includes(s.room) && seatsOf(s.room) < o.cap).map((u) => `${u.o.code} ${u.s.room}`)).toEqual([])
  })
  it('教室不冲突，教师不冲突', () => {
    expect(clash((u) => u.s.room)).toEqual([])
    expect(clash((u) => u.o.teacher)).toEqual([])
  })
  it('人数不超过容量', () => {
    expect(CATALOG.filter((o) => o.taken > o.cap || o.taken < 1).map((o) => o.code)).toEqual([])
  })
  it('和新旧课号对照一致', () => {
    for (const o of CATALOG) {
      const row = CODES.find((r) => r.now === o.code.split('.')[0])
      if (row) expect([row.name, Number(row.credit)], o.code).toEqual([o.name, o.credit])
    }
  })
  it('和评课驿站一致', () => {
    for (const c of COURSES) {
      const here = CATALOG.filter((o) => o.code.split('.')[0] === c.code)
      // 停开的课不能再出现
      if (c.term) expect(here, c.name).toEqual([])
      if (!here.length) continue
      expect(new Set(here.map((o) => `${o.name} ${o.dept}`)), c.code).toEqual(new Set([`${c.name} ${c.dept}`]))
      const now = here.map((o) => o.teacher)
      expect(c.teachers.filter((t) => !now.includes(t)), c.code).toEqual([])
      // 大班公共课会有驿站上还没人评过的老师
      if (!/^(ENGL|PE|MARX)1001$/.test(c.code)) expect(now.filter((t) => !c.teachers.includes(t)), c.code).toEqual([])
    }
  })
  it('玩家已有的课和课表上一模一样', () => {
    for (const l of LESSONS) {
      const o = CATALOG.find((x) => x.code === l.code)!
      expect({ name: o.name, teacher: o.teacher, slots: o.slots, seats: `${o.taken} / ${o.cap}`, credit: o.credit.toFixed(1) }).toEqual({ name: l.name, teacher: l.teacher, slots: l.slots, seats: l.seats, credit: l.credit })
      const t = START.find((x) => x.code === l.code)!
      expect({ name: t.name, teacher: t.teacher, slots: t.slots, credit: t.credit, kind: t.kind }).toEqual({ name: o.name, teacher: o.teacher, slots: o.slots, credit: o.credit, kind: o.kind })
    }
    expect(START.length).toBe(LESSONS.length)
  })
  it('没有四教，也没有 4102', () => {
    expect(CATALOG.filter((o) => JSON.stringify(o).includes('4102') || o.slots.some((s) => /^4/.test(s.room)))).toEqual([])
  })
})
