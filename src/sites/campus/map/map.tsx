import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { SURVEY } from '@/kernel/facts'
import { useGame } from '@/kernel/store'
import { bikes, FRAMES } from '../travel'
import { mid } from './contour'
import { ERAS, Size, type Era, type Sheet } from './kit'
import { EAST, Outer, WEST } from './outer'
import { cellOf, findPlaces, hit, NOW, parseSpot, placeOf, roomPlace, SHEETS, type Place, type SheetId } from './places'
import { Fills, Layer } from './plan'
import { between, nearest } from './route'

const PAPER: Record<SheetId, Sheet> = { w: WEST, m: { w: 400, h: 300, ground: mid, step: 2.5, gap: 0.5 }, e: EAST }
const HOME = 'e-d9'

/** 各年代图上的注记，截屏时写进去 */
const NEAR: Record<SheetId, Record<Era, string>> = {
  m: { 2001: '空地，预留检修楼梯井', 2009: '中区4号实验附楼（下沉），人防配电口', 2025: '中心绿地，4号排风亭' },
  e: { 2001: '一教北侧为 221 至 228 号学生宿舍，东图以东为平房和水塔', 2009: '226、227、228 号学生宿舍，东图以东为平房和水塔', 2025: '一教北侧为研究生活动中心和停车场，东图以东为新科研楼' },
  w: { 2001: '第三教学楼，1 至 4 号楼，其余为水田、旱地', 2009: '1 至 11 号楼，物理实验楼，工科实验楼', 2025: '1 至 12 号楼，一〇八算力机房' },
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

export function CampusMap({ sheet: asked }: { sheet: SheetId }) {
  const { query, go } = useSite()
  const place = placeOf(query.get('p'))
  const sheet = place?.sheet ?? asked
  const S = SHEETS[sheet]
  const { w: W, h: H } = S
  const MAX = sheet === 'm' ? 12 : 18
  const id = 'p' + useId().replace(/\W/g, '')
  const qx = num(query.get('x'))
  const qy = num(query.get('y'))
  const at = qx !== null && qy !== null && qx >= 0 && qx < W && qy >= 0 && qy < H ? { x: qx, y: qy } : null
  const q = query.get('q') ?? ''

  const fit = useCallback(({ x, y, z }: View): View => {
    const k = clamp(z, 1, MAX)
    return { z: k, x: clamp(x, 0, W - W / k), y: clamp(y, 0, H - H / k) }
  }, [W, H, MAX])
  const around = useCallback((x: number, y: number, z: number) => fit({ x: x - W / z / 2, y: H - y - H / z / 2, z }), [W, H, fit])

  const [alpha, setAlpha] = useState<Record<Era, number>>({ 2001: 0, 2009: 0, 2025: 100 })
  const [marks, setMarks] = useState({ frame: false, bus: false })
  const [view, setView] = useState<View>(FULL)
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null)
  const [width, setWidth] = useState(800)
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ px: number; py: number; from: View; moved: boolean } | null>(null)
  /** 在图上直接点中的，视野不动 */
  const clicked = useRef('')

  useEffect(() => {
    if (place) {
      if (clicked.current !== place.id) setView(around(place.door[0], place.door[1], sheet === 'm' ? 2 : 2.6))
      clicked.current = ''
    } else if (qx !== null && qy !== null) setView(around(qx, qy, 4))
    else if (!clicked.current) setView(FULL)
    clicked.current = ''
  }, [place, qx, qy, sheet, around])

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
  }, [W, H, MAX, fit])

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

  const point = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { x: view.x + ((e.clientX - r.left) / r.width) * (W / view.z), y: H - view.y - ((e.clientY - r.top) / r.height) * (H / view.z), r }
  }
  const move = (e: PointerEvent) => {
    const { x, y, r } = point(e)
    const d = drag.current
    if (d) {
      if (Math.hypot(e.clientX - d.px, e.clientY - d.py) > 4) d.moved = true
      if (d.moved) setView(fit({ ...d.from, x: d.from.x - ((e.clientX - d.px) / r.width) * (W / d.from.z), y: d.from.y - ((e.clientY - d.py) / r.height) * (H / d.from.z) }))
    }
    setMouse(x >= 0 && x < W && y >= 0 && y < H ? { x, y } : null)
  }
  const up = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d || d.moved) return
    const { x, y } = point(e)
    const p = hit(sheet, x, y, shown)
    if (p?.id === place?.id) return
    clicked.current = p?.id ?? '-'
    if (p) go(`${S.path}?p=${p.id}`)
    else if (place) go(S.path)
  }

  const shown = ERAS.filter((e) => alpha[e] > 30)
  const saw = sheet === 'm' && alpha[2009] > 30
  const over = mouse && !drag.current ? hit(sheet, mouse.x, mouse.y, shown) : undefined
  useTitle(place ? place.name : `校园总平图${sheet === 'm' ? '' : ' ' + S.name}`)
  useSeen('map2009', saw)
  usePageShot({
    title: `校园总平图 ${S.name}分幅图`,
    lines: [
      ...(place ? [place.name, place.use, ...(place.past ? [place.past] : place.from > 1000 && !place.quiet ? [`${place.from} 年建成`] : [])] : []),
      ...(at ? [`定位 X ${at.x}，Y ${at.y}，网格 ${cellOf(sheet, at.x, at.y)}`] : []),
      ...(sheet === 'm' ? [`网格 ${SURVEY.cell}（X 240–260，Y 60–80）`] : []),
      ...shown.map((e) => `${e}年：${NEAR[sheet][e]}`),
    ],
    tag: saw ? 'map' : undefined,
  })

  const s = (width / W) * view.z // 每米多少像素
  const grow = Math.log2(view.z)
  // 东西两幅比例尺小，窗口窄的时候字跟着缩一点，不然盖住房子
  const small = sheet === 'm' ? 1 : clamp(width / 740, 0.84, 1)
  const vars = { '--u': (small * (1 + grow / 6)) / s, '--l': (1 + grow / 4) / s } as CSSProperties
  const cls = ['campus-map', view.z >= 1.8 && 'z2', view.z >= 3.2 && 'z3'].filter(Boolean).join(' ')
  const bar = [200, 100, 50, 20, 10, 5, 2].find((m) => m * s <= 130) ?? 2
  const strip = (n: number, start: number, span: number) =>
    Array.from({ length: n }, (_, i) => {
      // 视野内这一格的可见部分的中点
      const a = Math.max(i * S.cell, start)
      const b = Math.min((i + 1) * S.cell, start + span)
      return { i, from: ((a - start) / span) * 100, size: ((b - a) / span) * 100 }
    }).filter((c) => c.size > 0)

  const from = placeOf(query.get('from')) ?? placeOf(HOME)!
  const trip = place && !place.to && !place.quiet && from.id !== place.id ? between(from, place) : undefined
  const clock = useGame((g) => g.clock)
  const flip = (y: number) => H - y

  return (
    <div className="campus-wrap">
      <div className="campus-sheet">
        <div className="campus-plan">
          <div className="campus-cols">
            {strip(20, view.x, W / view.z).map((c) => <span key={c.i} style={{ left: c.from + '%', width: c.size + '%' }}>{String.fromCharCode(65 + c.i)}</span>)}
          </div>
          <div className="campus-rows">
            {strip(15, view.y, H / view.z).map((c) => <span key={c.i} style={{ top: c.from + '%', height: c.size + '%' }}>{String(15 - c.i).padStart(2, '0')}</span>)}
          </div>
          <div
            ref={box}
            className={over ? 'campus-view on' : 'campus-view'}
            onPointerDown={(e) => {
              if (e.button || (e.target as Element).closest('a')) return
              e.currentTarget.setPointerCapture(e.pointerId)
              drag.current = { px: e.clientX, py: e.clientY, from: view, moved: false }
            }}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={() => (drag.current = null)}
            onPointerLeave={() => setMouse(null)}
          >
            <Size.Provider value={PAPER[sheet]}>
              <svg className={cls} style={vars} viewBox={`${view.x} ${view.y} ${W / view.z} ${H / view.z}`} role="img" aria-label={`${S.name}分幅图`}>
                <Fills id={id} k={S.cell / 20} />
                <path className="campus-grid" d={Array.from({ length: 19 }, (_, i) => `M${(i + 1) * S.cell} 0V${H}`).join('') + Array.from({ length: 14 }, (_, i) => `M0 ${(i + 1) * S.cell}H${W}`).join('')} />
                {ERAS.map((e) => (sheet === 'm' ? <Layer key={e} era={e} id={id} opacity={alpha[e] / 100} /> : <Outer key={sheet + e} sheet={sheet} era={e} id={id} opacity={alpha[e] / 100} />))}
                {place && <path className="campus-pick" d={place.shape.map((ps) => 'M' + ps.map(([x, y]) => `${x} ${flip(y)}`).join('L') + 'Z').join('')} />}
                {trip && <path className="campus-route" d={'M' + trip.line.map(([x, y]) => `${(x - S.ox).toFixed(1)} ${flip(y - S.oy).toFixed(1)}`).join('L')} />}
                {marks.frame && FRAMES.filter((f) => placeOf(f.place)!.sheet === sheet).map((f) => <Mark key={f.name} at={placeOf(f.place)!.door} h={H} sign="P" name={`${bikes(f.name, clock)} 辆`} />)}
                {marks.bus && NOW.filter((p) => p.sheet === sheet && /^班车站/.test(p.name)).map((p) => <Mark key={p.id} at={p.door} h={H} sign="站" name={p.name.slice(4, -1)} />)}
                {at && (
                  <g className="campus-cross">
                    <path d={`M0 ${H - at.y}H${W}M${at.x} 0V${H}`} />
                    <circle cx={at.x} cy={H - at.y} style={{ r: `calc(var(--l) * 6px)` }} />
                  </g>
                )}
              </svg>
            </Size.Provider>
            {sheet !== 'w' && <A className="campus-way to-w" href={sheet === 'm' ? '/map/west' : '/map'}>← 往{sheet === 'm' ? '西区' : '中区'}</A>}
            {sheet !== 'e' && <A className="campus-way to-e" href={sheet === 'm' ? '/map/east' : '/map'}>往{sheet === 'm' ? '东区' : '中区'} →</A>}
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
          <p className="campus-sheets">
            {(['w', 'm', 'e'] as const).map((k) => (k === sheet ? <b key={k}>{SHEETS[k].name}</b> : <A key={k} href={SHEETS[k].path}>{SHEETS[k].name}</A>))}
          </p>
          <Find key={query.toString()} sheet={sheet} at={at} q={q} bad={qx !== null && qy !== null && !at} />
          {ERAS.map((e) => (
            <label key={e} className={`campus-layer campus-${e}`}>
              <span>{e}年</span>
              <input type="range" min="0" max="100" value={alpha[e]} onChange={(ev) => setAlpha({ ...alpha, [e]: +ev.target.value })} aria-label={`${e}年图层不透明度`} />
              <output>{alpha[e]}%</output>
            </label>
          ))}
          <div className="campus-marks">
            <label><input type="checkbox" checked={marks.frame} onChange={(e) => setMarks({ ...marks, frame: e.target.checked })} />单车停车框</label>
            <label><input type="checkbox" checked={marks.bus} onChange={(e) => setMarks({ ...marks, bus: e.target.checked })} />班车站</label>
          </div>
          <div className="campus-zoom">
            <button onClick={() => zoomAt(1.6)}>放大</button>
            <button onClick={() => zoomAt(1 / 1.6)}>缩小</button>
            <button onClick={() => setView(FULL)}>全图</button>
          </div>
          <div className="campus-read num">
            {mouse && <><span>X {mouse.x.toFixed(1)}</span><span>Y {mouse.y.toFixed(1)}</span><b>{cellOf(sheet, mouse.x, mouse.y)}</b></>}
          </div>
          <div className="campus-over">{over?.name}</div>
        </div>
        {place && <Detail p={place} from={from} trip={trip} />}
      </div>
    </div>
  )
}

