import { memo } from 'react'
import type { Ground, Pt } from './contour'
import { box, court, Geo, Labels, line, Roads, Spots, teeth, Terrain, TerrainTags, type Corner, type Era, type Label, type Road, type Sheet } from './kit'
import { center, inYear, PLACES, type Place } from './places'

/** 东区、西区分幅图：1:2000，网格 40 米。房屋从地点表里来，这里只写道路、场地和注记 */
const g = (x: number, y: number, cx: number, cy: number, sx: number, sy: number, a: number) => a * Math.exp(-(((x - cx) / sx) ** 2 + ((y - cy) / sy) ** 2) / 2)

const east: Record<Era, Ground> = {
  2001: (x, y) => 37.2 + 0.0105 * (y - 300) - 0.0042 * x + g(x, y, 560, 520, 130, 60, 2.2) - g(x, y, 140, 100, 120, 60, 1.6) + g(x, y, 420, 340, 70, 50, 1.2) + 0.3 * Math.sin(x / 47) * Math.cos(y / 39),
  2009: (x, y) => 37.2 + 0.0095 * (y - 300) - 0.004 * x + g(x, y, 560, 520, 130, 60, 1.7) - g(x, y, 140, 100, 120, 60, 1.4) + g(x, y, 420, 340, 70, 50, 0.9) + 0.18 * Math.sin(x / 47) * Math.cos(y / 39),
  2025: (x, y) => 37.2 + 0.009 * (y - 300) - 0.0038 * x + g(x, y, 560, 540, 130, 60, 1.4) - g(x, y, 140, 100, 120, 60, 1.3) + 0.14 * Math.sin(x / 47) * Math.cos(y / 39),
}
// 三教压在坡上，A 座地面比 B 座高一层；南边小山上是观测台
const hill = (x: number, y: number) => g(x, y, 300, 92, 62, 44, 9) + g(x, y, 710, 262, 62, 60, 4.4)
const west: Record<Era, Ground> = {
  2001: (x, y) => 40.6 + 0.0085 * (y - 300) - 0.0038 * x + hill(x, y) - g(x, y, 640, 90, 70, 34, 1.6) + g(x, y, 420, 500, 120, 70, 1.8) + 0.34 * Math.sin(x / 53) * Math.cos(y / 41),
  2009: (x, y) => 40.6 + 0.008 * (y - 300) - 0.0036 * x + hill(x, y) - g(x, y, 640, 90, 70, 34, 1.2) + g(x, y, 420, 500, 120, 70, 0.7) + 0.2 * Math.sin(x / 53) * Math.cos(y / 41),
  2025: (x, y) => 40.6 + 0.0078 * (y - 300) - 0.0036 * x + hill(x, y) - g(x, y, 640, 90, 70, 34, 0.9) + 0.14 * Math.sin(x / 53) * Math.cos(y / 41),
}
export const EAST: Sheet = { w: 800, h: 600, ground: east, step: 5, gap: 1 }
export const WEST: Sheet = { w: 800, h: 600, ground: west, step: 5, gap: 1 }

/** 一条路。直路用两个点，弯路给出曲线 */
interface Street {
  p: [Pt, Pt]
  w: number
  d?: string
}
const S = (x0: number, y0: number, x1: number, y1: number, w: number): Street => ({ p: [[x0, y0], [x1, y1]], w })
const bend = (d: string, w: number): Street => ({ p: [[-99, -99], [-99, -99]], w, d })
const road = (s: Street): Road => ({ d: s.d ?? line(s.p), w: s.w })
/** 横平竖直的路口，四个角各补一段圆弧 */
function corners(list: Street[], rad = 7): Corner[] {
  const out: Corner[] = []
  const flat = list.filter((s) => !s.d)
  for (const a of flat.filter((s) => s.p[0][1] === s.p[1][1]))
    for (const b of flat.filter((s) => s.p[0][0] === s.p[1][0])) {
      const [y, x] = [a.p[0][1], b.p[0][0]]
      const [x0, x1] = [Math.min(a.p[0][0], a.p[1][0]), Math.max(a.p[0][0], a.p[1][0])]
      const [y0, y1] = [Math.min(b.p[0][1], b.p[1][1]), Math.max(b.p[0][1], b.p[1][1])]
      if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue
      for (const dx of [1, -1] as const) for (const dy of [1, -1] as const) {
        if ((dx > 0 ? x1 - x : x - x0) > 14 && (dy > 0 ? y1 - y : y - y0) > 14) out.push([x + (dx * b.w) / 2, y + (dy * a.w) / 2, dx, dy, rad])
      }
    }
  return out
}

