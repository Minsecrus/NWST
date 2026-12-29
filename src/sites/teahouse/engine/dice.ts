/** 同一句话在同一时刻发出去，得到的反应永远一样。种子就是内容加时间 */
export interface Dice {
  /** 0 到 1 */
  (): number
  int(from: number, to: number): number
  pick<T>(xs: readonly T[]): T
  hit(p: number): boolean
}
export function dice(seed: string): Dice {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  const f = (() => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }) as Dice
  f.int = (a, b) => a + Math.floor(f() * (b - a + 1))
  f.pick = (xs) => xs[Math.floor(f() * xs.length)]
  f.hit = (p) => f() < p
  return f
}
