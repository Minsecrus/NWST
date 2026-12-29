import { Fragment, memo, useMemo, type ReactNode } from 'react'
import { contours, ground, type Pt } from './contour'

export type Era = 2001 | 2009 | 2025

/** 图上文字。坐标为图纸坐标（米，y 向上），字号随缩放只缓慢变大。 */
interface Label {
  x: number
  y: number
  t: string | string[]
  a?: 'start' | 'end'
  /** 字号倍数 */
  s?: number
  /** 放大到第几级才显示 */
  lod?: 2 | 3
  vertical?: boolean
  sp?: number
  /** 引线指向的点 */
  to?: Pt
}

const line = (pts: Pt[], close = false) => 'M' + pts.map((p) => p.join(' ')).join('L') + (close ? 'Z' : '')
const box = (x: number, y: number, w: number, h: number) => line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true)

/** 手工描图的习惯：墙线在转角处互相出头 */
const drafted = (x: number, y: number, w: number, h: number, o = 0.9) =>
  `M${x - o} ${y}H${x + w + o}M${x - o} ${y + h}H${x + w + o}M${x} ${y - o}V${y + h + o}M${x + w} ${y - o}V${y + h + o}`

/** 沿折线一侧画短齿，用于围墙和挡土墙 */
function teeth(pts: Pt[], step: number, len: number) {
  let d = ''
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i]
    const [x1, y1] = pts[i + 1]
    const l = Math.hypot(x1 - x0, y1 - y0)
    const [ux, uy] = [(x1 - x0) / l, (y1 - y0) / l]
    const n = Math.floor(l / step)
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) * (l / n)
      d += `M${+(x0 + ux * t).toFixed(2)} ${+(y0 + uy * t).toFixed(2)}l${+(-uy * len).toFixed(2)} ${+(ux * len).toFixed(2)}`
    }
  }
  return d
}

interface Road {
  d: string
  w: number
}
/** 路口转角：角点 x y，圆弧朝 dx dy 方向展开，半径 r */
type Corner = [x: number, y: number, dx: 1 | -1, dy: 1 | -1, r: number]

/** 道路只画路缘线。先把所有路面并成一片，再往里收一条线宽，路口自然连通。 */
function Roads({ id, roads, corners = [] }: { id: string; roads: Road[]; corners?: Corner[] }) {
  const k = 0.448
  const arc = ([x, y, dx, dy, r]: Corner) => `${x + dx * r} ${y}C${x + dx * r * k} ${y} ${x} ${y + dy * r * k} ${x} ${y + dy * r}`
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="300">
        <g fill="none" stroke="#fff">
          {roads.map((r) => <path key={r.d} d={r.d} strokeWidth={r.w} />)}
        </g>
        <g fill="none" stroke="#000">
          {roads.map((r) => <path key={r.d} d={r.d} style={{ strokeWidth: `calc(${r.w}px - var(--l) * 1.7px)` }} />)}
        </g>
        {corners.map((c) => {
          const [x, y, dx, dy, r] = c
          return (
            <Fragment key={c.join()}>
              <path d={`M${x - dx} ${y - dy}L${x + dx * r} ${y - dy}L${arc(c)}L${x - dx} ${y + dy * r}Z`} fill="#000" />
              <path d={'M' + arc(c)} fill="none" stroke="#fff" className="campus-kerb" />
            </Fragment>
          )
        })}
      </mask>
      <rect width="400" height="300" fill="currentColor" mask={`url(#${id})`} />
    </>
  )
}

/** 等高线遇到房屋和道路断开 */
function Terrain({ id, era, roads, blocks }: { id: string; era: Era; roads: Road[]; blocks: string }) {
  const c = useMemo(() => contours(ground[era]), [era])
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width="400" height="300">
        <rect width="400" height="300" fill="#fff" />
        <g fill="none" stroke="#000">{roads.map((r) => <path key={r.d} d={r.d} strokeWidth={r.w} />)}</g>
        <path d={blocks} fill="#000" />
      </mask>
      <g mask={`url(#${id})`} className="campus-contour">
        <path d={c.thin} className="campus-w1" />
        <path d={c.index} className="campus-w2" />
      </g>
    </>
  )
}
function TerrainTags({ era }: { era: Era }) {
  const c = useMemo(() => contours(ground[era]), [era])
  return (
    <g className="campus-d2 campus-contour">
      {c.tags.map((t, i) => (
        <text key={i} transform={`translate(${t.x} ${300 - t.y}) rotate(${t.a})`} dy=".35em" textAnchor="middle" className="campus-elev">{t.t}</text>
      ))}
    </g>
  )
}

