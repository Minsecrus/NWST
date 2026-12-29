import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import type { World } from '@/world/ledger'
import { account, cannotPay, DOUBLE } from './card'
import { card, disputes } from './world'
import { dayOf, dayNo } from './util'
import { stamp } from '@/world/time'

const w = (clock: number, acts: object[] = [], flags = {}): World => ({ clock, acts: acts as never, flags, clues: {}, net: 'wlan' })

test('开学到现在每天都有流水，而且随时间增长', () => {
  const a = account(w(T(4, '18:59')))
  const days = new Set(a.rows.map((r) => dayOf(r.at)))
  for (let d = dayNo('2026-08-22'); d <= 3; d++) expect(days.has(d), String(d)).toBe(true)
  expect(a.missed).toEqual([])
  expect(account(w(T(1, '09:40'))).rows.length).toBeLessThan(a.rows.length)
  expect(new Set(a.rows.map((r) => r.id)).size).toBe(a.rows.length)
})
test('周四晚上 19:00 到 21:08 没有任何记录', () => {
  const late = account(w(T(4, '21:08'), [], { ending: 'HALT', done: true })).rows.filter((r) => r.at >= T(4, '19:00'))
  expect(late.map((r) => stamp(r.at))).toEqual(['2026-09-24 21:19'])
})
test('挂失以后刷不了卡，解挂后恢复；补办要等办公时间', () => {
  const lose = { id: 'a', k: 'campus.card.lose', at: T(1, '10:00') }
  const a = account(w(T(2, '12:30'), [lose]))
  expect(a.rows.some((r) => r.at > T(1, '10:00'))).toBe(false)
  expect(a.missed.length).toBeGreaterThan(2)
  expect(a.missed.every((m) => m.why === '卡已挂失')).toBe(true)
  expect(cannotPay(w(T(1, '10:01'), [lose]), 5)).toContain('挂失')
  const back = { id: 'b', k: 'campus.card.found', at: T(1, '13:00') }
  expect(account(w(T(2, '12:30'), [lose, back])).rows.some((r) => r.at > T(1, '13:00'))).toBe(true)
  const re = { id: 'c', k: 'campus.card.reissue', at: T(1, '10:05'), way: '窗口' }
  expect(card(w(T(1, '10:06'), [lose, re])).state).toBe('制卡中')
  expect(card(w(T(1, '16:00'), [lose, re])).state).toBe('待启用')
  expect(card(w(T(1, '16:10'), [lose, re, { id: 'd', k: 'campus.card.use', at: T(1, '16:05') }]))).toMatchObject({ state: '正常', serial: 2 })
  expect(account(w(T(1, '10:30'), [lose, re])).rows[0]).toMatchObject({ amount: -20 })
})
test('限额调低以后，超出的刷不过去', () => {
  const a = account(w(T(3, '16:10'), [{ id: 'l', k: 'campus.card.limit', at: T(1, '10:00'), once: 5, day: 200 }]))
  expect(a.missed.some((m) => m.why === '超过单笔限额')).toBe(true)
})
test('重复扣款的那一笔申诉能退，别的退不了', () => {
  const twin = account(w(T(1, '10:00'))).rows.find((r) => r.id === DOUBLE)!
  const act = { id: 'x', k: 'campus.card.dispute', at: T(1, '10:00'), txn: DOUBLE, when: twin.at, where: twin.where, amount: -twin.amount, why: '重复', good: true }
  const [d] = disputes(w(T(2, '12:20'), [act]))
  expect(d.open).toBe(false)
  expect(account(w(T(2, '12:20'), [act])).rows.some((r) => r.sort === '退款' && r.amount === -twin.amount)).toBe(true)
  expect(account(w(T(2, '12:20'), [{ ...act, good: false }])).rows.some((r) => r.sort === '退款')).toBe(false)
})
