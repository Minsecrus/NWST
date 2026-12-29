import { useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, useWorld, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText, stamp } from '@/world/time'
import { account } from '../card'
import { closed, FESTIVAL, HALLS, hours, menu, replyTo, REVIEWS, serving, WINDOWS, windowName, windowOf, type Dish } from '../canteen'
import { dayOf, dayText, soon } from '../util'
import { Radio, Row, Sub } from './ui'

const TABS: [string, string][] = [['/canteen', '菜单'], ['/canteen/review', '窗口评价']]
const price = (d: Dish) => (d.price ? `${d.price}${d.weigh ? ' 元/100 克' : ''}` : '免费')
interface Said {
  key: string
  win: string
  who: string
  date: string
  stars: number
  text: string
  back?: string
}
function reviews(w: World): Said[] {
  const today = dateText(w.clock).slice(5)
  const mine = of(w, 'campus.meal.rate').map((a): Said => {
    const at = soon(a.at, a.id, 60, 200)
    return { key: a.id, win: a.win, who: ME.name, date: stamp(a.at).slice(5, 10), stars: a.stars, text: a.text, back: at <= w.clock ? replyTo(a.stars, a.text, a.id) : undefined }
  })
  return [...mine.reverse(), ...REVIEWS.filter((r) => r.date <= today).map((r, i): Said => ({ ...r, key: String(i) }))]
}
const score = (list: Said[]) => (list.length ? (list.reduce((n, r) => n + r.stars, 0) / list.length).toFixed(1) : '')

export function Canteen() {
  const { query, go } = useSite()
  const w = useWorld()
  const today = dayOf(w.clock)
  const hall = HALLS.find((h) => h.id === query.get('h')) ?? HALLS[0]
  const asked = Number(query.get('d'))
  // 菜单一周一排，本周的都能看
  const monday = Math.floor(today / 7) * 7
  const days = Array.from({ length: 7 }, (_, i) => monday + i)
  const day = query.has('d') && days.includes(asked) ? asked : today
  const list = WINDOWS.filter((x) => x.hall === hall.id).map((x) => ({ x, dishes: menu(x, day) })).filter((r) => r.dishes.length)
  const all = reviews(w)
  const off = closed(hall.id, day)
  const link = (h: string, d: number) => go(`/canteen?h=${h}&d=${d}`)
  useTitle(`${hall.name}菜单`)
  usePageShot({ title: `${hall.name} ${dayText(day)}菜单`, lines: list.slice(0, 7).map(({ x, dishes }) => `${x.no} 号 ${x.name}：${dishes.slice(0, 4).map((d) => `${d.name} ${price(d)}`).join('，')}`) })
  return (
    <>
      <Sub items={TABS} />
      <div className="campus-find">
        <Radio name="hall" all={HALLS.map((h) => h.name)} value={hall.name} onChange={(v) => link(HALLS.find((h) => h.name === v)!.id, day)} />
        <select value={day} aria-label="日期" onChange={(e) => link(hall.id, +e.target.value)}>
          {days.map((d) => <option key={d} value={d}>{dayText(d)}</option>)}
        </select>
        <A href={`/map/${hall.place.startsWith('w') ? 'west' : hall.place.startsWith('e') ? 'east' : ''}?p=${hall.place}`.replace('/map/?', '/map?')}>位置</A>
      </div>
      {day === FESTIVAL.day && hall.id === FESTIVAL.hall && <p>{FESTIVAL.text}</p>}
      {off ? <p>{hall.name}{off}</p> : (
        <>
          <p>{dayText(day)}开放时间 {hours(hall.id, day)}。</p>
          <table className="full">
            <thead><tr><th>窗口</th><th>供应时间</th><th>菜品和价格（元）</th><th>评分</th></tr></thead>
            <tbody>
              {list.map(({ x, dishes }) => {
                const said = all.filter((r) => r.win === x.id)
                return (
                  <tr key={x.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{x.no} 号　<A href={`/canteen/review?w=${x.id}`}>{x.name}</A>{day === today && serving(x, w.clock) && <div>供应中</div>}</td>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{x.open.split('，').map((t) => <div key={t}>{t}</div>)}</td>
                    <td className="campus-dishes">{dishes.map((d) => <span key={d.name}>{d.name} <b>{price(d)}</b></span>)}</td>
                    <td className="num">{score(said)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}

export function Reviews() {
  const { query, go } = useSite()
  const w = useWorld()
  const win = windowOf(query.get('w') ?? '')
  const all = reviews(w).filter((r) => !win || r.win === win.id)
  const [stars, setStars] = useState('5')
  const [text, setText] = useState('')
  const ate = win && account(w).rows.find((r) => r.where === windowName(win))
  const rated = win && of(w, 'campus.meal.rate').some((a) => a.win === win.id && ate && a.at > ate.at)
  useTitle(win ? `${windowName(win)}评价` : '窗口评价')
  usePageShot({ title: win ? `${windowName(win)} ${win.name}` : '窗口评价', lines: all.slice(0, 6).map((r) => `${r.who}　${r.stars} 分　${r.text}`) })
  return (
    <>
      <Sub items={TABS} />
      <div className="campus-find">
        <select value={win?.id ?? ''} aria-label="窗口" onChange={(e) => go(e.target.value ? `/canteen/review?w=${e.target.value}` : '/canteen/review')}>
          <option value="">全部窗口</option>
          {HALLS.map((h) => <optgroup key={h.id} label={h.name}>{WINDOWS.filter((x) => x.hall === h.id).map((x) => <option key={x.id} value={x.id}>{x.no} 号 {x.name}</option>)}</optgroup>)}
        </select>
      </div>
      {win && (ate && !rated ? (
        <>
          <table className="full campus-form">
            <tbody>
              <Row label="消费记录">{stamp(ate.at)}　{(-ate.amount).toFixed(2)} 元</Row>
              <Row label="打分"><Radio name="stars" all={['1', '2', '3', '4', '5']} value={stars} onChange={setStars} /></Row>
              <Row label="评价"><textarea rows={3} aria-label="评价" value={text} onChange={(e) => setText(e.target.value)} /></Row>
            </tbody>
          </table>
          <p className="campus-act"><button disabled={text.trim().length < 2} onClick={() => (act('campus.meal.rate', { win: win.id, name: windowName(win), stars: +stars, text: text.trim() }), setText(''))}>提交</button></p>
        </>
      ) : (
        <p>{rated ? '这次用餐已经评价过。' : '在这个窗口刷过校园卡才能评价，没有查到您的消费记录。'}</p>
      ))}
      {all.length > 0 ? (
        <table className="full" style={{ marginTop: 12 }}>
          <thead><tr>{!win && <th>窗口</th>}<th>评价人</th><th>日期</th><th>打分</th><th>内容</th></tr></thead>
          <tbody>
            {all.map((r) => {
              const x = windowOf(r.win)!
              return <tr key={r.key}>{!win && <td><A href={`/canteen/review?w=${x.id}`}>{windowName(x)}</A></td>}<td>{r.who}</td><td className="num">{r.date}</td><td className="num">{r.stars}</td><td>{r.text}{r.back && <div className="campus-back">餐饮中心：{r.back}</div>}</td></tr>
            })}
          </tbody>
        </table>
      ) : win && <p>还没有人评价这个窗口。</p>}
    </>
  )
}
