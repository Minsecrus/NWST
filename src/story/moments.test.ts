import { beforeEach, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { hm } from '@/world/time'
import { moments, post } from './moments'

beforeEach(() => game().reset())
const on = (...f: string[]) => game().set({ flags: { ...game().flags, ...Object.fromEntries(f.map((x) => [x, true])) } })

test('没加好友看不到，加了才有；她每天零点三十分说晚安，从不点赞', () => {
  expect(moments(worldNow()).every((m) => m.by === 'counselor' || m.by === 'office')).toBe(true)
  on('joined', 'nian')
  const all = moments(worldNow())
  const hers = all.filter((m) => m.by === 'qinghe' && m.text === '晚安～')
  expect(hers.length).toBe(18)
  expect(new Set(hers.map((m) => hm(((m.at % 1440) + 1440) % 1440)))).toEqual(new Set(['00:30']))
  expect(all.some((m) => m.likes.includes('qinghe'))).toBe(false)
  game().set({ clock: T(3, '09:00') })
  expect(moments(worldNow()).filter((m) => m.by === 'qinghe').length).toBe(21)
})
test('自己发的，过一会儿朋友才看见；能评论、点赞、删除', () => {
  on('joined', 'nian')
  const p = post('数分第三次作业不会')
  const mine = () => moments(worldNow()).find((m) => m.id === p.id)
  expect(mine()!.comments).toHaveLength(0)
  game().set({ clock: p.at + 15 })
  expect(mine()!.comments.some((c) => c.by === 'shennian' && c.text === '哪一题。')).toBe(true)
  act('chat.like', { post: p.id, on: true })
  expect(mine()!.likes).toContain('me')
  act('chat.unpost', { post: p.id })
  expect(mine()).toBeUndefined()
})
test('清课以后，她说过的话都没了', () => {
  on('joined')
  game().set({ flags: { ...game().flags, ending: 'HALT' }, clock: T(4, '21:08') })
  expect(moments(worldNow()).some((m) => m.by === 'qinghe')).toBe(false)
  game().set({ flags: { ...game().flags, ending: 'PASS' } })
  expect(moments(worldNow()).some((m) => m.by === 'qinghe')).toBe(true)
})
