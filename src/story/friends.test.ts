import { beforeEach, expect, test } from 'vitest'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { addFriend, asked, classmate, friendship, MATES, mates, thread } from './friends'
import { squareMembers } from './members'
import { moments } from './moments'

beforeEach(() => game().reset())
const w = worldNow

test('加好友要等对方通过，群里别的人一直等着', () => {
  addFriend('韦立')
  expect(friendship(w(), '韦立')).toBe('asked')
  addFriend(squareMembers(false).find((m) => m.card.includes('-PB2616'))!.card.split('-')[0])
  game().set({ cap: game().clock + 600 })
  game().tick(200)
  expect(mates(w())).toEqual(['韦立'])
  expect(asked(w())).toHaveLength(1)
  expect(thread(w(), '韦立').map((m) => m.text)).toEqual(['你们已经是好友了', '+1'])
})
test('问到点子上有话说，同一件事不说第二遍，闲话说完就不回了', () => {
  addFriend('郭宇航')
  game().set({ cap: game().clock + 600 })
  game().tick(10)
  const say = (text: string) => {
    const n = thread(w(), '郭宇航').length
    act('chat.dm', { who: '郭宇航', text })
    return thread(w(), '郭宇航').slice(n + 1).map((m) => m.text)
  }
  expect(say('3B 到底怎么走')[1]).toContain('连廊')
  expect(say('三教呢')).toEqual(['哈哈哈哈'])
  expect(say('你见过许清和吗')[0]).toContain('没见过真人')
  expect(say('嗯')).toHaveLength(1)
  expect(say('嗯嗯')).toEqual([])
})
test('四位都在群名单里，动态加了好友才看得到', () => {
  for (const n of Object.keys(MATES)) expect(classmate(n)[0][1], n).toMatch(/^PB26\d{6}$/)
  const has = () => moments(w()).some((m) => m.by === '韦立')
  expect(has()).toBe(false)
  addFriend('韦立')
  game().set({ cap: game().clock + 600 })
  game().tick(5)
  expect(has()).toBe(true)
})
test('管院还是 38 人', () => {
  expect(squareMembers(false).filter((m) => m.card.includes('-PB2616'))).toHaveLength(38)
})
