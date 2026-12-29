import type { Geo, V3 } from './trace'

// 只有背影的人。局部坐标：脚底为原点，面朝 +z，单位米，按 1.72m 身高写，用 s 缩放。

export interface Wear { hair: number; skin: number; top: number; pants: number; shoe: number; bag?: number }
export type Hair = 'short' | 'bob' | 'tail'

function head(g: Geo, w: Wear, s: number, p: V3, hair: Hair, nod = 0) {
  const at = (x: number, y: number, z: number): V3 => [(p[0] + x) * s, (p[1] + y) * s, (p[2] + z + nod * y) * s]
  g.cap(w.skin, at(0, -0.02, 0), at(0, 0.09, 0.015), 0.054 * s, 0.05 * s)
  g.cap(w.skin, at(0, 0.15, 0.045), at(0, 0.21, 0.05), 0.066 * s, 0.074 * s)
  g.cap(w.hair, at(0, 0.165, -0.012), at(0, 0.225, 0.0), 0.083 * s, 0.099 * s)
  g.cap(w.hair, at(0, 0.24, 0.0), at(0, 0.25, 0.045), 0.085 * s, 0.076 * s)
  g.cap(w.skin, at(-0.092, 0.16, 0.02), at(-0.092, 0.185, 0.016), 0.017 * s, 0.019 * s)
  g.cap(w.skin, at(0.092, 0.16, 0.02), at(0.092, 0.185, 0.016), 0.017 * s, 0.019 * s)
  if (hair === 'bob') {
    g.cap(w.hair, at(-0.055, 0.17, -0.02), at(-0.062, 0.03, -0.02), 0.06 * s, 0.05 * s)
    g.cap(w.hair, at(0.055, 0.17, -0.02), at(0.062, 0.03, -0.02), 0.06 * s, 0.05 * s)
    g.cap(w.hair, at(0, 0.17, -0.04), at(0, 0.02, -0.05), 0.07 * s, 0.06 * s)
  }
  if (hair === 'tail') {
    g.cap(w.hair, at(0, 0.235, -0.09), at(0, 0.215, -0.13), 0.032 * s, 0.034 * s)
    g.cap(w.hair, at(0, 0.215, -0.135), at(0.012, -0.02, -0.115), 0.036 * s, 0.014 * s)
  }
}

export function stand(g: Geo, w: Wear, p: V3, yaw: number, s: number, o: { hair: Hair; step?: number; armL?: V3[]; armR?: V3[]; lean?: number }) {
  const k = o.step ?? 0
  const l = o.lean ?? 0
  g.at(p, [0, yaw, 0], () => {
    const S = (x: number, y: number, z: number): V3 => [x * s, y * s, (z + l * Math.max(0, y - 0.9)) * s]
    const c = (m: number, a: V3, b: V3, r: number, r2: number) => g.cap(m, a, b, r * s, r2 * s)
    c(w.pants, S(-0.07, 0.93, 0), S(0.07, 0.93, 0), 0.118, 0.118)
    c(w.top, S(0, 0.98, 0), S(0, 1.16, -0.005), 0.142, 0.135)
    c(w.top, S(-0.055, 1.14, -0.01), S(-0.085, 1.34, -0.015), 0.105, 0.098)
    c(w.top, S(0.055, 1.14, -0.01), S(0.085, 1.34, -0.015), 0.105, 0.098)
    c(w.top, S(-0.15, 1.395, -0.005), S(0.15, 1.395, -0.005), 0.062, 0.062)
    c(w.top, S(0, 1.41, -0.01), S(0, 1.45, 0), 0.08, 0.062)
    for (const d of [-1, 1]) {
      const arm = d < 0 ? o.armL : o.armR
      const f = d * k
      const [e, h] = arm ?? [[d * 0.25, 1.12, -0.05 - f * 0.12] as V3, [d * 0.245, 0.88, 0.05 - f * 0.2] as V3]
      c(w.top, S(d * 0.185, 1.37, -0.005), S(...e), 0.056, 0.05)
      c(w.top, S(...e), S(...h), 0.05, 0.038)
      const v: V3 = [h[0] - e[0], h[1] - e[1], h[2] - e[2]]
      const n = Math.hypot(...v)
      c(w.skin, S(h[0] + (v[0] / n) * 0.03, h[1] + (v[1] / n) * 0.03, h[2] + (v[2] / n) * 0.03), S(h[0] + (v[0] / n) * 0.1, h[1] + (v[1] / n) * 0.1, h[2] + (v[2] / n) * 0.1), 0.036, 0.026)
      const kz = f > 0 ? 0.16 * f : 0.1 * -f
      const fz = f > 0 ? 0.24 * f : -0.3 * -f
      const fy = f > 0 ? 0.09 : 0.09 + 0.09 * -f
      c(w.pants, S(d * 0.085, 0.9, 0), S(d * 0.095, 0.5, kz), 0.09, 0.066)
      c(w.pants, S(d * 0.095, 0.5, kz), S(d * 0.1, fy + 0.02, fz), 0.064, 0.054)
      c(w.shoe, S(d * 0.1, fy - 0.045, fz - 0.03), S(d * 0.115, fy - 0.05 - (f < 0 ? 0.05 : 0), fz + 0.14), 0.045, 0.04)
    }
    if (w.bag !== undefined) {
      c(w.bag, S(-0.085, 1.02, -0.2), S(-0.08, 1.3, -0.17), 0.085, 0.075)
      c(w.bag, S(0.085, 1.02, -0.2), S(0.08, 1.3, -0.17), 0.085, 0.075)
      c(w.bag, S(0, 1.04, -0.24), S(0, 1.2, -0.22), 0.085, 0.07)
    }
    head(g, w, s, [0, 1.47, l * 0.55], o.hair)
  })
}