function Labels({ items }: { items: Label[] }) {
  return items.map((l) => {
    const rows = Array.isArray(l.t) ? l.t : [l.t]
    const y = 300 - l.y
    return (
      <g key={rows.join() + l.x} className={l.lod && `campus-d${l.lod}`}>
        {l.to && <path d={`M${l.to[0]} ${300 - l.to[1]}L${l.x} ${y}`} className="campus-w1" />}
        <text
          x={l.x}
          y={y}
          textAnchor={l.a ?? 'middle'}
          className={l.vertical ? 'campus-v' : undefined}
          style={{ fontSize: `calc(var(--u) * ${12 * (l.s ?? 1)}px)`, letterSpacing: l.sp ? `${l.sp}em` : undefined }}
        >
          {l.vertical
            ? [...rows[0]].map((ch, i, all) => <tspan key={i} x={l.x} dy={i ? '1.25em' : `${0.36 - (all.length - 1) * 0.625}em`}>{ch}</tspan>)
            : rows.map((r, i) => <tspan key={i} x={l.x} dy={i ? '1.2em' : l.to && l.a ? (l.to[1] < l.y ? '-.2em' : '.95em') : '.36em'} dx={l.a === 'start' ? '.25em' : l.a === 'end' ? '-.25em' : undefined}>{r}</tspan>)}
        </text>
      </g>
    )
  })
}

/** 一处高程注记：点和数字 */
function Spots({ era, at }: { era: Era; at: Pt[] }) {
  return (
    <g className="campus-d3 campus-contour">
      {at.map(([x, y]) => (
        <text key={x + '-' + y} x={x} y={300 - y} dy=".35em" className="campus-elev"><tspan dx="-.2em">·</tspan><tspan dx=".2em">{ground[era](x, y).toFixed(2)}</tspan></text>
      ))}
    </g>
  )
}

const court = (x: number, y: number) =>
  box(x, y, 15, 28) + `M${x} ${y + 14}h15M${x + 5.7} ${y + 14}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0` +
  `M${x + 5} ${y}v5.8h5v-5.8M${x + 5} ${y + 28}v-5.8h5v5.8M${x + 0.9} ${y}v3a6.6 6.6 0 0 0 13.2 0v-3M${x + 0.9} ${y + 28}v-3a6.6 6.6 0 0 1 13.2 0v3`
const tennis = (x: number, y: number) =>
  box(x, y, 11, 23.8) + `M${x + 1.4} ${y}v23.8M${x + 9.6} ${y}v23.8M${x - 1} ${y + 11.9}h13M${x + 1.4} ${y + 5.5}h8.2M${x + 1.4} ${y + 18.3}h8.2M${x + 5.5} ${y + 5.5}v12.8`

const GYM = line([[60, 174], [124, 174], [130, 180], [130, 230], [124, 236], [60, 236], [54, 230], [54, 180]], true)
const GYM_ROOF = line([[66, 182], [118, 182], [122, 186], [122, 224], [118, 228], [66, 228], [62, 224], [62, 186]], true) +
  'M66 182L84 200M118 182L100 200M66 228L84 210M118 228L100 210M84 200H100V210H84Z'
const STEPS = 'M80 174V168.5H104V174M80 172.6H104M80 171.2H104M80 169.9H104'
const STACK = 'M343.6 66a2.4 2.4 0 1 0 4.8 0a2.4 2.4 0 1 0 -4.8 0M344.8 66a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0'
const BOILER = [296, 56, 34, 22] as const
const BOILER_SIDE = [330, 59, 9, 12] as const
const BATH = [300, 126, 24, 14] as const

