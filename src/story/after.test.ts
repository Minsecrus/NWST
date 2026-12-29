import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'

test('演完以后时间接着走：白天十分钟一步，夜里跳到第二天早上，周日晚上为止', () => {
  game().reset()
  game().set({ clock: T(4, '21:08'), cap: T(4, '21:08') })
  game().tick()
  expect(game().clock).toBe(T(4, '21:08'))
  game().set({ flags: { done: true, ending: 'PASS' }, fired: ['credits'] })
  game().tick()
  expect(game().clock).toBe(T(4, '21:18'))
  for (let i = 0; i < 15; i++) game().tick()
  expect(game().clock).toBeGreaterThanOrEqual(T(5, '08:00'))
  expect(game().clock).toBeLessThan(T(5, '09:00'))
  for (let i = 0; i < 400; i++) game().tick()
  expect(game().clock).toBe(T(7, '23:59'))
})