const poly = (ps: Pt[][]) => ps.map((p) => line(p, true)).join('')
/** 手描墙线，每条边两头出一点 */
const over = (ps: Pt[][], o = 1.5) =>
  ps.map((p) => p.map((a, i) => {
    const b = p[(i + 1) % p.length]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const [ux, uy] = [((b[0] - a[0]) / l) * o, ((b[1] - a[1]) / l) * o]
    return `M${+(a[0] - ux).toFixed(2)} ${+(a[1] - uy).toFixed(2)}L${+(b[0] + ux).toFixed(2)} ${+(b[1] + uy).toFixed(2)}`
  }).join('')).join('')
const balconies = (p: Place) =>
  p.shape.map((s) => {
    const [x, y] = s[0]
    const w = s[1][0] - x
    const n = Math.floor((w - 4) / 6.4)
    return Array.from({ length: n }, (_, i) => `M${+(x + 3 + i * 6.4).toFixed(1)} ${y}v-1.6h4.4v1.6`).join('')
  }).join('')

/** 田径场：两条直道 84 米，弯道半径 36.5 到 46 */
function track(cx: number, cy: number, lanes: number[]) {
  return lanes.map((rad) => `M${cx - 42} ${cy - rad}H${cx + 42}A${rad} ${rad} 0 0 1 ${cx + 42} ${cy + rad}H${cx - 42}A${rad} ${rad} 0 0 1 ${cx - 42} ${cy - rad}Z`).join('')
}
const pitch = (cx: number, cy: number) => box(cx - 46, cy - 30, 92, 60) + `M${cx} ${cy - 30}v60M${cx - 9} ${cy}a9 9 0 1 0 18 0a9 9 0 1 0 -18 0` + box(cx - 46, cy - 16, 14, 32) + box(cx + 32, cy - 16, 14, 32)
const bays = (x: number, y: number, w: number, h: number) => box(x, y, w, h) + Array.from({ length: Math.floor((w - 5) / 2.6) }, (_, i) => `M${+(x + 3 + i * 2.6).toFixed(1)} ${y}v5.4M${+(x + 3 + i * 2.6).toFixed(1)} ${y + h}v-5.4M${+(x + 3 + i * 2.6).toFixed(1)} ${y + h / 2 - 5}v10`).join('') + `M${x + 3} ${y + h / 2}H${x + w - 3}`
const dots = (pts: Pt[], rad = 2.6) => pts.map(([x, y]) => `M${x - rad} ${y}a${rad} ${rad} 0 1 0 ${rad * 2} 0a${rad} ${rad} 0 1 0 ${-rad * 2} 0`).join('')
const row = (x0: number, y0: number, x1: number, y1: number, step: number, skip: (x: number, y: number) => boolean = () => false): Pt[] => {
  const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / step)
  return Array.from({ length: n + 1 }, (_, i): Pt => [+(x0 + ((x1 - x0) * i) / n).toFixed(1), +(y0 + ((y1 - y0) * i) / n).toFixed(1)]).filter(([x, y]) => !skip(x, y))
}
/** 绿地里的散树，避开房子 */
function scatter(seed: number, n: number, areas: [number, number, number, number][], era: Era, sheet: 'e' | 'w'): Pt[] {
  let s = seed
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  const solid = PLACES.filter((p) => p.sheet === sheet && inYear(p, era) && p.look !== 'ghost').flatMap((p) => p.shape.map((q) => [Math.min(...q.map((a) => a[0])), Math.min(...q.map((a) => a[1])), Math.max(...q.map((a) => a[0])), Math.max(...q.map((a) => a[1]))]))
  const out: Pt[] = []
  for (let i = 0; out.length < n && i < n * 30; i++) {
    const [x, y, w, h] = areas[Math.floor(rnd() * areas.length)]
    const [a, b] = [x + rnd() * w, y + rnd() * h]
    if (solid.some(([x0, y0, x1, y1]) => a > x0 - 5 && a < x1 + 5 && b > y0 - 5 && b < y1 + 5) || out.some(([c, d]) => Math.hypot(a - c, b - d) < 8)) continue
    out.push([+a.toFixed(1), +b.toFixed(1)])
  }
  return out
}

