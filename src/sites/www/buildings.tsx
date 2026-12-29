import { useEffect, useState } from 'react'
import { dateText } from '@/kernel/clock'
import { useGame } from '@/kernel/store'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { BLOCKS } from '@/sites/jw/courses'
import { cn, dayOf, iso, runsAs } from './cal'
import { LECTURES } from './lectures'
import { Table } from './rich'
import { occupied, useCatalog } from './slots'

const HALLS = [
  ['[第一教学楼](/buildings?b=1)', '东区', '1958年，2011年加固', '1101–1508', '小班教室为主，没有电梯'],
  ['[第二教学楼](/buildings?b=2)', '东区', '1974年', '2101–2406', '阶梯教室，三层东侧是公共机房'],
  ['[第三教学楼](/buildings?b=3)', '西区', 'A、B座1992年，C座1994年', '3A、3B、3C加三位房号', 'B座二层与A座一层相通'],
  ['[第五教学楼](/buildings?b=5)', '东区', '1982年', '5101–5610', '二层东侧是计算机学院办公室'],
]
const rows = (stem: string, floors: number, n: number, skip: string[] = []) =>
  Array.from({ length: floors }, (_, f) => Array.from({ length: n }, (_, i) => `${stem}${f + 1}${String(i + 1).padStart(2, '0')}`)).flat().filter((r) => !skip.includes(r))
/** 能上课的房间。办公室不在内 */
const ROOMS: Record<string, { name: string; rooms: string[] }> = {
  1: { name: '第一教学楼', rooms: rows('1', 5, 8, ['1405', '1407']) },
  2: { name: '第二教学楼', rooms: rows('2', 4, 6) },
  3: { name: '第三教学楼', rooms: ['3A', '3B', '3C'].flatMap((s) => rows(s, 4, 8, ['3C301', '3C305', '3C308'])) },
  5: { name: '第五教学楼', rooms: rows('5', 6, 10, ['5206', '5207', '5208', '5209', '5210']) },
}
const DAY = 86400000

export function Buildings() {
  const { query } = useSite()
  const b = Object.hasOwn(ROOMS, query.get('b') ?? '') ? query.get('b')! : ''
  return b ? <Rooms key={b} b={b} /> : <Halls />
}

function Halls() {
  const { go } = useSite()
  const [room, setRoom] = useState('')
  const [none, setNone] = useState('')
  useTitle('公共教学楼')
  usePageShot({ title: '公共教学楼', lines: ['第一教学楼 东区 1101–1508', '第二教学楼 东区 2101–2406', '第三教学楼 西区 3A、3B、3C', '第五教学楼 东区 5101–5610'] })
  const find = () => {
    const r = room.trim().toUpperCase()
    const b = Object.keys(ROOMS).find((k) => ROOMS[k].rooms.includes(r))
    if (b) go(`/buildings?b=${b}&r=${r}`)
    else setNone(r)
  }
  return (
    <>
      <p>教室编号首位为楼号，次位为楼层。教学楼每日6:30开放，22:30清楼。考试周五教一层东侧两间教室通宵开放。没有排课的教室都可以自习。</p>
      <Table head={['名称', '校区', '建成', '教室编号', '说明']} rows={HALLS} />
      <form className="www-inline" onSubmit={(e) => (e.preventDefault(), find())}>
        <label>教室 <input type="text" size={8} value={room} onChange={(e) => (setRoom(e.target.value), setNone(''))} /></label>
        <button disabled={!room.trim()}>查占用</button>
        {none && <span className="red">没有 {none} 这间教室。</span>}
      </form>
    </>
  )
}

function Rooms({ b }: { b: string }) {
  const { query, go } = useSite()
  const today = useGame((s) => dateText(s.clock))
  const catalog = useCatalog()
  const date = /^\d{4}-\d\d-\d\d$/.test(query.get('d') ?? '') ? query.get('d')! : today
  const r = query.get('r') ?? ''
  const busy = occupied(catalog, LECTURES, date)
  const { name, rooms } = ROOMS[b]
  const all = [...new Set([...rooms, ...[...busy.keys()].filter((x) => x.startsWith(b) && /^\d[A-C\d]\d+$/.test(x))])].sort()
  const link = (d: string) => `/buildings?b=${b}&d=${d}${r ? '&r=' + r : ''}`
  const monday = Date.parse(date) - ((new Date(date).getUTCDay() + 6) % 7) * DAY
  useTitle(`${name} 教室占用`)
  usePageShot({ title: `${name} ${cn(date)} 教室占用`, lines: (r ? all.filter((x) => x === r) : all.slice(0, 8)).map((x) => `${x} ${BLOCKS.map((k, i) => `${k.from}–${k.to}节 ${busy.get(x)?.[i] ?? '空'}`).join('，')}`) })
  useEffect(() => {
    if (r) document.getElementById(`www-r-${r}`)?.scrollIntoView({ block: 'center' })
  }, [r, catalog.length])
  return (
    <>
      <h1>{name}</h1>
      <nav className="www-kinds">
        <A href={link(iso(monday - 7 * DAY))}>上一周</A>
        {Array.from({ length: 7 }, (_, i) => iso(monday + i * DAY)).map((d) => <A key={d} href={link(d)} aria-current={d === date ? 'true' : undefined}>{dayOf(d)} {d.slice(5)}</A>)}
        <A href={link(iso(monday + 7 * DAY))}>下一周</A>
      </nav>
      {!runsAs(date) && <p>{cn(date)}不上课，教室照常开放。</p>}
      <div className="www-wide">
        <table className="full www-rooms">
          <thead><tr><th>教室</th>{BLOCKS.map((k) => <th key={k.from}>{k.from}–{k.to}节<br />{k.time.join('–')}</th>)}</tr></thead>
          <tbody>
            {all.map((x) => (
              <tr key={x} id={`www-r-${x}`} aria-selected={x === r}>
                <th className="num">{x}</th>
                {BLOCKS.map((k, i) => <td key={k.from}>{busy.get(x)?.[i]}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="www-back"><button onClick={() => go('/buildings')}>其他教学楼</button></p>
    </>
  )
}
