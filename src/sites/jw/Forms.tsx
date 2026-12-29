import { useState, type FormEvent, type ReactNode } from 'react'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { CATALOG } from '@/world/catalog'
import { swapped, taken } from '@/world/courses'
import { files } from '@/world/files'
import { act, useWorld, worldNow, type World } from '@/world/ledger'
import { office } from '@/world/time'
import { held } from './calendar'
import { BLOCKS, DAYS, slotText, type Slot } from './courses'
import { TOPICS, tickets, type Matter, type Paper } from './desk'
import { exams } from './exams'
import { asTaken, bare, clash } from './pick'
import { HALLS } from './rooms'
import { left } from './seats'

/** 从“下载内容”里挑附件 */
export function useFiles(w: World) {
  const [picked, set] = useState<Paper[]>([])
  return { list: files(w).map((f) => ({ name: f.name, text: f.text })), picked, set }
}
export function Attach({ list, picked, set }: { list: Paper[]; picked: Paper[]; set: (x: Paper[]) => void }) {
  if (!list.length) return null
  return (
    <fieldset>
      <legend>附件，从“下载内容”中选择</legend>
      {list.map((f) => (
        <label key={f.name}>
          <input type="checkbox" checked={picked.some((p) => p.name === f.name)} onChange={(e) => set(e.target.checked ? [...picked, f] : picked.filter((p) => p.name !== f.name))} />
          {f.name}
        </label>
      ))}
    </fieldset>
  )
}

const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <tr>
    <th>{label}</th>
    <td>{children}</td>
  </tr>
)

/** 提交以后去看刚生成的那张工单 */
function useSubmit() {
  const { go } = useSite()
  return (data: Parameters<typeof act<'jw.ticket'>>[1]) => {
    act('jw.ticket', data)
    go(`/ticket/${tickets(worldNow())[0].no}`)
  }
}

export function NewTicket() {
  const w = useWorld()
  const send = useSubmit()
  const { list, picked, set } = useFiles(w)
  const [kind, setKind] = useState<(typeof TOPICS)[number]>('课表与选课')
  const [text, setText] = useState('')
  useTitle('新建工单')
  usePageShot(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) send({ kind, text: text.trim(), ...(picked.length ? { files: picked } : {}) })
  }
  return (
    <>
      <h1>新建工单</h1>
      <p>退改选、缓考、免修、成绩复核、教室借用有专门的表，请到<A href="/apply">办事申请</A>。</p>
      <form className="jw-form" onSubmit={submit}>
        <table>
          <tbody>
            <Field label="类别">
              <select aria-label="类别" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
                {TOPICS.map((t) => <option key={t}>{t}</option>)}
              </select>
            </Field>
            <Field label="说明">
              <textarea aria-label="说明" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
          </tbody>
        </table>
        <Attach list={list} picked={picked} set={set} />
        <button disabled={!text.trim()}>提交</button>
      </form>
    </>
  )
}

interface Form {
  slug: string
  kind: Matter
  about: string
  rule: string
}
export const APPLY: Form[] = [
  { slug: 'drop', kind: '退改选申请', about: '补退选结束后退掉必修课，由学院教学秘书审批', rule: 'drop' },
  { slug: 'exempt', kind: '免修申请', about: '已经掌握的通修课，开学后四周内提出', rule: 'exempt' },
  { slug: 'defer', kind: '缓考申请', about: '因病或时间冲突不能按时参加考试、体测', rule: 'exam' },
  { slug: 'review', kind: '成绩复核', about: '检查有无漏改、计分和登分错误', rule: 'gpa' },
  { slug: 'major', kind: '转专业咨询', about: '第二学期第八周报名，现在可以先问', rule: 'transfer' },
  { slug: 'room', kind: '教室借用', about: '社团、班级活动用', rule: 'borrow-room' },
]

