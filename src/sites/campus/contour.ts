export type Pt = [number, number]

const gauss = (x: number, y: number, cx: number, cy: number, sx: number, sy: number, a: number) =>
  a * Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2)

/** 三个年代的地面高程（米）。2001 是原始坡地，2009 平整过一次，2025 重新做了地形，附楼上方留着覆土的小丘。 */
export const ground = {
  2001: (x: number, y: number) =>
    38 + 0.013 * (y - 150) - 0.006 * (x - 200) +
    gauss(x, y, 80, 150, 60, 40, 2.6) - gauss(x, y, 108, 62, 34, 22, 2.2) + gauss(x, y, 212, 108, 34, 24, 2.1) -
    gauss(x, y, 316, 72, 48, 34, 1.1) + gauss(x, y, 322, 206, 52, 40, 2.4) + 0.22 * Math.sin(x / 21) * Math.cos(y / 17),
  2009: (x: number, y: number) =>
    38 + 0.011 * (y - 150) - 0.005 * (x - 200) -
    gauss(x, y, 108, 62, 34, 22, 1.7) + gauss(x, y, 212, 116, 30, 16, 1.2) + gauss(x, y, 322, 206, 60, 44, 1.2) + 0.1 * Math.sin(x / 24) * Math.cos(y / 19),
  2025: (x: number, y: number) =>
    38 + 0.009 * (y - 150) - 0.004 * (x - 200) -
    gauss(x, y, 106, 62, 30, 18, 1.4) + gauss(x, y, 200, 62, 17, 10, 1.3) + gauss(x, y, 253, 73, 12, 9, 1.0) + gauss(x, y, 60, 52, 9, 9, 0.8) + gauss(x, y, 206, 132, 18, 11, 0.9),
}

const W = 400
const H = 300
const STEP = 2.5

/** 追踪出来的点疏密不均，来回平均几遍去掉折角；闭合圈首尾一起动 */
function soften(p: Pt[]) {
  const loop = p[0] === p[p.length - 1]
  for (let k = 0; k < 6; k++) {
    const n = p.length
    p = p.map(([x, y], i) => {
      if (!loop && (i === 0 || i === n - 1)) return [x, y]
      const a = p[i === 0 ? n - 2 : i - 1]
      const b = p[i === n - 1 ? 1 : i + 1]
      return [(a[0] + 2 * x + b[0]) / 4, (a[1] + 2 * y + b[1]) / 4]
    })
  }
  return p
}

/** 等值线追踪（marching squares），返回若干折线 */
export function contour(f: (x: number, y: number) => number, level: number): Pt[][] {
  const nx = W / STEP
  const ny = H / STEP
  const v: number[][] = Array.from({ length: ny + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => f(i * STEP, j * STEP) - level))
  const next = new Map<string, Pt[]>()
  const key = (p: Pt) => p[0].toFixed(3) + ',' + p[1].toFixed(3)
  const join = (a: Pt, b: Pt) => {
    for (const [p, q] of [[a, b], [b, a]] as const) next.set(key(p), [...(next.get(key(p)) ?? []), q])
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const corners: [number, number, number][] = [
        [i, j, v[j][i]], [i + 1, j, v[j][i + 1]], [i + 1, j + 1, v[j + 1][i + 1]], [i, j + 1, v[j + 1][i]],
      ]
      const cut: Pt[] = []
      corners.forEach(([x0, y0, a], k) => {
        const [x1, y1, b] = corners[(k + 1) % 4]
        if (a > 0 !== b > 0) {
          const t = a / (a - b)
          cut.push([(x0 + (x1 - x0) * t) * STEP, (y0 + (y1 - y0) * t) * STEP])
        }
      })
      if (cut.length >= 2) join(cut[0], cut[1])
      if (cut.length === 4) join(cut[2], cut[3])
    }
  const lines: Pt[][] = []
  const used = new Set<string>()
  const walk = (start: string) => {
    const line: Pt[] = []
    let k: string | undefined = start
    while (k && !used.has(k)) {
      used.add(k)
      line.push(k.split(',').map(Number) as Pt)
      k = next.get(k)!.map(key).find((n) => !used.has(n))
    }
    const tail = next.get(key(line[line.length - 1]))!.some((n) => key(n) === start)
    if (tail && line.length > 2) line.push(line[0])
    // 太小的闭合圈在图上只是一团墨点
    if (line.length > 18) lines.push(soften(line))
  }
  for (const [k, n] of next) if (n.length === 1 && !used.has(k)) walk(k)
  for (const k of next.keys()) if (!used.has(k)) walk(k)
  return lines
}

/** 折线转成平滑曲线：以各段中点为端点，原顶点为控制点 */
export const smooth = (p: Pt[]) => {
  const n = (v: number) => +v.toFixed(2)
  let d = `M${n(p[0][0])} ${n(p[0][1])}`
  for (let i = 1; i < p.length - 1; i++) d += `Q${n(p[i][0])} ${n(p[i][1])} ${n((p[i][0] + p[i + 1][0]) / 2)} ${n((p[i][1] + p[i + 1][1]) / 2)}`
  const e = p[p.length - 1]
  return d + `L${n(e[0])} ${n(e[1])}`
}

export interface Contours {
  thin: string
  index: string
  tags: { x: number; y: number; a: number; t: string }[]
}

/** 等高距 0.5 m，每 2.5 m 一条计曲线 */
export function contours(f: (x: number, y: number) => number): Contours {
  const out: Contours = { thin: '', index: '', tags: [] }
  for (let q = 66; q <= 92; q++) {
    const level = q / 2
    for (const line of contour(f, level)) {
      const main = q % 5 === 0
      out[main ? 'index' : 'thin'] += smooth(line)
      if (!main || line.length < 40) continue
      const m = Math.floor(line.length * 0.38)
      const [a, b] = [line[m - 3], line[m + 3]]
      let deg = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
      if (deg > 90) deg -= 180
      if (deg < -90) deg += 180
      out.tags.push({ x: line[m][0], y: line[m][1], a: -deg, t: level.toFixed(1) })
    }
  }
  return out
}
