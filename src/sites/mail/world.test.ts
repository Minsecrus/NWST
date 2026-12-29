import { beforeEach, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { CHENYU, LIN } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { files, removeFile, saveFile } from '@/world/files'
import { act, worldNow } from '@/world/ledger'
import { inbox, isRead, marks, outbox, unread } from '@/world/mail'
import { ME } from '@/world/me'
import { office } from '@/world/time'

beforeEach(() => game().reset())
const at = (day: 1 | 2 | 3 | 4 | 5, hm: string) => game().set({ clock: T(day, hm), cap: T(day, hm) + 600 })
const send = (to: string, subject: string, body: string, re?: string) => act('mail.send', { to, subject, body, ...(re ? { re } : {}) })
const to = (id: string) => inbox(worldNow()).filter((m) => m.re === id)

test('写给不存在的人会退信，陈屿和林老师的邮箱说得出哪年没的', () => {
  const [a, b, c] = [send(CHENYU.mail, '你好', '在吗'), send(LIN.mail, '林老师好', '……'), send('nobody@nwst.edu.cn', '', '')]
  game().tick(5)
  expect(to(a.id)[0].body).toContain('2016-07-01')
  expect(to(b.id)[0].body).toContain('2015-08-31')
  expect(to(c.id)[0].body).toContain('user unknown')
  expect(to(c.id)[0].subject).toBe('退信：（无主题）')
})
test('一次写给几个人，各回各的；写给自己也收得到', () => {
  const m = send(`${ME.mail}, nobody@nwst.edu.cn`, '备忘', '带伞')
  game().tick(3)
  expect(to(m.id)).toHaveLength(1)
  expect(inbox(worldNow()).some((x) => x.subject === '备忘' && x.from.mail === ME.mail)).toBe(true)
  expect(outbox(worldNow())).toHaveLength(1)
})
test('辅导员按办公时间回，留校和回家说法不同', () => {
  const m = send('xlfang@nwst.edu.cn', '回复：中秋离校登记', '留校', 'leave')
  expect(to(m.id)).toHaveLength(0)
  at(1, '11:30')
  expect(to(m.id)[0].body).toContain('留校')
  at(2, '20:00')
  const n = send('xlfang@nwst.edu.cn', '中秋离校登记', '回家，24 号晚上走，27 号回')
  at(2, '23:00')
  expect(to(n.id)).toHaveLength(0)
  at(3, '10:00')
  expect(to(n.id)[0].body).toContain('路上注意安全')
})
test('办公时间跳过夜里、午休、周末和中秋', () => {
  expect(office(T(1, '11:50'), 20)).toBe(T(1, '14:10'))
  expect(office(T(1, '20:00'), 0)).toBe(T(2, '08:00'))
  // 周四下班后 → 周五中秋、周末都放假 → 下周一
  expect(office(T(4, '18:00'), 0)).toBe(T(1, '08:00') + 7 * 1440)
})
test('钓鱼演练：点没点，结果邮件说得不一样', () => {
  at(2, '10:30')
  const last = () => inbox(worldNow()).find((m) => m.id === 'drill.result')!.body
  expect(last()).toContain('你没有点链接')
  game().reset()
  act('mail.bait', { where: '/upgrade' })
  at(2, '10:30')
  expect(last()).toContain('你点了链接')
})
test('已读、星标、删除记得住，未读数跟着变', () => {
  const n = unread(worldNow())
  act('mail.mark', { mail: 'leave', read: true, star: true })
  expect(unread(worldNow())).toBe(n - 1)
  act('mail.mark', { mail: 'leave', star: false })
  expect(marks(worldNow()).leave).toEqual({ read: true, star: false })
})
test('下载同名文件自动编号', () => {
  saveFile(worldNow(), 'a.tar.gz', '1', 'x')
  saveFile(worldNow(), 'a.tar.gz', '2', 'x')
  saveFile(worldNow(), 'README', '3', 'x')
  saveFile(worldNow(), 'README', '4', 'x')
  expect(files(worldNow()).map((f) => f.name)).toEqual(['README (1)', 'README', 'a (1).tar.gz', 'a.tar.gz'])
})
test('开局前的信默认看过了，等着回的和可疑的还亮着', () => {
  const m = marks(worldNow())
  const fresh = inbox(worldNow()).filter((x) => x.at < 0 && !isRead(x, m))
  expect(fresh.map((x) => x.subject)).toEqual(['中秋离校登记，9 月 23 日前回复', '【重要】您的邮箱将于 24 小时内停用'])
  expect(unread(worldNow())).toBeLessThan(8)
})
test('删掉下载，正文真的从存档里没了', () => {
  const f = saveFile(worldNow(), 'big.txt', '占'.repeat(5000), 'x')
  removeFile(f.id)
  expect(files(worldNow())).toEqual([])
  expect(JSON.stringify(game().acts).length).toBeLessThan(500)
})
