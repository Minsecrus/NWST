import { bar, TRACKS, type Note, type Track } from './score'

/** 一根衰减的弦：y[n] = 2r·cosω·y[n-1] − r²·y[n-2]，比逐点算 sin 快得多 */
function ring(out: Float32Array, rate: number, freq: number, amp: number, tau: number) {
  if (freq > rate * 0.45) return
  const w = (2 * Math.PI * freq) / rate
  const r = Math.exp(-1 / (tau * rate))
  const c = 2 * r * Math.cos(w)
  const d = r * r
  let y1 = 0
  let y2 = -Math.sin(w) / r
  const end = Math.min(out.length, Math.ceil(tau * 9 * rate))
  for (let i = 0; i < end; i++) {
    const y = c * y1 - d * y2
    out[i] += y * amp
    y2 = y1
    y1 = y
  }
}
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
function finish(out: Float32Array, rate: number, attack: number) {
  const a = Math.round(attack * rate)
  for (let i = 0; i < a; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / a)
  const z = Math.round(0.08 * rate)
  for (let i = 0; i < z; i++) out[out.length - 1 - i] *= i / z
  let peak = 0
  for (const v of out) peak = Math.max(peak, Math.abs(v))
  for (let i = 0; i < out.length; i++) out[i] /= peak
  return out
}

/** 垫了毛毡的立式钢琴：泛音略微偏高，高的先灭，两根弦差一点点 */
export function piano(freq: number, rate: number) {
  const tau = 1.5 * (220 / freq) ** 0.5
  const out = new Float32Array(Math.ceil(Math.min(8, tau * 5) * rate))
  for (let n = 1; n <= 12; n++) {
    const f = n * freq * Math.sqrt(1 + 0.0004 * n * n)
    const amp = n ** -1.5 * Math.exp(-0.16 * n) * Math.abs(Math.sin((Math.PI * n) / 7.6))
    const t = tau / (1 + 0.42 * (n - 1))
    ring(out, rate, f, amp * 0.72, t * 0.55)
    ring(out, rate, f * 1.0005, amp * 0.28, t * 1.5)
  }
  finish(out, rate, 0.005)
  // 琴槌碰弦的一声闷响
  const rand = rng(Math.round(freq * 10))
  let low = 0
  for (let i = 0; i < 0.05 * rate; i++) {
    low += 0.06 * (rand() * 2 - 1 - low)
    out[i] += low * 0.22 * Math.exp(-i / (0.012 * rate)) * Math.min(1, i / (0.002 * rate))
  }
  return out
}

/** 她的声音：太干净的玻璃音 */
export function glassTone(freq: number, rate: number) {
  const out = new Float32Array(Math.ceil(9 * rate))
  ring(out, rate, freq, 1, 2)
  ring(out, rate, freq * 1.0012, 0.5, 2.4)
  ring(out, rate, freq * 2.756, 0.1, 0.7)
  ring(out, rate, freq * 5.404, 0.03, 0.22)
  return finish(out, rate, 0.05)
}

const cache = new Map<string, AudioBuffer>()
function sample(kind: 'piano' | 'glass', freq: number, rate: number) {
  const key = kind + freq.toFixed(2) + '@' + rate
  let b = cache.get(key)
  if (!b) {
    const data = (kind === 'piano' ? piano : glassTone)(freq, rate)
    b = new AudioBuffer({ length: data.length, sampleRate: rate, numberOfChannels: 1 })
    b.getChannelData(0).set(data)
    cache.set(key, b)
  }
  return b
}

const halls = new Map<number, AudioBuffer>()
/** 混响：一段越往后越闷的噪声 */
function hall(rate: number) {
  let b = halls.get(rate)
  if (b) return b
  b = new AudioBuffer({ length: Math.ceil(3.4 * rate), sampleRate: rate, numberOfChannels: 2 })
  for (const ch of [0, 1]) {
    const d = b.getChannelData(ch)
    const rand = rng(41 + ch)
    let low = 0
    for (let i = Math.round(0.016 * rate); i < d.length; i++) {
      const t = i / rate
      low += (0.5 * Math.exp(-t * 1.3) + 0.03) * (rand() * 2 - 1 - low)
      d[i] = low * Math.exp(-t / 0.5) * Math.min(1, (d.length - i) / (0.2 * rate))
    }
  }
  halls.set(rate, b)
  return b
}