// ─── 2001 ───────────────────────────────────────────────

const R01: Road[] = [
  { d: 'M-10 272C80 270 180 277 410 274', w: 6 },
  { d: 'M-10 19C100 23 300 15 410 19', w: 5 },
  { d: 'M160 274C163 236 151 206 169 172C186 140 258 140 278 112C286 100 285 84 285 60V18', w: 4 },
]
const HOUSES: [number, number, number, number][] = [
  [56, 232, 52, 8], [56, 215, 52, 8], [56, 194, 44, 8], [56, 177, 52, 8],
]
const SHEDS: [number, number, number, number][] = [[196, 194, 30, 11], [236, 195, 18, 10], [...BATH], [...BOILER], [...BOILER_SIDE]]
const POND_01 = 'M84 60C82 74 96 82 112 79C126 77 136 70 133 58C130 47 118 43 106 45C94 46 85 50 84 60Z'
const WEST_WALL: Pt[] = [[14, 23], [14, 200], [11, 268]]
const EAST_WALL: Pt[] = [[386, 270], [386, 132], [389, 22]]
const blocks01 = [...HOUSES, ...SHEDS].map((b) => box(...b)).join('') + POND_01 + box(292, 88, 44, 24)

const L01: Label[] = [
  { x: 236, y: 282, t: '煤渣路', sp: 0.5 },
  { x: 313, y: 71, t: '老锅炉房' },
  { x: 328, y: 93.5, t: '煤场' },
  { x: 312, y: 136.4, t: '浴室' },
  { x: 82, y: 208.5, t: '职工平房' },
  { x: 211, y: 199.5, t: '仓库' },
  { x: 245, y: 200, t: '木工房', s: 0.9, lod: 2 },
  { x: 108, y: 65, t: '水塘' },
  { x: 214, y: 162, t: '菜地' },
  { x: 200, y: 107, t: '空地', sp: 0.6 },
  { x: 224, y: 102, t: '人防预留地', a: 'start' },
  { x: 236, y: 42, t: '预留检修楼梯井', a: 'end', to: [250, 69] },
  { x: 144, y: 214, t: '热力管沟', vertical: true, s: 0.9 },
  { x: 14, y: 120, t: '围墙', vertical: true, s: 0.9, lod: 2 },
  { x: 386, y: 170, t: '围墙', vertical: true, s: 0.9, lod: 2 },
  { x: 349, y: 62, t: '烟囱', a: 'start', s: 0.9, lod: 2 },
  { x: 82, y: 236, t: '砖1', s: 0.85, lod: 2 },
  { x: 82, y: 219, t: '砖1', s: 0.85, lod: 2 },
  { x: 78, y: 198, t: '砖1', s: 0.85, lod: 2 },
  { x: 82, y: 181, t: '砖1', s: 0.85, lod: 2 },
  { x: 334.5, y: 65, t: '砖1', s: 0.85, lod: 3 },
]

const Era2001 = ({ id }: { id: string }) => (
  <>
    <g className="campus-geo">
      <Terrain id={id + 't'} era={2001} roads={R01} blocks={blocks01} />
      <Roads id={id + 'r'} roads={R01} />
      <path d="M22 196C64 150 100 142 128 124S196 96 236 92S330 40 384 34" className="campus-w1" strokeDasharray="3 1.6" />
      <path d={box(186, 144, 56, 32)} className="campus-w1" strokeDasharray="1.2 1.2" fill={`url(#${id}veg)`} />
      <path d={box(182, 82, 62, 40)} fill={`url(#${id}grass)`} stroke="none" />
      <path d={box(292, 88, 44, 24)} className="campus-w1" strokeDasharray=".5 1.1" fill={`url(#${id}coal)`} />
      <path d={POND_01} className="campus-w2" fill={`url(#${id}water)`} />
      {[...HOUSES, ...SHEDS].map((b) => <path key={b.join()} d={box(...b)} fill={`url(#${id}hatch)`} stroke="none" />)}
      <path d={[...HOUSES, ...SHEDS].map((b) => drafted(...b)).join('')} className="campus-w2" />
      <path d={STACK} className="campus-w1" />
      <path d={line(WEST_WALL) + line(EAST_WALL)} className="campus-w2" />
      <path d={teeth(WEST_WALL, 5, -1.6) + teeth(EAST_WALL, 5, -1.6)} className="campus-w1" />
      <path d={box(222, 46, 62, 52)} className="campus-w1" strokeDasharray="5 1.4 .8 1.4" />
      <path d="M296 71H254M250 71H144V271" className="campus-w2" strokeDasharray="2.6 1.4" />
      <path d={drafted(250, 69, 4, 4, 0.5) + box(251, 70, 2, 2)} className="campus-w3" />
    </g>
    <TerrainTags era={2001} />
    <Spots era={2001} at={[[40, 130], [170, 40], [230, 120], [262, 60], [350, 190], [300, 240], [60, 92], [330, 44], [186, 250]]} />
    <Labels items={L01} />
  </>
)

