import { beforeEach, expect, test } from 'vitest'
import { BOARD_LINE, LAB, PLAYER } from '@/kernel/facts'
import type { Io } from '@/kernel/term'
import { speed, startRunner } from '@/kernel/runner'
import { game } from '@/kernel/store'
import type { ChatId, Shot } from '@/kernel/types'
import { emit } from './events'
import { hint } from './hints'
import { clipFiles, consoleShell } from './lab/host'
import { begin, leaveLab, sendShot, sendText, startStory } from './story'

speed.factor = 0
const settle = async (ms = 30) => {
  for (let i = 0; i < 400; i++) {
    await new Promise((r) => setTimeout(r, 2))
    if (!game().queue.length) {
      await new Promise((r) => setTimeout(r, ms))
      if (!game().queue.length) return
    }
  }
  throw new Error('队列没有走完')
}
const shot = (tag: string): Shot => ({ id: tag, title: tag, url: 'x', at: 0, lines: [], tag })
const see = (...c: string[]) => c.forEach((x) => game().clue(x))
const last = (c: ChatId) => game().chats[c].at(-1)?.text
const all = (c: ChatId) => game().chats[c].map((m) => m.text ?? '').join('\n')

let stop: (() => void)[] = []
beforeEach(() => {
  stop.forEach((f) => f())
  game().reset()
  begin()
  stop = [startStory(), startRunner()]
})

/** 像页面那样发帖：先写进帖子列表，再通知剧情 */
const reply = async (text: string) => {
  const g = game()
  g.flag('learn.posts', [...((g.flags['learn.posts'] as object[]) ?? []), { who: PLAYER.name, text, at: g.clock }])
  emit('learn:reply', text)
  await settle()
}
const board = () => (game().flags['learn.posts'] as { who: string; text: string }[]).at(-1)!

const act1 = async () => {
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
const lab0 = async () => {
  expect(game().flags.lab0).toBe(true)
  see('lab0')
  sendText('group', '末四位 7C8E')
  await settle()
  sendShot('group', shot('lab0'))
  await settle()
  expect(game().flags.sheets).toBe(true)
}

test('从头走到两个结局，任何一步都不断', { timeout: 30000 }, async () => {
  await act1()
  see('ip2014', 'survey', 'circles')
  sendShot('group', shot('plot'))
  await settle()
  sendText('group', 'GRID-M04')
  await settle()
  expect(game().flags.plate).toBe(true)
  expect(game().flags.lab0).toBeUndefined()
  expect(hint(game()).id).toBe('memo')
  sendShot('group', shot('energy'))
  await settle()
  await lab0()
  see('memo')
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  await settle()
  sendShot('shennian', shot('roster'))
  await settle()
  expect(last('shennian')).toContain('对得上')
  sendShot('mingche', shot('protocol'))
  await settle()
  sendShot('shennian', shot('r3'))
  await settle()
  expect(game().flags.truth).toBe(true)
  see('batch')
  sendShot('three', shot('batch'))
  await settle()
  expect(game().flags.pact).toBe(true)
  expect(all('qinghe')).toContain('今晚别下去')
  sendText('qinghe', '为什么')
  await settle()
  expect(last('qinghe')).toContain('上一次')
  sendText('three', '到了')
  await settle()
  expect(game().net).toBe('lab')
  expect(game().flags['lab.phase']).toBe('roll')
  game().flag('lab.rolled', true)
  await settle()
  expect(game().flags['lab.phase']).toBe('halt')
  // 从这里起真的在本地控制台敲命令，不手动改状态
  const sh = (await consoleShell())!
  const io: Io = { print() {}, write() {}, clear() {}, sleep: async () => {}, ask: async () => '', closed: false }
  const run = async (l: string) => {
    for (const [p, c] of Object.entries(clipFiles(game().shots))) if (!sh.vfs.stat(p)) sh.vfs.write(p, c as string)
    const { code } = await sh.run(l, io)
    await settle()
    return code
  }
  expect(await run('b4ctl --quorum-halt')).toBe(1)
  expect(game().flags['lab.quorum']).toBeUndefined()
  sendText('room', '他已经出来了')
  await settle()
  expect(all('room')).toContain('我这边还是 1')
  expect(await run('b4ctl --quorum-halt')).toBe(1)
  // 玩家没截过黑板报，第二次驳回后沈念会补一张
  expect(await run('b4ctl checkout --evidence /media/clips/' + BOARD_LINE.file)).toBe(0)
  expect(game().flags['lab.answered']).toBe(true)
  expect(await run('b4ctl --quorum-halt')).toBe(0)
  game().flag('lab.choice', 'HALT')
  await settle()
  game().enqueue(leaveLab('HALT'))
  await settle()
  expect(last('qinghe')).toBe('出来了吗？')
  sendText('qinghe', '出来了')
  await settle()
  expect(last('qinghe')).toBe('该账号已注销')
  expect(game().flags.done).toBe(true)
  expect(game().tabs.some((t) => t.hist[t.pos] === '课后')).toBe(true)
})

test('先挖仓库、后定位，也走得通', { timeout: 30000 }, async () => {
  await act1()
  see('zeroindex', 'staff', 'memo')
  await settle()
  await lab0()
  sendText('group', 'M04')
  await settle()
  expect(game().flags.plate).toBe(true)
})

test('没看过依据就报格号，会被追问而不是放行', { timeout: 30000 }, async () => {
  await act1()
  sendText('group', 'M04')
  await settle()
  expect(game().flags.grid).toBeUndefined()
  expect(last('group')).toContain('截个图')
})

test('先回沈念的帖再进群，说什么她都会进来', async () => {
  await settle()
  await reply('我')
  expect(board().text).toContain('茶馆')
  await reply('？')
  expect(board().text).toContain('搜一下')
  emit('teahouse:join')
  await settle()
  expect(board().text).toContain('群号')
  expect(all('group')).toContain('884102')
  await reply('问了')
  expect(game().flags.nian).toBe(true)
})

test('进群后头一次回帖没带群号，最多再说一句就够', async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  await reply('我也是')
  expect(board().text).toContain('发我群号')
  await reply('？')
  expect(game().flags.nian).toBe(true)
})