interface Era1 {
  streets: Street[]
  walls: Pt[][]
  labels: Label[]
  spots: Pt[]
  /** 只画线的场地 */
  lines?: string
  dashed?: string
  lawns?: string
  water?: string
  trees?: Pt[]
  /** 2001 年图例填充：植物、草地、水面 */
  veg?: string
  grass?: string
}

const CAMPUS_E: Pt[][] = [[[746, 578], [746, 438]], [[746, 410], [746, 32], [366, 32]], [[338, 32], [10, 32], [10, 40]]]
const E_MAIN = [S(-10, 424, 768, 424, 12), S(-10, 171, 728, 171, 9), S(352, -10, 352, 578, 9)]
const E_LABEL = (over: Partial<Record<string, string>> = {}): Label[] => [
  { x: 420, y: 424, t: '梧桐大道', sp: 0.4 },
  { x: 178, y: 171, t: '求是路', sp: 0.4 },
  { x: 352, y: 122, t: '明德路', vertical: true },
  { x: 614, y: 232, t: over.siyuan ?? '思源路', vertical: true },
]
/** 南门外沿街那排梧桐，二十三棵，2020 年扩路移走 */
const WUTONG = row(374, 21, 594, 21, 10)

const E01: Era1 = {
  streets: [...E_MAIN, S(198, 171, 198, 578, 5), S(614, 171, 614, 578, 6), S(198, 300, 614, 300, 5), S(766, -10, 766, 610, 12), S(-10, 8, 766, 8, 12), S(36, 171, 36, 424, 4)],
  walls: CAMPUS_E,
  labels: [
    ...E_LABEL(),
    { x: 104, y: 520, t: '苗圃', s: 1.05 }, { x: 104, y: 456, t: '单身教工宿舍' }, { x: 140, y: 100, t: '东区操场', s: 1.05 }, { x: 140, y: 82, t: '（煤渣跑道）', s: 0.85, lod: 2 },
    { x: 285, y: 104, t: '网球场', s: 0.9, lod: 2 }, { x: 766, y: 250, t: '东门外路', vertical: true, s: 0.9 }, { x: 680, y: 8, t: '南门外路', s: 0.9 }, { x: 484, y: 30, t: '梧桐', s: 0.85, lod: 2 },
    { x: 415, y: 304, t: '料场', s: 0.9, lod: 2 }, { x: 92, y: 262, t: '菜地' },
  ],
  spots: [[120, 380], [200, 230], [420, 130], [470, 440], [690, 440], [300, 440], [600, 350], [60, 60], [720, 200]],
  lines: track(140, 100, [38, 46]) + pitch(140, 100) + box(262, 88, 12, 24) + box(284, 88, 12, 24),
  dashed: box(26, 478, 158, 82) + box(26, 190, 150, 100),
  veg: box(26, 478, 158, 82) + box(44, 236, 126, 48),
  grass: box(60, 190, 110, 30),
  trees: WUTONG,
}
const HOUSES_01 = [440, 456].flatMap((y) => [28, 74, 120].map((x) => box(x, y - 4, 38, 7))).join('')
const E09: Era1 = {
  streets: [...E_MAIN, S(198, 171, 198, 578, 6), S(614, 40, 614, 578, 7), S(478, 171, 478, 424, 5), S(198, 300, 614, 300, 5), S(98, 424, 98, 578, 4), S(-10, 578, 728, 578, 7), S(728, 40, 728, 578, 6), S(352, 40, 728, 40, 6), S(766, -10, 766, 610, 12), S(-10, 8, 766, 8, 12), S(36, 171, 36, 424, 5), S(36, 300, 198, 300, 4)],
  walls: CAMPUS_E,
  labels: [
    ...E_LABEL(),
    { x: 541, y: 262, t: '空地', sp: 0.5 }, { x: 140, y: 100, t: '东区田径场', s: 1.05 }, { x: 141, y: 506, t: '学生公寓预留用地', s: 0.9, lod: 2 }, { x: 766, y: 250, t: '东门外路', vertical: true, s: 0.9 }, { x: 680, y: 8, t: '南门外路', s: 0.9 },
    { x: 285, y: 74, t: '游泳馆外场', s: 0.85, lod: 3 }, { x: 98, y: 262, t: '绿地', s: 0.95 }, { x: 556, y: 552, t: '拆除待建', s: 0.85, lod: 2 },
  ],
  spots: [[120, 380], [200, 230], [420, 130], [470, 440], [690, 440], [300, 440], [600, 350], [60, 60], [720, 200], [540, 200]],
  lines: track(140, 100, [36.5, 39, 41.5, 46]) + pitch(140, 100) + [430, 465].flatMap((x) => [490, 526].map((y) => court(x + 6, y))).join(''),
  dashed: box(108, 462, 72, 100) + box(500, 230, 94, 64) + box(520, 540, 66, 20),
  trees: WUTONG,
}
const E25: Era1 = {
  streets: [...E_MAIN, S(198, 171, 198, 578, 7), S(614, 40, 614, 578, 7), S(478, 171, 478, 424, 5), S(198, 300, 728, 300, 5), S(98, 424, 98, 578, 4), S(-10, 578, 728, 578, 7), S(728, 40, 728, 578, 6), S(352, 40, 728, 40, 6), S(768, -10, 768, 610, 22), S(-10, 6, 768, 6, 22), S(36, 171, 36, 424, 5), S(36, 300, 198, 300, 4)],
  walls: CAMPUS_E,
  labels: [
    ...E_LABEL(),
    { x: 768, y: 250, t: '东门外大街', vertical: true, s: 0.9 }, { x: 670, y: 6, t: '南门外大街', s: 0.9 }, { x: 140, y: 100, t: '东区田径场', s: 1.05 }, { x: 98, y: 236, t: '东苑', s: 1.05, sp: 0.2 }, { x: 551, y: 551, t: '绿地', s: 0.85, lod: 2 },
  ],
  spots: [[120, 380], [200, 230], [420, 130], [470, 440], [690, 440], [300, 440], [600, 350], [60, 60], [720, 200], [540, 200]],
  lines: [430, 465].flatMap((x) => [490, 526].map((y) => court(x + 6, y))).join('') + bays(514, 498, 74, 42),
  lawns: box(44, 180, 148, 114) + box(520, 544, 66, 16) + box(226, 236, 94, 56) + box(204, 440, 26, 126) + box(370, 440, 50, 24) + box(652, 440, 70, 24) + box(636, 236, 80, 14) + box(366, 116, 108, 46),
  trees: [
    ...row(12, 434, 480, 434, 13, (x) => [98, 198, 276, 352, 478].some((c) => Math.abs(x - c) < 12)), ...row(12, 414, 730, 414, 13, (x) => [36, 78, 168, 198, 276, 306, 352, 416, 478, 545, 566, 614, 675, 716].some((c) => Math.abs(x - c) < 13)),
    ...row(208, 186, 208, 290, 12), ...row(344, 60, 344, 160, 12), ...scatter(11, 60, [[46, 182, 144, 108], [228, 238, 90, 52], [368, 118, 104, 42], [654, 440, 66, 22], [522, 545, 62, 14]], 2025, 'e'),
  ],
}

