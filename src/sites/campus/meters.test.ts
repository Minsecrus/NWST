import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { at, energy, entries, level, METERS, meterOf, VENT } from './meters'

const now = T(1, '10:00')
test('排风亭支路：9 月 3 日凌晨前 0.4，之后 2.1，没有下级支路', () => {
  const m = meterOf(VENT)!
  expect(level(m, at('2026-09-01 12:00'), now, undefined)).toBeCloseTo(0.4, 1)
  expect(level(m, now, now, undefined)).toBeCloseTo(2.1, 1)
  expect(m.subs).toEqual([])
  expect(entries(m, now, undefined)[0]).toMatchObject({ change: '0.4 → 2.1 kW' })
})
test('3 号楼四层跳闸，整个西区公寓只掉一点，隔壁楼不受影响', () => {
  const [before, during] = [at('2026-09-05 13:00'), at('2026-09-05 13:20')]
  const drop = (id: string) => 1 - level(meterOf(id)!, during, now, undefined) / level(meterOf(id)!, before, now, undefined)
  expect(drop('W0330')).toBeLessThan(0.12)
  expect(level(meterOf('W0330')!, during, now, undefined)).toBeGreaterThan(80)
  expect(drop('W0330-3')).toBeGreaterThan(0.1)
  expect(entries(meterOf('W0330')!, now, undefined).some((e) => e.note === '3 号楼四层过载跳闸')).toBe(true)
  expect(entries(meterOf('W0330-4')!, now, undefined)).toEqual([])
})
test('支路加起来等于总表', () => {
  for (const m of METERS.filter((x) => x.subs.length)) {
    const sum = m.subs.reduce((n, s) => n + level(meterOf(s.id)!, now, now, undefined), 0)
    expect(sum / level(m, now, now, undefined), m.name).toBeCloseTo(1, 5)
  }
  expect(energy(meterOf('E0101')!, 0, 600, now, undefined)).toBeGreaterThan(0)
})
test('新生 8 月 22 日入住，公寓用电从那天涨上去', () => {
  const m = meterOf('E0130')!
  expect(level(m, at('2026-08-23 21:00'), now, undefined)).toBeGreaterThan(3 * level(m, at('2026-08-20 21:00'), now, undefined))
})
