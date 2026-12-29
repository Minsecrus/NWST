import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { STUDENTS } from '@/sites/learn/directory'
import { MINGCHE, QINGHE, SHENNIAN } from '@/kernel/facts'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { RACKS, RACK_COUNT, hash } from './books'
import { NODES } from './clc'
import { FLOORS } from './data'
import { RoomsNow, SeatsNow } from './Mine'
import { Missing, Sub, at, clock, dayText } from './parts'
import { MAX_SIT, PLAN_H, PLAN_W, ROOMS, SEATS, daySlots, hours, isFree, roomBusy, roomHours, seatById, starts } from './floors'
import { banned, dayOf, rooms, seatText, sittings, type Mate } from './world'

const SUB: [string, string][] = [['/seat', '座位'], ['/room', '研讨间']]
const CN = '一二三四'
const DAY = 1440

/** 书架在平面图上的位置：两排，编号从西往东、从北往南 */
function rackAt(floor: number, n: number) {
  const cols = RACK_COUNT[floor] / 2
  const i = (n - 1) % cols
  const w = floor === 4 ? 44 : floor === 3 ? 45 : 45
  return { x: 40 + i * w, y: n > cols ? 200 : 40, w: 16, h: 140 }
}
/** 平面图上的墙、房间和字 */
const ROOM_BOXES: Record<number, [string, number, number, number, number][]> = {
  4: [['电梯', 340, 410, 64, 48], ['楼梯', 12, 410, 64, 48], ['卫生间', 86, 410, 76, 48]],
  3: [['电梯', 340, 410, 64, 48], ['楼梯', 12, 410, 64, 48], ['卫生间', 86, 410, 76, 48], ['活动室', 800, 12, 268, 130], ['304', 800, 150, 268, 96], ['301', 800, 254, 84, 104], ['302', 892, 254, 84, 104], ['303', 984, 254, 84, 104]],
  2: [['电梯', 340, 410, 64, 48], ['楼梯', 12, 410, 64, 48], ['卫生间', 86, 410, 76, 48], ['期刊室', 690, 12, 378, 208]],
  1: [
    ['电梯', 340, 410, 64, 48], ['楼梯', 12, 410, 64, 48], ['卫生间', 86, 410, 76, 48], ['教学参考阅览室', 600, 12, 468, 256], ['电子阅览室', 12, 12, 270, 150], ['培训室', 290, 12, 200, 150],
    ['总服务台', 440, 300, 190, 60], ['预约架', 640, 300, 110, 60], ['自助借还机', 440, 230, 120, 44], ['新书架', 12, 230, 150, 60], ['大门', 700, 430, 130, 28], ['休息区', 860, 300, 208, 110],
  ],
}

