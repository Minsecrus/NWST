import { useEffect, useState } from 'react'
import { dateText, hm, T } from '@/kernel/clock'
import { COURSE, PLAYER } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSeen, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { Attach, useFiles } from './Forms'
import { answered, stateOf, tickets, type Ticket as Desk } from './desk'
import { replies, requestDrop } from './drop'

/** 第二次点退课时生成的工单。清课之后跟着一起没了。 */
function useReceiptAt(): number | null {
  const drop = useFlag<number>('jw.drop') ?? 0
  const at = useFlag<number>('jw.dropAt') ?? T(1, '09:46')
  return drop >= 2 && useFlag<string>('ending') !== 'HALT' ? at : null
}

const PE = {
  id: 'JW-202609-117',
  what: '体育项目调剂',
  at: '2026-09-10 21:37',
  state: '已办结',
  ask: '由太极拳调剂至羽毛球',
  reply: '羽毛球各课堂均已满额，维持原选课结果。',
}

export function Tickets() {
  const at = useReceiptAt()
  const mine = tickets(useWorld())
  const row = (t: Desk) => (
    <tr key={t.id}>
      <td>
        <A href={`/ticket/${t.no}`}>{t.no}</A>
      </td>
      <td>{t.title}</td>
      <td>{stamp(t.at)}</td>
      <td>{stateOf(t)}</td>
    </tr>
  )
  useTitle('我的工单')
  usePageShot(null)
  return (
    <table>
      <thead>
        <tr>
          <th>工单号</th>
          <th>事项</th>
          <th>提交时间</th>
          <th>状态</th>
        </tr>
      </thead>
      <tbody>
        {mine.filter((t) => at === null || t.at >= at).map(row)}
        {at !== null && (
          <tr>
            <td>
              <A href={`/ticket/${COURSE.ticket}`}>{COURSE.ticket}</A>
            </td>
            <td>退课异常</td>
            <td>{`${dateText(at)} ${hm(at)}`}</td>
            <td>已退回</td>
          </tr>
        )}
        {at !== null && mine.filter((t) => t.at < at).map(row)}
        <tr>
          <td>
            <A href={`/ticket/${PE.id}`}>{PE.id}</A>
          </td>
          <td>{PE.what}</td>
          <td>{PE.at}</td>
          <td>{PE.state}</td>
        </tr>
      </tbody>
    </table>
  )
}

const LOG: [number, string][] = [
  [7, `INFO  DropService      drop request lesson=${COURSE.code} student=${PLAYER.id}`],
  [7, `INFO  DeptRouter       owner dept of ${COURSE.code}: null`],
  [7, `WARN  LegacyCourseMap  fallback mapping in use (jw_migration 2018-08)`],
  [7, `INFO  LegacyCourseMap  原课程号 ${COURSE.oldCode}  原开课单位 ${COURSE.oldDept} ${COURSE.oldDeptName}`],
  [8, `INFO  TicketService    create ${COURSE.ticket}`],
  [8, `INFO  TicketForwarder  转送 ${COURSE.oldDept} 复核`],
  [8, `ERROR TicketForwarder  转送失败：${COURSE.oldDept} 单位已并撤（2015），无签收人`],
]
const TRACE = `cn.edu.nwst.jw.ticket.ForwardException: dept ${COURSE.oldDept} is not active (merged 2015)
    at cn.edu.nwst.jw.ticket.TicketForwarder.forward(TicketForwarder.java:214)
    at cn.edu.nwst.jw.ticket.TicketForwarder.handle(TicketForwarder.java:131)
    at cn.edu.nwst.jw.lesson.DropService.raiseTicket(DropService.java:388)
    at cn.edu.nwst.jw.lesson.DropService.drop(DropService.java:176)
    at sun.reflect.GeneratedMethodAccessor412.invoke(Unknown Source)
    ... 37 more
Caused by: cn.edu.nwst.jw.sync.LegacySyncException: enrollment of ${COURSE.oldCode} is held by upstream scheduler
    at cn.edu.nwst.jw.sync.LegacyEnrollAdapter.release(LegacyEnrollAdapter.java:97)
    at cn.edu.nwst.jw.lesson.DropService.drop(DropService.java:169)
    ... 41 more`