export function ApplyList() {
  useTitle('办事申请')
  usePageShot({ title: '办事申请', lines: APPLY.map((f) => `${f.kind} ${f.about}`) })
  return (
    <table className="full">
      <thead>
        <tr>
          <th>事项</th>
          <th>说明</th>
          <th>依据</th>
        </tr>
      </thead>
      <tbody>
        {APPLY.map((f) => (
          <tr key={f.slug}>
            <td><A href={`/apply/${f.slug}`}>{f.kind}</A></td>
            <td>{f.about}</td>
            <td><A href={`/rules/${f.rule}`}>办法</A></td>
          </tr>
        ))}
        <tr>
          <td><A href="/apply/pe">体育项目调剂</A></td>
          <td>第三周可以换一次体育项目</td>
          <td><A href="/rules/pe">办法</A></td>
        </tr>
        <tr>
          <td><A href="/me">学籍信息更正</A></td>
          <td>更改手机号、家庭住址</td>
          <td><A href="/rules/absent">办法</A></td>
        </tr>
      </tbody>
    </table>
  )
}

const COLLEGES = ['数学科学学院', '物理学院', '化学与材料学院', '生命科学学院', '工程学院', '地球与空间学院', '信息学院', '网络空间安全学院', '管理与人文学院']

export function Apply({ slug }: { slug: string }) {
  const f = APPLY.find((x) => x.slug === slug)!
  const w = useWorld()
  const send = useSubmit()
  const { query } = useSite()
  const ending = useFlag<string>('ending')
  const { list, picked, set } = useFiles(w)
  const [text, setText] = useState('')
  // 每种申请针对的东西：[值, 显示]
  const must = taken(w).filter((c) => c.kind !== '通识').map((c): [string, string] => [c.code, `${c.code} ${c.name}`])
  const options: Record<string, [string, string][]> = {
    drop: must,
    exempt: must,
    defer: exams(w).filter((x) => x.kind !== '免修考试').map((x): [string, string] => [x.title, x.title]),
    review: [['入学英语分级考试', '入学英语分级考试'], ['军事技能', '军事技能'], ...(ending === 'PASS' ? [['CS1000A.00', 'CS1000A.00'] as [string, string]] : [])],
    major: COLLEGES.map((c) => [c, c]),
  }
  const opts = options[slug]
  const [pick, setPick] = useState(() => opts?.find(([v]) => v === query.get('code'))?.[0] ?? opts?.[0]?.[0] ?? '')
  const [room, setRoom] = useState({ hall: '1', room: HALLS[0].rooms[0], week: 4, day: 6, block: 6 })
  useTitle(f.kind)
  usePageShot(null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const base = { kind: f.kind, text: text.trim(), ...(picked.length ? { files: picked } : {}) }
    if (slug === 'room') {
      const busy = held(CATALOG, room.week, room.day).find(({ s }) => s.room === room.room && s.from === room.block)
      const when = `第 ${room.week} 周${DAYS[room.day - 1]} ${BLOCKS.find((b) => b.from === room.block)!.from}–${BLOCKS.find((b) => b.from === room.block)!.to} 节`
      return send({ ...base, about: `${room.room}，${when}`, ...(busy ? { value: `${room.room} ${when}排了 ${busy.c.name}` } : {}) })
    }
    const name = opts!.find(([v]) => v === pick)![1]
    send({ ...base, about: slug === 'drop' || slug === 'exempt' ? name.split(' ').slice(1).join(' ') : name, ...(slug === 'drop' || slug === 'exempt' ? { code: pick } : {}) })
  }
  const label = { drop: '课程', exempt: '课程', defer: '考试', review: '成绩', major: '想转入的学院' }[slug]
  return (
    <>
      <h1>{f.kind}</h1>
      <p>{f.about}。<A href={`/rules/${f.rule}`}>有关规定</A></p>
      <form className="jw-form" onSubmit={submit}>
        <table>
          <tbody>
            {opts && (
              <Field label={label!}>
                <select aria-label={label} value={pick} onChange={(e) => setPick(e.target.value)}>
                  {opts.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                </select>
              </Field>
            )}
            {slug === 'room' && (
              <>
                <Field label="教室">
                  <select aria-label="教学楼" value={room.hall} onChange={(e) => setRoom({ ...room, hall: e.target.value, room: HALLS.find((h) => h.id === e.target.value)!.rooms[0] })}>
                    {HALLS.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
                  </select>{' '}
                  <select aria-label="教室" value={room.room} onChange={(e) => setRoom({ ...room, room: e.target.value })}>
                    {HALLS.find((h) => h.id === room.hall)!.rooms.map((r) => <option key={r}>{r}</option>)}
                  </select>
                </Field>
                <Field label="时间">
                  <select aria-label="周次" value={room.week} onChange={(e) => setRoom({ ...room, week: +e.target.value })}>
                    {Array.from({ length: 14 }, (_, i) => <option key={i} value={i + 3}>第 {i + 3} 周</option>)}
                  </select>{' '}
                  <select aria-label="星期" value={room.day} onChange={(e) => setRoom({ ...room, day: +e.target.value })}>
                    {DAYS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}
                  </select>{' '}
                  <select aria-label="节次" value={room.block} onChange={(e) => setRoom({ ...room, block: +e.target.value })}>
                    {BLOCKS.map((b) => <option key={b.from} value={b.from}>{b.from}–{b.to} 节</option>)}
                  </select>
                </Field>
              </>
            )}
            <Field label={slug === 'major' ? '想问的事' : slug === 'room' ? '用途' : '理由'}>
              <textarea aria-label="理由" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
            </Field>
          </tbody>
        </table>
        <Attach list={list} picked={picked} set={set} />
        <button disabled={!text.trim()}>提交</button>
      </form>
    </>
  )
}

const where = (s: Slot) => slotText({ ...s, note: undefined })

/** 体育项目调剂。答复的时候有没有空位，提交时就能推出来 */
export function PeSwap() {
  const w = useWorld()
  const { query, go } = useSite()
  const now = taken(w).find((c) => bare(c.code) === 'PE1001')!
  const all = CATALOG.filter((o) => bare(o.code) === 'PE1001' && o.code !== now.code)
  const items = [...new Set(all.map((o) => o.slots[0].note!))]
  const [item, setItem] = useState(() => all.find((o) => o.code === query.get('to'))?.slots[0].note ?? items[0])
  const [to, setTo] = useState(query.get('to') ?? '')
  const [text, setText] = useState('')
  const waiting = tickets(w).find((t) => t.kind === '体育项目调剂' && !['已办结', '已退回', '已撤回'].includes(t.steps.at(-1)!.state))
  useTitle('体育项目调剂')
  usePageShot(null)
  if (swapped(w).length) return <p>你本学期已经调剂过一次，现在的课堂是 <A href={`/course/${now.code}`}>{now.code}</A> {now.slots[0].note}。</p>
  if (waiting) return <p>上一次调剂申请还在办理，见工单 <A href={`/ticket/${waiting.no}`}>{waiting.no}</A>。</p>
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const o = all.find((x) => x.code === to)
    if (!o) return
    const at = worldNow().clock
    const due = office(at, 130)
    act('jw.swap', { text: text.trim() || `由${now.slots[0].note}调剂至${o.slots[0].note}`, from: { code: now.code, name: now.name, teacher: now.teacher }, to: asTaken(o), due, ok: left(o, due) > 0 })
    go(`/ticket/${tickets(worldNow())[0].no}`)
  }
  return (
    <>
      <h1>体育项目调剂</h1>
      <p>你现在上的是 {now.code} {now.slots[0].note}，{where(now.slots[0])}。每学期限调剂一次，9 月 27 日截止，由体育教学部按空位办理。</p>
      <nav className="jw-tabs">
        {items.map((x) => (
          <button key={x} type="button" aria-pressed={x === item} onClick={() => setItem(x)}>{x}</button>
        ))}
      </nav>
      <form className="jw-form" onSubmit={submit}>
        <table>
          <thead>
            <tr>
              <th>课堂号</th>
              <th>教师</th>
              <th>时间场地</th>
              <th>余量</th>
              <th>调入</th>
            </tr>
          </thead>
          <tbody>
            {all.filter((o) => o.slots[0].note === item).map((o) => {
              const hit = clash(o.slots, w, now.code)
              return (
                <tr key={o.code}>
                  <td><A href={`/course/${o.code}`}>{o.code}</A></td>
                  <td>{o.teacher}</td>
                  <td>{where(o.slots[0])}</td>
                  <td className="num">{left(o, w.clock) || '满'}</td>
                  <td>{hit ? `与 ${hit.name || hit.code} 时间冲突` : <input type="radio" name="to" aria-label={o.code} checked={to === o.code} onChange={() => setTo(o.code)} />}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
        <textarea aria-label="说明" placeholder="说明（可不填）" rows={2} value={text} onChange={(e) => setText(e.target.value)} />
        <button disabled={!all.some((o) => o.code === to)}>提交申请</button>
      </form>
    </>
  )
}
