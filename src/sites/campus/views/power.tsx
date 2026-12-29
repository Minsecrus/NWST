import { Fragment, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { dateText } from '@/kernel/clock'
import { POWER } from '@/kernel/facts'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { at, energy, entries, level, METERS, meterOf, nowSlot, series, SLOT, VENT, type Ending, type Meter } from '../meters'
import { Radio } from './ui'

const SEP = at('2026-09-01 00:00')
const AUG = at('2026-08-01 00:00')
/** 八月已经过完，只算一次 */
const august = new Map<string, number>()
function inAugust(m: Meter) {
  if (!august.has(m.id)) august.set(m.id, energy(m, AUG, SEP, 0, undefined))
  return august.get(m.id)!
}
const INK = ['#1d4f8c', '#c7500a', '#2a7d50', '#8b3f8f']
const SPANS = { '近 60 天': 60, '近 7 天': 7, '近 24 小时': 1 } as const
type Span = keyof typeof SPANS

/** 整数刻度 */
function ticks(max: number) {
  const raw = max / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!
  const n = Math.ceil(max / step)
  return Array.from({ length: n + 1 }, (_, i) => +(i * step).toFixed(6))
}

function Curve({ ms, days, wide, clock, ending }: { ms: Meter[]; days: number; wide: boolean; clock: number; ending: Ending }) {
  const [size, setSize] = useState({ w: 560, h: 270 })
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    const ro = new ResizeObserver(() => el.clientWidth && setSize({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const end = nowSlot(clock)
  const [m] = ms
  const ids = ms.map((x) => x.id).join()
  const all = useMemo(() => ms.map((x) => series(x, days, end, ending)), [ids, days, end, ending])
  const data = all[0]
  const top = Math.max(...all.map((s) => s.reduce((n, d) => Math.max(n, d.v), 0)))
  const ys = ticks(wide ? Math.max(top, m.alarm) * 1.04 : top * 1.12)
  const L = 44
  const R = size.w - 8
  const Tp = 28
  const B = size.h - 22
  const max = ys[ys.length - 1]
  const X = (t: number) => L + ((t - data[0].t) / (data[data.length - 1].t - data[0].t)) * (R - L)
  const Y = (v: number) => B - (v / max) * (B - Tp)

  // 每个像素列只留首、低、高、末四个点
  const paths = useMemo(
    () =>
      all.map((line) => {
        const cols = new Map<number, number[]>()
        for (const p of line) {
          const x = Math.round(X(p.t))
          cols.set(x, [...(cols.get(x) ?? []), p.v])
        }
        let s = ''
        for (const [x, v] of cols) {
          const pick = v.length > 3 ? [v[0], Math.min(...v), Math.max(...v), v[v.length - 1]] : v
          s += pick.map((y) => `L${x} ${Y(y).toFixed(1)}`).join('')
        }
        return 'M' + s.slice(1)
      }),
    // X、Y 完全由下面这些量决定
    [all, size.w, size.h, max],
  )

  const marks =
    days === 1
      ? Array.from({ length: 9 }, (_, i) => (Math.ceil(data[0].t / 180) + i) * 180).filter((t) => t <= end).map((t) => ({ t, text: stamp(t).slice(11) }))
      : Array.from({ length: days + 1 }, (_, i) => Math.ceil(data[0].t / 1440) + i)
          .filter((k) => k * 1440 <= end && (((k % (days > 7 ? 7 : 1)) + 7) % (days > 7 ? 7 : 1)) === 0)
          .map((k) => ({ t: k * 1440, text: dateText(k * 1440).slice(5) }))
  const p = hover === null ? null : data[hover]
  const num = (v: number) => v.toFixed(v < 10 ? 2 : 1)
  const move = (e: PointerEvent) => {
    const x = e.clientX - ref.current!.getBoundingClientRect().left
    setHover(Math.round((Math.min(Math.max(x - L, 0), R - L) / (R - L)) * (data.length - 1)))
  }

  return (
    <svg ref={ref} className="campus-chart" onPointerMove={move} onPointerLeave={() => setHover(null)} role="img" aria-label={`${ms.map((x) => x.name).join('、')}功率曲线`}>
      <text x={L - 6} y={11} textAnchor="end">kW</text>
      {ys.map((v) => (
        <g key={v}>
          <line className={v ? 'g' : 'ax'} x1={L} x2={R} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} />
          <text x={L - 6} y={Y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {marks.map(({ t, text }) => (
        <g key={t}>
          <line className="ax" x1={X(t)} x2={X(t)} y1={B} y2={B + 4} />
          {X(t) > L + 14 && X(t) < R - 14 && <text x={X(t)} y={B + 16} textAnchor="middle">{text}</text>}
        </g>
      ))}
      {paths.map((d, i) => <path key={ms[i].id} className="p" d={d} style={{ stroke: INK[i] }} />)}
      {wide && (
        <>
          <line className="al" x1={L} x2={R} y1={Y(m.alarm)} y2={Y(m.alarm)} />
          <text className="altext" x={R - 4} y={Y(m.alarm) - 5} textAnchor="end">告警线 {m.alarm} kW</text>
        </>
      )}
      {p && (
        <>
          <line className="hv" x1={X(p.t)} x2={X(p.t)} y1={Tp} y2={B} />
          {all.map((line, i) => <circle key={ms[i].id} cx={X(p.t)} cy={Y(line[hover!].v)} r="3.5" fill={INK[i]} stroke="#fff" />)}
          <text x={Math.min(Math.max(X(p.t), L + 80 + 24 * (ms.length - 1)), R - 80 - 24 * (ms.length - 1))} y={11} textAnchor="middle">
            {stamp(p.t)}
            {all.map((line, i) => <tspan key={ms[i].id} style={ms.length > 1 ? { fill: INK[i] } : undefined}>　{num(line[hover!].v)}</tspan>)} kW
          </text>
        </>
      )}
    </svg>
  )
}

export function Power() {
  const { query, go } = useSite()
  const w = useWorld()
  const { clock } = w
  const flag = w.flags.ending
  const ending: Ending = flag === 'HALT' || flag === 'PASS' ? flag : undefined
  const [span, setSpan] = useState<Span>('近 60 天')
  const [wide, setWide] = useState(false)
  const [saved, setSaved] = useState('')
  const top = useRef<HTMLDivElement>(null)
  const m = meterOf(query.get('m')) ?? METERS[0]
  const others = (query.get('c') ?? '').split(',').map(meterOf).filter((x): x is Meter => !!x && x.id !== m.id).slice(0, 3)
  const vent = m.id === VENT
  const end = nowSlot(clock)
  const open = m.up?.id ?? m.id

  const rows = useMemo(
    () => METERS.map((x) => ({ x, now: level(x, end, end, ending), sep: energy(x, SEP, end, end, ending), aug: inAugust(x) })),
    [end, ending],
  )
  const parent = METERS.find((x) => x.id === open)!
  const subs = useMemo(
    () => parent.subs.map((s) => meterOf(s.id)!).map((x) => ({ x, now: level(x, end, end, ending), sep: energy(x, SEP, end, end, ending), aug: inAugust(x) })),
    [parent, end, ending],
  )
  const log = entries(m, clock, ending)
  const now = level(m, end, end, ending).toFixed(1)
  const href = (id: string, c = others.map((x) => x.id)) => `?m=${id}${c.length ? '&c=' + c.filter((x) => x !== id).join(',') : ''}`

  useTitle(m.name + ' 能耗')
  useSeen('energy', vent)
  usePageShot({
    title: `能耗监控 ${m.name}`,
    lines: vent
      ? [
          `${POWER.wokeAt} 之前：${POWER.idle.toFixed(1)} kW 上下`,
          ...[...log].reverse().map((e) => `${stamp(e.t)}　${e.change}`),
          `当前 ${now} kW，告警线 ${m.alarm} kW`,
        ]
      : [`当前 ${now} kW，告警线 ${m.alarm} kW`, ...log.map((e) => `${stamp(e.t)}　${e.change}${e.note ? '，' + e.note : ''}`)],
    tag: vent ? 'energy' : undefined,
  })

  const toggle = (id: string, on: boolean) => {
    const c = others.map((x) => x.id)
    go(href(m.id, on ? [...c, id] : c.filter((x) => x !== id)))
  }
  /** 60 天的按小时平均，其余十分钟一个点 */
  const download = () => {
    const ms = [m, ...others]
    const days = SPANS[span]
    const all = ms.map((x) => series(x, days, end, ending))
    const size = days === 60 ? 60 / SLOT : 1
    const lines = [`时间,${ms.map((x) => `${x.name}(kW)`).join(',')}`]
    for (let i = 0; i + size <= all[0].length; i += size) lines.push([stamp(all[0][i].t), ...all.map((s) => (s.slice(i, i + size).reduce((n, d) => n + d.v, 0) / size).toFixed(2))].join(','))
    const f = saveFile(w, `能耗_${ms.map((x) => x.name.replace(/\s+/g, '')).join('_')}_${span.replace(/\s/g, '')}.csv`, lines.join('\n') + '\n', 'campus.nwst.edu.cn')
    setSaved(f.name)
  }
  const line = ({ x, now, sep, aug }: (typeof rows)[number], deep = false) => (
    <tr key={x.id} aria-selected={x.id === m.id}>
      <td><input type="checkbox" aria-label={`对比 ${x.name}`} checked={x.id === m.id || others.some((o) => o.id === x.id)} disabled={x.id === m.id || (others.length >= 3 && !others.some((o) => o.id === x.id))} onChange={(e) => toggle(x.id, e.target.checked)} /></td>
      <td className={deep ? 'deep' : undefined}><A href={href(x.id)} onClick={() => top.current?.scrollIntoView({ block: 'nearest' })}>{deep ? x.name.slice(parent.name.length + 1) : x.name}</A></td>
      <td className="r num">{now.toFixed(1)}</td>
      <td className="r num">{x.alarm}</td>
      <td className="r num">{Math.round(sep).toLocaleString()}</td>
      <td className="r num">{Math.round(aug).toLocaleString()}</td>
    </tr>
  )

  return (
    <div className="campus-wrap" ref={top}>
      <div className="campus-power">
        <table>
          <thead>
            <tr><th>对比</th><th>楼宇 / 支路</th><th className="r">当前 kW</th><th className="r">告警线</th><th className="r">9 月 kWh</th><th className="r">8 月 kWh</th></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <Fragment key={r.x.id}>
                {line(r)}
                {r.x.id === open && subs.map((s) => line(s, true))}
              </Fragment>
            ))}
          </tbody>
        </table>
        <div className="campus-curve">
          <h1>{m.name}</h1>
          <div className="campus-ctl">
            <Radio name="span" all={Object.keys(SPANS) as Span[]} value={span} onChange={(v) => (setSpan(v), setSaved(''))} />
            <Radio name="wide" all={['自动量程', '量程含告警线']} value={wide ? '量程含告警线' : '自动量程'} onChange={(v) => setWide(v !== '自动量程')} />
          </div>
          {others.length > 0 && (
            <p className="campus-key">
              {[m, ...others].map((x, i) => <span key={x.id}><i style={{ background: INK[i] }} />{x.name}</span>)}
            </p>
          )}
          <Curve ms={[m, ...others]} days={SPANS[span]} wide={wide} clock={end} ending={ending} />
          <p className="campus-act">
            <button onClick={download}>下载 CSV</button>
            {saved && <span>已保存到<A href="下载内容">下载内容</A>：{saved}</span>}
          </p>
          {log.length > 0 && (
            <table className="full">
              <tbody>
                {log.map((e) => <tr key={e.t}><td className="num" style={{ whiteSpace: 'nowrap' }}>{stamp(e.t)}</td><td style={{ whiteSpace: 'nowrap' }}>{e.change}</td><td>{e.note}</td></tr>)}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  )
}
