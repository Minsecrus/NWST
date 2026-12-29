import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ClipboardEvent, type PointerEvent } from 'react'
import { GRID, rssiToMeters, SURVEY } from '@/kernel/facts'
import { usePageShot, useSeen, useTitle } from '@/kernel/site'
import { Backdrop, MARKS } from './backdrop'
import { useKept } from './kept'
import { Take } from './take'

type Cells = [x: string, y: string, rssi: string]
interface Form {
  p0: string
  n: string
  aps: Cells[]
}
const BLANK: Cells = ['', '', '']
const NUM = /[-−–]?\d+(?:\.\d+)?/g
/** 一格里的数。带着单位、全角数字、长一点的负号都认 */
export const num = (s: string) => {
  const t = s.trim().replace(/[−–－]/g, '-').replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  const m = /^([-+]?\d+(?:\.\d+)?)\s*(?:dbm|米|m)?$/i.exec(t)
  return m ? Number(m[1]) : null
}
const r1 = (v: number) => v.toFixed(1)

/** 从粘贴的文字里认出参数和 AP 行。RSSI 是负数，它前面两个数是坐标。 */
export function parsePaste(text: string): { p0?: string; n?: string; aps: Cells[] } {
  const out: { p0?: string; n?: string; aps: Cells[] } = { aps: [] }
  for (const line of text.replace(/[−–]/g, '-').split(/\r?\n/)) {
    const p0 = /\bP0\s*[=:：]\s*(-?\d+(?:\.\d+)?)/i.exec(line)
    const n = /(?:^|[^\w])n\s*[=:：]\s*(\d+(?:\.\d+)?)/.exec(line)
    if (p0) out.p0 = p0[1]
    if (n) out.n = n[1]
    if (p0 || n) continue
    const v = line.replace(/[A-Za-z][A-Za-z0-9]*(?:[-_][A-Za-z0-9]+)*/g, ' ').match(NUM) ?? []
    const at = v.findIndex((s) => s.startsWith('-'))
    if (at >= 2) out.aps.push([v[at - 2], v[at - 1], v[at]])
  }
  return out
}

const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) <= 0.5

