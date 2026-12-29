import { expect, test } from 'vitest'
import { closed, HALLS, menu, REVIEWS, serving, WINDOWS, windowOf } from './canteen'
import { T } from '@/kernel/clock'

test('每个窗口周一到周四都有菜，价格是数', () => {
  for (const x of WINDOWS) for (let d = 0; d < 4; d++) {
    const m = menu(x, d)
    expect(m.length, x.id).toBeGreaterThan(0)
    for (const y of m) expect(y.price, x.id + y.name).toBeGreaterThanOrEqual(0)
    expect(new Set(m.map((y) => y.name)).size).toBe(m.length)
  }
  expect(REVIEWS.every((r) => windowOf(r.win))).toBe(true)
})
test('大众菜每天换', () => {
  const x = windowOf('e1-5')!
  const days = [0, 1, 2, 3].map((d) => menu(x, d).map((y) => y.name).join())
  expect(new Set(days).size).toBe(4)
})
test('月饼卖到 24 日；中秋二层不开', () => {
  const x = windowOf('e2-1')!
  expect(menu(x, 3).some((y) => y.name.includes('鲜肉月饼') && y.price === 4.5)).toBe(true)
  expect(menu(x, 4)).toEqual([])
  expect(closed('e2', 4)).toBeTruthy()
  expect(HALLS.filter((h) => !closed(h.id, 4)).length).toBe(3)
})
test('按时刻看窗口开没开', () => {
  expect(serving(windowOf('e1-1')!, T(1, '8:00'))).toBe(true)
  expect(serving(windowOf('e1-1')!, T(1, '10:00'))).toBe(false)
  expect(serving(windowOf('e1-3')!, T(4, '21:19'))).toBe(true)
})
