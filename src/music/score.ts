/**
 * 曲谱。全用简谱记：1–7 是音级，' 高八度，, 低八度，0 休止，- 延长，a/b 把一拍分两半，| 分小节。
 *
 * 动机是教室号：4 1 0 2。0 在简谱里就是休止，那一拍从头空到尾，像没被数到的那个人。
 * 直到玩家证明他出来了，这一拍才补上一个 6。
 */
export type Track = 'day' | 'night' | 'under' | 'room' | 'open' | 'halt' | 'pass'
export type Voice = 'piano' | 'mute' | 'glass' | 'bass' | 'pad'
export interface Note {
  /** 从小节开头算起的拍数 */
  at: number
  len: number
  midi: number
  vel: number
  voice: Voice
}

/** 1 = D4 */
const DO = 62
const STEP = [0, 2, 4, 5, 7, 9, 11]
export function pitch(s: string) {
  const m = /^([1-7])('*)(,*)$/.exec(s)
  if (!m) throw new Error('看不懂的音：' + s)
  return DO + STEP[+m[1] - 1] + 12 * (m[2].length - m[3].length)
}
const words = (s: string) => s.trim().split(/\s+/)

/** 一行简谱 → 每小节的音 */
export function sing(line: string): { at: number; len: number; midi: number }[][] {
  return line.split('|').map((bar) => {
    const out: { at: number; len: number; midi: number }[] = []
    words(bar).forEach((tok, beat) => {
      const parts = tok.split('/')
      parts.forEach((p, i) => {
        const at = beat + i / parts.length
        const len = 1 / parts.length
        if (p === '-') {
          if (out.length) out[out.length - 1].len += len
        } else if (p !== '0') out.push({ at, len, midi: pitch(p) })
      })
    })
    return out
  })
}

/** 和弦：低音 / 分解 / 长音 */
const CHORDS: Record<string, [string, string, string]> = {
  IV: ['4,,', '1, 6, 1 3', '6, 1 3'],
  I6: ['3,,', '1, 5, 2 3', '5, 1 2'],
  vi: ['6,,', '3, 5, 1 2', '5, 1 3'],
  V: ['5,,', '2, 5, 1 2', '5, 1 2'],
  ii: ['2,,', '6,, 4, 1 3', '4, 1 3'],
  iii: ['3,,', '7,, 5, 7, 2', '5, 7, 2'],
  I5: ['5,,', '1, 5, 2 3', '5, 1 3'],
  I: ['1,,', '5,, 3, 5, 2', '3, 5, 2'],
}
/** 夜里的分解和弦，一小节八个，按 3+3+2 走 */
const PULSE: Record<string, [string, string, string]> = {
  vi: ['6,,', '3, 6, 7, 3, 6, 7, 3, 6,', '3, 6, 1'],
  IV: ['4,,', '1, 6, 1 1, 6, 1 1, 6,', '6, 1 3'],
  ii: ['2,,', '6,, 4, 1 6,, 4, 1 6,, 4,', '4, 1 3'],
  iii: ['3,,', '7,, 6, 7, 7,, 6, 7, 7,, 6,', '7,, 3, 6,'],
}

const A = { mel: sing("4 1' 0 2' | 3' - 1' 5 | 6 - 0 2' | 5 - - - | 4 1' 0 2' | 3' 2' 1' 5 | 6 1' 2' - | 1' - - 0"), har: words('IV I6 vi V IV I6 ii V') }
const B = { mel: sing("0 3 5 6 | 5 - 3 - | 0 2 3 5 | 2 - - - | 0 3 5 1' | 7 - 5 - | 6 - 4 - | 5 - - 0"), har: words('vi IV I5 V vi iii IV V') }
/** 补全了的那一版 */
const FULL = { mel: sing("4 1' 6 2' | 3' - 1' 5 | 6 - 0 2' | 5 - - - | 4 1' 6 2' | 3' 2' 1' 5 | 6 1' 2' - | 1' - - 0"), har: A.har }
const REST = { mel: sing('0 0 0 0 | 0 0 0 0 | 0 0 0 0 | 0 0 0 0'), har: words('IV I6 vi V') }
const NIGHT = {
  mel: sing("0 0 0 0 | 3 - 2 1 | 4 1' 0 2' | - - 0 0 | 0 0 0 0 | 4 - 3 2 | 6, - - - | 0 0 0 0 | 0 0 3 5 | 6 - 5 3 | 4 1' 0 2' | 1' - - 0 | 0 0 2 4 | 6 - 4 3 | 3 - - - | 0 0 0 0"),
  har: words('vi vi IV IV ii ii iii iii vi vi IV IV ii ii iii iii'),
}
const HALT = { mel: sing("4 1' 6 2' | 3' - 1' 5 | 6 - 2' - | 1' - - - | - - - -"), har: words('IV I6 ii I I') }
const PASS = { mel: sing("4 1' 6 2' | 3' - 1' 5 | 6 - 1' - | 2' - - - | - - - -"), har: HALT.har }

type Part = { mel: ReturnType<typeof sing>; har: string[] }
const DAY: (Part | 'quiet')[] = [A, B, A, REST, 'quiet', 'quiet', B, A, REST, 'quiet', 'quiet']
const seq = (parts: (Part | 'quiet')[]) =>
  parts.flatMap((p) => (p === 'quiet' ? [null, null, null, null] : p.har.map((h, i) => ({ mel: p.mel[i], har: h, first: i === 0 }))))
const DAY_BARS = seq(DAY)
const HALT_BARS = seq([FULL, B, HALT])
const PASS_BARS = seq([FULL, B, PASS])

export const TRACKS: Record<Track, { bpm: number; gain: number; wet: number; hum?: number; echo?: number; tune?: number }> = {
  day: { bpm: 72, gain: 0.8, wet: 0.34 },
  night: { bpm: 66, gain: 0.8, wet: 0.42, echo: 0.3 },
  // 地下的乐器跟着市电走：100 Hz 当作 4，比地面高三分之一个半音
  under: { bpm: 34, gain: 1, wet: 0.7, hum: 0.55, tune: 100 / 97.9989 },
  room: { bpm: 27, gain: 0.85, wet: 0.75, hum: 1, tune: 100 / 97.9989 },
  open: { bpm: 46, gain: 0.85, wet: 0.6, hum: 0.6, tune: 100 / 97.9989 },
  halt: { bpm: 68, gain: 0.9, wet: 0.4 },
  pass: { bpm: 68, gain: 0.9, wet: 0.4 },
}

const notes = (list: string, voice: Voice, vel: number, times: number[], len: number): Note[] =>
  words(list).flatMap((p, i) => (times[i] === undefined ? [] : [{ at: times[i], len, midi: pitch(p), vel, voice }]))
const pad = (list: string, vel: number): Note[] => words(list).map((p) => ({ at: 0, len: 4, midi: pitch(p), vel, voice: 'pad' }))

/** 动机那一小节，第三拍连伴奏也让开，只剩长音 */
const HOLE = [0.5, 1.5, 3.5]
const FLOW = [0.5, 1, 2, 3]

function song(b: { mel: Part['mel'][number]; har: string }, loud: number): Note[] {
  const [low, arp, held] = CHORDS[b.har]
  const hole = b.mel.length === 3 && b.mel[1].at === 1 && b.mel[2].at === 3
  return [
    { at: 0, len: 3.6, midi: pitch(low), vel: 0.42 * loud, voice: 'bass' },
    ...notes(arp, 'piano', 0.24 * loud, hole ? HOLE : FLOW, 2),
    ...pad(held, 0.3 * loud),
    ...b.mel.map((n) => ({ ...n, vel: (n.at === 0 ? 0.62 : 0.54) * loud, voice: 'piano' as const })),
  ]
}

const glass = (line: string, vel: number, shift = 0): Note[] => sing(line)[0].map((n) => ({ ...n, midi: n.midi + shift, vel, voice: 'glass' }))
const deep = (p: string, vel: number): Note => ({ at: 0, len: 4, midi: pitch(p), vel, voice: 'bass' })

/** 第 n 小节。null 表示这首到此为止 */
export function bar(track: Track, n: number): Note[] | null {
  switch (track) {
    case 'day': {
      const b = DAY_BARS[n % DAY_BARS.length]
      return b ? song(b, 1) : []
    }
    case 'night': {
      // 16 小节有旋律，8 小节只有脉搏，4 小节停
      const k = n % 28
      if (k >= 24) return []
      const i = k % 16
      const [low, eight, held] = PULSE[NIGHT.har[i]]
      return [
        ...(i % 2 ? [] : [deep(low, 0.4)]),
        ...words(eight).map((p, j): Note => ({ at: j / 2, len: 0.5, midi: pitch(p), vel: j % 3 ? 0.2 : 0.32, voice: 'mute' })),
        ...pad(held, 0.26),
        ...(k < 16 ? NIGHT.mel[i].map((m): Note => ({ ...m, vel: 0.5, voice: 'piano' })) : []),
      ]
    }
    case 'under':
      // 没有三度，听不出是明是暗
      return [
        [deep('4,,', 0.3)],
        glass("4 - 1' -", 0.3),
        glass("0 - 2' -", 0.26),
        [],
        [deep('1,', 0.24)],
        glass("2' - 1' -", 0.24),
        glass('0 - 4 -', 0.26),
        [],
        [deep('4,,', 0.3)],
        glass("4 - 1' -", 0.24, -12),
        glass("0 - 2' -", 0.22, -12),
        [],
      ][n % 12]
    case 'room':
      if (n === 0) return []
      return [glass("4 1' 0 2'", 0.42), [], [deep('4,,', 0.34), ...glass("4 1' 0 2'", 0.32, -12)], []][(n - 1) % 4]
    case 'open': {
      const i = n % 8
      const [low, , held] = CHORDS[FULL.har[i]]
      return [
        deep(low, 0.4),
        ...pad(held, 0.36),
        ...FULL.mel[i].map((m): Note => ({ ...m, vel: 0.5, voice: 'piano' })),
        ...(i % 4 ? [] : FULL.mel[i].map((m): Note => ({ ...m, midi: m.midi + 12, vel: 0.13, voice: 'glass' }))),
      ]
    }
    default: {
      const bars = track === 'halt' ? HALT_BARS : PASS_BARS
      const b = bars[n]
      if (!b) return null
      const out = song(b, n >= bars.length - 2 ? 0.8 : 1)
      // 停掉，曲子回到 1；留着，最后停在 2 上，由她的音色来唱
      return track === 'pass' && n >= bars.length - 2 ? out.map((x) => (x.midi >= pitch("1'") ? { ...x, voice: 'glass' as const } : x)) : out
    }
  }
}