// ─── 2009 ───────────────────────────────────────────────

const RING: Road[] = [
  { d: 'M-10 274H410', w: 10 },
  { d: 'M-10 21H410', w: 9 },
  { d: 'M32 21V120C32 160 20 176 20 214V274', w: 7 },
  { d: 'M358 21V274', w: 8 },
]
const R09: Road[] = [...RING, { d: 'M154 21V274', w: 7 }, { d: 'M154 96H358', w: 4.5 }]
const C_RING: Corner[] = [
  [23.5, 269, 1, -1, 7], [16.5, 269, -1, -1, 5], [35.5, 25.5, 1, 1, 7], [28.5, 25.5, -1, 1, 7],
  [362, 269, 1, -1, 8], [354, 269, -1, -1, 8], [362, 25.5, 1, 1, 8], [354, 25.5, -1, 1, 8],
]
const C09: Corner[] = [
  ...C_RING,
  [157.5, 269, 1, -1, 7], [150.5, 269, -1, -1, 7], [157.5, 25.5, 1, 1, 7], [150.5, 25.5, -1, 1, 7],
  [157.5, 98.25, 1, 1, 5], [157.5, 93.75, 1, -1, 5], [354, 98.25, -1, 1, 5], [354, 93.75, -1, -1, 5],
]
const SUNK: Pt[] = [[228, 54], [274, 54], [274, 84], [249, 84], [249, 79], [228, 79], [228, 54]]
const STORES: [number, number, number, number][] = [[196, 60, 24, 7], [196, 74.5, 24, 7]]
const blocks09 = GYM + line(SUNK, true) + [...STORES, BOILER, BOILER_SIDE, BATH].map((b) => box(...(b as [number, number, number, number]))).join('') + box(50, 114, 80, 36) + POND_01
const PITS: Pt[] = [[285, 71], [226, 71], [176, 71], [176, 110], [176, 150], [176, 190], [176, 230], [176, 264]]

const L09: Label[] = [
  { x: 92, y: 274, t: '梧桐大道', sp: 0.4 },
  { x: 92, y: 21, t: '求是路', sp: 0.4 },
  { x: 154, y: 226, t: '勤业路', vertical: true },
  { x: 358, y: 206, t: '笃行路', vertical: true },
  { x: 92, y: 191, t: '体育馆' },
  { x: 92, y: 233, t: '砼2', s: 0.85, lod: 2 },
  { x: 90, y: 107, t: '篮球场' },
  { x: 280, y: 42, t: ['中区4号实验附楼', '（下沉）'], a: 'start', to: [266, 54] },
  { x: 279, y: 87, t: '人防配电口', a: 'start', to: [253, 72] },
  { x: 313, y: 60.5, t: '换热站' },
  { x: 312, y: 129.8, t: '浴室' },
  { x: 208, y: 63.5, t: '库房', s: 0.95 },
  { x: 208, y: 78, t: '库房', s: 0.95 },
  { x: 176, y: 131, t: '综合管廊', vertical: true, s: 0.9 },
  { x: 262, y: 194, t: '学生公寓预留用地' },
  { x: 251, y: 76, t: '门厅', s: 0.85, lod: 3 },
  { x: 237, y: 58, t: '砼-1', s: 0.85, lod: 3 },
  { x: 349, y: 66, t: '停用', a: 'start', s: 0.85, lod: 3 },
]