let hums: AudioBuffer | undefined
/** 市电的嗡嗡声：50 Hz 和它的倍频，各自慢慢起伏，加一点风扇。20 秒正好首尾相接 */
function mains(rate: number) {
  if (hums?.sampleRate === rate) return hums
  const b = (hums = new AudioBuffer({ length: 20 * rate, sampleRate: rate, numberOfChannels: 2 }))
  const [L, R] = [b.getChannelData(0), b.getChannelData(1)]
  const parts = [[50, 0.3, 1], [100, 1, 2], [150, 0.34, 3], [200, 0.3, 2], [300, 0.09, 5], [400, 0.04, 3]]
  parts.forEach(([f, g, slow], k) => {
    const w = (2 * Math.PI * f) / rate
    const v = (2 * Math.PI * slow) / b.length
    for (let i = 0; i < b.length; i++) {
      const y = g * (1 + 0.3 * Math.sin(v * i + k)) * Math.sin(w * i)
      L[i] += y
      R[i] += y
    }
  })
  for (const d of [L, R]) {
    const rand = rng(d === L ? 7 : 8)
    // 滤波器先空转一圈尾巴，接口处才平
    const n = Array.from({ length: 4000 }, () => rand() * 2 - 1)
    let low = 0
    for (const x of n) low += 0.035 * (x - low)
    for (let i = 0; i < d.length; i++) {
      low += 0.035 * ((i < d.length - 4000 ? rand() * 2 - 1 : n[i - d.length + 4000]) - low)
      d[i] += low * 0.8
    }
  }
  return b
}

/** 总线：干声、混响、限幅 */
export function mixer(ctx: BaseAudioContext) {
  const limit = new DynamicsCompressorNode(ctx, { threshold: -9, knee: 6, ratio: 12, attack: 0.004, release: 0.25 })
  const dry = new GainNode(ctx, { gain: 0.65 })
  const wet = new ConvolverNode(ctx, { buffer: hall(ctx.sampleRate) })
  dry.connect(limit)
  wet.connect(new GainNode(ctx, { gain: 0.65 })).connect(limit)
  const out = new GainNode(ctx)
  limit.connect(out).connect(ctx.destination)
  return { dry, wet, out }
}

/** 一首曲子的一次播放 */
export class Deck {
  private out: GainNode
  private echo?: DelayNode
  private alive: AudioScheduledSourceNode[] = []
  private n = 0
  private next: number
  private spec
  done = false

