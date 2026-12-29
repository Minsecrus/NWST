import { beforeEach, expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { SITES } from '@/sites/registry'
import { act, worldNow } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { online, sessions, stays, usage } from './access'
import { DNS, subnetOf, SUBNETS } from './data'
import { plan, type Line } from './net'
import { NOTICES } from './notices'
import { checkPrefix } from './self'
import { nowOf } from './status'
import nic, { faultOf, ipsOf, openFault, prefixOf, serialFor, vpnOf } from './world'

const at = (clock: number) => game().set({ clock, cap: clock + 600 })
const mails = () => nic.mails!(worldNow()).filter((m) => m.at <= game().clock)
beforeEach(() => {
  game().reset()
  at(T(1, '10:00'))
})
const fault = (what: '没有反应' | '上不了网' = '没有反应') => act('nic.fault', { no: 'WL1', place: '东区学生公寓 9 号楼 412', port: 'E9-412-2', what, since: '今天', note: '', visit: '2026-09-21 14:30' })

test('报修：提交、受理、派工、上门、完成、评价', () => {
  const a = fault()
  expect(faultOf(worldNow(), a).state).toBe('待受理')
  expect(openFault(worldNow(), a.place, a.port)?.id).toBe(a.id)
  at(T(1, '10:30'))
  expect(faultOf(worldNow(), a).state).toBe('已受理')
  at(T(1, '11:00'))
  expect(faultOf(worldNow(), a).state).toBe('已派工')
  at(T(1, '17:00'))
  const f = faultOf(worldNow(), a)
  expect(f.state).toBe('已完成')
  expect(openFault(worldNow(), a.place, a.port)).toBeUndefined()
  expect(mails().map((m) => m.subject.split('：')[0])).toEqual(['报修已提交', '报修已派工', '报修已完成'])
  act('nic.rate', { fault: a.id, good: false, note: '还是断' })
  expect(faultOf(worldNow(), a).state).not.toBe('已完成')
  at(T(3, '12:00'))
  expect(faultOf(worldNow(), a).state).toBe('已完成')
  act('nic.rate', { fault: a.id, good: true, note: '' })
  expect(faultOf(worldNow(), a).state).toBe('已关闭')
})

test('报修：能远程解决的不上门；撤销以后不再来信', () => {
  const a = fault('上不了网')
  at(T(1, '12:00'))
  expect(faultOf(worldNow(), a).steps.some((s) => s.what === '到场')).toBe(false)
  expect(faultOf(worldNow(), a).state).toBe('已完成')
  const b = act('nic.fault', { no: 'WL2', place: 'x', port: 'y', what: '网口坏了', since: '今天', note: '', visit: '2026-09-22 09:00' })
  act('nic.unfault', { fault: b.id })
  at(T(3, '12:00'))
  expect(faultOf(worldNow(), b).state).toBe('已撤销')
  expect(mails().filter((m) => m.subject.includes('WL2')).map((m) => m.subject.split('：')[0])).toEqual(['报修已提交', '报修已撤销'])
})

test('VPN：立即开通，重新签发换序列号，停用作废', () => {
  act('nic.vpn', { on: true, use: '其他', serial: serialFor(0) })
  expect(vpnOf(worldNow())?.serial).toBe(serialFor(0))
  expect(mails()[0].files![0].text).toContain(serialFor(0))
  expect(serialFor(0)).not.toBe(serialFor(1))
  act('nic.vpn', { on: false, use: '其他', serial: serialFor(0) })
  expect(vpnOf(worldNow())).toBeUndefined()
})

test('邮箱前缀：校验、只有一次、撤回', () => {
  for (const s of ['abc', 'Lu_X', '12345', 'noc', 'cy_ops', 'xz_lu', 'fermi_bike']) expect(checkPrefix(s), s).not.toBe('')
  expect(checkPrefix('luxz_26')).toBe('')
  const a = act('nic.prefix', { to: 'luxz_26' })
  at(prefixOf(worldNow())!.passed)
  expect(mails().at(-1)!.body).toContain('luxz_26@mail.nwst.edu.cn')
  act('nic.unprefix', { prefix: a.id })
  expect(prefixOf(worldNow())).toBeUndefined()
})

test('固定地址：宿舍不给，课程项目要有教师邮箱', () => {
  const ask = (use: string, teacher: string) => act('nic.ip', { use, place: '五教 5304', mac: '00:11:22:33:44:55', until: '2027-01-10', teacher })
  ask('宿舍电脑', '')
  ask('课程项目或科研', '')
  ask('课程项目或科研', 'zxan@nwst.edu.cn')
  const [a, b, c] = ipsOf(worldNow()).map((x) => x.v)
  expect([a.ip, b.ip]).toEqual([undefined, undefined])
  expect(subnetOf(c.ip!)?.use).toContain('学院')
})

test('在线设备：下线放出名额，本机除外；手机换个地方又连上', () => {
  expect(online(worldNow()).map((d) => d.dev.id)).toEqual(['pc', 'phone', 'old', 'pad'])
  act('nic.kick', { dev: 'old' })
  act('nic.kick', { dev: 'phone' })
  expect(online(worldNow()).map((d) => d.dev.id)).toEqual(['pc', 'pad'])
  at(T(1, '15:00'))
  expect(online(worldNow()).map((d) => d.dev.id)).toEqual(['pc', 'phone', 'pad'])
  expect(online(worldNow())[0].place).toBe('第五教学楼三层')
})

test('接入记录跟着课表走；周四晚上地下那一段是空的', () => {
  at(T(2, '23:00'))
  const mon = stays(worldNow(), T(1, '00:00'))
  expect(mon.map((s) => s.place)).toContain('第二教学楼一层')
  mon.forEach((s, i) => i && expect(s.from).toBeGreaterThan(mon[i - 1].to))
  at(T(4, '21:08'))
  const thu = sessions(worldNow(), T(4, '00:00'))
  expect(thu.filter((s) => s.dev.id === 'phone' && s.from < T(4, '21:00') && (s.to ?? 9e9) > T(4, '19:21'))).toEqual([])
  expect(thu.find((s) => s.ip === LAB.oldIp)?.place).toBe('有线，端口未登记')
  // 还没去的时候看不到
  at(T(4, '18:00'))
  expect(sessions(worldNow(), T(4, '00:00')).some((s) => s.ip === LAB.oldIp)).toBe(false)
  expect(usage(worldNow(), 40).at(-1)!.date).toBe('2026-08-22')
})

const run = (...a: Parameters<typeof plan>) => {
  const r = plan(...a)
  return typeof r === 'string' ? r : (r as Line[]).map((l) => l[1]).join('\n')
}
test('诊断：常见写法都有合理结果', () => {
  for (const s of ['jw.nwst.edu.cn', 'http://jw.nwst.edu.cn/timetable', 'JW', 'jw.nwst.edu.cn:443', 'jw。nwst。edu。cn']) expect(run('ping', s, '', false), s).toContain('4 received')
  expect(run('ping', LAB.host, '', false)).toContain('0% packet loss')
  expect(run('ping', LAB.host, '', true)).toContain('100% packet loss')
  expect(run('ping', '10.4.0.12', '', false)).toContain('100% packet loss')
  expect(run('ping', '10.99.1.1', '', false)).toContain('Net Unreachable')
  expect(run('ping', 'baidu.com', '', false)).toMatch(/^仅支持校内/)
  expect(run('ping', '10.4.0', '', false)).toMatch(/^地址格式/)
  expect(run('ping', 'legacy-mid-02', '', false)).toContain('Name or service not known')
  expect(run('port', `${LAB.host}:${LAB.port}`, '', false)).toContain('开放')
  expect(run('port', LAB.host, '22，4102', false).split('\n').filter((l) => /tcp {2}/.test(l))).toEqual(['22/tcp  关闭，拒绝连接', '4102/tcp  开放'])
  expect(run('port', 'jw', '', false)).toBe('请输入端口。')
  expect(run('dns', '108.nwst.edu.cn', '', false)).toContain('canonical name = next.108.nwst.edu.cn.')
  expect(run('dns', '10.1.2.8', '', false)).toContain('name = jw.nwst.edu.cn.')
  expect(run('dns', 'mail.nwst.edu.cn', '', false)).toContain('mail exchanger')
  expect(run('dns', 'd04.nwst.edu.cn', '', false)).toContain('NXDOMAIN')
})

test('每个能打开的网站都解析得到，归档里的地址都有登记', () => {
  for (const h of Object.keys(SITES)) if (h.endsWith('nwst.edu.cn')) expect(DNS[h], h).toBeTruthy()
  for (const ip of ['10.12.3.20', '10.21.6.11', '10.7.19.5', '10.22.8.9', '10.31.0.88', '10.40.2.61', ...Object.values(DNS)]) expect(subnetOf(ip), ip).toBeTruthy()
  expect(new Set(SUBNETS.map((s) => s.cidr)).size).toBe(SUBNETS.length)
})

test('公告和状态按时间出现', () => {
  NOTICES.forEach((n, i) => i && expect(clockOf(NOTICES[i - 1].at)).toBeGreaterThan(clockOf(n.at)))
  expect(nowOf('邮箱', T(2, '13:30'))?.state).toBe('变慢')
  expect(nowOf('邮箱', T(2, '14:30'))).toBeUndefined()
})