const Era2009 = ({ id }: { id: string }) => (
  <>
    <g className="campus-geo">
      <Terrain id={id + 't'} era={2009} roads={R09} blocks={blocks09} />
      <Roads id={id + 'r'} roads={R09} corners={C09} />
      <path d={POND_01} className="campus-w1" />
      <path d={GYM} className="campus-w3" />
      <path d={GYM_ROOF + STEPS} className="campus-w1" />
      <path d={[54, 72.5, 91, 109.5].map((x) => court(x, 118)).join('') + box(50, 114, 78.5, 36)} className="campus-w1" />
      <path d={box(182, 168, 164, 88)} className="campus-w1" strokeDasharray="5 1.4 .8 1.4" />
      {[...STORES, BATH, BOILER, BOILER_SIDE].map((b) => <path key={b.join()} d={box(...(b as [number, number, number, number]))} className="campus-w2" />)}
      <path d={STACK} className="campus-w1" />
      <path d="M296 72.2H274M296 69.8H274M228 72.2H174.8V269M228 69.8H177.2M177.2 72.2V269" className="campus-w1" strokeDasharray="2.4 1.2" />
      <path d={PITS.map(([x, y]) => `M${x - 1.2} ${y}a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0`).join('')} className="campus-w1 campus-solid" />
      <path d={line(SUNK)} className="campus-w3" />
      <path d={teeth(SUNK, 2.4, 1.3)} className="campus-w1" />
      <path d={line([[231, 57], [271, 57], [271, 81], [252, 81], [252, 76], [231, 76]], true)} className="campus-w1" strokeDasharray="1.6 1" />
      <path d={box(246, 65, 10, 13)} className="campus-w3 campus-solid" />
      <path d={box(250, 69, 4, 4) + 'M250 69l4 4M254 69l-4 4'} className="campus-w2" />
    </g>
    <TerrainTags era={2009} />
    <Spots era={2009} at={[[44, 158], [140, 40], [186, 40], [240, 110], [340, 40], [260, 240], [320, 180], [148, 160]]} />
    <Labels items={L09} />
  </>
)

// ─── 2025 ───────────────────────────────────────────────

const R25: Road[] = [...RING, { d: 'M154 96V274', w: 7 }, { d: 'M32 96H358', w: 4 }, { d: 'M261 96V274', w: 5 }]
const C25: Corner[] = [
  ...C_RING,
  [157.5, 269, 1, -1, 7], [150.5, 269, -1, -1, 7], [157.5, 98, 1, 1, 6], [150.5, 98, -1, 1, 6],
  [263.5, 269, 1, -1, 6], [258.5, 269, -1, -1, 6], [263.5, 98, 1, 1, 5], [258.5, 98, -1, 1, 5],
  [354, 98, -1, 1, 5], [354, 94, -1, -1, 5], [35.5, 98, 1, 1, 5], [35.5, 94, 1, -1, 5],
]
const LAWN = 'M50 29H262C267 29 270 32 270 37V82C270 88 267 91 261 91H52C44 91 40 87 40 79V39C40 33 44 29 50 29Z'
const GARDEN = 'M169 102H249C252 102 254 104 254 107V159C254 162 252 164 249 164H169C166 164 164 162 164 159V107C164 104 166 102 169 102Z'
const POND_25 = 'M82 62C80 74 92 80 106 78C116 76 122 80 130 74C137 68 134 56 124 52C114 48 108 50 98 47C88 45 83 52 82 62Z'
const HALLS: [number, number, number, number, string][] = [
  [186, 235, 64, 15, '1号楼'], [186, 206, 64, 15, '2号楼'], [274, 235, 64, 15, '3号楼'], [274, 206, 64, 15, '4号楼'],
]
const SERVICE = [186, 176, 64, 14] as const
const VENTS = box(250, 69, 4, 4) + box(255.5, 74, 4, 4)
const PATHS: Road[] = [{ d: 'M154 95C152 84 144 76 146 62C148 48 158 40 166 28', w: 2 }, { d: 'M146 66C168 74 176 48 200 44C224 40 236 58 246 58C258 58 264 48 271 46', w: 2 }, { d: 'M40 60C56 66 66 40 86 40C110 38 130 34 151 42', w: 2 }, { d: 'M176 98C178 120 196 140 210 146S238 152 240 168', w: 2 }, { d: 'M210 146C222 138 244 128 258 126', w: 2 }]
const blocks25 = GYM + HALLS.map(([x, y, w, h]) => box(x, y, w, h)).join('') + box(...SERVICE) + box(50, 114, 80, 36) + POND_25 + VENTS + box(290, 50, 56, 34) + box(276, 112, 66, 38)

