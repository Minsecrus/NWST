import { useState } from 'react'
import { dateText } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { cn, dayOf, iso, runsAs } from '@/sites/www/cal'
import { Sure } from '@/sites/www/parts'
import { act, of, useWorld } from '@/world/ledger'
import { clockOf, stamp } from '@/world/time'
import { faultNo, faultOf, openFault, type Symptom } from './world'

/** 楼 → 网口编号的开头，和房间号的写法 */
const PLACES: { name: string; tag: string; room: RegExp; eg: string }[] = [
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => ({ name: `东区学生公寓 ${n} 号楼`, tag: `E${n}`, room: /^[1-6](0[1-9]|[1-3]\d)$/, eg: '412' })),
  ...[1, 2, 3, 4].map((n) => ({ name: `中区本科生公寓 ${n} 号楼`, tag: `M${n}`, room: /^[1-7](0[1-9]|[1-3]\d)$/, eg: '305' })),
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => ({ name: `西区学生公寓 ${n} 号楼`, tag: `W${n}`, room: /^[1-6](0[1-9]|[1-3]\d)$/, eg: '417' })),
  { name: '第一教学楼', tag: 'T1', room: /^1[1-5]0[1-8]$/, eg: '1203' },
  { name: '第二教学楼', tag: 'T2', room: /^2[1-4](0[1-9]|1[0-2])$/, eg: '2104' },
  { name: '第三教学楼', tag: 'T3', room: /^3[ABC][1-4]0[1-9]$/i, eg: '3B207' },
  { name: '第五教学楼', tag: 'T5', room: /^5[1-6](0[1-9]|10)$/, eg: '5304' },
  { name: '东区图书馆', tag: 'L', room: /^[1-4]\d\d$/, eg: '301' },
]
const WHAT: [Symptom, string][] = [['没有反应', '插上网线没有反应'], ['上不了网', '能连上，打不开网页'], ['时断时续', '时断时续'], ['网口坏了', '网口松动或损坏'], ['无线太弱', '收不到无线或信号很弱']]
const SLOTS: [string, string][] = [['09:00', '上午'], ['14:30', '下午'], ['18:40', '晚上']]

/** 往后三个工作日里还来得及约的时段 */
function visits(clock: number) {
  const out: [string, string][] = []
  for (let t = Date.parse(dateText(clock)), n = 0; n < 3; t += 86400000) {
    const date = iso(t)
    const run = runsAs(date)
    const dow = new Date(date).getUTCDay()
    if (!run || (dow % 6 === 0 && run > 5)) continue
    n++
    for (const [h, name] of SLOTS) if (clockOf(`${date} ${h}`) > clock + 90) out.push([`${date} ${h}`, `${cn(date)} ${dayOf(date)}${name}`])
  }
  return out
}