function Receipt({ at }: { at: number }) {
  const [open, setOpen] = useState(false)
  const [reply, setReply] = useState(replies[2]?.message ?? '')
  useEffect(() => {
    if (replies[2]) return
    let on = true
    requestDrop(2).then((r) => on && setReply(r.message), () => {})
    return () => void (on = false)
  }, [])
  const when = `${dateText(at)} ${hm(at)}`
  const line = ([s, t]: [number, string]) => `${when}:${String(s).padStart(2, '0')} ${t}`
  const last = `${dateText(at)} ${hm(at)}:08 INFO  TicketService    ${COURSE.ticket} -> RETURNED`
  useTitle(COURSE.ticket)
  useSeen('receipt', open)
  usePageShot(
    open
      ? { title: `工单 ${COURSE.ticket} 同步日志`, tag: 'receipt', lines: [`原课程号 ${COURSE.oldCode}`, `原开课单位 ${COURSE.oldDept} ${COURSE.oldDeptName}`, `转送失败：${COURSE.oldDept} 单位已并撤（2015），无签收人`] }
      : { title: `工单 ${COURSE.ticket}`, lines: [`退课异常 ${COURSE.code}`, '已退回', ...(reply ? [reply] : [])] },
  )
  return (
    <>
      <h1>工单 {COURSE.ticket}</h1>
      <table className="jw-info">
        <tbody>
          <tr>
            <th>事项</th>
            <td>退课异常</td>
            <th>课堂号</th>
            <td>{COURSE.code}</td>
          </tr>
          <tr>
            <th>提交时间</th>
            <td>{when}</td>
            <th>状态</th>
            <td>已退回</td>
          </tr>
          <tr>
            <th>处理意见</th>
            <td colSpan={3} style={{ maxWidth: 520 }}>{reply}</td>
          </tr>
        </tbody>
      </table>
      <details onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary>同步日志</summary>
        <pre className="jw-log">{[...LOG.map(line), TRACE, last].join('\n')}</pre>
      </details>
    </>
  )
}

function PeTicket() {
  useTitle(PE.id)
  usePageShot({ title: `工单 ${PE.id}`, lines: [PE.ask, PE.reply] })
  return (
    <>
      <h1>工单 {PE.id}</h1>
      <table className="jw-info">
        <tbody>
          <tr>
            <th>事项</th>
            <td>{PE.what}</td>
            <th>课堂号</th>
            <td>PE1001.26</td>
          </tr>
          <tr>
            <th>提交时间</th>
            <td>{PE.at}</td>
            <th>状态</th>
            <td>{PE.state}</td>
          </tr>
          <tr>
            <th>申请内容</th>
            <td colSpan={3}>{PE.ask}</td>
          </tr>
          <tr>
            <th>处理意见</th>
            <td colSpan={3}>{PE.reply}</td>
          </tr>
        </tbody>
      </table>
    </>
  )
}

/** 自己提交的工单和申请 */
function Mine({ t }: { t: Desk }) {
  const w = useWorld()
  const { list, picked, set } = useFiles(w)
  const [text, setText] = useState('')
  const [sure, setSure] = useState(false)
  const state = stateOf(t)
  const last = t.steps.at(-1)!
  const open = !answered(t) && state !== '已撤回'
  const add = !['已办结', '已撤回'].includes(state) && t.kind !== '体育项目调剂'
  useTitle(t.no)
  usePageShot({ title: `工单 ${t.no}`, lines: [t.title, t.text, `${last.who}：${last.text}`, state] })
  return (
    <>
      <h1>工单 {t.no}</h1>
      <table className="jw-info">
        <tbody>
          <tr>
            <th>事项</th>
            <td>{t.title}</td>
            <th>状态</th>
            <td>{state}</td>
          </tr>
          <tr>
            <th>内容</th>
            <td colSpan={3} className="jw-text">{t.text}</td>
          </tr>
        </tbody>
      </table>
      <h2>办理过程</h2>
      <table className="full jw-steps">
        <tbody>
          {t.steps.map((s, i) => (
            <tr key={i}>
              <td className="num">{stamp(s.at)}</td>
              <td>{s.who}</td>
              <td className="jw-text">
                {s.text}
                {s.files?.map((f) => <div key={f.name}>附：{f.name}</div>)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {open && (
        <p className="jw-sure jw-act">
          {sure ? (
            <>
              撤回后不再办理，确定撤回？
              <button onClick={() => act('jw.recall', { ticket: t.id })}>确定</button>
              <button onClick={() => setSure(false)}>取消</button>
            </>
          ) : (
            <button onClick={() => setSure(true)}>撤回</button>
          )}
        </p>
      )}
      {add && (
        <form
          className="jw-form"
          onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim() && !picked.length) return
            act('jw.more', { ticket: t.id, text: text.trim(), ...(picked.length ? { files: picked } : {}) })
            setText('')
            set([])
          }}
        >
          <h2>补充材料</h2>
          <textarea aria-label="补充说明" rows={3} value={text} onChange={(e) => setText(e.target.value)} />
          <Attach list={list} picked={picked} set={set} />
          <button disabled={!text.trim() && !picked.length}>提交</button>
        </form>
      )}
    </>
  )
}

function NoTicket() {
  useTitle('工单不存在')
  usePageShot(null)
  return <p>工单不存在，或不属于当前用户。</p>
}

export function Ticket({ id }: { id: string }) {
  const at = useReceiptAt()
  const mine = tickets(useWorld()).find((t) => t.no === id)
  if (id === COURSE.ticket && at !== null) return <Receipt at={at} />
  if (mine) return <Mine key={id} t={mine} />
  return id === PE.id ? <PeTicket /> : <NoTicket />
}