test('旧存档停在没人回的那一步，重新打开就能接上', async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  const g = game()
  g.set({ flags: { ...g.flags, 'learn.asked': true, 'learn.posts': [{ who: '沈念', text: '你也有？', at: 588 }, { who: PLAYER.name, text: '？', at: 602 }] } })
  stop[0]()
  stop[0] = startStory()
  await settle()
  expect(board().text).toContain('群号')
  await reply('？')
  expect(game().flags.nian).toBe(true)
})

test('人没齐就把课名和工单发出来，不用再发一遍', { timeout: 30000 }, async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  see('receipt', 'course2014')
  sendShot('group', shot('receipt'))
  await settle()
  sendShot('group', shot('course2014'))
  await settle()
  expect(game().chats.group.some((m) => m.from === 'shennian')).toBe(false)
  await reply('884102')
  await settle()
  expect(all('group')).toContain('2014 年的课')
  expect(all('group')).not.toContain('截个图发群里')
})

test('先发能耗图，后定位，也接得住', { timeout: 30000 }, async () => {
  await act1()
  sendShot('group', shot('energy'))
  await settle()
  expect(game().flags['got.energy']).toBe(true)
  see('circles')
  sendText('group', 'M04')
  await settle()
  expect(all('group')).toContain('就是你查到的那条支路')
  expect(game().flags.lab0).toBe(true)
})

test('在群里说两句都没人接，就会有人给提示；闲聊不推迟卡关计时', async () => {
  await act1()
  const since = game().progressAt
  sendText('group', '嗯')
  await settle()
  const n = game().chats.group.length
  sendText('group', '唉')
  await settle()
  expect(game().chats.group.length).toBe(n + 2)
  expect(last('group')).toContain('10.4.1')
  expect(game().progressAt).toBe(since)
})

test('卡在找备忘：连问几次一条比一条具体，最后一条写清楚点哪里', { timeout: 30000 }, async () => {
  await act1()
  see('ip2014', 'survey', 'circles')
  sendText('group', 'M04')
  await settle()
  expect(hint(game()).id).toBe('memo')
  const heard: string[] = []
  for (let i = 0; i < 5; i++) {
    sendText('group', '又卡住了怎么办')
    await settle()
    heard.push(last('group')!)
  }
  expect(new Set(heard).size).toBe(4)
  expect(heard[2]).toContain('2014-11-12 23:41')
  expect(heard[3]).toContain('ops/b4-notes.md')
  expect(heard[4]).toBe(heard[3])
})

test('点对了提交但没翻到备忘，截图发出来会被告知往下看', { timeout: 30000 }, async () => {
  await act1()
  sendShot('group', shot('memo-near'))
  await settle()
  expect(last('group')).toContain('就是这次提交')
  expect(last('group')).toContain('ops/b4-notes.md')
})

test('发两张没用的截图，会有人把话说明白', { timeout: 30000 }, async () => {
  await act1()
  sendShot('group', shot('x1'))
  await settle()
  expect(last('group')).toBe('这张看不出啥')
  sendShot('group', shot('x2'))
  await settle()
  expect(last('group')).toBe(hint(game()).lines[0])
})