const inside = (x: number, y: number, a: number, b: number, c: number, d: number) => x > a && x < c && y > b && y < d
const TREES: Pt[] = (() => {
  const t: Pt[] = []
  for (let x = 44; x < 350; x += 9) {
    if (![154, 261].some((r) => Math.abs(x - r) < 11)) t.push([x, 265.5])
  }
  for (let y = 108; y < 262; y += 9) t.push([350.5, y])
  for (let y = 108; y < 262; y += 9) if (y > 162) t.push([147, y])
  let s = 7
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; t.length < 178 && i < 4000; i++) {
    const south = rnd() < 0.62
    const x = south ? 44 + rnd() * 222 : 172 + rnd() * 82
    const y = south ? 32 + rnd() * 56 : 102 + rnd() * 62
    // 草坪中央和亭子边上留空
    if (south && (inside(x, y, 76, 42, 140, 84) || inside(x, y, 156, 50, 268, 91) || inside(x, y, 228, 40, 270, 91))) continue
    if (!south && inside(x, y, 190, 112, 232, 146)) continue
    if (t.some(([a, b]) => Math.hypot(a - x, b - y) < 4.6)) continue
    t.push([+x.toFixed(1), +y.toFixed(1)])
  }
  return t
})()

const L25: Label[] = [
  { x: 300, y: 274, t: '梧桐大道', sp: 0.4 },
  { x: 214, y: 21, t: '求是路', sp: 0.4 },
  { x: 154, y: 186, t: '勤业路', vertical: true },
  { x: 358, y: 136, t: '笃行路', vertical: true },
  { x: 92, y: 216, t: '体育馆', s: 1.1 },
  { x: 90, y: 155, t: '篮球场' },
  { x: 210, y: 53, t: '中心绿地', s: 1.2, sp: 0.15 },
  { x: 244, y: 85, t: '4号排风亭', a: 'end', to: [255.5, 78] },
  { x: 108, y: 55, t: '映梧池' },
  { x: 218, y: 228, t: '新建本科生公寓' },
  ...HALLS.map(([x, y, w, h, t]): Label => ({ x: x + w / 2, y: y + h / 2, t })),
  { x: 218, y: 183, t: '生活服务楼' },
  { x: 309, y: 105, t: '网球场' },
  { x: 344, y: 78, t: '停车场', a: 'end' },
  { x: 199, y: 238.2, t: '砼6', s: 0.85, lod: 3 },
  { x: 92, y: 222, t: '砼2', s: 0.85, lod: 3 },
]

