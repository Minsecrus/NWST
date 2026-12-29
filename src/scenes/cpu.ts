// 没有 WebGL2 的机器（显卡进程挂了、远程桌面、老驱动）走这里：同一份几何体，
// 用 CPU 算一次直接光加环境光，分片执行，不占住主线程。画质差一截，构图和字一样。
import { basis, nap, type Shoot, type V3 } from './trace'
import { rng } from './paint'

export interface Sampler { (u: number, v: number): V3 }
export interface Surface { m: number; p: V3; l: V3; h: V3; n: V3; u: number }
export interface Look {
  /** 相对 GPU 版分辨率的倍数 */
  scale: number
  spp: number
  /** 环境光 */
  amb: V3
  /** 环境遮蔽的探测距离 */
  reach: number
  /** 反照率；要发光就把 e 写进去 */
  alb: (s: Surface, tex: Sampler[], e: V3) => V3
  sky: (d: V3, tex: Sampler[]) => V3
}

const T = 1 << 12
const table = (() => {
  const r = rng(5)
  return Float32Array.from({ length: T }, r)
})()
const cell = (x: number, y: number, z: number) => table[(Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (T - 1)]
export function fuzz(x: number, y: number, z: number, oct = 3) {
  let s = 0
  let a = 0.5
  for (let o = 0; o < oct; o++) {
    const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
    const [f, g, h] = [x - i, y - j, z - k]
    const m = (p: number, q: number, t: number) => p + (q - p) * t
    s += a * m(
      m(m(cell(i, j, k), cell(i + 1, j, k), f), m(cell(i, j + 1, k), cell(i + 1, j + 1, k), f), g),
      m(m(cell(i, j, k + 1), cell(i + 1, j, k + 1), f), m(cell(i, j + 1, k + 1), cell(i + 1, j + 1, k + 1), f), g),
      h,
    )
    a *= 0.5
    x = x * 2.03 + 7.1
    y = y * 2.03 + 3.7
    z = z * 2.03 + 1.9
  }
  return s / (1 - a * 2)
}

/** a 到 b 之间按 t（夹在 0–1）过渡 */
export const blend = (a: V3, b: V3, t: number): V3 => {
  const k = Math.min(1, Math.max(0, t))
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]
}

const sampler = (c: HTMLCanvasElement): Sampler => {
  const { width: w, height: h } = c
  const d = c.getContext('2d')!.getImageData(0, 0, w, h).data
  const lin = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
  return (u, v) => {
    const x = Math.min(w - 1.001, Math.max(0, u * w - 0.5))
    const y = Math.min(h - 1.001, Math.max(0, (1 - v) * h - 0.5))
    const [i, j] = [x | 0, y | 0]
    const [f, g] = [x - i, y - j]
    const o = (j * w + i) * 4
    const out: V3 = [0, 0, 0]
    for (let k = 0; k < 3; k++) out[k] = (lin[d[o + k]] * (1 - f) + lin[d[o + 4 + k]] * f) * (1 - g) + (lin[d[o + w * 4 + k]] * (1 - f) + lin[d[o + w * 4 + 4 + k]] * f) * g
    return out
  }
}