const Mark = ({ at: [x, y], h, sign, name }: { at: readonly [number, number]; h: number; sign: string; name: string }) => (
  <g className="campus-mark" transform={`translate(${x} ${h - y})`}>
    <rect style={{ x: 'calc(var(--l) * -7px)', y: 'calc(var(--l) * -7px)', width: 'calc(var(--l) * 14px)', height: 'calc(var(--l) * 14px)' }} />
    <text dy=".36em" textAnchor="middle" className="sign">{sign}</text>
    <text className="campus-d2" style={{ transform: 'translate(calc(var(--l) * 10px), 0)' }} dy=".36em">{name}</text>
  </g>
)

/** 定位和找地点用同一个框 */
function Find({ sheet, at, q, bad }: { sheet: SheetId; at: { x: number; y: number } | null; q: string; bad: boolean }) {
  const { go } = useSite()
  const S = SHEETS[sheet]
  const list = q ? findPlaces(q) : []
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const text = String(new FormData(e.currentTarget).get('q')).trim()
    if (!text) return
    const spot = parseSpot(text, sheet)
    if (spot) return go(`${SHEETS[spot.sheet].path}?x=${spot.x}&y=${spot.y}`)
    const room = roomPlace(text)
    const hits = room ? [room] : findPlaces(text)
    if (hits.length === 1) return go(`${SHEETS[hits[0].sheet].path}?p=${hits[0].id}`)
    go(`${S.path}?q=${encodeURIComponent(text)}`)
  }
  return (
    <form className="campus-goto" onSubmit={submit}>
      <input type="text" name="q" defaultValue={q || (at ? `${at.x}, ${at.y}` : '')} aria-label="地点、坐标或格号" placeholder="地点、坐标或格号" spellCheck={false} />
      <button>定位</button>
      {bad && <p className="red">坐标超出本图幅（X 0–{S.w}，Y 0–{S.h}）。</p>}
      {q && !list.length && <p className="red">没有找到“{q}”。请填地点名称，或坐标、格号，如 252, 71 或 C07。</p>}
      {list.length > 0 && (
        <ul>
          {list.slice(0, 14).map((p) => <li key={p.id}><A href={`${SHEETS[p.sheet].path}?p=${p.id}`}>{p.name}</A>{p.to ? `（${p.to} 年前）` : ''}</li>)}
        </ul>
      )}
    </form>
  )
}

