import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { MATES } from '../dorm'
import { DESKS, openNow, parcels, postage, sent, ZONES, type Zone } from '../express'
import { short, yuan } from '../util'
import { Pay } from './card'
import { Radio, Row, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/express', '取件'], ['/express/send', '寄件']]

export function Express() {
  const w = useWorld()
  const list = parcels(w)
  const [mate, setMate] = useState('')
  const now = openNow(w.clock)
  useTitle('我的快递')
  usePageShot({ title: '我的快递', lines: list.map((p) => `${p.id}　${p.what}　${p.state}${p.state === '待取' ? `　取件码 ${p.code}` : ''}`) })
  return (
    <>
      <Sub items={TABS} />
      <table className="full">
        <thead><tr><th>到件时间</th><th>单号</th><th>寄件人</th><th>物品</th><th>取件码</th><th>状态</th><th /></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.id}>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{short(p.at)}</td><td className="num">{p.id}</td><td>{p.from}</td><td>{p.what}，{p.weight} kg</td><td className="num">{p.state === '待取' || p.state === '代取中' ? p.code : ''}</td>
              <td>{p.state === '待取' ? `保管到 ${short(p.until)}` : p.state === '代取中' ? `${p.mate}代取` : p.state === '已取' ? `${short(p.out!)} ${p.mate ? `${p.mate}代取` : '已取'}` : '超期已退回'}</td>
              <td>
                {p.state === '待取' && (
                  <span className="campus-act" style={{ margin: 0 }}>
                    <button disabled={!now} onClick={() => act('campus.parcel.take', { parcel: p.id })}>已取件</button>
                    {!p.extended && <button onClick={() => act('campus.parcel.extend', { parcel: p.id })}>延长保管</button>}
                    <select value={mate} aria-label="请室友代取" onChange={(e) => (act('campus.parcel.mate', { parcel: p.id, who: e.target.value }), setMate(''))}>
                      <option value="">请人代取</option>
                      {MATES.map((m) => <option key={m}>{m}</option>)}
                    </select>
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p style={{ marginTop: 12 }}>到件后免费保管三天，可以延长一次，再加三天，过期退回寄件人。取件报取件码，请人代取的，对方会收到取件码。</p>
      <p><A href="/map/east?p=e-express">{DESKS.东区}</A>、<A href="/map/west?p=w-d6">{DESKS.西区}</A>，9:00–21:00。{!now && '现在没有营业。'}</p>
    </>
  )
}

export function Send() {
  const w = useWorld()
  const list = sent(w)
  const [f, set] = useState({ name: '', to: '', what: '', kg: '1' })
  const [desk, setDesk] = useState<'东区' | '西区'>('东区')
  const [zone, setZone] = useState<Zone>('省外')
  const [err, setErr] = useState('')
  const kg = Number(f.kg)
  const ok = Number.isFinite(kg) && kg > 0 && kg <= 30
  const fee = ok ? postage(zone, kg) : 0
  useTitle('寄快递')
  usePageShot({ title: '我寄出的快递', lines: list.length ? list.map((s) => `${s.no}　${s.what}　${s.steps[0][1]}`) : ['没有寄件记录'] })
  const I = (k: keyof typeof f, label: string, hint = '') => <Row label={label}><input type="text" className="wide" aria-label={label} placeholder={hint} value={f[k]} onChange={(e) => (set({ ...f, [k]: e.target.value }), setErr(''))} /></Row>
  const send = () => {
    if (!f.name.trim() || f.to.trim().length < 6) return setErr('请把收件人和地址填完整。')
    if (!f.what.trim()) return setErr('请写明寄什么。')
    if (/锂电|充电宝|酒精|打火机|鞭炮|刀|液化|活物|仓鼠/.test(f.what)) return setErr('这类物品不能寄。')
    act('campus.parcel.send', { from: DESKS[desk].split('（')[0], to: f.to.trim(), name: f.name.trim(), what: f.what.trim(), zone, kg, fee })
    set({ name: '', to: '', what: '', kg: '1' })
  }
  return (
    <>
      <Sub items={TABS} />
      <table className="full campus-form">
        <tbody>
          {I('name', '收件人')}
          {I('to', '收件地址', '省、市、街道、门牌')}
          {I('what', '物品')}
          <Row label="重量"><input type="text" size={5} aria-label="重量" value={f.kg} onChange={(e) => (set({ ...f, kg: e.target.value.trim() }), setErr(''))} /> kg，不超过 30 kg</Row>
          <Row label="寄往"><Radio name="zone" all={Object.keys(ZONES) as Zone[]} value={zone} onChange={setZone} /></Row>
          <Row label="交到"><Radio name="desk" all={['东区', '西区']} value={desk} onChange={setDesk} />　{DESKS[desk]}</Row>
          <Row label="运费">{ok ? `${yuan(fee)} 元` : <span className="red">请填重量。</span>}</Row>
        </tbody>
      </table>
      <p className="campus-act"><Pay w={w} amount={fee} disabled={!ok} label="下单并付款" onPay={send} />{err && <span className="red">{err}</span>}</p>
      <p>下单后把东西送到服务点，称重不符的多退少补。首重 1 kg，省内 8 元、省外 12 元、偏远地区 18 元。</p>
      {list.map((s) => (
        <table key={s.id} className="full" style={{ marginBottom: 12 }}>
          <thead><tr><th style={{ width: 130 }}>{s.no}</th><th>{s.what}　寄给 {s.name}，{s.to}　{yuan(s.fee)} 元　{s.cancellable && <Sure label="取消" ask="" yes="确认取消" onYes={() => act('campus.parcel.undo', { parcel: s.id })} />}</th></tr></thead>
          <tbody>{s.steps.map(([t, x]) => <tr key={x}><td className="num">{short(t)}</td><td>{x}</td></tr>)}</tbody>
        </table>
      ))}
    </>
  )
}
