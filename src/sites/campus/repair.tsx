import { useEffect, useRef, useState } from 'react'
import { A, useFlag, usePageShot, useSeen, useTitle } from '@/kernel/site'
import { dateText, hm, T } from '@/kernel/clock'
import { useGame } from '@/kernel/store'
import { booked, TICKETS, VENT_TICKET, type TicketRow } from './tickets'

const DAY = 1440
const text = (c: number) => `${dateText(c)} ${hm(((c % DAY) + DAY) % DAY)}`

/** 沈念周三下午去后勤大厅当面催的单 */
const BOOKED = T(3, '16:05')

function useTickets(): TicketRow[] {
  const clock = useGame((s) => s.clock)
  const isBooked = !!useFlag('ticketBooked')
  const now = text(clock)
  return TICKETS.map((t) => (t.no === VENT_TICKET && isBooked ? booked(t, text(Math.min(clock, BOOKED))) : t))
    .map((t) => {
      const steps = t.steps.filter((s) => s[0] <= now)
      // 还没走完的流转，状态也停在那一步
      return steps.length === t.steps.length ? t : { ...t, steps, state: steps.length > 1 ? '已派单' : '待派单', reply: '' }
    })
    .filter((t) => t.steps.length)
}

const ventLines = (t: TicketRow) => [
  `${t.no}　${t.title}`,
  `报修时间：${t.steps[0][0]}`,
  `状态：${t.state}`,
  `处理意见：${t.reply}`,
]

export function Repair() {
  const list = useTickets()
  const vent = list.find((t) => t.no === VENT_TICKET)!
  const row = useRef<HTMLTableRowElement>(null)
  const [saw, setSaw] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSaw(true), { threshold: 0.6 })
    io.observe(row.current!)
    return () => io.disconnect()
  }, [])
  useTitle('报修工单')
  useSeen('ticket', saw)
  usePageShot(
    saw
      ? { title: '报修工单', lines: ventLines(vent), tag: 'ticket' }
      : { title: '报修工单', lines: list.slice(0, 5).map((t) => `${t.steps[0][0].slice(5)}　${t.place}　${t.title}　${t.state}`) },
  )
  return (
    <table className="full campus-tickets">
      <thead>
        <tr><th>报修时间</th><th>地点</th><th>故障</th><th>状态</th><th>处理意见</th></tr>
      </thead>
      <tbody>
        {list.map((t) => (
          <tr key={t.no} ref={t === vent ? row : undefined}>
            <td className="num">{t.steps[0][0].slice(5)}</td>
            <td>{t.place}</td>
            <td><A href={`/repair/${t.no}`}>{t.title}</A></td>
            <td>{t.state}</td>
            <td>{t.reply}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Ticket({ no }: { no: string }) {
  const t = useTickets().find((x) => x.no === no)
  const vent = t?.no === VENT_TICKET
  useTitle(t ? t.title : '工单不存在')
  useSeen('ticket', vent)
  usePageShot(t ? { title: `报修工单 ${t.no}`, lines: vent ? [...ventLines(t), ...t.steps.slice(1).map((s) => `${s[0]}　${s[1]}：${s[2]}`)] : [t.title, `状态：${t.state}`, `处理意见：${t.reply}`], tag: vent ? 'ticket' : undefined } : null)
  if (!t) return <p>没有这张工单，请核对工单号。</p>
  return (
    <>
      <h1>{t.title}</h1>
      <table className="full campus-form">
        <tbody>
          <tr><th>工单号</th><td className="num">{t.no}</td><th>状态</th><td>{t.state}</td></tr>
          <tr><th>地点</th><td>{t.place}</td><th>报修人</th><td>{t.by}</td></tr>
          <tr><th>故障描述</th><td colSpan={3}>{t.text}</td></tr>
          {t.reply && <tr><th>处理意见</th><td colSpan={3}>{t.reply}</td></tr>}
        </tbody>
      </table>
      <h2>流转记录</h2>
      <table className="full">
        <tbody>
          {t.steps.map((s, i) => (
            <tr key={i}><td className="num" style={{ whiteSpace: 'nowrap' }}>{s[0]}</td><td style={{ whiteSpace: 'nowrap' }}>{s[1]}</td><td>{s[2]}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
