import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { placeOf } from '../map/places'
import { PHONES } from '../phones'
import { SERVICES } from '../search'
import { mapLink } from './travel'

export function Services() {
  useTitle('服务事项')
  usePageShot({ title: '服务事项', lines: SERVICES.map((g) => `${g.group}：${g.list.map((s) => s.name).join('、')}`) })
  return (
    <table className="full campus-serve">
      <thead><tr><th>类别</th><th>事项</th><th>说明</th><th>办理时限</th></tr></thead>
      <tbody>
        {SERVICES.flatMap((g) => g.list.map((s, i) => (
          <tr key={s.href + s.name}>
            {i === 0 && <th rowSpan={g.list.length}>{g.group}</th>}
            <td><A href={s.href}>{s.name}</A></td><td>{s.note}</td><td>{s.time}</td>
          </tr>
        )))}
      </tbody>
    </table>
  )
}

export function Phones() {
  const [q, setQ] = useState('')
  const key = q.trim().toLowerCase()
  const groups = PHONES.map((g) => ({ ...g, list: g.list.filter((p) => !key || `${p.unit}${p.what}${p.tel}${p.where}${g.group}`.toLowerCase().includes(key)) })).filter((g) => g.list.length)
  useTitle('电话黄页')
  usePageShot({ title: '校内电话', lines: groups[0]?.list.map((p) => `${p.unit}　${p.tel}　${p.where}`) ?? [] })
  return (
    <>
      <div className="campus-find"><label>单位、业务或号码 <input type="text" value={q} onChange={(e) => setQ(e.target.value)} /></label></div>
      {groups.length > 0 && (
        <table className="full">
          <thead><tr><th>单位</th><th>业务</th><th>分机</th><th>地点</th><th>时间</th><th>邮箱</th></tr></thead>
          {groups.map((g) => (
            <tbody key={g.group}>
              <tr><th colSpan={6}>{g.group}</th></tr>
              {g.list.map((p) => (
                <tr key={p.unit}><td>{p.unit}</td><td>{p.what}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{p.tel}</td><td>{p.at && placeOf(p.at) ? <A href={mapLink(p.at)}>{p.where}</A> : p.where}</td><td>{p.hours}</td><td style={{ whiteSpace: 'nowrap' }}>{p.mail && <A href={`mail.nwst.edu.cn/write?to=${p.mail}`}>写信</A>}</td></tr>
              ))}
            </tbody>
          ))}
        </table>
      )}
      {!groups.length && <p>没有找到“{q}”。</p>}
    </>
  )
}
