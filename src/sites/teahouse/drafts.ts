import { game } from '@/kernel/store'
import type { World } from '@/world/ledger'
import type { Board } from './data'

/** 写到一半的东西。主题的键是 n 加数字，回帖的键是帖子编号。不算流水账，删了就没了 */
export interface Draft {
  board: Board
  title: string
  text: string
  at: number
}
const KEY = 'tea.drafts'
export const drafts = (w: Pick<World, 'flags'>): Record<string, Draft> => (w.flags[KEY] as Record<string, Draft> | undefined) ?? {}
export function keepDraft(id: string, d: Omit<Draft, 'at'> | undefined) {
  const g = game()
  const { [id]: _, ...rest } = drafts(g)
  g.set({ flags: { ...g.flags, [KEY]: d && (d.title.trim() || d.text.trim()) ? { ...rest, [id]: { ...d, at: g.clock } } : rest } })
}
export function newDraftId() {
  let n = 1
  const all = drafts(game())
  while (all['n' + n]) n++
  return 'n' + n
}
