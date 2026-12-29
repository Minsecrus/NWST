import { useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { act, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText } from '@/world/time'
import { CHECKUP, DAYS_AHEAD, DOCTORS, FEE, HALF, on, slotTime, used, visits, type Doctor, type Half, type Visit } from '../clinic'
import { DAY, dayOf, dayText, hhmm, holiday, yuan } from '../util'
import { Pay } from './card'
import { Row, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/clinic', '预约挂号'], ['/clinic/mine', '我的就诊'], ['/clinic/checkup', '入学体检结果']]
const DEPTS = ['全部', ...new Set(DOCTORS.map((d) => d.dept))]

export function Clinic() {
  const { go } = useSite()
  const w = useWorld()
  const today = dayOf(w.clock)
  const days = Array.from({ length: DAYS_AHEAD + 1 }, (_, i) => today + i)
  const [day, setDay] = useState(today)
  const [dept, setDept] = useState('全部')
  const [sel, setSel] = useState<{ x: Doctor; h: Half }>()
  const [why, setWhy] = useState('')
  const mine = visits(w)
  const rows = DOCTORS.filter((x) => dept === '全部' || x.dept === dept).flatMap((x) => (['a', 'p'] as Half[]).filter((h) => on(x, day, h)).map((h) => ({ x, h, taken: used(x, day, h, w.clock), over: w.clock >= day * DAY + HALF[h][2] - 20 })))
  const open = rows.filter((r) => !r.over)
  const no = sel ? used(sel.x, day, sel.h, w.clock) + 1 : 0
  const at = sel ? Math.max(slotTime(sel.x, sel.h, no), day === today ? w.clock - day * DAY + 15 : 0) : 0
  const clash = sel && mine.some((v) => v.state === '待就诊' && v.day === day && v.half === sel.h)
  useTitle('校医院预约挂号')
  usePageShot({ title: `校医院出诊 ${dayText(day)}`, lines: open.slice(0, 7).map((r) => `${r.x.dept} ${r.x.name}　${HALF[r.h][0]}　余 ${r.x.cap - r.taken}`) })
  return (
    <>
      <Sub items={TABS} />
      <div className="campus-find">
        <select value={day} aria-label="日期" onChange={(e) => (setDay(+e.target.value), setSel(undefined))}>{days.map((d) => <option key={d} value={d}>{dayText(d)}</option>)}</select>
        <select value={dept} aria-label="科室" onChange={(e) => (setDept(e.target.value), setSel(undefined))}>{DEPTS.map((d) => <option key={d}>{d}</option>)}</select>
        <A href="/map/east?p=e-clinic">位置</A>
      </div>
      {holiday(day) ? <p>节假日门诊停诊，急诊 24 小时开放。</p> : open.length ? (
        <table className="full">
          <thead><tr><th>科室</th><th>医生</th><th>时段</th><th className="r">余号</th><th /></tr></thead>
          <tbody>
            {open.map(({ x, h, taken }) => (
              <tr key={x.name + h}><td>{x.dept}</td><td>{x.name}　{x.title}</td><td>{HALF[h][0]}</td><td className="r num">{x.cap - taken}</td><td>{x.cap - taken > 0 && <button onClick={() => (setSel({ x, h }), setWhy(''))}>挂号</button>}</td></tr>
            ))}
          </tbody>
        </table>
      ) : <p>当天门诊已经结束或者没有医生出诊，请换一天，急症请直接到急诊。</p>}
      {sel && (
        <>
          <table className="full campus-form" style={{ marginTop: 14 }}>
            <tbody>
              <Row label="就诊">{sel.x.dept}　{sel.x.name}，{dayText(day)}{HALF[sel.h][0]} {no} 号，大约 {hhmm(at)}</Row>
              <Row label="哪里不舒服"><textarea rows={3} aria-label="哪里不舒服" value={why} onChange={(e) => setWhy(e.target.value)} /></Row>
              <Row label="挂号费">{yuan(FEE)} 元</Row>
            </tbody>
          </table>
          <p className="campus-act">
            {clash ? <span className="red">这个时段已经挂过号了。</span> : <Pay w={w} amount={FEE} disabled={why.trim().length < 2} label="确认挂号" onPay={() => (act('campus.clinic.book', { dept: sel.x.dept, doctor: sel.x.name, day, half: sel.h, no, time: at, why: why.trim() }), go('/clinic/mine'))} />}
          </p>
        </>
      )}
      <p style={{ marginTop: 14 }}>门诊工作日 8:00–11:30、14:00–17:30，急诊 24 小时，分机 2120。带校园卡就诊，药费自付两成。需要转到校外医院的，先在这里开转诊单。</p>
    </>
  )
}

/** 教务的缓修、缓测按“诊断证明”认这份文件 */
export const certificate = (v: Visit) =>
  `南梧科学技术大学校医院
诊断证明书

姓名：${ME.name}
学号：${ME.id}
院系：${ME.college}

就诊日期：${dateText(v.day * DAY)}
科别：${v.dept}
主诉：${v.why}
诊断：${v.advice!.found}
建议：休息 ${v.advice!.rest} 天${v.advice!.note ? `，${v.advice!.note}` : ''}

医师：${v.doctor}
日期：${dateText(v.day * DAY)}

本证明一式一份，涂改无效。
`

export function Visits() {
  const w = useWorld()
  const list = visits(w)
  const [saved, setSaved] = useState<Record<string, string>>({})
  useTitle('我的就诊')
  usePageShot({ title: '我的就诊', lines: list.length ? list.map((v) => `${dayText(v.day)}　${v.dept} ${v.doctor}　${v.state}${v.advice ? `　${v.advice.found}` : ''}`) : ['没有就诊记录'] })
  return (
    <>
      <Sub items={TABS} />
      {!list.length && <p>没有挂号和就诊记录。</p>}
      {list.map((v) => (
        <table key={v.id} className="full campus-form" style={{ marginBottom: 14 }}>
          <tbody>
            <tr><th>就诊</th><td>{dayText(v.day)}{HALF[v.half][0]} {v.no} 号，约 {hhmm(v.time)}</td><th>医生</th><td>{v.dept}　{v.doctor}</td></tr>
            <tr><th>主诉</th><td>{v.why}</td><th>状态</th><td>{v.state}{v.state === '待就诊' && w.clock < v.day * DAY + v.time && <> <Sure label="退号" ask="挂号费退回校园卡。" yes="确认退号" onYes={() => act('campus.clinic.cancel', { visit: v.id })} /></>}</td></tr>
            {v.advice && <tr><th>诊断</th><td colSpan={3}>{v.advice.found}</td></tr>}
            {v.advice && <tr><th>处理</th><td colSpan={3}>{v.advice.drugs.map((d) => <div key={d}>{d}</div>)}</td></tr>}
            {v.advice && (
              <tr>
                <th>诊断证明</th>
                <td colSpan={3}>
                  {v.advice.rest === undefined ? '本次未诊断出疾病，不出具证明。' : (
                    <span className="campus-act" style={{ margin: 0 }}>
                      建议休息 {v.advice.rest} 天{v.advice.note && `，${v.advice.note}`}。{' '}
                      <button onClick={() => setSaved({ ...saved, [v.id]: saveFile(w, `诊断证明 ${dateText(v.day * DAY)}.txt`, certificate(v), 'campus.nwst.edu.cn').name })}>下载</button>
                      {saved[v.id] && <span>已保存到<A href="下载内容">下载内容</A>：{saved[v.id]}</span>}
                    </span>
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      ))}
    </>
  )
}

export function Checkup() {
  useTitle('入学体检结果')
  usePageShot({ title: `入学体检结果 ${ME.name}`, lines: CHECKUP.map((r) => `${r[0]}　${r[1]}`) })
  return (
    <>
      <Sub items={TABS} />
      <p>{ME.name}　{ME.id}　体检日期 2026-08-23</p>
      <table>
        <thead><tr><th>项目</th><th>结果</th><th>参考范围</th></tr></thead>
        <tbody>{CHECKUP.map((r) => <tr key={r[0]}><td>{r[0]}</td><td className="num">{r[1]}</td><td className="num">{r[2]}</td></tr>)}</tbody>
      </table>
      <p style={{ marginTop: 10 }}>裸眼视力低于 5.0，已配镜，建议每年复查一次。结果有疑问的到校医院三层体检室复核。</p>
    </>
  )
}