const W_WALL: Pt[][] = [[[26, 590], [26, 438]], [[26, 410], [26, 40], [800, 40]]]
const W_MAIN = [S(26, 424, 810, 424, 12), bend('M810 171H610C566 171 542 182 526 200C512 216 506 236 506 262V268', 9), S(506, 264, 506, 584, 9)]
const W_LABEL: Label[] = [
  { x: 560, y: 424, t: '梧桐大道', sp: 0.4 },
  { x: 740, y: 171, t: '求是路', sp: 0.4 },
  { x: 506, y: 356, t: '至善路', vertical: true },
]
const W01: Era1 = {
  streets: [...W_MAIN, S(60, 306, 60, 540, 5), S(60, 306, 506, 306, 5), S(-10, 14, 810, 14, 7)],
  walls: W_WALL,
  labels: [
    ...W_LABEL, { x: 404, y: 494, t: '水田', sp: 0.5 }, { x: 640, y: 500, t: '旱地', sp: 0.5 }, { x: 640, y: 92, t: '鱼塘' }, { x: 610, y: 364, t: '菜地', sp: 0.4 }, { x: 190, y: 356, t: '土操场' }, { x: 430, y: 92, t: '林地', s: 0.9, lod: 2 }, { x: 270, y: 500, t: '学生公寓预留用地', s: 0.9, lod: 2 },
    { x: 730, y: 340, t: '石桥村', s: 1.05 }, { x: 400, y: 14, t: '县道', sp: 0.4, s: 0.9 },
  ],
  spots: [[100, 380], [430, 250], [600, 200], [560, 300], [760, 230], [300, 92], [200, 200], [120, 120], [450, 540], [760, 470], [560, 60]],
  dashed: box(318, 446, 170, 100) + box(530, 446, 216, 106) + box(540, 334, 130, 62) + box(212, 330, 74, 44) + box(230, 436, 76, 100),
  veg: box(530, 446, 216, 106) + box(540, 334, 130, 62),
  grass: box(318, 446, 170, 100),
  water: 'M590 82C586 104 618 118 648 114C684 110 700 96 690 80C682 66 652 62 626 64C604 66 592 72 590 82Z',
}
const VILLAGE = [[704, 362], [722, 366], [742, 360], [708, 346], [728, 322], [746, 344], [756, 328], [700, 326]].map(([x, y]) => box(x, y, 11, 7)).join('')
const W09: Era1 = {
  streets: [...W_MAIN, S(60, 306, 60, 578, 6), S(60, 306, 506, 306, 6), S(144, 424, 144, 578, 4), S(224, 424, 224, 578, 4), S(60, 578, 810, 578, 7), S(760, 171, 760, 578, 7), S(506, 306, 760, 306, 5), S(-10, 14, 810, 14, 9), S(312, 98, 312, 306, 3)],
  walls: W_WALL,
  labels: [...W_LABEL, { x: 404, y: 494, t: '西区田径场', s: 1.05 }, { x: 681, y: 540, t: '预留用地', s: 0.9 }, { x: 704, y: 362, t: '工程训练中心（在建）', s: 0.85, lod: 2 }, { x: 640, y: 92, t: '水塘' }, { x: 460, y: 100, t: '苗圃' }, { x: 400, y: 14, t: '环城路', sp: 0.4, s: 0.9 }, { x: 265, y: 533.5, t: '预留', s: 0.85, lod: 2 }],
  spots: [[100, 380], [430, 250], [600, 200], [560, 300], [760, 230], [300, 92], [200, 200], [120, 120], [560, 400], [560, 60]],
  lines: track(404, 494, [36.5, 39, 41.5, 46]) + pitch(404, 494) + [216, 234, 252, 270].map((x) => box(x, 338, 14, 28) + `M${x} 352h14`).join(''),
  dashed: box(646, 522, 70, 40) + box(660, 340, 88, 44) + box(234, 527, 62, 13) + box(400, 66, 130, 66),
  water: 'M590 82C586 104 618 118 648 114C684 110 700 96 690 80C682 66 652 62 626 64C604 66 592 72 590 82Z',
}
const W25: Era1 = {
  streets: [...W09.streets.slice(0, -2), S(-10, 14, 810, 14, 16), S(312, 98, 312, 306, 3)],
  walls: W_WALL,
  labels: [...W_LABEL, { x: 404, y: 494, t: '西区田径场', s: 1.05 }, { x: 590, y: 92, t: '校园发展预留用地', s: 0.95 }, { x: 190, y: 200, t: '观山', s: 1.05, sp: 0.3 }, { x: 400, y: 14, t: '环城路', sp: 0.4, s: 0.9 }],
  spots: [[100, 380], [430, 250], [600, 200], [560, 300], [760, 230], [300, 92], [200, 200], [120, 120], [560, 400], [560, 60]],
  lines: [216, 234, 252, 270].map((x) => box(x, 338, 14, 28) + `M${x} 352h14`).join(''),
  dashed: box(470, 60, 200, 66),
  lawns: 'M60 60H440V200C440 250 420 288 380 292H60Z' + box(524, 208, 12, 84) + box(716, 200, 34, 92) + box(570, 360, 66, 30) + box(300, 324, 60, 60),
  trees: [
    ...row(44, 434, 790, 434, 13, (x) => [60, 144, 224, 506, 573, 692, 760].some((c) => Math.abs(x - c) < 12)), ...row(44, 414, 790, 414, 13, (x) => [60, 125, 205, 506, 760].some((c) => Math.abs(x - c) < 12)),
    ...row(770, 190, 770, 570, 13, (_, y) => [306, 424].some((c) => Math.abs(y - c) < 12)), ...scatter(23, 130, [[64, 64, 230, 224], [320, 64, 110, 224], [302, 326, 56, 56], [718, 202, 30, 88]], 2025, 'w'),
  ],
}