export function Ports() {
  const { go } = useSite()
  const w = useWorld()
  const list = of(w, 'nic.fault').slice().reverse()
  const when = visits(w.clock)
  const [d, set] = useState({ place: '东区学生公寓 9 号楼', room: '412', port: '2', what: WHAT[0][0], since: '今天', note: '', visit: '' })
  const [err, setErr] = useState('')
  const at = PLACES.find((p) => p.name === d.place)!
  const visit = when.some(([v]) => v === d.visit) ? d.visit : when[0][0]
  const edit = (p: Partial<typeof d>) => (set({ ...d, ...p }), setErr(''))
  useTitle('网络报修')
  usePageShot({ title: '网络报修', lines: list.length ? list.map((a) => `${a.no}　${a.place}　${WHAT.find(([k]) => k === a.what)![1]}　${faultOf(w, a).state}`) : ['没有报修过'] })
  const submit = () => {
    const room = d.room.trim().toUpperCase()
    if (!at.room.test(room)) return setErr(`登记表里没有${d.place} ${room || '这个房间'}，请核对房间号。`)
    const place = `${d.place} ${room}`
    const port = d.what === '无线太弱' ? '无线' : `${at.tag}-${room}-${d.port}`
    const dup = openFault(w, place, port)
    if (dup) return setErr(`这个网口已经报修过，工单 ${dup.no} 正在处理。`)
    act('nic.fault', { no: faultNo(w, dateText(w.clock)), place, port, what: d.what, since: d.since, note: d.note.trim(), visit })
    go(`/self/port/${faultNo(w, dateText(w.clock))}`)
  }
  return (
    <>
      <h1>网络报修</h1>
      {list.length > 0 && (
        <table className="full nic-devs nic-list-gap">
          <thead><tr><th>工单</th><th>位置</th><th>现象</th><th>状态</th></tr></thead>
          <tbody>{list.map((a) => <tr key={a.id}><td className="num"><A href={`/self/port/${a.no}`}>{a.no}</A></td><td>{a.place}</td><td>{WHAT.find(([k]) => k === a.what)![1]}</td><td>{faultOf(w, a).state}</td></tr>)}</tbody>
        </table>
      )}
      <form onSubmit={(e) => (e.preventDefault(), submit())}>
        <table className="www-form">
          <tbody>
            <tr>
              <th>位置</th>
              <td>
                <select value={d.place} onChange={(e) => edit({ place: e.target.value, room: '' })} aria-label="楼">{PLACES.map((p) => <option key={p.name}>{p.name}</option>)}</select>{' '}
                <input type="text" size={6} value={d.room} placeholder={at.eg} onChange={(e) => edit({ room: e.target.value })} aria-label="房间" /> 室
              </td>
            </tr>
            <tr><th>现象</th><td>{WHAT.map(([k, t]) => <label key={k}><input type="radio" name="what" checked={d.what === k} onChange={() => edit({ what: k })} />{t}</label>)}</td></tr>
            {d.what !== '无线太弱' && <tr><th>网口</th><td>{['1', '2', '3', '4'].map((n) => <label key={n}><input type="radio" name="port" checked={d.port === n} onChange={() => edit({ port: n })} /><span className="num">{at.tag}-{d.room.trim().toUpperCase() || at.eg}-{n}</span></label>)}</td></tr>}
            <tr><th>从什么时候起</th><td>{['今天', '昨天', '更早'].map((s) => <label key={s}><input type="radio" name="since" checked={d.since === s} onChange={() => edit({ since: s })} />{s}</label>)}</td></tr>
            <tr><th>补充说明</th><td><textarea rows={3} className="www-long" value={d.note} onChange={(e) => edit({ note: e.target.value })} aria-label="补充说明" /></td></tr>
            {d.what !== '上不了网' && <tr><th>上门时间</th><td><select value={visit} onChange={(e) => edit({ visit: e.target.value })} aria-label="上门时间">{when.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></td></tr>}
          </tbody>
        </table>
        <div className="www-act"><button>提交</button>{err && <span className="red">{err}</span>}</div>
      </form>
    </>
  )
}

export function PortTicket({ no }: { no: string }) {
  const w = useWorld()
  const a = of(w, 'nic.fault').find((x) => x.no === no)
  const [bad, setBad] = useState(false)
  const [note, setNote] = useState('')
  const f = a && faultOf(w, a)
  useTitle(a ? `工单 ${a.no}` : '工单不存在')
  usePageShot(a && f ? { title: `工单 ${a.no}`, lines: [`${a.place}　${a.port}`, `状态 ${f.state}`, ...f.steps.map((s) => `${stamp(s.at)}　${s.who}　${s.what}`)] } : null)
  if (!a || !f) return <p>没有这张工单，或不属于当前用户。</p>
  const again = of(w, 'nic.rate').some((r) => r.fault === a.id && !r.good)
  return (
    <>
      <h1>工单 {a.no}</h1>
      <table className="www-form">
        <tbody>
          <tr><th>位置</th><td>{a.place}</td></tr>
          <tr><th>网口</th><td className="num">{a.port}</td></tr>
          <tr><th>现象</th><td>{WHAT.find(([k]) => k === a.what)![1]}，{a.since === '更早' ? '前几天开始' : `${a.since}开始`}</td></tr>
          {a.note && <tr><th>补充说明</th><td>{a.note}</td></tr>}
          <tr><th>状态</th><td>{f.state}</td></tr>
        </tbody>
      </table>
      <h2>处理记录</h2>
      <table>
        <tbody>{f.steps.map((s, i) => <tr key={i}><td className="num">{stamp(s.at)}</td><td>{s.who}</td><td>{s.what}</td></tr>)}</tbody>
      </table>
      <div className="www-act">
        {['待受理', '已受理', '已派工'].includes(f.state) && !again && <Sure label="撤销报修" ask="确定撤销？" onYes={() => act('nic.unfault', { fault: a.id })} />}
        {f.state === '已完成' && (bad ? (
          <form className="www-inline" onSubmit={(e) => (e.preventDefault(), act('nic.rate', { fault: a.id, good: false, note: note.trim() }), setBad(false), setNote(''))}>
            <label>还有什么问题 <input type="text" size={30} value={note} autoFocus onChange={(e) => setNote(e.target.value)} /></label>
            <button>提交</button>
            <button type="button" onClick={() => setBad(false)}>不了</button>
          </form>
        ) : (
          <>
            <button onClick={() => act('nic.rate', { fault: a.id, good: true, note: '' })}>修好了</button>
            {!again && <button onClick={() => setBad(true)}>没有修好</button>}
          </>
        ))}
      </div>
      <p className="www-back"><A href="/self/port">网络报修</A></p>
    </>
  )
}
