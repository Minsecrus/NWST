import { useSyncExternalStore } from 'react'
import { curUrl, game } from '@/kernel/store'
import { parseUrl } from '@/kernel/url'

/** 浏览器自己的设置。和存档分开，重新开始也还在 */
export interface Prefs {
  /** 每个站各记各的缩放百分比 */
  zoom: Record<string, number>
  /** 显示书签栏 */
  bar: boolean
  /** 新标签页列出常去的网站 */
  often: boolean
  /** 新消息弹出提醒 */
  toast: boolean
}
const KEY = 'nwst-prefs'
const read = (): Prefs => {
  const base: Prefs = { zoom: {}, bar: true, often: true, toast: true }
  try {
    return { ...base, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return base
  }
}
let prefs = typeof localStorage === 'undefined' ? { zoom: {}, bar: true, often: true, toast: true } : read()
const listeners = new Set<() => void>()
export const usePrefs = () => useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => prefs)
export function setPrefs(p: Partial<Prefs>) {
  prefs = { ...prefs, ...p }
  localStorage.setItem(KEY, JSON.stringify(prefs))
  listeners.forEach((f) => f())
}

const STEPS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200]
/** 当前站点放大一档、缩小一档，0 是还原 */
export function zoomBy(d: -1 | 0 | 1) {
  const g = game()
  const host = parseUrl(curUrl(g.tabs.find((t) => t.id === g.active)!)).host
  const { [host]: now = 100, ...rest } = prefs.zoom
  const next = d ? STEPS[Math.max(0, Math.min(STEPS.length - 1, STEPS.indexOf(now) + d))] : 100
  setPrefs({ zoom: next === 100 ? rest : { ...rest, [host]: next } })
}
