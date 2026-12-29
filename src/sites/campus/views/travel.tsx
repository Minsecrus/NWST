import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { placeOf, SHEETS } from '../map/places'
import { appeals, bikes, BUS_FARE, BUS_NEWS, FRAMES, nextBus, rides, runs, STOPS, type Way } from '../travel'
import { dayOf, dayText, hhmm, minOf, yuan } from '../util'
import { Radio, Sub } from './ui'

const TABS: [string, string][] = [['/travel', '班车'], ['/travel/bike', '共享单车']]
const DAYS = ['今天', '明天', '后天']
export const mapLink = (id: string) => `${SHEETS[placeOf(id)!.sheet].path}?p=${id}`

export function Bus() {
  const w = useWorld()
  const [stop, setStop] = useState<(typeof STOPS)[number]>('东门')
  const [ahead, setAhead] = useState('今天')
  const today = dayOf(w.clock)
  const day = today + DAYS.indexOf(ahead)
  const list = runs(day)
  const m = minOf(w.clock)
  const next = (['往西区', '往东门'] as Way[]).map((way) => ({ way, n: nextBus(stop, way, w.clock) })).filter((x) => x.n && x.n.run.stops.at(-1)!.name !== stop)
  const news = BUS_NEWS.filter((n) => n.at <= w.clock)
  useTitle('班车时刻')
  usePageShot({ title: '校区间班车时刻', lines: [...next.map((x) => `${stop}${x.way}下一班 ${x.n!.day === today ? '' : dayText(x.n!.day)} ${hhmm(x.n!.at)}`), ...news.slice(0, 2).map((n) => n.text)] })
  const table = (way: Way) => {
    const rows = list.filter((r) => r.way === way)
    const stops = rows.find((r) => r.stops.length)?.stops.map((s) => s.name) ?? []
    return (
      <table className="campus-bus" key={way}>
        <thead><tr>{stops.map((s) => <th key={s} className={s === stop ? 'on' : undefined}>{s}</th>)}</tr></thead>
        <tbody>
          {rows.map((r) =>
            r.stops.length ? (
              <tr key={r.plan} className={day === today && r.stops.at(-1)!.at < m ? 'gone' : undefined}>{r.stops.map((s, i) => <td key={s.name} className="num">{hhmm(s.at)}{i === 0 && hhmm(s.at) !== r.plan && `（原 ${r.plan}）`}</td>)}</tr>
            ) : <tr key={r.plan}><td className="num">{r.plan}</td><td colSpan={stops.length - 1}>停开</td></tr>,
          )}
        </tbody>
      </table>
    )
  }
  return (
    <>
      <Sub items={TABS} />
      {news.length > 0 && <table className="full" style={{ marginBottom: 14 }}><tbody>{news.map((n) => <tr key={n.at}><td className="num" style={{ whiteSpace: 'nowrap' }}>{stamp(n.at).slice(5, 10)}</td><td>{n.text}</td></tr>)}</tbody></table>}
      <div className="campus-find"><label>上车站 <select value={stop} onChange={(e) => setStop(e.target.value as typeof stop)}>{STOPS.map((s) => <option key={s}>{s}</option>)}</select></label></div>
      {next.map(({ way, n }) => <p key={way}>{way}下一班：{n!.day === today ? `${hhmm(n!.at)}，还有 ${n!.at - m} 分钟` : `${dayText(n!.day)} ${hhmm(n!.at)}`}。</p>)}
      <h2><Radio name="day" all={DAYS} value={ahead} onChange={setAhead} />　{dayText(day)}</h2>
      {list.length ? <div className="campus-buses">{(['往西区', '往东门'] as Way[]).map(table)}</div> : <p>双休日和节假日停运。</p>}
      <p style={{ marginTop: 12 }}>工作日运行，刷校园卡 {yuan(BUS_FARE)} 元，坐满即走。中间各站时刻为预计，前后会差两三分钟。站点位置见<A href="/map">总平图</A>，勾选“班车站”。</p>
    </>
  )
}

export function Bike() {
  const w = useWorld()
  const list = rides(w)
  const done = appeals(w)
  const [open, setOpen] = useState('')
  const [why, setWhy] = useState('')
  useTitle('共享单车')
  usePageShot({ title: '我的骑行记录', lines: list.map((r) => `${stamp(r.at).slice(5)}　${r.from}至${r.to}　调度费 ${yuan(r.fee)}`) })
  return (
    <>
      <Sub items={TABS} />
      <h1>骑行记录</h1>
      <table className="full">
        <thead><tr><th>时间</th><th>起点</th><th>终点</th><th className="r">时长</th><th className="r">调度费</th><th>申诉</th></tr></thead>
        <tbody>
          {list.map((r) => {
            const a = done.find((x) => x.ride === r.id)
            return (
              <tr key={r.id}>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{stamp(r.at).slice(5)}</td><td>{r.from}</td><td>{r.to}{r.note && `（${r.note}）`}</td><td className="r num">{r.mins} 分钟</td><td className="r num">{r.fee ? yuan(r.fee) : ''}</td>
                <td>{r.fee > 0 && (a ? (a.open ? `核对中，预计 ${stamp(a.done).slice(5)} 前答复` : a.reply) : open === r.id ? (
                  <span className="campus-act" style={{ margin: 0 }}>
                    <input type="text" className="wide" aria-label="申诉理由" placeholder="当时停在哪里" value={why} onChange={(e) => setWhy(e.target.value)} autoFocus />
                    <button disabled={why.trim().length < 2} onClick={() => (act('campus.bike.appeal', { ride: r.id, from: r.from, to: r.to, fee: r.fee, why: why.trim() }), setOpen(''), setWhy(''))}>提交</button>
                  </span>
                ) : <button onClick={() => (setOpen(r.id), setWhy(''))}>申诉</button>)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h1 style={{ marginTop: 22 }}>停放规则</h1>
      <p>校内骑行 30 分钟以内免费，超出每半小时 1 元。还车必须停进路面划线的停车框，框外锁车由运营企业收取调度费，每次 2.00 元，从校园卡扣。停在盲道、坡道和消防通道上的，一天内不能再借车。</p>
      <p>中区中心绿地及周边道路没有停车框。锁车之前看一眼手机上的提示。</p>
      <h1 style={{ marginTop: 22 }}>停车框</h1>
      <table>
        <thead><tr><th>位置</th><th className="r">车位</th><th className="r">现有车辆</th></tr></thead>
        <tbody>{FRAMES.map((f) => <tr key={f.name}><td><A href={mapLink(f.place)}>{f.name}</A></td><td className="r num">{f.cap}</td><td className="r num">{bikes(f.name, w.clock)}</td></tr>)}</tbody>
      </table>
    </>
  )
}
