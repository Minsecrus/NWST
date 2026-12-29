import { createContext, Fragment, useContext, useMemo, type ReactNode } from 'react'
import { contours, type Ground, type Pt } from './contour'

export type Era = 2001 | 2009 | 2025
export const ERAS: Era[] = [2001, 2009, 2025]

/** 一幅图的尺寸（米）、地形和等高距 */
export interface Sheet {
  w: number
  h: number
  ground: Record<Era, Ground>
  /** 等高线取样步长和等高距 */
  step: number
  gap: number
}
export const Size = createContext<Sheet>(null as never)
const kept = new WeakMap<Ground, ReturnType<typeof contours>>()
function useContour(era: Era) {
  const s = useContext(Size)
  return useMemo(() => {
    const f = s.ground[era]
    if (!kept.has(f)) kept.set(f, contours(f, s))
    return kept.get(f)!
  }, [s, era])
}
/** 图纸坐标 y 向上，画的时候翻过来 */
export function Geo({ children }: { children: ReactNode }) {
  const { h } = useContext(Size)
  return <g transform={`matrix(1 0 0 -1 0 ${h})`}>{children}</g>
}

/** 图上文字。坐标为图纸坐标（米，y 向上），字号随缩放只缓慢变大。 */
export interface Label {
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

export const line = (pts: Pt[], close = false) => 'M' + pts.map((p) => p.join(' ')).join('L') + (close ? 'Z' : '')
export const box = (x: number, y: number, w: number, h: number) => line([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true)

/** 手工描图的习惯：墙线在转角处互相出头 */
export const drafted = (x: number, y: number, w: number, h: number, o = 0.9) =>
  `M${x - o} ${y}H${x + w + o}M${x - o} ${y + h}H${x + w + o}M${x} ${y - o}V${y + h + o}M${x + w} ${y - o}V${y + h + o}`

/** 沿折线一侧画短齿，用于围墙和挡土墙 */
export function teeth(pts: Pt[], step: number, len: number) {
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

export interface Road {
  d: string
  w: number
}
/** 路口转角：角点 x y，圆弧朝 dx dy 方向展开，半径 r */
export type Corner = [x: number, y: number, dx: 1 | -1, dy: 1 | -1, r: number]

/** 道路只画路缘线。先把所有路面并成一片，再往里收一条线宽，路口自然连通。 */
export function Roads({ id, roads, corners = [] }: { id: string; roads: Road[]; corners?: Corner[] }) {
  const { w, h } = useContext(Size)
  const k = 0.448
  const arc = ([x, y, dx, dy, r]: Corner) => `${x + dx * r} ${y}C${x + dx * r * k} ${y} ${x} ${y + dy * r * k} ${x} ${y + dy * r}`
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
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
      <rect width={w} height={h} fill="currentColor" mask={`url(#${id})`} />
    </>
  )
}

/** 等高线遇到房屋和道路断开 */
export function Terrain({ id, era, roads, blocks }: { id: string; era: Era; roads: Road[]; blocks: string }) {
  const { w, h } = useContext(Size)
  const c = useContour(era)
  return (
    <>
      <mask id={id} maskUnits="userSpaceOnUse" x="0" y="0" width={w} height={h}>
        <rect width={w} height={h} fill="#fff" />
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
export function TerrainTags({ era }: { era: Era }) {
  const { h } = useContext(Size)
  const c = useContour(era)
  return (
    <g className="campus-d2 campus-contour">
      {c.tags.map((t, i) => (
        <text key={i} transform={`translate(${t.x} ${h - t.y}) rotate(${t.a})`} dy=".35em" textAnchor="middle" className="campus-elev">{t.t}</text>
      ))}
    </g>
  )
}

export function Labels({ items }: { items: Label[] }) {
  const { h } = useContext(Size)
  return items.map((l) => {
    const rows = Array.isArray(l.t) ? l.t : [l.t]
    const y = h - l.y
    return (
      <g key={rows.join() + l.x + "," + l.y} className={l.lod && `campus-d${l.lod}`}>
        {l.to && <path d={`M${l.to[0]} ${h - l.to[1]}L${l.x} ${y}`} className="campus-w1" />}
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
export function Spots({ era, at }: { era: Era; at: Pt[] }) {
  const { h, ground } = useContext(Size)
  return (
    <g className="campus-d3 campus-contour">
      {at.map(([x, y]) => (
        <text key={x + '-' + y} x={x} y={h - y} dy=".35em" className="campus-elev"><tspan dx="-.2em">·</tspan><tspan dx=".2em">{ground[era](x, y).toFixed(2)}</tspan></text>
      ))}
    </g>
  )
}

export const court = (x: number, y: number) =>
  box(x, y, 15, 28) + `M${x} ${y + 14}h15M${x + 5.7} ${y + 14}a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0` +
  `M${x + 5} ${y}v5.8h5v-5.8M${x + 5} ${y + 28}v-5.8h5v5.8M${x + 0.9} ${y}v3a6.6 6.6 0 0 0 13.2 0v-3M${x + 0.9} ${y + 28}v-3a6.6 6.6 0 0 1 13.2 0v3`
export const tennis = (x: number, y: number) =>
  box(x, y, 11, 23.8) + `M${x + 1.4} ${y}v23.8M${x + 9.6} ${y}v23.8M${x - 1} ${y + 11.9}h13M${x + 1.4} ${y + 5.5}h8.2M${x + 1.4} ${y + 18.3}h8.2M${x + 5.5} ${y + 5.5}v12.8`