/** 坐在 0.46m 高的椅子上，两手搭在桌沿 */
export function sit(g: Geo, w: Wear, p: V3, yaw: number, s: number, o: { hair: Hair; lean?: number; tilt?: number }) {
  const l = o.lean ?? 0.18
  g.at(p, [0, yaw, o.tilt ?? 0], () => {
    const S = (x: number, y: number, z: number): V3 => [x * s, y * s, (z + l * Math.max(0, y - 0.55)) * s]
    const c = (m: number, a: V3, b: V3, r: number, r2: number) => g.cap(m, a, b, r * s, r2 * s)
    c(w.pants, S(-0.075, 0.58, 0), S(0.075, 0.58, 0), 0.12, 0.12)
    c(w.top, S(0, 0.62, -0.01), S(0, 0.8, -0.03), 0.145, 0.138)
    c(w.top, S(-0.055, 0.78, -0.03), S(-0.09, 0.98, -0.03), 0.107, 0.1)
    c(w.top, S(0.055, 0.78, -0.03), S(0.09, 0.98, -0.03), 0.107, 0.1)
    c(w.top, S(-0.15, 1.035, -0.015), S(0.15, 1.035, -0.015), 0.063, 0.063)
    c(w.top, S(0, 1.05, -0.02), S(0, 1.09, 0), 0.08, 0.062)
    for (const d of [-1, 1]) {
      c(w.top, S(d * 0.195, 1.025, -0.01), S(d * 0.27, 0.8, 0.02), 0.06, 0.05)
      c(w.top, S(d * 0.27, 0.8, 0.02), S(d * 0.15, 0.79, 0.24), 0.05, 0.038)
      c(w.skin, S(d * 0.14, 0.795, 0.27), S(d * 0.11, 0.79, 0.33), 0.036, 0.026)
      c(w.pants, S(d * 0.09, 0.56, 0.04), S(d * 0.12, 0.54, 0.42), 0.088, 0.066)
      c(w.pants, S(d * 0.12, 0.54, 0.42), S(d * 0.13, 0.12, 0.36), 0.064, 0.05)
      c(w.shoe, S(d * 0.13, 0.05, 0.33), S(d * 0.14, 0.045, 0.5), 0.045, 0.04)
    }
    head(g, w, s, [0, 1.11, l * 0.56], o.hair, 0.1)
  })
}
