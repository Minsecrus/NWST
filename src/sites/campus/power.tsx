import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { A, useFlag, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { dateText, hm } from '@/kernel/clock'
import { POWER } from '@/kernel/facts'
import { useGame } from '@/kernel/store'
import { energy, entries, level, METERS, nowSlot, series, VENT, at, type Ending, type Meter } from './meters'

const stamp = (t: number) => `${dateText(t)} ${hm(((t % 1440) + 1440) % 1440)}`
const SEP = at('2026-09-01 00:00')
const AUG = at('2026-08-01 00:00')
/** 八月已经过完，只算一次 */
let august: Map<string, number> | undefined
const inAugust = (m: Meter) => (august ??= new Map(METERS.map((x) => [x.id, energy(x, AUG, SEP, 0, undefined)]))).get(m.id)!

/** 整数刻度 */
function ticks(max: number) {
  const raw = max / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= raw)!
  const n = Math.ceil(max / step)
  return Array.from({ length: n + 1 }, (_, i) => +(i * step).toFixed(6))
}

function Curve({ m, days, wide, clock, ending }: { m: Meter; days: number; wide: boolean; clock: number; ending: Ending }) {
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
  const data = useMemo(() => series(m, days, end, ending), [m, days, end, ending])
  const top = Math.max(...data.map((d) => d.v))
  const ys = ticks(wide ? Math.max(top, m.alarm) * 1.04 : top * 1.12)
  const L = 44
  const R = size.w - 8
  const Tp = 28
  const B = size.h - 22
  const max = ys[ys.length - 1]
  const X = (t: number) => L + ((t - data[0].t) / (data[data.length - 1].t - data[0].t)) * (R - L)
  const Y = (v: number) => B - (v / max) * (B - Tp)

  // 每个像素列只留首、低、高、末四个点
  const d = useMemo(() => {
    const cols = new Map<number, number[]>()
    for (const p of data) {
      const x = Math.round(X(p.t))
      cols.set(x, [...(cols.get(x) ?? []), p.v])
    }
    let s = ''
    for (const [x, v] of cols) {
      const pick = v.length > 3 ? [v[0], Math.min(...v), Math.max(...v), v[v.length - 1]] : v
      s += pick.map((y) => `L${x} ${Y(y).toFixed(1)}`).join('')
    }
    return 'M' + s.slice(1)
    // X、Y 完全由下面这些量决定
  }, [data, size.w, size.h, max])

  const step = days > 7 ? 7 : 1
  const days0 = Math.ceil(data[0].t / 1440)
  const marks = Array.from({ length: days + 1 }, (_, i) => days0 + i).filter((k) => k * 1440 <= end && (((k % step) + step) % step) === 0)
  const p = hover === null ? null : data[hover]
  const move = (e: PointerEvent) => {
    const x = e.clientX - ref.current!.getBoundingClientRect().left
    setHover(Math.round((Math.min(Math.max(x - L, 0), R - L) / (R - L)) * (data.length - 1)))
  }

  return (
    <svg ref={ref} className="campus-chart" onPointerMove={move} onPointerLeave={() => setHover(null)} role="img" aria-label={`${m.name}功率曲线`}>
      <text x={L - 6} y={11} textAnchor="end">kW</text>
      {ys.map((v) => (
        <g key={v}>
          <line className={v ? 'g' : 'ax'} x1={L} x2={R} y1={Math.round(Y(v)) + 0.5} y2={Math.round(Y(v)) + 0.5} />
          <text x={L - 6} y={Y(v) + 4} textAnchor="end">{v}</text>
        </g>
      ))}
      {marks.map((k) => (
        <g key={k}>
          <line className="ax" x1={X(k * 1440)} x2={X(k * 1440)} y1={B} y2={B + 4} />
          {X(k * 1440) > L + 14 && X(k * 1440) < R - 14 && <text x={X(k * 1440)} y={B + 16} textAnchor="middle">{dateText(k * 1440).slice(5)}</text>}
        </g>
      ))}
      <path className="p" d={d} />
      {wide && (
        <>
          <line className="al" x1={L} x2={R} y1={Y(m.alarm)} y2={Y(m.alarm)} />
          <text className="altext" x={R - 4} y={Y(m.alarm) - 5} textAnchor="end">告警线 {m.alarm} kW</text>
        </>
      )}
      {p && (
        <>
          <line className="hv" x1={X(p.t)} x2={X(p.t)} y1={Tp} y2={B} />
          <circle cx={X(p.t)} cy={Y(p.v)} r="3.5" fill="#1d4f8c" stroke="#fff" />
          <text x={Math.min(Math.max(X(p.t), L + 80), R - 80)} y={11} textAnchor="middle">{stamp(p.t)}　{p.v.toFixed(p.v < 10 ? 2 : 1)} kW</text>
        </>
      )}
    </svg>
  )
}

export function Power() {
  const { query } = useSite()
  const clock = useGame((s) => s.clock)
  const flag = useFlag<string>('ending')
  const ending: Ending = flag === 'HALT' || flag === 'PASS' ? flag : undefined
  const [days, setDays] = useState(60)
  const [wide, setWide] = useState(false)
  const top = useRef<HTMLDivElement>(null)
  const m = METERS.find((x) => x.id === query.get('m')) ?? METERS[0]
  const vent = m.id === VENT
  const end = nowSlot(clock)

  const rows = useMemo(
    () => METERS.map((x) => ({ x, now: level(x, end, end, ending), sep: energy(x, SEP, end, end, ending), aug: inAugust(x) })),
    [end, ending],
  )
  const log = entries(m, clock, ending)
  const now = rows.find((r) => r.x === m)!.now.toFixed(1)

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

  return (
    <div className="campus-wrap" ref={top}>
      <div className="campus-power">
        <table>
          <thead>
            <tr><th>楼宇 / 支路</th><th className="r">当前 kW</th><th className="r">告警线</th><th className="r">9 月 kWh</th><th className="r">8 月 kWh</th></tr>
          </thead>
          <tbody>
            {rows.map(({ x, now, sep, aug }) => (
              <tr key={x.id} aria-selected={x === m}>
                <td><A href={`?m=${x.id}`} onClick={() => top.current?.scrollIntoView({ block: 'nearest' })}>{x.name}</A></td>
                <td className="r num">{now.toFixed(1)}</td>
                <td className="r num">{x.alarm}</td>
                <td className="r num">{Math.round(sep).toLocaleString()}</td>
                <td className="r num">{Math.round(aug).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="campus-curve">
          <h1>{m.name}</h1>
          <div className="campus-ctl">
            <span>
              <label><input type="radio" checked={days === 60} onChange={() => setDays(60)} />近 60 天</label>
              <label><input type="radio" checked={days === 7} onChange={() => setDays(7)} />近 7 天</label>
            </span>
            <span>
              <label><input type="radio" checked={!wide} onChange={() => setWide(false)} />自动量程</label>
              <label><input type="radio" checked={wide} onChange={() => setWide(true)} />量程含告警线</label>
            </span>
          </div>
          <Curve m={m} days={days} wide={wide} clock={end} ending={ending} />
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