const Era2025 = ({ id }: { id: string }) => (
  <>
    <g className="campus-geo">
      <path d={LAWN} className="campus-lawn" />
      <path d={GARDEN} className="campus-lawn" />
      <Terrain id={id + 't'} era={2025} roads={R25} blocks={blocks25} />
      <Roads id={id + 'r'} roads={R25} corners={C25} />
      <clipPath id={id + 'c'}><path d={LAWN + GARDEN} /></clipPath>
      <g clipPath={`url(#${id}c)`} className="campus-path"><Roads id={id + 'p'} roads={PATHS} /></g>
      <path d={POND_25} className="campus-water" />
      <path d={TREES.map(([x, y]) => `M${x - 1.9} ${y}a1.9 1.9 0 1 0 3.8 0a1.9 1.9 0 1 0 -3.8 0`).join('')} className="campus-tree" />
      <path d={[54, 72.5, 91, 109.5].map((x) => court(x, 118)).join('') + box(50, 114, 78.5, 36)} className="campus-w1" />
      <path d={[281, 304, 327].map((x) => tennis(x, 119)).join('') + box(276, 112, 66, 38)} className="campus-w1" />
      <path d={box(290, 50, 56, 34) + Array.from({ length: 21 }, (_, i) => `M${293 + i * 2.5} 50v5.3M${293 + i * 2.5} 84v-5.3M${293 + i * 2.5} 61.7v10.6`).join('') + 'M293 67H343'} className="campus-w1" />
      <path d={GYM + HALLS.map(([x, y, w, h]) => box(x, y, w, h)).join('') + box(...SERVICE)} className="campus-w3 campus-solid" />
      <path d={GYM_ROOF + STEPS} className="campus-w1" />
      <path d={HALLS.map(([x, y, w, h]) => `M${x} ${y + h / 2}h6M${x + w - 6} ${y + h / 2}h6` + Array.from({ length: 9 }, (_, i) => `M${x + 4 + i * 6.4} ${y}v-1.3h4.6v1.3`).join('')).join('')} className="campus-w1" />
      <path d={VENTS} className="campus-w3 campus-vent" />
      <path d="M250 71h4M250 72h4M250 70h4M255.5 76h4M255.5 77h4M255.5 75h4" className="campus-w1" />
    </g>
    <TerrainTags era={2025} />
    <Spots era={2025} at={[[252, 65], [200, 58], [60, 48], [140, 104], [244, 104], [320, 192], [268, 182], [44, 160]]} />
    <Labels items={L25} />
  </>
)

const DRAW: Record<Era, (p: { id: string }) => ReactNode> = { 2001: Era2001, 2009: Era2009, 2025: Era2025 }

/** 一个年代的图层 */
export const Layer = memo(function Layer({ era, id, opacity }: { era: Era; id: string; opacity: number }) {
  if (!opacity) return null
  const Draw = DRAW[era]
  return <g className={`campus-${era}`} style={{ opacity }}><Draw id={`${id}${era}`} /></g>
})

/** 2001 年手工图用的填充图例 */
export const Fills = memo(function Fills({ id }: { id: string }) {
  const p = `${id}2001`
  const box = { patternUnits: 'userSpaceOnUse' as const }
  return (
    <defs className="campus-2001">
      <pattern id={p + 'hatch'} {...box} width="2.2" height="2.2" patternTransform="rotate(45)"><path d="M0 0V2.2" stroke="currentColor" style={{ strokeWidth: 'calc(var(--l) * .55px)' }} /></pattern>
      <pattern id={p + 'coal'} {...box} width="4" height="4"><path d="M.6 .8h.7M2.6 2.8h.7" stroke="currentColor" style={{ strokeWidth: 'calc(var(--l) * 1px)' }} /></pattern>
      <pattern id={p + 'water'} {...box} width="12" height="5"><path d="M1 1.2h5M7 3.7h4" stroke="currentColor" style={{ strokeWidth: 'calc(var(--l) * .55px)' }} /></pattern>
      <pattern id={p + 'veg'} {...box} width="9" height="8"><path d="M1.2 1v1.8M.2 3.2C.4 2 1.2 1.4 1.2 1M2.2 3.2C2 2 1.2 1.4 1.2 1M5.8 5v1.8M4.8 7.2C5 6 5.8 5.4 5.8 5M6.8 7.2C6.6 6 5.8 5.4 5.8 5" stroke="currentColor" style={{ strokeWidth: 'calc(var(--l) * .55px)' }} fill="none" /></pattern>
      <pattern id={p + 'grass'} {...box} width="12" height="10"><path d="M1 1v1.8M2 1v1.8M7 6v1.8M8 6v1.8" stroke="currentColor" style={{ strokeWidth: 'calc(var(--l) * .6px)' }} /></pattern>
    </defs>
  )
})