const ZONES: [SheetId, string][] = [['e', '东区'], ['m', '中区'], ['w', '西区']]
function Detail({ p, from, trip }: { p: Place; from: Place; trip?: { walk: number; ride: number; length: number } }) {
  const { go } = useSite()
  const S = SHEETS[p.sheet]
  const frame = nearest(p, FRAMES)
  const links = [...(p.links ?? []), ...(p.meter ? [['能耗', `/power?m=${p.meter}`] as [string, string]] : [])]
  return (
    <div className="campus-place">
      <h1>{p.name}</h1>
      <table className="full campus-form">
        <tbody>
          <tr><th>用途</th><td>{p.use}</td></tr>
          {p.has && <tr><th>楼内</th><td>{p.has.map((h) => <div key={h}>{h}</div>)}</td></tr>}
          {p.open && <tr><th>开放</th><td>{p.open}</td></tr>}
          {!p.quiet && p.from > 1000 && !/^班车站/.test(p.name) && <tr><th>建成</th><td>{p.past ?? `${p.from} 年。`}{p.build ? `${{ 砖: '砖混', 砼: '钢筋混凝土' }[p.build[0]]}，${p.build.slice(1)} 层。` : ''}</td></tr>}
          {trip && (
            <tr>
              <th>路程</th>
              <td>
                从{' '}
                <select value={from.id} aria-label="从哪里出发" onChange={(e) => go(`${S.path}?p=${p.id}&from=${e.target.value}`)}>
                  {ZONES.map(([k, name]) => (
                    <optgroup key={k} label={name}>
                      {NOW.filter((x) => x.sheet === k && !x.quiet && x.id !== p.id && !/^班车站/.test(x.name)).map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                    </optgroup>
                  ))}
                </select>{' '}
                步行 {trip.walk} 分钟，骑行 {trip.ride} 分钟，{Math.round(trip.length / 10) * 10} 米。
                <div>{frame.d > 100 ? `一百米内没有单车停车框，最近的在${frame.name}，${frame.d} 米。` : `单车停车框在${frame.name}。`}</div>
              </td>
            </tr>
          )}
          {links.length > 0 && <tr><th>办理</th><td className="campus-links">{links.map(([t, h]) => <A key={h} href={h}>{t}</A>)}</td></tr>}
        </tbody>
      </table>
    </div>
  )
}