function Plan({ floor, rack, state, picked, onPick }: { floor: number; rack?: number; state?: (id: string) => boolean; picked?: string; onPick?(id: string): void }) {
  const racks = RACK_COUNT[floor] ?? 0
  const box = useRef<HTMLDivElement>(null)
  // 窄屏放不下整层：选座位时先看东半边，找书架时先看那一架
  useEffect(() => {
    const el = box.current!
    el.scrollLeft = rack ? (rackAt(floor, rack).x / PLAN_W) * el.scrollWidth - el.clientWidth / 2 : onPick ? el.scrollWidth : 0
  }, [floor, rack])
  return (
    <div className="lib-plan" ref={box}>
      <svg viewBox={`0 0 ${PLAN_W} ${PLAN_H}`} role="group" aria-label={`东图${CN[floor - 1]}楼平面图`}>
        <rect x="6" y="6" width={PLAN_W - 12} height={PLAN_H - 12} className="wall" />
        {floor === 4 && Array.from({ length: 12 }, (_, i) => <line key={i} x1={PLAN_W - 6} x2={PLAN_W - 6} y1={32 + i * 35} y2={56 + i * 35} className="glass" />)}
        {Array.from({ length: racks }, (_, i) => {
          const r = rackAt(floor, i + 1)
          return (
            <g key={i} className={rack === i + 1 ? 'rack on' : 'rack'}>
              <rect x={r.x} y={r.y} width={r.w} height={r.h} />
              <text x={r.x + r.w / 2} y={r.y + r.h + 15}>{i + 1}</text>
            </g>
          )
        })}
        {ROOM_BOXES[floor].map(([name, x, y, w, h]) => (
          <g key={name} className="room">
            <rect x={x} y={y} width={w} height={h} />
            <text x={x + w / 2} y={name === '期刊室' || name === '教学参考阅览室' ? y + 24 : y + h / 2 + 5}>{name}</text>
          </g>
        ))}
        {SEATS.filter((s) => s.floor === floor).map((s) => {
          const free = state?.(s.id) ?? true
          const pick = () => onPick?.(s.id)
          return (
            <g
              key={s.id}
              className={`seat${free ? '' : ' taken'}${picked === s.id ? ' on' : ''}`}
              {...(onPick ? { role: 'button', tabIndex: 0, 'aria-label': `${seatText(s.id)}，${free ? '可约' : '已约'}`, onClick: pick, onKeyDown: (e: KeyboardEvent) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), pick()) } : {})}
            >
              <rect x={s.x - 13} y={s.y - 12} width="26" height="24" />
              <text x={s.x} y={s.y + 5}>{Number(s.id.slice(3))}</text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}

export function SeatPage() {
  const { query, go } = useSite()
  const w = useWorld()
  const now = w.clock
  const [only, setOnly] = useState(false)
  const today = dayOf(now)
  const days = [today, today + 1].filter((d) => starts(d, now).length > 1)
  const asked = Number(query.get('from'))
  const day = days.includes(dayOf(asked)) && query.get('from') ? dayOf(asked) : days[0]
  const list = starts(day, now)
  const from = list.includes(asked) ? asked : (list[now > list[0] ? 1 : 0] ?? list[0])
  const close = day * DAY + hours(day)[1]
  const ends = Array.from({ length: MAX_SIT / 30 }, (_, i) => from + (i + 1) * 30).filter((t) => t >= from + 60 && t <= close)
  const wish = Number(query.get('to'))
  const to = ends.includes(wish) ? wish : (ends[Math.min(3, ends.length - 1)] ?? close)
  const seat = seatById.get(query.get('s') ?? '')
  const floor = seat?.floor ?? (Number(query.get('floor')) || 4)
  const url = (p: Record<string, string | number>) => '/seat?' + Object.entries({ floor, from, to, ...p } as Record<string, string | number>).filter(([, v]) => v !== '').map(([k, v]) => `${k}=${v}`).join('&')
  const okay = (id: string) => isFree(id, from, to, w) && (!only || seatById.get(id)!.power)
  const left = (f: number) => SEATS.filter((s) => s.floor === f && okay(s.id)).length
  const stop = banned(w)
  const live = sittings(w, now).filter((s) => s.live)
  const slots = seat ? daySlots(seat.id, day, w) : []
  const clash = live.find((s) => s.from < to && s.to > from)
  const why = stop ? `您在 30 天内违约满三次，${at(stop)} 前暂停预约。` : clash ? `您在这一时段已约了${seatText(clash.seat)}。` : live.filter((s) => dayOf(s.from) === day).length >= 2 ? '每人每天同时有效的预约不超过两个。' : ''
  useTitle('座位预约 - 图书馆')
  usePageShot({
    title: seat ? `${seatText(seat.id)}　${dayText(day)}` : `座位预约　${dayText(day)} ${clock(from)}–${clock(to)}`,
    lines: seat ? slots.slice(-7).map((s) => `${clock(s.from)}–${clock(s.to)}　${s.text}`) : [4, 3, 2, 1].map((f) => `${CN[f - 1]}楼　可约 ${left(f)}`),
  })
  return (
    <>
      <Sub items={SUB} />
      <SeatsNow />
      <div className="lib-sift lib-next">
        <select aria-label="日期" value={day} onChange={(e) => go(url({ from: starts(Number(e.target.value), now)[0], to: '', s: seat?.id ?? '' }))}>
          {days.map((d) => <option key={d} value={d}>{d === today ? '今天' : '明天'}　{dayText(d)}</option>)}
        </select>
        <label>从 <select aria-label="开始" value={from} onChange={(e) => go(url({ from: e.target.value, to: Number(e.target.value) + (to - from), s: seat?.id ?? '' }))}>{list.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <label>到 <select aria-label="结束" value={to} onChange={(e) => go(url({ to: e.target.value, s: seat?.id ?? '' }))}>{ends.map((t) => <option key={t} value={t}>{clock(t)}</option>)}</select></label>
        <label><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> 要有插座</label>
      </div>
      <table className="lib-floors">
        <tbody>
          <tr>{[4, 3, 2, 1].map((f) => <td key={f} className={f === floor ? 'on' : ''}><A href={url({ floor: f, s: '' })}>{CN[f - 1]}楼</A>　可约 <span className="num">{left(f)}</span></td>)}</tr>
        </tbody>
      </table>
      <div className="lib-pick">
        {seat ? (
          <>
            <b>{seatText(seat.id)}</b>
            <span>{seat.power ? '有插座' : '没有插座'}</span>
            {isFree(seat.id, from, to, w) ? (
              why ? <span className="red">{why}</span> : <button onClick={() => act('lib.seat', { seat: seat.id, from, to })}>预约 {clock(from)}–{clock(to)}</button>
            ) : live.some((s) => s.seat === seat.id) ? null : (
              <span>这一时段已被预约</span>
            )}
          </>
        ) : (
          <span>请在图上选座位。</span>
        )}
      </div>
      <Plan floor={floor} state={okay} picked={seat?.id} onPick={(id) => go(url({ s: id }))} />
      {seat && (
        <>
          <h2>{seatText(seat.id)}　{dayText(day)}</h2>
          {slots.length ? (
            <table className="lib-list">
              <tbody>{slots.map((s) => <tr key={`${s.from}${s.text}`}><td className="num">{clock(s.from)}–{clock(s.to)}</td><td>{s.text}</td></tr>)}</tbody>
            </table>
          ) : (
            <p>当天还没有人预约。</p>
          )}
        </>
      )}
    </>
  )
}

const known = new Map([...STUDENTS.map((s) => [s.id, s.name] as const), [MINGCHE.id, MINGCHE.name], [SHENNIAN.id, SHENNIAN.name]])
/** 对方看到邀请、点确认要多久。夜里不看手机的，第二天早上回 */
function answers(id: string, name: string, now: number): number | null {
  const day = dayOf(now) * DAY
  const awake = (c: number) => (c >= day + 1410 ? day + DAY + 490 : c < day + 480 ? day + 490 : c)
  if (id === MINGCHE.id) return awake(now + 4)
  if (id === SHENNIAN.id) return awake(now + 17)
  if (known.get(id) !== name) return null
  return hash(id) % 4 ? awake(now + 9 + (hash(id + 'room') % 90)) : null
}

export function RoomPage() {
  const { query, go } = useSite()
  const w = useWorld()
  const now = w.clock
  const days = [0, 1, 2, 3].map((d) => dayOf(now) + d)
  const day = days.find((d) => d === Number(query.get('day'))) ?? (roomHours(days[0]).at(-1)! > now + 60 ? days[0] : days[1])
  const hoursOf = roomHours(day)
  const room = ROOMS.find((r) => r.no === query.get('no'))
  const from = Number(query.get('from'))
  const [len, setLen] = useState(2)
  const [use, setUse] = useState('')
  const [mates, setMates] = useState(['', '', ''].map(() => ({ id: '', name: '' })))
  const [bad, setBad] = useState('')
  const taken = (no: string, h: number) => h < now + 60 || roomBusy(no, h, w)
  const okay = room && hoursOf.includes(from) && !taken(room.no, from)
  const can = okay ? [1, 2, 3].filter((n) => Array.from({ length: n }, (_, i) => from + i * 60).every((h) => hoursOf.includes(h) && !taken(room.no, h))) : []
  const span = can.includes(len) ? len : (can.at(-1) ?? 1)
  useTitle('研讨间预约 - 图书馆')
  usePageShot({ title: `研讨间　${dayText(day)}`, lines: ROOMS.map((r) => `${r.no}　${r.seats}　可约 ${hoursOf.filter((h) => !taken(r.no, h)).map(clock).join(' ') || '无'}`) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!room) return
    const list = mates.map((m) => ({ id: m.id.trim().toUpperCase(), name: m.name.trim() })).filter((m) => m.id || m.name)
    const wrong = list.find((m) => !/^(PB|SA|BA)\d{8}$/.test(m.id) || !m.name || (known.has(m.id) && known.get(m.id) !== m.name))
    const stop = banned(w)
    if (stop) return setBad(`您在 30 天内违约满三次，${at(stop)} 前暂停预约。`)
    if (rooms(w, now).some((r) => r.live)) return setBad('您已有一个未结束的研讨间预约。')
    if (wrong) return setBad(wrong.id && wrong.name ? `${wrong.id} 与姓名“${wrong.name}”不一致，请核对。` : '请填写同伴的学号和姓名。')
    if (list.some((m) => m.id === ME.id) || new Set(list.map((m) => m.id)).size < list.length) return setBad('同伴学号不能重复，也不用填写自己。')
    if (list.length + 1 < room.min) return setBad(`${room.no} 至少 ${room.min} 人，还需要填写 ${room.min - 1 - list.length} 位同伴。`)
    if (list.length + 1 > room.max) return setBad(`${room.no} 最多 ${room.max} 人。`)
    if (!use.trim()) return setBad('请填写用途。')
    const all: Mate[] = list.map((m) => ({ ...m, ok: m.name === QINGHE.name ? null : answers(m.id, m.name, now) }))
    act('lib.room', { room: room.no, from, to: from + span * 60, min: room.min, use: use.trim(), mates: all })
    go(`/room?day=${day}`)
  }
  return (
    <>
      <Sub items={SUB} />
      <RoomsNow />
      <p className="lib-sub lib-next">{days.map((d) => (d === day ? <b key={d}>{dayText(d)}</b> : <A key={d} href={`/room?day=${d}`}>{dayText(d)}</A>))}</p>
      <table className="full lib-hours">
        <thead><tr><th>研讨间</th><th>人数</th><th>设备</th>{hoursOf.map((h) => <th key={h} className="num">{Math.floor((h % DAY) / 60)}</th>)}</tr></thead>
        <tbody>
          {ROOMS.map((r) => (
            <tr key={r.no}>
              <td className="num">{r.no}</td><td className="lib-nw">{r.seats}</td><td>{r.note}</td>
              {hoursOf.map((h) => {
                const mine = room?.no === r.no && h >= from && h < from + span * 60 && okay
                return <td key={h} className={mine ? 'on' : taken(r.no, h) ? 'taken' : ''}>{!taken(r.no, h) && <A href={`/room?day=${day}&no=${r.no}&from=${h}`} aria-label={`${r.no} ${clock(h)}`}>约</A>}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
      {okay && (
        <form onSubmit={submit}>
          <h1 className="lib-next">预约 {room.no}</h1>
          <table className="lib-fill">
            <tbody>
              <tr><th>时间</th><td>{dayText(day)} {clock(from)} 起 <select aria-label="时长" value={span} onChange={(e) => setLen(Number(e.target.value))}>{can.map((n) => <option key={n} value={n}>{n} 小时</option>)}</select></td></tr>
              <tr><th>用途</th><td><input type="text" aria-label="用途" value={use} maxLength={40} onChange={(e) => setUse(e.target.value)} /></td></tr>
              {mates.map((m, i) => (
                <tr key={i}>
                  <th>同伴 {i + 1}</th>
                  <td><input type="text" className="lib-mid" aria-label={`同伴 ${i + 1} 学号`} placeholder="学号" value={m.id} onChange={(e) => setMates(mates.map((x, k) => (k === i ? { ...x, id: e.target.value } : x)))} /> <input type="text" className="lib-mid" aria-label={`同伴 ${i + 1} 姓名`} placeholder="姓名" value={m.name} onChange={(e) => setMates(mates.map((x, k) => (k === i ? { ...x, name: e.target.value } : x)))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {mates.length < room.max - 1 && <p><button type="button" onClick={() => setMates([...mates, { id: '', name: '' }])}>再加一位</button></p>}
          <p>同伴会收到确认邀请，开始前 30 分钟确认人数满 {room.min} 人才算约上。</p>
          {bad && <p className="red">{bad}</p>}
          <button>提交预约</button>
        </form>
      )}
    </>
  )
}

export function FloorPage({ floor }: { floor: number }) {
  const { query } = useSite()
  const rack = Number(query.get('rack')) || undefined
  const text = FLOORS.find(([f]) => f === floor)?.[1]
  useTitle(`${CN[floor - 1] ?? ''}楼平面图 - 图书馆`)
  const list = RACKS[4 - floor]?.slice(0, -1).filter(([k]) => !['O231', 'O5', 'I3'].includes(k)) ?? []
  const signs = list.map(([k, from], i) => [k, from, (list[i + 1]?.[1] ?? RACK_COUNT[floor] + 1) - 1] as const)
  usePageShot({ title: `东图${CN[floor - 1] ?? ''}楼`, lines: signs.slice(0, 7).map(([k, a, b]) => `${a}–${b} 架　${k} ${NODES.get(k)?.name}`) })
  if (!text) return <Missing text="您访问的页面不存在。" />
  return (
    <>
      <p className="lib-sub">{[4, 3, 2, 1].map((f) => (f === floor ? <b key={f}>{CN[f - 1]}楼</b> : <A key={f} href={`/floor/${f}`}>{CN[f - 1]}楼</A>))}</p>
      <h1>东图{CN[floor - 1]}楼{rack ? `　${rack} 架` : ''}</h1>
      <Plan floor={floor} rack={rack} />
      {signs.length > 0 && (
        <table className="lib-list">
          <thead><tr><th>架号</th><th>类目</th></tr></thead>
          <tbody>{signs.map(([k, a, b]) => <tr key={k}><td className="num">{b > a ? `${Math.floor(a)}–${Math.floor(b)}` : Math.floor(a)}</td><td><A href={`/clc/${k}`}>{k}　{NODES.get(k)?.name}</A></td></tr>)}</tbody>
        </table>
      )}
    </>
  )
}
