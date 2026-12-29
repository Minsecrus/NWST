import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { cellAt, GRID, SURVEY } from '@/kernel/facts'
import { Fills, Layer, type Era } from './plan'

const W = GRID.size * GRID.cols
const H = GRID.size * GRID.rows
const MAX = 12
const ERAS: Era[] = [2001, 2009, 2025]

/** 各年代图上 M04 一带的注记，截屏时写进去 */
const NEAR: Record<Era, string> = {
  2001: '空地，预留检修楼梯井',
  2009: '中区4号实验附楼（下沉），人防配电口',
  2025: '中心绿地，4号排风亭',
}

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
const num = (s: string | null) => (s?.trim() && Number.isFinite(+s) ? +s : null)

/** 视野：左上角（图面坐标，y 向下）与放大倍数 */
interface View {
  x: number
  y: number
  z: number
}
const FULL: View = { x: 0, y: 0, z: 1 }
const fit = ({ x, y, z }: View): View => {
  const k = clamp(z, 1, MAX)
  return { z: k, x: clamp(x, 0, W - W / k), y: clamp(y, 0, H - H / k) }
}
const around = (x: number, y: number, z: number) => fit({ x: x - W / z / 2, y: H - y - H / z / 2, z })

export function CampusMap() {
  const { query, go } = useSite()
  const id = 'p' + useId().replace(/\W/g, '')
  const qx = num(query.get('x'))
  const qy = num(query.get('y'))
  const at = qx !== null && qy !== null && qx >= 0 && qx < W && qy >= 0 && qy < H ? { x: qx, y: qy } : null

  const [alpha, setAlpha] = useState<Record<Era, number>>({ 2001: 0, 2009: 0, 2025: 100 })
  const [view, setView] = useState<View>(() => (at ? around(at.x, at.y, 4) : FULL))
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null)
  const [width, setWidth] = useState(800)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ px: number; py: number; from: View } | null>(null)

  useEffect(() => {
    if (qx !== null && qy !== null) setView(around(qx, qy, 4))
  }, [qx, qy])

  useLayoutEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => el.clientWidth && setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const zoomAt = useCallback((f: number, cx = 0.5, cy = 0.5) => {
    setView((v) => {
      const z = clamp(v.z * f, 1, MAX)
      return fit({ z, x: v.x + cx * W * (1 / v.z - 1 / z), y: v.y + cy * H * (1 / v.z - 1 / z) })
    })
  }, [])

  // React 的 onWheel 是 passive 的，拦不住页面滚动
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoomAt(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoomAt])

  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const d = drag.current
    if (d) setView(fit({ ...d.from, x: d.from.x - ((e.clientX - d.px) / r.width) * (W / d.from.z), y: d.from.y - ((e.clientY - d.py) / r.height) * (H / d.from.z) }))
    const x = view.x + ((e.clientX - r.left) / r.width) * (W / view.z)
    const y = H - view.y - ((e.clientY - r.top) / r.height) * (H / view.z)
    setMouse(x >= 0 && x < W && y >= 0 && y < H ? { x, y } : null)
  }

  const shown = ERAS.filter((e) => alpha[e] > 30)
  const saw = alpha[2009] > 30
  useTitle('校园总平图')
  useSeen('map2009', saw)
  usePageShot({
    title: '校园总平图 中区分幅图',
    lines: [
      ...(at ? [`定位 X ${at.x}，Y ${at.y}，网格 ${cellAt(at.x, at.y)}`] : []),
      `网格 ${SURVEY.cell}（X 240–260，Y 60–80）`,
      ...shown.map((e) => `${e}年：${NEAR[e]}`),
    ],
    tag: saw ? 'map' : undefined,
  })

  const s = (width / W) * view.z // 每米多少像素
  const grow = Math.log2(view.z)
  const vars = { '--u': (1 + grow / 6) / s, '--l': (1 + grow / 4) / s } as CSSProperties
  const cls = ['campus-map', view.z >= 1.8 && 'z2', view.z >= 3.2 && 'z3'].filter(Boolean).join(' ')
  const bar = [100, 50, 20, 10, 5, 2].find((m) => m * s <= 130) ?? 2
  const strip = (n: number, start: number, span: number) =>
    Array.from({ length: n }, (_, i) => {
      // 视野内这一格的可见部分的中点
      const a = Math.max(i * GRID.size, start)
      const b = Math.min((i + 1) * GRID.size, start + span)
      return { i, from: ((a - start) / span) * 100, size: ((b - a) / span) * 100 }
    }).filter((c) => c.size > 0)

  return (
    <div className="campus-wrap"><div className="campus-sheet">
      <div className="campus-plan">
        <div className="campus-cols">
          {strip(GRID.cols, view.x, W / view.z).map((c) => <span key={c.i} style={{ left: c.from + '%', width: c.size + '%' }}>{String.fromCharCode(65 + c.i)}</span>)}
        </div>
        <div className="campus-rows">
          {strip(GRID.rows, view.y, H / view.z).map((c) => <span key={c.i} style={{ top: c.from + '%', height: c.size + '%' }}>{String(GRID.rows - c.i).padStart(2, '0')}</span>)}
        </div>
        <div
          ref={box}
          className="campus-view"
          onPointerDown={(e) => {
            if (e.button) return
            e.currentTarget.setPointerCapture(e.pointerId)
            drag.current = { px: e.clientX, py: e.clientY, from: view }
          }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          <svg className={cls} style={vars} viewBox={`${view.x} ${view.y} ${W / view.z} ${H / view.z}`} role="img" aria-label="中区分幅图">
            <Fills id={id} />
            <path className="campus-grid" d={Array.from({ length: GRID.cols - 1 }, (_, i) => `M${(i + 1) * GRID.size} 0V${H}`).join('') + Array.from({ length: GRID.rows - 1 }, (_, i) => `M0 ${(i + 1) * GRID.size}H${W}`).join('')} />
            {ERAS.map((e) => <Layer key={e} era={e} id={id} opacity={alpha[e] / 100} />)}
            <g className="campus-way">
              <text x="5" y="12" dy=".36em">← 往西区</text>
              <text x="372" y="12" dy=".36em" textAnchor="end">往东区 →</text>
            </g>
            {at && (
              <g className="campus-cross">
                <path d={`M0 ${H - at.y}H${W}M${at.x} 0V${H}`} />
                <circle cx={at.x} cy={H - at.y} style={{ r: `calc(var(--l) * 6px)` }} />
              </g>
            )}
          </svg>
          <svg className="campus-north" viewBox="0 0 26 44" aria-label="指北针">
            <path d="M13 14L6 42L13 35Z" fill="#333" stroke="#333" strokeLinejoin="round" />
            <path d="M13 14L20 42L13 35Z" fill="#fff" stroke="#333" strokeLinejoin="round" />
            <text x="13" y="11" textAnchor="middle">北</text>
          </svg>
          <div className="campus-scale">
            <div className="campus-bar" style={{ width: bar * s }}>
              <i /><i /><i /><i />
              <span>0</span>
              <span>{bar} m</span>
            </div>
          </div>
        </div>
      </div>
      <div className="campus-side">
        {ERAS.map((e) => (
          <label key={e} className={`campus-layer campus-${e}`}>
            <span>{e}年</span>
            <input type="range" min="0" max="100" value={alpha[e]} onChange={(ev) => setAlpha({ ...alpha, [e]: +ev.target.value })} aria-label={`${e}年图层不透明度`} />
            <output>{alpha[e]}%</output>
          </label>
        ))}
        <div className="campus-zoom">
          <button onClick={() => zoomAt(1.6)}>放大</button>
          <button onClick={() => zoomAt(1 / 1.6)}>缩小</button>
          <button onClick={() => setView(FULL)}>全图</button>
        </div>
        <form
          key={query.toString()}
          className="campus-goto"
          onSubmit={(e) => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            const [x, y] = [num(String(f.get('x'))), num(String(f.get('y')))]
            if (x !== null && y !== null) go(`?x=${x}&y=${y}`)
          }}
        >
          <label>X <input type="text" name="x" size={4} defaultValue={query.get('x') ?? ''} inputMode="decimal" /></label>
          <label>Y <input type="text" name="y" size={4} defaultValue={query.get('y') ?? ''} inputMode="decimal" /></label>
          <button>定位</button>
          {qx !== null && qy !== null && !at && <p className="red">坐标超出本图幅（X 0–{W}，Y 0–{H}）。</p>}
        </form>
        <div className="campus-read num">
          {mouse && <><span>X {mouse.x.toFixed(1)}</span><span>Y {mouse.y.toFixed(1)}</span><b>{cellAt(mouse.x, mouse.y)}</b></>}
        </div>
      </div>
    </div></div>
  )
}