  constructor(private ctx: BaseAudioContext, bus: ReturnType<typeof mixer>, readonly track: Track, at: number, fade: number) {
    const s = (this.spec = TRACKS[track])
    this.next = at + 0.15
    this.out = new GainNode(ctx, { gain: 0 })
    this.out.gain.setValueAtTime(0, at)
    this.out.gain.linearRampToValueAtTime(s.gain, at + fade)
    this.out.connect(bus.dry)
    const send = new GainNode(ctx, { gain: s.wet })
    this.out.connect(send).connect(bus.wet)
    if (s.echo) {
      const d = (this.echo = new DelayNode(ctx, { maxDelayTime: 4, delayTime: 90 / s.bpm }))
      const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 1300 })
      const g = new GainNode(ctx, { gain: s.echo })
      d.connect(f).connect(g).connect(this.out)
      g.connect(d)
    }
    if (s.hum) this.hum(s.hum, at)
  }

  private hum(level: number, at: number) {
    const s = new AudioBufferSourceNode(this.ctx, { buffer: mains(this.ctx.sampleRate), loop: true })
    s.connect(new GainNode(this.ctx, { gain: level * 0.026 })).connect(this.out)
    this.start(s, at)
  }
  private start(s: AudioScheduledSourceNode, at: number, stop?: number) {
    s.start(at)
    if (stop !== undefined) s.stop(stop)
    this.alive.push(s)
    s.onended = () => (this.alive = this.alive.filter((x) => x !== s))
  }

  /** 把 until 之前开头的小节都排进去 */
  fill(until: number) {
    const beat = 60 / this.spec.bpm
    while (!this.done && this.next < until) {
      const notes = bar(this.track, this.n)
      if (!notes) {
        this.done = true
        return
      }
      const rand = rng(this.n * 131 + this.track.length)
      for (const x of notes) {
        // 人弹的，不会正好踩在格子上
        const loose = x.voice === 'pad' || x.voice === 'bass' ? 0 : rand() * 0.018
        this.note(x, this.next + x.at * beat + loose, x.len * beat, x.vel * (0.92 + rand() * 0.16))
      }
      this.n++
      this.next += 4 * beat
    }
  }

  private note(x: Note, t: number, len: number, vel: number) {
    const { ctx } = this
    const freq = 440 * 2 ** ((x.midi - 69) / 12) * (this.spec.tune ?? 1)
    const g = new GainNode(ctx, { gain: 0 })
    const pan = new StereoPannerNode(ctx, { pan: x.voice === 'bass' ? 0 : Math.max(-0.5, Math.min(0.5, (x.midi - 64) / 40)) })
    g.connect(pan).connect(this.out)
    if (x.voice === 'pad') {
      const f = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420, Q: 0.3 })
      f.frequency.automationRate = 'k-rate'
      f.frequency.setValueAtTime(320, t)
      f.frequency.linearRampToValueAtTime(620, t + len * 0.6)
      f.frequency.linearRampToValueAtTime(360, t + len + 2)
      f.connect(g)
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(vel * 0.075, t + Math.min(1.6, len / 2))
      g.gain.setValueAtTime(vel * 0.075, t + len - 0.2)
      g.gain.linearRampToValueAtTime(0, t + len + 1.8)
      for (const cents of [-6, 5]) {
        const o = new OscillatorNode(ctx, { type: 'sawtooth', frequency: freq, detune: cents })
        o.connect(f)
        this.start(o, t, t + len + 1.9)
      }
      return
    }
    if (x.voice === 'bass') {
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(vel * 0.3, t + 0.05)
      g.gain.setTargetAtTime(0, t + 0.05, len * 0.42)
      for (const [k, a] of [[1, 1], [2, 0.28], [3, 0.07]]) {
        const o = new OscillatorNode(ctx, { frequency: freq * k })
        o.connect(new GainNode(ctx, { gain: a })).connect(g)
        this.start(o, t, t + len * 2.6)
      }
      return
    }
    const buffer = sample(x.voice === 'glass' ? 'glass' : 'piano', freq, ctx.sampleRate)
    const s = new AudioBufferSourceNode(ctx, { buffer })
    const f = new BiquadFilterNode(ctx, { type: 'lowpass', Q: 0.2, frequency: x.voice === 'mute' ? 700 : 700 + vel * 4200 })
    s.connect(f).connect(g)
    const level = vel * { piano: 0.42, mute: 0.5, glass: 0.3 }[x.voice]
    g.gain.setValueAtTime(level, t)
    if (x.voice === 'mute') g.gain.setTargetAtTime(0, t + 0.02, 0.13)
    if (this.echo && x.voice === 'piano') g.connect(this.echo)
    this.start(s, t, x.voice === 'mute' ? t + 1 : undefined)
  }

  /** 淡出，然后停掉还没响完的 */
  stop(at: number, fade: number) {
    this.done = true
    const g = this.out.gain
    if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(at)
    else g.cancelScheduledValues(at)
    g.linearRampToValueAtTime(0, at + fade)
    for (const s of this.alive) s.stop(at + fade + 0.1)
  }
}
