import type { Pt } from './contour'
import { center, placeOf, SHEETS, world, type Place, type SheetId } from './places'

/** 路网，图幅坐标，只用来算路程 */
const NET: Record<SheetId, Pt[][]> = {
  w: [
    [[34, 424], [800, 424]],
    [[800, 171], [610, 171], [560, 176], [526, 196], [510, 226], [506, 262]],
    [[506, 262], [506, 578]],
    [[506, 306], [60, 306]],
    [[60, 306], [60, 578]],
    [[60, 578], [800, 578]],
    [[760, 171], [760, 578]],
    [[144, 424], [144, 578]], [[224, 424], [224, 578]],
    [[540, 306], [760, 306]], [[506, 306], [540, 306]],
    [[312, 306], [312, 92]],
  ],
  m: [
    [[0, 274], [400, 274]], [[0, 21], [400, 21]],
    [[32, 21], [32, 120], [24, 176], [20, 214], [20, 274]],
    [[154, 96], [154, 274]], [[261, 96], [261, 274]], [[358, 21], [358, 274]], [[32, 96], [358, 96]],
    [[92, 167], [92, 160], [154, 160]], [[154, 96], [146, 62], [166, 21]], [[146, 62], [200, 44], [256, 66]],
    [[186, 170], [250, 170]], [[154, 200], [358, 200]], [[154, 230], [358, 230]],
  ],
  e: [
    [[0, 424], [766, 424]], [[0, 171], [728, 171]],
    [[198, 171], [198, 578]], [[352, 26], [352, 578]], [[614, 40], [614, 578]], [[478, 171], [478, 424]], [[728, 40], [728, 578]],
    [[0, 578], [728, 578]], [[352, 40], [728, 40]],
    [[198, 300], [728, 300]], [[98, 424], [98, 578]], [[36, 171], [36, 424]], [[36, 300], [198, 300]], [[614, 471], [551, 471]],
  ],
}
/** 相邻图幅在边线上接起来：梧桐大道和求是路 */
const SEGS: [Pt, Pt][] = (Object.keys(NET) as SheetId[]).flatMap((s) => NET[s].flatMap((line) => line.slice(1).map((p, i): [Pt, Pt] => [world(s, line[i]), world(s, p)])))

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])
/** 点到线段的垂足，以及它在线段上的位置 */
function foot(p: Pt, [a, b]: [Pt, Pt]): [Pt, number] {
  const l = dist(a, b) ** 2
  const t = Math.min(1, Math.max(0, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l))
  return [[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], t]
}
function cross([a, b]: [Pt, Pt], [c, d]: [Pt, Pt]): number | undefined {
  const x = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0])
  if (Math.abs(x) < 1e-6) return
  const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / x
  const u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / x
  return t > -1e-3 && t < 1.001 && u > -1e-3 && u < 1.001 ? t : undefined
}
const key = (p: Pt) => `${Math.round(p[0])},${Math.round(p[1])}`

export interface Way {
  /** 米 */
  length: number
  /** 全校坐标的折线 */
  line: Pt[]
}
/** 两点间沿路最短的走法 */
export function way(from: Pt, to: Pt): Way {
  const near = (p: Pt) => SEGS.map((s, i) => ({ i, at: foot(p, s) })).sort((a, b) => dist(p, a.at[0]) - dist(p, b.at[0]))[0]
  const ends = [near(from), near(to)]
  const graph = new Map<string, { p: Pt; next: Map<string, number> }>()
  const node = (p: Pt) => {
    const k = key(p)
    if (!graph.has(k)) graph.set(k, { p, next: new Map() })
    return k
  }
  SEGS.forEach((s, i) => {
    const cuts = [0, 1, ...SEGS.map((o, j) => (i === j ? undefined : cross(s, o))).filter((t) => t !== undefined), ...ends.filter((e) => e.i === i).map((e) => e.at[1])]
    const pts = [...cuts].sort((a, b) => a - b).map((t): Pt => [s[0][0] + (s[1][0] - s[0][0]) * t, s[0][1] + (s[1][1] - s[0][1]) * t])
    for (let k = 1; k < pts.length; k++) {
      const [a, b] = [node(pts[k - 1]), node(pts[k])]
      if (a === b) continue
      const d = dist(pts[k - 1], pts[k])
      graph.get(a)!.next.set(b, d)
      graph.get(b)!.next.set(a, d)
    }
  })
  const [start, goal] = ends.map((e) => node(e.at[0]))
  const best = new Map([[start, 0]])
  const back = new Map<string, string>()
  const open = new Set([start])
  while (open.size) {
    const k = [...open].reduce((a, b) => (best.get(a)! <= best.get(b)! ? a : b))
    if (k === goal) break
    open.delete(k)
    for (const [n, d] of graph.get(k)!.next) {
      const sum = best.get(k)! + d
      if (sum < (best.get(n) ?? Infinity)) {
        best.set(n, sum)
        back.set(n, k)
        open.add(n)
      }
    }
  }
  const line: Pt[] = []
  for (let k: string | undefined = goal; k; k = back.get(k)) line.unshift(graph.get(k)!.p)
  return { length: (best.get(goal) ?? 0) + dist(from, ends[0].at[0]) + dist(to, ends[1].at[0]), line: [from, ...line, to] }
}
export const doorOf = (p: Place) => world(p.sheet, p.door)
const WALK = 70
const RIDE = 210
export function between(a: Place, b: Place) {
  const w = way(doorOf(a), doorOf(b))
  return { ...w, walk: Math.max(1, Math.round(w.length / WALK)), ride: Math.max(2, Math.round(w.length / RIDE + 1)) }
}
/** 离它最近的停车框，直线距离 */
export function nearest(p: Place, frames: { name: string; place: string }[]) {
  const at = world(p.sheet, center(p))
  return frames.map((f) => ({ ...f, d: Math.round(dist(at, doorOf(placeOf(f.place)!))) })).sort((a, b) => a.d - b.d)[0]
}
export { SHEETS }
