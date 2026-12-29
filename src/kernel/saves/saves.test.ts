import { expect, test } from 'vitest'
import { parts } from '@/world/parts'
import { worldNow } from '@/world/ledger'
import { inbox } from '@/world/mail'
import { taken } from '@/world/courses'
import { game } from '../store'
import type { Save } from '../store'
import v111 from './v1.1.1.json'

/** 1.1.1 玩到第二幕末尾的真存档，那时还没有流水账和历史记录 */
test('1.1.1 的存档读进来，各站照常能推出状态', () => {
  game().reset()
  game().set(v111.state as unknown as Partial<Save>)
  const w = worldNow()
  expect(w.acts).toEqual([])
  expect(game().visits).toEqual([])
  expect(inbox(w).length).toBeGreaterThan(5)
  expect(taken(w).length).toBeGreaterThan(5)
  for (const p of parts) {
    p.mails?.(w)
    p.txns?.(w)
    for (const b of p.beats ?? []) b.when(game())
  }
  expect(game().flags.sheets).toBe(true)
})
