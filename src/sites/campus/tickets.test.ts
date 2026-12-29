import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { VENT_TICKET } from './ticket'
import { board } from './tickets'

const vent = (clock: number, flags: Record<string, unknown> = {}) => board({ clock, flags }).find((t) => t.no === VENT_TICKET)!

test('排风亭工单：催之前挂着，催过派单，周四到场，两个结局写法不同', () => {
  expect(vent(T(1, '10:00'))).toMatchObject({ state: '待派单', reply: '未超告警阈值，暂缓' })
  expect(vent(T(3, '16:10'), { ticketBooked: true })).toMatchObject({ state: '已派单', reply: '9 月 24 日 19:00 上门，报修人补充：沈念' })
  const on = vent(T(4, '19:20'), { ticketBooked: true })
  expect(on.state).toBe('处理中')
  expect(on.steps.at(-1)).toEqual(['2026-09-24 19:00', '运行科', '到场，检修口已开', '处理中', '运行科到场，检修口已开'])
  const halt = vent(T(4, '21:08'), { ticketBooked: true, ending: 'HALT' })
  expect(halt.state).toBe('已完成')
  expect(halt.steps.at(-1)!.slice(0, 3)).toEqual(['2026-09-24 20:55', '运行科', '下去看过，风机已停，支路回到 0.4 kW。检修口已锁。'])
  const pass = vent(T(4, '21:08'), { ticketBooked: true, ending: 'PASS' })
  expect(pass.steps.at(-1)![2]).toBe('设备正常，风机随机柜运行，不是故障。检修口已锁。')
})

test('别的单也往前走，没到时间的不出现', () => {
  const of = (clock: number, no: string) => board({ clock, flags: {} }).find((t) => t.no === no)
  expect(of(T(1, '10:00'), 'WX20260922011')).toBeUndefined()
  expect(of(T(1, '10:00'), 'WX20260918013')?.state).toBe('处理中')
  expect(of(T(4, '17:40'), 'WX20260918013')?.state).toBe('已完成')
  expect(of(T(4, '17:40'), 'WX20260923005')?.state).toBe('已完成')
})