const DATA = { e: { 2001: E01, 2009: E09, 2025: E25 }, w: { 2001: W01, 2009: W09, 2025: W25 } }

const nameLabels = (list: Place[], era: Era): Label[] =>
  list.filter((p) => p.tag !== '').flatMap((p): Label[] => {
    const [x, y] = center(p)
    const t = (p.tag ?? p.name).split('\n')
    if (/田径场/.test(p.name)) return []
    const small = p.look === 'small' && !p.tagAt
    return [{ x, y, t, ...(small ? { lod: 2 as const, s: 0.9 } : p.look === 'dorm' ? { s: 0.92 } : {}), ...(p.id === 'e-y1' ? { y: 268.5 } : {}), ...p.tagAt }, ...(p.build && p.look === 'main' && era !== 2001 ? [{ x: Math.max(...p.shape[0].map((q) => q[0])) - 9, y: Math.min(...p.shape[0].map((q) => q[1])) + 5, t: p.build, s: 0.8, lod: 3 as const }] : [])]
  })

/** 一幅图、一个年代 */
export const Outer = memo(function Outer({ sheet, era, id, opacity }: { sheet: 'e' | 'w'; era: Era; id: string; opacity: number }) {
  if (!opacity) return null
  const d = DATA[sheet][era]
  const list = PLACES.filter((p) => p.sheet === sheet && inYear(p, era))
  const solid = list.filter((p) => p.look !== 'ghost')
  const roads = d.streets.map(road)
  const p = `${id}${era}`
  const blocks = solid.map((x) => poly(x.shape)).join('') + (era === 2001 && sheet === 'e' ? HOUSES_01 : era === 2001 ? VILLAGE : '')
  const mains = solid.filter((x) => x.look !== 'small')
  const small = solid.filter((x) => x.look === 'small')
  const dorms = solid.filter((x) => x.look === 'dorm')
  const c = sheet === 'e' ? [140, 100] : [404, 494]
  return (
    <g className={`campus-${era}`} style={{ opacity }}>
      <Geo>
        {d.lawns && <path d={d.lawns} className="campus-lawn" />}
        <Terrain id={p + 't'} era={era} roads={roads} blocks={blocks} />
        <Roads id={p + 'r'} roads={roads} corners={corners(d.streets)} />
        {d.veg && <path d={d.veg} fill={`url(#${p}veg)`} stroke="none" />}
        {d.grass && <path d={d.grass} fill={`url(#${p}grass)`} stroke="none" />}
        {d.water && <path d={d.water} className="campus-w2" fill={era === 2001 ? `url(#${p}water)` : 'none'} />}
        {d.dashed && <path d={d.dashed} className="campus-w1" strokeDasharray={era === 2001 ? '4 2.4' : '9 2.6 1.6 2.6'} />}
        {era === 2025 && (
          <>
            <path d={track(c[0], c[1], [46])} className="campus-run" />
            <path d={track(c[0], c[1], [36.5])} className="campus-lawn" />
            <path d={track(c[0], c[1], [39, 41.5, 44]) + pitch(c[0], c[1])} className="campus-w1" />
          </>
        )}
        {d.lines && <path d={d.lines} className="campus-w1" />}
        {d.trees && <path d={dots(d.trees, era === 2025 ? 2.6 : 2.1)} className={era === 2025 ? 'campus-tree' : 'campus-w1'} />}
        {era === 2001 ? (
          <>
            <path d={blocks} fill={`url(#${p}hatch)`} fillRule="evenodd" stroke="none" />
            <path d={solid.map((x) => over(x.shape)).join('')} className="campus-w2" />
            <path d={sheet === 'e' ? HOUSES_01 : VILLAGE} className="campus-w1" />
          </>
        ) : (
          <>
            <path d={small.map((x) => poly(x.shape)).join('')} className="campus-w2 campus-solid" fillRule="evenodd" />
            {mains.map((x) => <path key={x.id} d={poly(x.shape)} className={`${era === 2025 ? 'campus-w3' : 'campus-w2'} campus-solid`} fillRule="evenodd" />)}
            <path d={dorms.map(balconies).join('')} className="campus-w1" />
          </>
        )}
        <path d={d.walls.map((w) => line(w)).join('')} className="campus-w2" />
        <path d={d.walls.map((w) => teeth(w, 11, -3)).join('')} className="campus-w1" />
      </Geo>
      <TerrainTags era={era} />
      <Spots era={era} at={d.spots} />
      <Labels items={[...d.labels, ...nameLabels(list.filter((x) => !/^班车站（(?!三教)/.test(x.name)), era)]} />
    </g>
  )
})
