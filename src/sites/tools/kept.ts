import { useState } from 'react'
import { useGame } from '@/kernel/store'

const kept = new Map<string, unknown>()
useGame.subscribe((s) => {
  if (!s.started) kept.clear()
})

/** 去别的页面抄个数再回来，填过的还在 */
export function useKept<V>(key: string, init: V) {
  const [v, setV] = useState<V>(() => (kept.has(key) ? (kept.get(key) as V) : init))
  const set = (next: V) => {
    kept.set(key, next)
    setV(next)
  }
  return [v, set] as const
}