export async function trace(s: Shoot, look: Look): Promise<HTMLCanvasElement> {
  const w = Math.round(s.w * look.scale)
  const h = Math.round(s.h * look.scale)
  const tex: Sampler[] = []
  for (const f of s.tex ?? []) tex.push(sampler(await f()))
  const D = s.geo.d
  const groups = s.geo.g.filter((g) => g.c)
  const { F, R, U } = basis(s)
  const tan = Math.tan((s.fov * Math.PI) / 360)
  const r = rng(77)
  let H = 0
  let hitId = -1
  let hitG = 0

  const cone = (x: number, y: number, z: number, o: number) => {
    // 球头圆锥的距离，近似为半径线性变化的胶囊
    const [ax, ay, az] = [D[o], D[o + 1], D[o + 2]]
    const [bx, by, bz] = [D[o + 4] - ax, D[o + 5] - ay, D[o + 6] - az]
    const t = Math.min(1, Math.max(0, ((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz || 1e-9)))
    return Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - (D[o + 8] + (D[o + 9] - D[o + 8]) * t)
  }
  let near = 0
  const blob = (x: number, y: number, z: number, g: (typeof groups)[number]) => {
    let d = 1e9
    let b = 1e9
    for (let i = g.s; i < g.s + g.c; i++) {
      const e = cone(x, y, z, i * 16)
      if (e < b) {
        b = e
        near = i
      }
      const k = Math.max(g.k - Math.abs(d - e), 0) / g.k
      d = Math.min(d, e) - k * k * g.k * 0.25
    }
    return d
  }
  /** 沿射线找最近的交点；any 为真时碰到就返回 */
  const scan = (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, any: boolean) => {
    H = max
    hitId = -1
    for (const g of groups) {
      let lo = 0
      let hi = H
      for (let a = 0; a < 3; a++) {
        const [o, d] = a === 0 ? [ox, dx] : a === 1 ? [oy, dy] : [oz, dz]
        const q = 1 / (d || 1e-9)
        const p1 = (g.lo[a] - o) * q
        const p2 = (g.hi[a] - o) * q
        lo = Math.max(lo, Math.min(p1, p2))
        hi = Math.min(hi, Math.max(p1, p2))
      }
      if (lo > hi) continue
      if (g.k > 0) {
        let t = lo
        for (let i = 0; i < 48 && t < hi; i++) {
          const d = blob(ox + dx * t, oy + dy * t, oz + dz * t, g)
          if (d < 0.0012) {
            if (t > 0.0005) {
              H = t
              hitId = near
              hitG = groups.indexOf(g)
            }
            break
          }
          t += d * 0.95
        }
      } else
        for (let i = g.s; i < g.s + g.c; i++) {
          const o = i * 16
          let t = 1e9
          if (D[o + 3] < 0.5) {
            // 盒子：射线转到局部坐标
            const [qx, qy, qz, qw] = [-D[o + 8], -D[o + 9], -D[o + 10], D[o + 11]]
            const rot = (x: number, y: number, z: number): V3 => {
              const a = 2 * (qy * z - qz * y)
              const b = 2 * (qz * x - qx * z)
              const c = 2 * (qx * y - qy * x)
              return [x + qw * a + qy * c - qz * b, y + qw * b + qz * a - qx * c, z + qw * c + qx * b - qy * a]
            }
            const a = rot(ox - D[o], oy - D[o + 1], oz - D[o + 2])
            const d = rot(dx, dy, dz)
            let l = -1e9
            let u = 1e9
            for (let k = 0; k < 3; k++) {
              const q = 1 / (d[k] || 1e-9)
              const m = -a[k] * q
              const e = Math.abs(q) * D[o + 4 + k]
              l = Math.max(l, m - e)
              u = Math.min(u, m + e)
            }
            if (l <= u && u > 0) t = l > 0 ? l : u
          } else {
            // 圆柱和胶囊都当成无底的圆柱
            const [ax, ay, az] = [D[o], D[o + 1], D[o + 2]]
            const [bx, by, bz] = [D[o + 4] - ax, D[o + 5] - ay, D[o + 6] - az]
            const [cx, cy, cz] = [ox - ax, oy - ay, oz - az]
            const bb = bx * bx + by * by + bz * bz
            const bd = bx * dx + by * dy + bz * dz
            const bo = bx * cx + by * cy + bz * cz
            const A = bb - bd * bd
            const B = bb * (cx * dx + cy * dy + cz * dz) - bo * bd
            const q = B * B - A * (bb * (cx * cx + cy * cy + cz * cz) - bo * bo - D[o + 8] ** 2 * bb)
            if (q > 0) {
              const e = (-B - Math.sqrt(q)) / A
              const y = bo + e * bd
              if (e > 0 && y > 0 && y < bb) t = e
            }
          }
          if (t < H) {
            H = t
            hitId = i
            hitG = -1
            if (any) return true
          }
        }
      if (any && hitId >= 0) return true
    }
    return hitId >= 0
  }
  const surface = (p: V3): Surface => {
    const o = hitId * 16
    const m = D[o + 7]
    if (hitG >= 0) {
      const g = groups[hitG]
      const e = 0.0015
      const n: V3 = [0, 0, 0]
      for (let i = 0; i < 3; i++) {
        const a = [...p] as V3
        const b = [...p] as V3
        a[i] += e
        b[i] -= e
        n[i] = blob(...a, g) - blob(...b, g)
      }
      const l = Math.hypot(...n) || 1
      return { m, p, l: p, h: [1, 1, 1], n: [n[0] / l, n[1] / l, n[2] / l], u: 0 }
    }
    if (D[o + 3] < 0.5) {
      const [qx, qy, qz, qw] = [D[o + 8], D[o + 9], D[o + 10], D[o + 11]]
      const rot = (v: V3, s: number): V3 => {
        const [x, y, z, w] = [qx * s, qy * s, qz * s, qw]
        const a = 2 * (y * v[2] - z * v[1])
        const b = 2 * (z * v[0] - x * v[2])
        const c = 2 * (x * v[1] - y * v[0])
        return [v[0] + w * a + y * c - z * b, v[1] + w * b + z * a - x * c, v[2] + w * c + x * b - y * a]
      }
      const l = rot([p[0] - D[o], p[1] - D[o + 1], p[2] - D[o + 2]], -1)
      const hs: V3 = [D[o + 4], D[o + 5], D[o + 6]]
      const q = l.map((v, i) => Math.abs(v) / hs[i])
      const k = q[0] > q[1] && q[0] > q[2] ? 0 : q[1] > q[2] ? 1 : 2
      const f: V3 = [0, 0, 0]
      f[k] = Math.sign(l[k])
      return { m, p, l, h: hs, n: rot(f, 1), u: D[o + 13] }
    }
    const [ax, ay, az] = [D[o], D[o + 1], D[o + 2]]
    const [bx, by, bz] = [D[o + 4] - ax, D[o + 5] - ay, D[o + 6] - az]
    const t = ((p[0] - ax) * bx + (p[1] - ay) * by + (p[2] - az) * bz) / (bx * bx + by * by + bz * bz)
    const n: V3 = [p[0] - ax - bx * t, p[1] - ay - by * t, p[2] - az - bz * t]
    const l = Math.hypot(...n) || 1
    return { m, p, l: [t, 0, 0], h: [1, 1, 1], n: [n[0] / l, n[1] / l, n[2] / l], u: 0 }
  }
  const lights = (s.lights ?? []).map((L) => {
    const n: V3 = [L.u[1] * L.v[2] - L.u[2] * L.v[1], L.u[2] * L.v[0] - L.u[0] * L.v[2], L.u[0] * L.v[1] - L.u[1] * L.v[0]]
    const a = Math.hypot(...n)
    return { ...L, n: [n[0] / a, n[1] / a, n[2] / a] as V3, area: 4 * a }
  })
  const buf = new Float32Array(w * h * 3)
  let mark = performance.now()
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const at = (y * w + x) * 3
      for (let i = 0; i < look.spp; i++) {
        let sx = ((x + r()) * 2 - w) / w
        let sy = (h - (y + r()) * 2) / w
        const k = 1 + (s.barrel ?? 0) * (sx * sx + sy * sy)
        sx *= k * tan
        sy *= k * tan
        const d: V3 = [F[0] + sx * R[0] + sy * U[0], F[1] + sx * R[1] + sy * U[1], F[2] + sx * R[2] + sy * U[2]]
        const dl = Math.hypot(...d)
        d[0] /= dl
        d[1] /= dl
        d[2] /= dl
        if (!scan(...s.eye, ...d, 1e8, false)) {
          const c = look.sky(d, tex)
          for (let j = 0; j < 3; j++) buf[at + j] += c[j]
          continue
        }
        const t = H
        const p: V3 = [s.eye[0] + d[0] * t, s.eye[1] + d[1] * t, s.eye[2] + d[2] * t]
        const q = surface(p)
        if (q.n[0] * d[0] + q.n[1] * d[1] + q.n[2] * d[2] > 0) q.n = [-q.n[0], -q.n[1], -q.n[2]]
        const e: V3 = [0, 0, 0]
        const a = look.alb(q, tex, e)
        const n = q.n
        const [ox, oy, oz] = [p[0] + n[0] * 0.002, p[1] + n[1] * 0.002, p[2] + n[2] * 0.002]
        // 环境遮蔽一根短射线
        const z = r() * 2 - 1
        const ph = r() * 6.2832
        const c = Math.sqrt(1 - z * z)
        const v: V3 = [n[0] + c * Math.cos(ph) * 0.99, n[1] + c * Math.sin(ph) * 0.99, n[2] + z * 0.99]
        const vl = Math.hypot(...v)
        const open = scan(ox, oy, oz, v[0] / vl, v[1] / vl, v[2] / vl, look.reach, true) ? 0.25 : 1
        const got: V3 = [look.amb[0] * open, look.amb[1] * open, look.amb[2] * open]
        for (const L of lights) {
          const [f, g] = [r() * 2 - 1, r() * 2 - 1]
          const m: V3 = [L.c[0] + L.u[0] * f + L.v[0] * g - ox, L.c[1] + L.u[1] * f + L.v[1] * g - oy, L.c[2] + L.u[2] * f + L.v[2] * g - oz]
          const dist = Math.hypot(...m)
          const cs = (m[0] * n[0] + m[1] * n[1] + m[2] * n[2]) / dist
          const cl = -(m[0] * L.n[0] + m[1] * L.n[1] + m[2] * L.n[2]) / dist
          if (cs <= 0 || cl <= 0) continue
          const g2 = ((cs * cl * L.area) / (dist * dist * Math.PI)) * (L.cone ? cl ** L.cone : 1)
          if (g2 * L.e[0] < 1e-3 || scan(ox, oy, oz, m[0] / dist, m[1] / dist, m[2] / dist, dist - 0.01, true)) continue
          for (let j = 0; j < 3; j++) got[j] += L.e[j] * g2
        }
        for (let j = 0; j < 3; j++) buf[at + j] += Math.min(12, a[j] * got[j] + e[j])
      }
    }
    if (performance.now() - mark > 12) {
      await nap(0)
      mark = performance.now()
    }
  }
  // 与显卡版同一套显影参数
  const P = s.post ?? {}
  const wb = P.wb ?? [1, 1, 1]
  const cv = document.createElement('canvas')
  cv.width = w
  cv.height = h
  const x2 = cv.getContext('2d')!
  const img = x2.createImageData(w, h)
  const aces = (v: number) => Math.min(1, Math.max(0, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14)))
  for (let i = 0; i < w * h; i++) {
    const cx = (i % w) / w - 0.5
    const cy = Math.floor(i / w) / h - 0.5
    const vg = 1 - (P.vig ?? 0.25) * Math.min(1, Math.max(0, ((cx * cx + cy * cy) * 2.2 - 0.1) / 0.9))
    const c = [0, 1, 2].map((j) => aces((buf[i * 3 + j] / look.spp) * wb[j] * 2 ** (P.ev ?? 0) * vg) ** (1 / 2.2))
    const l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11
    const g = (r() + r() - 1) * (P.grain ?? 0.03) * 0.8
    for (let j = 0; j < 3; j++) {
      let v = l + (c[j] - l) * (P.sat ?? 1)
      v += (v * v * (3 - 2 * v) - v) * (P.con ?? 0)
      img.data[i * 4 + j] = (v + g) * 255
    }
    img.data[i * 4 + 3] = 255
  }
  x2.putImageData(img, 0, 0)
  return cv
}
