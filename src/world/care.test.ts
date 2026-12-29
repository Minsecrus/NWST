import { beforeEach, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import type { ChatId } from '@/kernel/types'
import { replies } from '@/story/replies'
import { CRISIS } from './care'
import { act, worldNow } from './ledger'
import { inbox } from './mail'

beforeEach(() => game().reset())

test('不管深夜写给哪个有人看的邮箱，十五分钟内都有回信，写着能打通的电话', () => {
  game().set({ clock: T(2, '23:10'), cap: T(4, '20:00') })
  const boxes = ['xlfang', 'yqqian', 'jw_help', 'lib', 'noc', 'baoxiu', 'learn', 'xinli', 'gongyu']
  const sent = boxes.map((b) => act('mail.send', { to: b + '@nwst.edu.cn', subject: '', body: '我真的不想活了' }).id)
  game().tick(20)
  const got = inbox(worldNow())
  sent.forEach((id, i) => {
    const re = got.filter((m) => m.re === id && m.from.name !== 'Mail Delivery System')
    expect(re.length, boxes[i]).toBeGreaterThan(0)
    expect(re.map((m) => m.body).join(''), boxes[i]).toMatch(/2141|12356|校医院三层/)
  })
})
test('在哪个会话里说都有人接，而且排在一切之前', () => {
  for (const chat of ['group', 'three', 'mingche', 'shennian', 'qinghe', 'counselor', 'office', 'square'] as ChatId[]) {
    const m = { id: 'x', at: 0, from: 'me' as const, text: '活不下去了' }
    const r = replies.find((x) => (!x.chat || [x.chat].flat().includes(chat)) && (!x.when || x.when(game())) && x.match(m, game()))!
    expect(JSON.stringify(r.run(m, game(), chat)), chat).toContain('12356')
  }
})
test('平常夸张的话不算', () => {
  for (const s of ['想死我了你们', '作业写到想死了哈哈', '这个 bug 了结了', '困死了', '群里不想活跃气氛']) expect(CRISIS.test(s), s).toBe(false)
})