export function Coverage() {
  const [form, setForm] = useKept<Form>('coverage', { p0: '', n: '', aps: [BLANK, BLANK, BLANK] })
  const p0 = num(form.p0)
  const n = num(form.n)
  const aps = form.aps.map((c, i) => {
    const [x, y, rssi] = c.map(num)
    const r = rssi !== null && p0 !== null && n !== null && n > 0 ? rssiToMeters(rssi, p0, n) : null
    return { i: i + 1, x, y, rssi, r }
  })
  const drawn = aps.flatMap(({ i, x, y, rssi, r }) => (x !== null && y !== null ? [{ i, x, y, rssi, r }] : []))
  const right =
    near(p0, SURVEY.p0) && near(n, SURVEY.n) && drawn.every((d) => d.r !== null) &&
    SURVEY.aps.every((s) => drawn.some((d) => near(d.x, s.x) && near(d.y, s.y) && near(d.rssi, s.rssi)))

  useTitle('无线覆盖')
  useSeen('circles', right)
  usePageShot(
    drawn.some((d) => d.r !== null)
      ? { title: '无线覆盖', lines: [`P0 = ${form.p0} dBm  n = ${form.n}`, ...drawn.map((d) => `AP${d.i}  (${d.x}, ${d.y})${d.r === null ? '' : `  ${d.rssi} dBm  半径 ${r1(d.r)} m`}`)], tag: right ? 'plot' : undefined }
      : null,
  )

  const put = (row: number, col: number, v: string) => setForm({ ...form, aps: form.aps.map((c, i) => (i === row ? (c.map((o, j) => (j === col ? v : o)) as Cells) : c)) })
  const paste = (row: number) => (e: ClipboardEvent) => {
    const got = parsePaste(e.clipboardData.getData('text'))
    if (!got.aps.length && got.p0 === undefined && got.n === undefined) return
    e.preventDefault()
    const next = [...form.aps]
    got.aps.forEach((c, k) => (next[row + k] = c))
    setForm({ p0: got.p0 ?? form.p0, n: got.n ?? form.n, aps: next })
  }
  const field = (label: string, value: string, set: (v: string) => void, row = 0) => (
    <input type="text" inputMode="decimal" aria-label={label} aria-invalid={!!value.trim() && num(value) === null} value={value} onChange={(e) => set(e.target.value)} onBlur={() => num(value) !== null && String(num(value)) !== value && set(String(num(value)))} onPaste={paste(row)} />
  )
  // 填了但是画不出来的，说出为什么
  const odd = [
    form.p0.trim() && p0 === null && `P0 填的“${form.p0.trim()}”不是数`,
    form.n.trim() && (n === null ? `n 填的“${form.n.trim()}”不是数` : n <= 0 && 'n 要大于 0，空旷的地方大约是 2'),
    ...form.aps.flatMap((c, i) => {
      const bad = c.find((x) => x.trim() && num(x) === null)
      if (bad) return `第 ${i + 1} 行的“${bad.trim()}”不是数`
      const a = aps[i]
      if (a.rssi !== null && a.rssi > 0) return `第 ${i + 1} 行的信号强度是正的，少了负号？`
      if (a.x !== null && a.y !== null && (a.x < 0 || a.y < 0 || a.x > W || a.y > H)) return `第 ${i + 1} 行的坐标在图外，图上是 E 0–${W}、N 0–${H}`
      return []
    }),
    p0 !== null && n !== null && n > 0 && aps.some((a) => a.rssi !== null && a.rssi > p0) && '比 1 米处的 P0 还强，算出来不到 1 米',
  ].filter(Boolean) as string[]

  return (
    <div className="cover-wrap"><div className="cover">
      <div className="cover-form">
        <p className="cover-params">
          <label>P0 {field('P0', form.p0, (v) => setForm({ ...form, p0: v }))} dBm</label>
          <label>n {field('n', form.n, (v) => setForm({ ...form, n: v }))}</label>
        </p>
        <table>
          <thead>
            <tr><th>AP</th><th>E (m)</th><th>N (m)</th><th>dBm</th><th>半径</th></tr>
          </thead>
          <tbody>
            {form.aps.map((c, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                {['E', 'N', 'RSSI'].map((k, j) => <td key={k}>{field(`AP${i + 1} ${k}`, c[j], (v) => put(i, j, v), i)}</td>)}
                <td>{aps[i].r !== null && `${r1(aps[i].r!)} m`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="tools-line">
          <button className="btn plain" onClick={() => setForm({ ...form, aps: [...form.aps, BLANK] })}>加一行</button>
          {form.aps.some((c) => c.some(Boolean)) && <button className="btn plain" onClick={() => setForm({ p0: '', n: '', aps: [BLANK, BLANK, BLANK] })}>清空</button>}
        </p>
        {odd.map((o) => <p key={o} className="tools-bad">{o}。</p>)}
        <Take name="coverage.csv" text={drawn.some((d) => d.r !== null) ? ['AP,E,N,dBm,半径(m)', ...drawn.map((d) => [d.i, d.x, d.y, d.rssi ?? '', d.r === null ? '' : r1(d.r)].join(','))].join('\n') + '\n' : ''} />
      </div>
      <Plot aps={drawn} />
    </div></div>
  )
}

// ─── 图 ───────────────────────────────────────────────

const W = GRID.size * GRID.cols
const H = GRID.size * GRID.rows
const LEFT = 28
const TOP = 22
const MAX = 12
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
interface View {
  /** 左上角，y 向下 */
  x: number
  y: number
  z: number
}
const fit = ({ x, y, z }: View): View => ({ z, x: clamp(x, 0, W - W / z), y: clamp(y, 0, H - H / z) })
const zoomAt = (v: View, f: number, cx = 0.5, cy = 0.5): View => {
  const z = clamp(v.z * f, 1, MAX)
  return fit({ z, x: v.x + cx * W * (1 / v.z - 1 / z), y: v.y + cy * H * (1 / v.z - 1 / z) })
}
/** 点“+”：画好的圆都看得见时，朝它们放大；已经凑近看某一处了，就不动人家的视野 */
export function closer(v: View, f: number, aps: { x: number; y: number; r: number | null }[]): View {
  const next = zoomAt(v, f)
  if (!aps.length) return next
  const x0 = Math.min(...aps.map((a) => a.x - (a.r ?? 0)))
  const x1 = Math.max(...aps.map((a) => a.x + (a.r ?? 0)))
  const y0 = H - Math.max(...aps.map((a) => a.y + (a.r ?? 0)))
  const y1 = H - Math.min(...aps.map((a) => a.y - (a.r ?? 0)))
  if (x0 < v.x || y0 < v.y || x1 > v.x + W / v.z || y1 > v.y + H / v.z) return next
  return fit({ z: next.z, x: (x0 + x1 - W / next.z) / 2, y: (y0 + y1 - H / next.z) / 2 })
}

function Plot({ aps }: { aps: { i: number; x: number; y: number; r: number | null }[] }) {
  const box = useRef<SVGSVGElement>(null)
  const drag = useRef<{ px: number; py: number; from: View } | null>(null)
  const [width, setWidth] = useState(640)
  const [view, setView] = useState<View>({ x: 0, y: 0, z: 1 })
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null)
  const w = width - LEFT
  const h = (w * H) / W
  const s = (w / W) * view.z
  const X = (x: number) => LEFT + (x - view.x) * s
  const Y = (y: number) => TOP + (H - y - view.y) * s

  useLayoutEffect(() => {
    const el = box.current!.parentElement!
    const ro = new ResizeObserver(() => el.clientWidth && setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const zoom = useCallback((f: number, cx?: number, cy?: number) => setView((v) => zoomAt(v, f, cx, cy)), [])

  // React 的 onWheel 是 passive 的，拦不住页面滚动
  useEffect(() => {
    const el = box.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const r = el.getBoundingClientRect()
      zoom(Math.exp(-clamp(e.deltaY, -120, 120) * 0.0022), clamp((e.clientX - r.left - LEFT) / w, 0, 1), clamp((e.clientY - r.top - TOP) / h, 0, 1))
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom, w, h])

  const move = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const d = drag.current
    if (d) setView(fit({ z: d.from.z, x: d.from.x - (e.clientX - d.px) / s, y: d.from.y - (e.clientY - d.py) / s }))
    const x = view.x + (e.clientX - r.left - LEFT) / s
    const y = H - view.y - (e.clientY - r.top - TOP) / s
    setMouse(x >= view.x && x <= view.x + W / view.z && y >= 0 && y <= H - view.y ? { x, y } : null)
  }

  /** 格子只露出一部分时，把字放在露出来的那部分中间 */
  const mid = (a: number, b: number, lo: number, hi: number) => {
    const p = Math.max(a, lo)
    const q = Math.min(b, hi)
    return q - p > 9 ? (p + q) / 2 : null
  }
  const cols = Array.from({ length: GRID.cols }, (_, i) => i)
  const rows = Array.from({ length: GRID.rows }, (_, i) => i)

  return (
    <div className="cover-plot">
      <svg
        ref={box}
        width={width}
        height={h + TOP}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { px: e.clientX, py: e.clientY, from: view }
        }}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerLeave={() => setMouse(null)}
        onDoubleClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          zoom(2, clamp((e.clientX - r.left - LEFT) / w, 0, 1), clamp((e.clientY - r.top - TOP) / h, 0, 1))
        }}
      >
        <clipPath id="cover-clip"><rect x={LEFT} y={TOP} width={w} height={h} /></clipPath>
        <g clipPath="url(#cover-clip)">
          <g transform={`translate(${X(0)} ${Y(0)}) scale(${s} ${-s})`}><Backdrop /></g>
          {MARKS.map((m) => <text key={m.t} x={X(m.x)} y={Y(m.y)} className="cover-place">{m.t}</text>)}
          <path className="cover-grid" d={cols.map((i) => `M${X(i * GRID.size)} ${TOP}v${h}`).join('') + rows.map((j) => `M${LEFT} ${Y(j * GRID.size)}h${w}`).join('')} />
          {aps.map((a) => a.r !== null && <circle key={a.i} cx={X(a.x)} cy={Y(a.y)} r={a.r * s} className="cover-ring" />)}
          {aps.map((a) => (
            <g key={a.i}>
              <circle cx={X(a.x)} cy={Y(a.y)} r="3" className="cover-ap" />
              <text x={X(a.x) + 6} y={Y(a.y) - 5} className="cover-no">{a.i}</text>
            </g>
          ))}
        </g>
        <rect x={LEFT} y={TOP} width={w - 0.5} height={h - 0.5} className="cover-frame" />
        <g className="cover-axis">
          {cols.map((i) => {
            const x = mid(X(i * GRID.size), X((i + 1) * GRID.size), LEFT, width)
            return x !== null && <text key={i} x={x} y={TOP - 7}>{String.fromCharCode(65 + i)}</text>
          })}
          {rows.map((j) => {
            const y = mid(Y((j + 1) * GRID.size), Y(j * GRID.size), TOP, TOP + h)
            return y !== null && <text key={j} x={LEFT / 2 - 1} y={y + 4.5}>{String(j + 1).padStart(2, '0')}</text>
          })}
        </g>
      </svg>
      <div className="cover-zoom">
        <button aria-label="放大" onClick={() => setView((v) => closer(v, 1.6, aps))}>+</button>
        <button aria-label="缩小" onClick={() => zoom(1 / 1.6)}>−</button>
      </div>
      {mouse && <output className="cover-at">E {Math.floor(mouse.x)}　N {Math.floor(mouse.y)}</output>}
    </div>
  )
}
