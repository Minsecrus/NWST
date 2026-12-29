import { useState } from 'react'
import { dateText } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { cn, dayOf } from './cal'
import { daysOf, DESKS, timesOf, type DeskInfo, type Time } from './desks'
import { LECTURES } from './lectures'
import { Sure } from './parts'
import { clashes, clashText } from './slots'
import { booked } from './world'

export function BookPage() {
  const { query } = useSite()
  const d = DESKS.find((x) => x.desk === query.get('d')) ?? DESKS[0]
  return <div className="www-split"><nav>{DESKS.map((x) => <A key={x.desk} href={`/book?d=${x.desk}`} aria-current={x === d ? 'page' : undefined}>{x.name}</A>)}</nav><div><One key={d.desk} d={d} /></div></div>
}

function One({ d }: { d: DeskInfo }) {
  const w = useWorld()
  const [what, setWhat] = useState(d.items[0].what)
  const days = daysOf(d, dateText(w.clock))
  const [picked, setDate] = useState('')
  const date = days.includes(picked) ? picked : days.find((x) => timesOf(d, what, x, w.clock).some((t) => t.free)) ?? days[0]
  const [time, setTime] = useState<Time | null>(null)
  const have = booked(w, d.desk)
  const item = d.items.find((x) => x.what === what)!
  const place = item.place ? `${d.place}${/^\d号/.test(item.place) ? '' : '，'}${item.place}` : d.place
  const hit = time ? clashes(w, LECTURES, date, time.from, time.to) : []
  useTitle(`预约 ${d.name}`)
  usePageShot({ title: `预约 ${d.name}`, lines: have ? [have.what, `${cn(have.date)} ${have.from}–${have.to}`, have.place] : [d.place, ...d.items.map((x) => x.what)] })
  const submit = () => {
    if (!time) return
    act('www.book', { desk: d.desk, name: d.name, what: d.items.length > 1 ? what : d.items[0].what, date, from: time.from, to: time.to, place, tip: d.tip })
    setTime(null)
  }
  if (have)
    return (
      <div className="www-doc">
        <h1>{d.name}</h1>
        <table className="www-form">
          <tbody>
            <tr><th>事项</th><td>{have.what}</td></tr>
            <tr><th>时间</th><td>{cn(have.date)}（{dayOf(have.date)}）{have.from}–{have.to}</td></tr>
            <tr><th>地点</th><td>{have.place}</td></tr>
          </tbody>
        </table>
        <p>{have.tip}</p>
        <div className="www-act"><Sure label="取消预约" ask="确定取消？" onYes={() => act('www.unbook', { book: have.id })} /></div>
      </div>
    )
  return (
    <div className="www-doc">
      <h1>{d.name}</h1>
      <form onSubmit={(e) => (e.preventDefault(), submit())}>
        <table className="www-form">
          <tbody>
            {d.items.length > 1 && (
              <tr>
                <th>事项</th>
                <td>{d.items.map((x) => <label key={x.what}><input type="radio" name="what" checked={x.what === what} onChange={() => (setWhat(x.what), setTime(null))} />{x.what}</label>)}</td>
              </tr>
            )}
            <tr>
              <th>日期</th>
              <td>{days.map((x) => <label key={x}><input type="radio" name="date" checked={x === date} onChange={() => (setDate(x), setTime(null))} />{cn(x)} {dayOf(x)}</label>)}</td>
            </tr>
            <tr>
              <th>时间</th>
              <td className="www-times">
                {timesOf(d, what, date, w.clock).map((t) => <button key={t.from} type="button" disabled={!t.free} aria-pressed={time?.from === t.from} onClick={() => setTime(t)}>{t.from}</button>)}
              </td>
            </tr>
          </tbody>
        </table>
        <div className="www-act">
          {hit.length > 0 && <p className="red">{clashText(date, hit)}</p>}
          <button disabled={!time}>{time ? `预约 ${cn(date)} ${time.from}` : '预约'}</button>
        </div>
      </form>
    </div>
  )
}
