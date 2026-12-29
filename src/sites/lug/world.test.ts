import { beforeEach, describe, expect, test } from 'vitest'
import { findRepo, loadRepos } from '@/kernel/git'
import { T } from '@/kernel/clock'
import { game } from '@/kernel/store'
import { act, worldNow } from '@/world/ledger'
import { arriving, inbox } from '@/world/mail'
import { EXERCISES } from './data/exercises'
import { eventOf } from './data/events'
import { LINUX101 } from './data/linux101'
import { LOG, slugOf } from './data/log'
import { makeCommit } from '@/kernel/git/hosted'
import { repos } from '@/sites/git/state'
import { warm } from '@/sites/git/world'
import { squad } from './squad'
import { health } from './status'
import { done, isMember, joined, visits } from './world'

beforeEach(() => {
  game().reset()
  game().set({ clock: T(1, '10:00'), cap: T(5, '23:59') })
})
const join = (slug: string, on = true, note?: string) => {
  const e = eventOf(slug)!
  act('lug.join', { event: slug, title: e.title, on, from: e.from, to: e.to, place: e.place, note })
}

describe('活动', () => {
  test('说了要来：当场有回执，当天下午提醒，第二天寄合影，签到本上有名字', () => {
    join('0923', true, '螺丝刀')
    const mine = () => inbox(worldNow()).filter((m) => m.id.startsWith('lug.')).map((m) => m.subject)
    expect(mine()).toEqual(['记下了：周三小聚：拆一台 2012 年的服务器'])
    expect(visits(worldNow())).toEqual([])
    game().set({ clock: T(3, '17:30') })
    expect(inbox(worldNow())[0].body).toContain('你说你会带螺丝刀')
    game().set({ clock: T(4, '17:40') })
    expect(mine()[0]).toContain('合影')
    expect(visits(worldNow())).toHaveLength(1)
    expect(isMember(worldNow())).toBe(false)
  })
  test('反悔了就不算来过', () => {
    join('0923')
    join('0923', false)
    game().set({ clock: T(4, '17:40') })
    expect(joined(worldNow()).size).toBe(0)
    expect(visits(worldNow())).toEqual([])
  })
})
test('写信给协会，按说的事情分给不同的人', () => {
  act('mail.send', { to: 'lug@nwst.edu.cn', subject: '想加入', body: '要不要面试？' })
  act('mail.send', { to: 'lug@nwst.edu.cn', subject: '捐一台显示器', body: '' })
  const all = arriving(worldNow()).filter((m) => m.re)
  expect(all.map((m) => m.from.name)).toEqual(['毕然', '尤佳'])
  expect(all[0].body).toContain('没有面试')
})
test('信安赛组队：申请等回话，收下了就在队里；自己建队有人来问，满三个人就不再来', () => {
  act('lug.ask', { team: 'yiba', name: '一把梭', captain: 'nieyu', text: '愿意学汇编', ok: true, reply: '来！' })
  expect(squad(worldNow()).inside).toBeNull()
  game().set({ clock: T(1, '15:00') })
  expect(squad(worldNow()).inside).toBe('yiba')
  expect(arriving(worldNow()).some((m) => m.subject === '“一把梭”收下你了')).toBe(true)
  act('lug.leave', { team: 'yiba' })
  act('lug.team', { name: '第三个是意外', want: '找会推公式的' })
  expect(squad(worldNow())).toMatchObject({ inside: null, askers: [] })
  game().set({ clock: T(2, '12:20') })
  expect(squad(worldNow()).askers.map(([who]) => who)).toEqual(['yuwb', 'bailu', 'dingyt'])
  act('lug.take', { who: 'yuwb', ok: true })
  act('lug.take', { who: 'bailu', ok: false })
  expect(squad(worldNow()).askers.map(([who]) => who)).toEqual(['dingyt'])
  act('lug.take', { who: 'dingyt', ok: true })
  expect(squad(worldNow())).toMatchObject({ own: { people: ['xz_lu', 'yuwb', 'dingyt'] }, askers: [] })
})
test('练习可以打勾和取消', () => {
  act('lug.done', { ex: 'git.0', on: true })
  act('lug.done', { ex: 'git.1', on: true })
  act('lug.done', { ex: 'git.0', on: false })
  expect([...done(worldNow())]).toEqual(['git.1'])
})
test('每一节都有练习', () => {
  for (const d of LINUX101) expect(EXERCISES[d.slug]?.length, d.slug).toBeGreaterThan(1)
})
test('服务状态跟着黑板报走', () => {
  expect(health(T(1, '14:00')).find((s) => s.name === '镜像站')!.now?.what).toContain('msys2')
  expect(health(T(1, '16:00')).every((s) => !s.now)).toBe(true)
  const logs = new Set(LOG.map(slugOf))
  for (const s of health(T(5, '00:00'))) for (const p of s.past) if (p.log) expect(logs.has(p.log), p.log).toBe(true)
})
test('Wiki 的目录和文件对得上', async () => {
  const r = findRepo(await loadRepos(), 'nwlug/wiki')!
  const tree = r.commits[r.branches.main].tree
  const order = r.blobs[tree['order.txt']].trim().split('\n')
  expect(Object.keys(tree).filter((p) => p.endsWith('.md') && p !== 'README.md').sort()).toEqual(order.map((s) => s + '.md').sort())
  for (const s of order) expect(r.blobs[tree[s + '.md']]).toMatch(/^# \S/)
})
test('在 CourseGit 上改好一篇 Wiki：合进去以后主页跟着变，签到本上多一次', async () => {
  await warm()
  const base = await loadRepos()
  const wiki = () => findRepo(repos(worldNow(), base), 'nwlug/wiki')!
  const text = (r = wiki()) => r.blobs[r.commits[r.branches.main].tree['dorm.md']]
  const from = wiki()
  const next = text().replace('路由器的管理密码改掉，别留着 admin。', '路由器的管理密码改掉，别留着 admin。改完写在便签上贴在路由器底下。')
  act('git.repo', { path: 'xz_lu/wiki', desc: '', from: 'nwlug/wiki' })
  const { commit, pack } = makeCommit(from, from.branches.main, { author: { name: '陆行舟', email: 'xz_lu@mail.nwst.edu.cn' }, date: '2026-09-21T10:05:00+08:00', message: 'dorm: 密码改完记在哪' }, { 'dorm.md': next })
  act('git.push', { repo: 'xz_lu/wiki', ref: 'refs/heads/patch-1', to: commit.hash, ...pack })
  act('git.pull', { repo: 'nwlug/wiki', n: 11, title: 'dorm: 密码改完记在哪', body: '', base: 'main', from: 'xz_lu/wiki', ref: 'patch-1' })
  expect(text()).not.toBe(next)
  expect(visits(worldNow())).toEqual([])
  game().set({ clock: T(2, '12:20') })
  expect(text()).toBe(next)
  expect(visits(worldNow())).toMatchObject([{ what: '改好了 nwlug/wiki：dorm: 密码改完记在哪' }])
})

test('《Linux 101》里公布的指纹，和真的连上去看到的一样', async () => {
  const { finger, hostKey } = await import('@/kernel/sh/keys')
  const { LINUX101 } = await import('./data/linux101')
  const text = LINUX101.find((l) => l.slug === 'ssh')!.body
  expect(text).toContain('git.lug.nwst.edu.cn    ' + finger(hostKey('10.1.8.5')))
  expect(text).toContain('shell.lug.nwst.edu.cn  ' + finger(hostKey('10.1.8.6')))
})
