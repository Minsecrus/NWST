import { expect, test } from 'vitest'
import { T } from '@/kernel/clock'
import { pick } from './index'
import { bar, pitch, sing, TRACKS, type Track } from './score'
import { glassTone, piano } from './synth'

const all = Object.keys(TRACKS) as Track[]
const mel = (track: Track, n: number, voice: string) => bar(track, n)!.filter((x) => x.voice === voice)

test('简谱读得对', () => {
  expect(pitch('1')).toBe(62)
  expect(pitch("2'")).toBe(76)
  expect(pitch('4,,')).toBe(43)
  expect(sing("4 1' 0 2' | 3 - 5/6 0")).toEqual([
    [{ at: 0, len: 1, midi: 67 }, { at: 1, len: 1, midi: 74 }, { at: 3, len: 1, midi: 76 }],
    [{ at: 0, len: 2, midi: 66 }, { at: 2, len: 0.5, midi: 69 }, { at: 2.5, len: 0.5, midi: 71 }],
  ])
})

test('第三拍一直空着，补录离场之后才有音', () => {
  // 地面的主题、夜里、地下：4 1 _ 2，连伴奏也不落在这一拍上
  expect(mel('day', 0, 'piano').some((x) => x.at >= 2 && x.at < 3)).toBe(false)
  expect(mel('night', 2, 'piano').map((x) => x.at)).toEqual([0, 1, 3])
  expect(mel('room', 1, 'glass').map((x) => x.at)).toEqual([0, 1, 3])
  expect(mel('open', 0, 'piano').map((x) => [x.at, x.midi])).toEqual([[0, 67], [1, 74], [2, 71], [3, 76]])
})

test('每首都能一直排下去，结局两首会自己结束', () => {
  for (const t of all) {
    let n = 0
    while (n < 400) {
      const b = bar(t, n)
      if (!b) break
      for (const x of b) {
        expect(x.at).toBeGreaterThanOrEqual(0)
        expect(x.at).toBeLessThan(4)
        expect(x.midi).toBeGreaterThan(35)
        expect(x.midi).toBeLessThan(92)
        expect(x.vel).toBeLessThanOrEqual(0.7)
      }
      n++
    }
    expect(n).toBe(t === 'halt' || t === 'pass' ? 21 : 400)
  }
  const top = (t: Track) => Math.max(...bar(t, 19)!.map((x) => x.midi))
  expect(top('halt')).toBe(pitch("1'"))
  expect(top('pass')).toBe(pitch("2'"))
})

test('换曲子跟着剧情走', () => {
  const s = (flags: object, clock = T(1, '10:00'), net: 'wlan' | 'lab' = 'wlan', url = 'jw.nwst.edu.cn') =>
    pick({ flags: flags as Record<string, unknown>, clock, net, tabs: [{ id: 'a', hist: [url], pos: 0, title: '', rev: 0 }], active: 'a' })
  expect(s({})).toBe('day')
  expect(s({}, T(2, '19:30'))).toBe('night')
  expect(s({}, T(3, '00:40'))).toBe('night')
  expect(s({}, T(3, '00:40'), 'wlan', '10.4.0.2:4102')).toBe('under')
  expect(s({ warned: true }, T(4, '17:40'))).toBe('under')
  expect(s({ warned: true }, T(4, '19:30'), 'lab')).toBe('room')
  expect(s({ 'lab.checkout': true }, T(4, '19:40'), 'lab')).toBe('open')
  expect(s({ 'lab.choice': 'HALT' }, T(4, '19:50'), 'lab')).toBe(null)
  expect(s({ ending: 'HALT', replied: true })).toBe(null)
  expect(s({ ending: 'HALT', home: true })).toBe('halt')
  expect(s({ ending: 'PASS', timeout: true })).toBe('pass')
})

test('音色有始有终，不会爆音', () => {
  for (const f of [73, 196, 294, 660, 1319])
    for (const d of [piano(f, 24000), glassTone(f, 24000)]) {
      expect(d.every(Number.isFinite)).toBe(true)
      expect(d.reduce((m, v) => Math.max(m, Math.abs(v)), 0)).toBeLessThan(1.1)
      expect(Math.abs(d[0])).toBeLessThan(0.01)
      expect(Math.abs(d[d.length - 1])).toBeLessThan(0.001)
    }
})
