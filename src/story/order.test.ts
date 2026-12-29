import { expect, test } from 'vitest'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { emit } from './events'
import { hint } from './hints'
import { sendShot, sendText } from './story'
import { act1, all, from, lab0, last, reply, see, settle, shot, toLab0, toOps, toThree } from './testkit'

// 换个顺序做，也得走得通

test('人没齐之前，后面的剧情不会自己往下跑，沈念也不会先说话', { timeout: 30000 }, async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  see('course2014', 'memo', 'circles', 'staff')
  for (const t of ['course2014', 'zeroindex', 'energy', 'memo']) {
    sendShot('group', shot(t))
    await settle()
  }
  sendText('group', 'M04')
  await settle()
  expect(from('group', 'shennian')).toBe(false)
  expect(game().flags.grid).toBeUndefined()
  expect(game().flags.lab0).toBeUndefined()
  expect(all('group')).toContain('等第四个人进来')
  await reply('884102')
  await settle()
  expect(all('group')).toContain('2014 年的课')
})

test('课名还没出来就发别的证据，会先存着，不会被说没用', { timeout: 30000 }, async () => {
  await settle()
  emit('teahouse:join')
  await settle()
  await reply('884102')
  await settle()
  sendShot('group', shot('energy'))
  await settle()
  expect(last('group')).toContain('先把那个查出来')
  expect(all('group')).not.toContain('看不出啥')
})

test('整串种子不会被当成格号', { timeout: 30000 }, async () => {
  await act1()
  see('zeroindex', 'staff', 'memo')
  await settle()
  expect(game().flags.lab0).toBe(true)
  sendText('group', '0114-M04-7C8E')
  await settle()
  expect(game().flags.seedTold).toBe(true)
  expect(game().flags.grid).toBeUndefined()
  expect(all('group')).toContain('二比二')
})

test('提示说完 M04 以后回一句“对”就行', { timeout: 30000 }, async () => {
  await act1()
  see('survey', 'circles')
  for (let i = 0; i < 3; i++) {
    sendText('group', '然后怎么办')
    await settle()
  }
  expect(last('group')).toContain('M04')
  sendText('group', '对')
  await settle()
  expect(game().flags.plate).toBe(true)
})

test('没发配置单就登进后台，提示跟着往前走，群里也不再当着她的面说', { timeout: 30000 }, async () => {
  await toLab0()
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  await settle()
  expect(hint(game()).id).toBe('who')
  sendText('group', '接下来怎么办')
  await settle()
  expect(all('group')).toContain('别在群里问')
  expect(all('group')).not.toContain('先看她到底是谁')
  expect(last('shennian')).toContain('先看她到底是谁')
})

test('证据发到沈念私聊，她叫你发群里，不会说没关系', { timeout: 30000 }, async () => {
  await act1()
  sendShot('shennian', shot('energy'))
  await settle()
  expect(last('shennian')).toContain('发群里')
})

test('补选名单：早发先记着，之后发给沈念也算数', { timeout: 30000 }, async () => {
  await toOps()
  see('batch')
  sendShot('shennian', shot('batch'))
  await settle()
  expect(last('shennian')).toContain('弄清楚再说')
  for (const t of ['roster', 'protocol', 'r3']) {
    sendShot('mingche', shot(t))
    await settle()
  }
  expect(all('mingche')).toContain('转给沈念')
  sendShot('shennian', shot('batch'))
  await settle()
  expect(game().flags.pact).toBe(true)
})

test('三个标记各回各的，不会丢', { timeout: 30000 }, async () => {
  await toOps()
  for (const t of ['report', 'purge', 'seal']) {
    sendShot('shennian', shot(t))
    await settle()
  }
  expect(all('shennian')).toContain('进四出三')
  expect(all('shennian')).toContain('七点二十')
  expect(all('shennian')).toContain('没有追究')
  expect(all('shennian')).toContain('谁都没告诉对方')
})

test('出发前随便说话不会下井，说到了才下', { timeout: 30000 }, async () => {
  await toThree()
  see('batch')
  sendText('three', '它会找别人')
  await settle()
  expect(game().flags.pact).toBe(true)
  sendText('three', '先别下去，我再查点东西')
  await settle()
  expect(game().net).toBe('wlan')
  expect(last('three')).toContain('不急')
  sendText('three', '带什么？')
  await settle()
  expect(last('three')).toContain('电脑和网线')
  sendText('three', '我到了')
  await settle()
  expect(game().net).toBe('lab')
  sendText('room', '到')
  await settle()
  expect(last('room')).toContain('左边控制台')
})

test('没报过格号的，下井前明彻会先交代排风亭', { timeout: 30000 }, async () => {
  await act1()
  see('zeroindex', 'staff', 'memo')
  await settle()
  await lab0()
  game().flag('ops', { key: LAB.opsKey, seed: LAB.seed })
  await settle()
  for (const t of ['roster', 'protocol', 'r3']) {
    sendShot('shennian', shot(t))
    await settle()
  }
  see('batch')
  sendShot('three', shot('batch'))
  await settle()
  const text = all('three')
  expect(text.indexOf('里头有个排风亭')).toBeGreaterThan(0)
  expect(text.indexOf('里头有个排风亭')).toBeLessThan(text.indexOf('排风亭有张风机的报修单'))
})

test('点名问许清和，她自己接，不会变成解谜提示', { timeout: 30000 }, async () => {
  await act1()
  sendText('group', '清和你也是新生吗？')
  await settle()
  expect(game().chats.group.at(-1)!.from).toBe('qinghe')
  expect(all('qinghe')).toContain('228')
})

test('结局后每个人都说人话，注销的账号不再回话', { timeout: 30000 }, async () => {
  await act1()
  game().set({ flags: { ...game().flags, ending: 'HALT', replied: true, home: true, 'closed:qinghe': true }, clock: 5588, cap: 5600 })
  await settle()
  expect(all('group')).toContain('许清和已退出群聊')
  sendText('three', '等等我')
  await settle()
  expect(last('three')).toContain('汤')
  sendText('shennian', '今天谢谢你')
  await settle()
  expect(last('shennian')).toContain('谢谢')
  sendText('office', '那门课没了')
  await settle()
  expect(last('office')).toContain('没了就好')
  const n = game().chats.qinghe.length
  sendShot('qinghe', shot('x'))
  await settle()
  expect(game().chats.qinghe.length).toBe(n + 1)
})
