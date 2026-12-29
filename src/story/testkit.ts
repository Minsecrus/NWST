// 剧情测试共用：把队列调到不用等，几步走到某一幕
import { beforeEach, expect } from 'vitest'
import { LAB, PLAYER } from '@/kernel/facts'
import { speed, startRunner } from '@/kernel/runner'
import { game } from '@/kernel/store'
import type { ChatId, Shot } from '@/kernel/types'
import { emit } from './events'
import { begin, sendShot, sendText, startStory } from './story'

speed.factor = 0
export const settle = async (ms = 30) => {
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 2))
    if (!game().queue.length) {
      await new Promise((r) => setTimeout(r, ms))
      if (!game().queue.length) return
    }
  }
  throw new Error('队列没有走完')
}
export const shot = (tag: string): Shot => ({ id: tag, title: tag, url: 'x', at: 0, lines: [], tag })
export const see = (...c: string[]) => c.forEach((x) => game().clue(x))
export const last = (c: ChatId) => game().chats[c].at(-1)?.text
export const all = (c: ChatId) => game().chats[c].map((m) => m.text ?? '').join('\n')

export let stop: (() => void)[] = []
beforeEach(() => {
  stop.forEach((f) => f())
  game().reset()
  begin()
  stop = [startStory(), startRunner()]
})

/** 像页面那样发帖：先写进帖子列表，再通知剧情 */
export const reply = async (text: string) => {
  const g = game()
  g.flag('learn.posts', [...((g.flags['learn.posts'] as object[]) ?? []), { who: PLAYER.name, text, at: g.clock }])
  emit('learn:reply', text)
  await settle()
}
export const board = () => (game().flags['learn.posts'] as { who: string; text: string }[]).at(-1)!

export const act1 = async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  await reply('加群 884102')
  expect(game().flags.nian).toBe(true)
  see('receipt', 'course2014')
  sendShot('group', shot('course2014'))
  await settle()
  expect(game().flags.shared).toBe(true)
}
export const lab0 = async () => {
  expect(game().flags.lab0).toBe(true)
  see('lab0')
  sendText('group', '末四位 7C8E')
  await settle()
  sendShot('group', shot('lab0'))
  await settle()
  expect(game().flags.sheets).toBe(true)
}

export const from = (c: ChatId, who: string) => game().chats[c].some((m) => m.from === who)
export const toLab0 = async () => {
  await act1()
  see('circles')
  sendText('group', 'M列04行')
  await settle()
  expect(game().flags.plate).toBe(true)
  see('memo')
  await settle()
}
export const toOps = async () => {
  await toLab0()
  await lab0()
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  await settle()
}
export const toThree = async () => {
  await toOps()
  for (const t of ['roster', 'protocol', 'r3']) {
    sendShot('shennian', shot(t))
    await settle()
  }
  expect(game().flags.truth).toBe(true)
}

