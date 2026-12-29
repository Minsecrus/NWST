import { useState } from 'react'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { bookings, cell, opensAt, priceOf, startOf, stateOf, VENUES, venueOf, waiting } from '../venue'
import { dayOf, dayText, yuan } from '../util'
import { Pay } from './card'
import { Radio, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/venue', '预约场地'], ['/venue/mine', '我的预约']]

export function Venue() {
  const { query, go } = useSite()
  const w = useWorld()
  const v = venueOf(query.get('v') ?? '') ?? VENUES[0]
  const today = dayOf(w.clock)
  const [ahead, setAhead] = useState('明天')
  const day = today + (ahead === '明天' ? 1 : 0)
  const [sel, setSel] = useState<{ court: number; hour: number }>()
  const mine = bookings(w)
  const live = mine.filter((b) => b.cancelled === undefined)
  const wait = waiting(w).filter((x) => x.done > w.clock)
  const hours = Array.from({ length: v.to - v.from }, (_, i) => v.from + i)
  const courts = Array.from({ length: v.courts }, (_, i) => i + 1)
  const cells = hours.map((h) => courts.map((c) => cell(v, c, day, h, w, mine)))
  const open = w.clock >= opensAt(day)
  const same = live.some((b) => b.day === day && b.venue === v.id)
  const picked = sel && cell(v, sel.court, day, sel.hour, w, mine)
  useTitle(`${v.name}场预约`)
  usePageShot({ title: `${v.name}场 ${dayText(day)}`, lines: hours.map((h, i) => `${h}:00　可预约 ${cells[i].filter((x) => x === '可预约').length} 片`) })
  const choose = (n: string) => (setSel(undefined), go(`/venue?v=${VENUES.find((x) => x.name === n)!.id}`))
  return (
    <>
      <Sub items={TABS} />
      <div className="campus-find">
        <Radio name="venue" all={VENUES.map((x) => x.name)} value={v.name} onChange={choose} />
        <Radio name="day" all={['今天', '明天']} value={ahead} onChange={(x) => (setAhead(x), setSel(undefined))} />
        <span>{dayText(day)}</span>
      </div>
      {!open && <p>{dayText(day)}的场地今天 12:00 放号。</p>}
      <div className="campus-scroll">
        <table className="campus-courts">
          <thead><tr><th>时段</th>{courts.map((c) => <th key={c}>{c} 号</th>)}</tr></thead>
          <tbody>
            {hours.map((h, i) => (
              <tr key={h}>
                <th className="num">{h}:00</th>
                {courts.map((c, j) => {
                  const s = cells[i][j]
                  const on = sel?.court === c && sel.hour === h
                  return <td key={c} className={on ? 'on' : undefined}>{s === '可预约' ? <button aria-pressed={on} onClick={() => setSel({ court: c, hour: h })}>可约</button> : s === '已过' || s === '未放号' ? '' : s}</td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {sel && picked === '可预约' && (
        <p className="campus-act">
          <span>{dayText(day)} {sel.hour}:00–{sel.hour + 1}:00，{sel.court} 号{v.name}场，{yuan(priceOf(v, sel.hour))} 元。</span>
          {same ? <span className="red">每人每天只能预约一场{v.name}。</span> : <Pay w={w} amount={priceOf(v, sel.hour)} label="预约并付款" onPay={() => (act('campus.venue.book', { venue: v.id, name: v.name, court: sel.court, day, hour: sel.hour, price: priceOf(v, sel.hour) }), setSel(undefined), go('/venue/mine'))} />}
        </p>
      )}
      {open && <Wait key={v.id + day} v={v.id} day={day} full={hours.filter((h, i) => startOf(day, h) - w.clock > 180 && !cells[i].includes('可预约') && cells[i].includes('已订') && !wait.some((x) => x.venue === v.id && x.day === day && x.hour === h))} />}
      <p style={{ marginTop: 14 }}>每天中午 12:00 放第二天的号，每人每天每项限一场，场地费从校园卡扣。开场前两小时以上取消全额退款。工作日下午多数场地留给体育课。篮球场和田径场不用预约。</p>
    </>
  )
}

/** 没有空场的时段可以候补 */
function Wait({ v, day, full }: { v: string; day: number; full: number[] }) {
  const { go } = useSite()
  const [hour, setHour] = useState(0)
  if (!full.length) return null
  const h = full.includes(hour) ? hour : full.at(-1)!
  return (
    <p className="campus-act">
      <label>已订满的时段可以候补 <select value={h} onChange={(e) => setHour(+e.target.value)}>{full.map((x) => <option key={x} value={x}>{x}:00–{x + 1}:00</option>)}</select></label>
      <button onClick={() => (act('campus.venue.wait', { venue: v, name: venueOf(v)!.name, day, hour: h }), go('/venue/mine'))}>候补</button>
    </p>
  )
}

export function MyVenue() {
  const w = useWorld()
  const list = bookings(w)
  const wait = waiting(w).filter((x) => x.done > w.clock || !x.won).reverse()
  useTitle('我的预约')
  usePageShot({ title: '我的场馆预约', lines: list.length ? list.map((b) => `${dayText(b.day)} ${b.hour}:00　${venueOf(b.venue)!.name} ${b.court} 号　${stateOf(b, w.clock)}`) : ['没有预约'] })
  return (
    <>
      <Sub items={TABS} />
      {!list.length && !wait.length && <p>没有预约记录。</p>}
      {list.length > 0 && (
        <table className="full">
          <thead><tr><th>时间</th><th>场地</th><th className="r">场地费</th><th>状态</th><th /></tr></thead>
          <tbody>
            {list.map((b) => {
              const left = startOf(b.day, b.hour) - w.clock
              return (
                <tr key={b.id}>
                  <td>{dayText(b.day)} {b.hour}:00–{b.hour + 1}:00</td><td>{venueOf(b.venue)!.name} {b.court} 号场{b.wait && '（候补）'}</td><td className="r num">{yuan(b.price)}</td><td>{stateOf(b, w.clock)}</td>
                  <td>{b.cancelled === undefined && left > 0 && <Sure label="取消" ask={left >= 120 ? '场地费退回校园卡。' : '离开场不到两小时，场地费不退。'} yes="确认取消" onYes={() => act('campus.venue.cancel', { booking: b.id })} />}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {list.some((b) => stateOf(b, w.clock) === '未到场') && <p style={{ marginTop: 10 }}>有一场没有签到。一个月内两次未到场，暂停预约两周。</p>}
      {wait.length > 0 && (
        <>
          <h2>候补</h2>
          <table className="full"><tbody>{wait.map((x) => <tr key={x.id}><td>{dayText(x.day)} {x.hour}:00–{x.hour + 1}:00</td><td>{venueOf(x.venue)!.name}</td><td>{x.done > w.clock ? '排队中，有人退场会自动订上并扣款' : '未排到'}</td><td className="num">{stamp(x.at).slice(5)}</td></tr>)}</tbody></table>
        </>
      )}
    </>
  )
}
