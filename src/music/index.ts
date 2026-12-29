import { useSyncExternalStore } from 'react'
import { curUrl, game, useGame, type Save } from '@/kernel/store'
import { parseUrl } from '@/kernel/url'
import { onMinimize } from '@/shell/frame'
import type { Track } from './score'
import { Deck, mixer } from './synth'

/** 此刻该放哪一首。null 是故意安静。 */
export function pick(s: Pick<Save, 'flags' | 'clock' | 'net' | 'tabs' | 'active'>): Track | null {
  const f = s.flags
  // 灯灭之后一直静着，等她问完最后一句，三个人往食堂跑的时候再响
  if (f.ending) return f.home || f.timeout ? (f.ending === 'HALT' ? 'halt' : 'pass') : null
  if (s.net === 'lab') return f['lab.choice'] ? null : f['lab.checkout'] ? 'open' : 'room'
  const tab = s.tabs.find((t) => t.id === s.active)
  // 她发来“今晚别下去”以后，地下的声音就跟到地面上来了
  if (f.warned || (tab && parseUrl(curUrl(tab)).host === '10.4.0.2')) return 'under'
  const min = s.clock % 1440
  return min >= 18 * 60 || min < 6 * 60 ? 'night' : 'day'
}

const KEY = 'nwst-sound'
const listeners = new Set<() => void>()
let on = typeof localStorage === 'undefined' || localStorage.getItem(KEY) !== 'off'
export const useSound = () => useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => on)
/** 开关和存档分开记，重新开始不会把声音又打开 */
export function toggleSound() {
  on = !on
  localStorage.setItem(KEY, on ? 'on' : 'off')
  listeners.forEach((f) => f())
}

const VOL = 'nwst-volume'
let volume = typeof localStorage === 'undefined' ? 1 : Number(localStorage.getItem(VOL) ?? 1)
/** 0–1，和开关一样不进存档 */
export const useVolume = () => useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => volume)
export function setVolume(v: number) {
  volume = v
  localStorage.setItem(VOL, String(v))
  listeners.forEach((f) => f())
}

const AHEAD = 2.5

/** 跟着存档换曲子，返回停止函数 */
export function startMusic() {
  if (typeof AudioContext === 'undefined') return () => {}
  const ctx = new AudioContext({ latencyHint: 'playback' })
  const bus = mixer(ctx)
  let deck: Deck | undefined
  let want: Track | null | undefined

  const change = () => {
    // 听感上接近匀速
    bus.out.gain.setTargetAtTime(volume ** 2, ctx.currentTime, 0.05)
    const now = on ? pick(game()) : null
    if (now === want) return
    const t = ctx.currentTime
    // 证明他出来了的那一刻要接得快；其他时候慢慢过渡
    const quick = now === 'open' || !on
    deck?.stop(t, quick ? 1.5 : 4)
    deck = now ? new Deck(ctx, bus, now, t + (want ? (quick ? 1 : 2.5) : 0.4), quick ? 1 : 4) : undefined
    want = now
  }
  let minimized = false
  const away = () => document.hidden || minimized
  const awake = () => {
    if (away()) void ctx.suspend()
    else if (on || deck) void ctx.resume()
  }
  const tick = () => {
    if (!away()) deck?.fill(ctx.currentTime + AHEAD)
  }
  change()
  tick()
  const off = [useGame.subscribe(change), (listeners.add(change), () => void listeners.delete(change))]
  const timer = setInterval(tick, 400)
  document.addEventListener('visibilitychange', awake)
  off.push(onMinimize((m) => ((minimized = m), awake())))
  // 有的浏览器要等到下一次点击才肯出声
  document.addEventListener('pointerdown', awake)
  return () => {
    off.forEach((f) => f())
    clearInterval(timer)
    document.removeEventListener('visibilitychange', awake)
    document.removeEventListener('pointerdown', awake)
    deck?.stop(ctx.currentTime, 0.6)
    setTimeout(() => void ctx.close(), 900)
  }
}
