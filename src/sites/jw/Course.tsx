import { useState, type FormEvent } from 'react'
import { COURSE, LIN } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { CATALOG, MODULES, offer, type Offer } from '@/world/catalog'
import { taken } from '@/world/courses'
import { useWorld } from '@/world/ledger'
import { BLOCKS, DAYS, GHOST, LESSONS, slotText, type Lesson } from './courses'
import { requestDrop } from './drop'
import { INTRO } from './intro'
import { CODES } from './mapping'
import { bare, PASSED } from './pick'
import { hallOf } from './rooms'
import { seats } from './seats'
import { Choose } from './Select'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function Drop({ lesson }: { lesson: Lesson }) {
  const { go } = useSite()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [must, setMust] = useState(false)

  const click = async () => {
    if (lesson !== GHOST) {
      setMust(true)
      return setMsg('本课程为培养方案规定的必修课程，不能自行退选。确需办理的，请联系本学院教学秘书。')
    }
    setMsg('')
    setBusy(true)
    const n = Math.min(((game().flags['jw.drop'] as number | undefined) ?? 0) + 1, 3)
    try {
      const [r] = await Promise.all([requestDrop(n), wait(600)])
      if (n === 2) game().flag('jw.dropAt', game().clock)
      game().flag('jw.drop', n)
      if (r.ticket) go(`/ticket/${r.ticket}`)
      else setMsg(r.message)
    } catch {
      setMsg('请求超时，请检查网络连接后重试。')
    }
    setBusy(false)
  }

  return (
    <div className="jw-act">
      <button onClick={click} disabled={busy}>退课</button>
      <span className="red" role="status">{msg}</span>
      {must && <A href={`/apply/drop?code=${lesson.code}`}>提交退改选申请</A>}
      {must && lesson.code.startsWith('PE') && <A href="/apply/pe">调剂体育项目</A>}
    </div>
  )
}

function Detail({ lesson: l }: { lesson: Lesson }) {
  const mine = taken(useWorld()).some((c) => c.code === l.code) || l === GHOST
  useTitle(l.code)
  usePageShot({
    title: `${l.code} ${l.name}`.trim(),
    lines: [
      `课程名称 ${l.name}`.trim(),
      `授课教师 ${l.teacher}`.trim(),
      `学分 ${l.credit}`,
      `上课时间 ${l.slots.map(slotText).join('，')}`,
      `选课人数 ${l.seats}`,
    ],
  })
  return (
    <>
      <h1>{l.code}</h1>
      <table className="full jw-info">
        <tbody>
          <tr>
            <th>课程名称</th>
            <td>{l.name}</td>
            <th>授课教师</th>
            <td>{l.teacher && <A href={`/teachers/${encodeURIComponent(l.teacher)}`}>{l.teacher}</A>}</td>
          </tr>
          <tr>
            <th>学分</th>
            <td>{l.credit}</td>
            <th>周学时</th>
            <td>{l.weekly}</td>
          </tr>
          <tr>
            <th>时间教室</th>
            <td>
              {l.slots.map((s) => (
                <div key={s.day}>{slotText(s)}</div>
              ))}
            </td>
            <th>选课人数</th>
            <td>{l.seats}</td>
          </tr>
          <tr>
            <th>教学大纲</th>
            <td colSpan={3}>
              {l.outline.length > 0 && (
                <ol>
                  {l.outline.map((o) => (
                    <li key={o}>{o}</li>
                  ))}
                </ol>
              )}
            </td>
          </tr>
          {l.books && (
            <tr>
              <th>教材</th>
              <td colSpan={3}>{l.books}</td>
            </tr>
          )}
          <tr>
            <th>考核方式</th>
            <td colSpan={3}>{l.assess}</td>
          </tr>
        </tbody>
      </table>
      {mine && <Drop lesson={l} />}
    </>
  )
}

const hours = (o: Offer) => o.slots.reduce((n, s) => n + s.to - s.from + 1, 0)

/** 目录里别的课堂 */
function OfferPage({ o }: { o: Offer }) {
  const w = useWorld()
  const now = seats(o, w.clock)
  const { text, assess, book } = INTRO[bare(o.code)]
  const mine = taken(w).some((c) => c.code === o.code)
  const full = Math.min(o.cap, now.taken + (mine && o.kind === '通识' ? 1 : 0))
  const others = CATALOG.filter((x) => bare(x.code) === bare(o.code) && x !== o)
  useTitle(o.code)
  usePageShot({
    title: `${o.code} ${o.name}`,
    lines: [`授课教师 ${o.teacher}`, `学分 ${o.credit.toFixed(1)}`, `上课时间 ${o.slots.map(slotText).join('，')}`, `选课人数 ${full} / ${o.cap}`, ...(o.note ? [o.note] : [])],
  })
  return (
    <>
      <h1>{o.code}</h1>
      <table className="full jw-info">
        <tbody>
          <tr>
            <th>课程名称</th>
            <td>{o.name}</td>
            <th>授课教师</th>
            <td><A href={`/teachers/${encodeURIComponent(o.teacher)}`}>{o.teacher}</A></td>
          </tr>
          <tr>
            <th>开课单位</th>
            <td>{o.dept}</td>
            <th>类别</th>
            <td>{o.module ? `通识选修，${o.module}` : o.kind}</td>
          </tr>
          <tr>
            <th>学分</th>
            <td>{o.credit.toFixed(1)}</td>
            <th>周学时</th>
            <td>{hours(o)}</td>
          </tr>
          <tr>
            <th>时间教室</th>
            <td>{o.slots.map((s) => <div key={s.day + '.' + s.from}><Place s={s} /></div>)}</td>
            <th>选课人数</th>
            <td>{full} / {o.cap}{now.queue > 0 && `，候补 ${now.queue}`}</td>
          </tr>
          <tr>
            <th>内容</th>
            <td colSpan={3}>{text}</td>
          </tr>
          {book && (
            <tr>
              <th>教材</th>
              <td colSpan={3}>{book}</td>
            </tr>
          )}
          <tr>
            <th>考核方式</th>
            <td colSpan={3}>{assess}</td>
          </tr>
          {(o.note || o.grade) && (
            <tr>
              <th>选课说明</th>
              <td colSpan={3}>{[o.grade && `限 ${o.grade} 级及以前`, o.note].filter(Boolean).join('，')}</td>
            </tr>
          )}
          {others.length > 0 && others.length < 8 && (
            <tr>
              <th>其他课堂</th>
              <td colSpan={3}>
                {others.map((x) => (
                  <div key={x.code}><A href={`/course/${x.code}`}>{x.code}</A> {x.teacher}，{x.slots.map(slotText).join('，')}</div>
                ))}
              </td>
            </tr>
          )}
        </tbody>
      </table>
      <Office o={o} mine={mine} />
    </>
  )
}

function Place({ s }: { s: Offer['slots'][number] }) {
  const text = slotText(s)
  if (!hallOf(s.room)) return text
  const i = text.indexOf(s.room, text.indexOf('节'))
  return <>{text.slice(0, i)}<A href={`/rooms/${s.room}`}>{s.room}</A>{text.slice(i + s.room.length)}</>
}

/** 这个课堂能不能办选课 */
function Office({ o, mine }: { o: Offer; mine: boolean }) {
  if (o.kind === '通识') return <div className="jw-act"><Choose o={o} /></div>
  if (bare(o.code) === 'PE1001' && !mine) return <p className="jw-act"><A href={`/apply/pe?to=${o.code}`}>申请调剂到本课堂</A></p>
  if (mine) return <p className="jw-act"><A href={`/apply/drop?code=${o.code}`}>提交退改选申请</A></p>
  return <p className="jw-act">{PASSED.includes(bare(o.code)) ? '你已取得本课程学分。' : '必修课、专业选修课补退选已于 9 月 20 日 24:00 结束。'}</p>
}

/** 归档签收之后的样子 */
function Archived() {
  const note = `${COURSE.oldDept} 历史档案节点（2014–2026，三人联合签收）`
  const slot = slotText(GHOST.slots[0])
  useTitle(COURSE.code)
  usePageShot({
    title: `${COURSE.code} 《${COURSE.name}》`,
    lines: [`授课教师 ${LIN.name}`, '成绩 通过（P），不计入 GPA', `备注 ${note}`],
  })
  return (
    <>
      <h1>{COURSE.code}</h1>
      <table className="full jw-info">
        <tbody>
          <tr>
            <th>课程名称</th>
            <td>《{COURSE.name}》</td>
            <th>授课教师</th>
            <td>{LIN.name}</td>
          </tr>
          <tr>
            <th>学分</th>
            <td>{COURSE.credit}</td>
            <th>成绩</th>
            <td>通过（P），不计入 GPA</td>
          </tr>
          <tr>
            <th>时间教室</th>
            <td colSpan={3}>{slot}</td>
          </tr>
          <tr>
            <th>备注</th>
            <td colSpan={3}>{note}</td>
          </tr>
        </tbody>
      </table>
    </>
  )
}

function Missing() {
  useTitle('课程不存在')
  usePageShot(null)
  return <p>课程不存在。</p>
}

export function Course({ code }: { code: string }) {
  const ending = useFlag<string>('ending')
  if (code === GHOST.code) return ending === 'HALT' ? <Missing /> : ending === 'PASS' ? <Archived /> : <Detail key={code} lesson={GHOST} />
  const l = LESSONS.find((x) => x.code === code)
  if (l) return <Detail key={code} lesson={l} />
  const o = offer(code)
  return o ? <OfferPage key={code} o={o} /> : <Missing />
}

// ———— 开课查询
/** 迁移脚本留下的那一行也在库里，单位、课名、教师都是空的 */
const EMPTY: Offer = { code: GHOST.code, name: '', teacher: '', slots: GHOST.slots, cap: 4, taken: 4, credit: Number(GHOST.credit), dept: '', kind: '专业' }

export interface Query {
  q?: string
  dept?: string
  kind?: string
  day?: string
  block?: string
  left?: string
}
const seat = (r: Offer, clock: number) => (r === EMPTY ? r.taken : seats(r, clock).taken)
/** 空格分开的几个词都要对得上 */
const hit = (r: Offer, word: string) => {
  const k = word.toUpperCase()
  return [r.code, r.name, r.teacher, r.module ?? '', ...r.slots.flatMap((s) => [s.room, s.note ?? ''])].some((x) => x.toUpperCase().includes(k))
}
export function search(f: Query, clock: number, ending?: string): Offer[] {
  const words = (f.q ?? '').trim().split(/\s+/).filter(Boolean)
  // 没有开课单位的那一行，不指名道姓就列不出来
  return [...(ending === 'HALT' || !words.length ? [] : [EMPTY]), ...CATALOG].filter(
    (r) =>
      words.every((k) => hit(r, k)) &&
      (!f.dept || r.dept === f.dept) &&
      (!f.kind || r.kind === f.kind || r.module === f.kind) &&
      (!(f.day || f.block) || r.slots.some((s) => (!f.day || s.day === Number(f.day)) && (!f.block || s.from === Number(f.block)))) &&
      (!f.left || seat(r, clock) < r.cap),
  )
}
export const DEPTS = [...new Set(CATALOG.map((o) => o.dept))]

function nothing(q: string) {
  if (/^\d{6}$/.test(q))
    return (
      <>
        {q} 是 2018 年改版前的旧课程号，本系统不支持按旧号查询课堂。现行课程号请查<A href="/codes">新旧课程编号对照</A>。
      </>
    )
  const row = CODES.find((c) => c.now === q.toUpperCase().replace(/\..*$/, '') || c.name === q)
  if (row) return `${row.now} ${row.name}本学期不开课。`
  return '没有符合条件的课堂。'
}

const PAGE = 20
export function Find() {
  const w = useWorld()
  const { query, go } = useSite()
  const ending = useFlag<string>('ending')
  const f = Object.fromEntries(['q', 'dept', 'kind', 'day', 'block', 'left'].map((k) => [k, (query.get(k) ?? '').trim()])) as Required<Query>
  const list = search(f, w.clock, ending)
  const pages = Math.max(1, Math.ceil(list.length / PAGE))
  const page = Math.min(pages, Math.max(1, Number(query.get('page')) || 1))
  const show = list.slice((page - 1) * PAGE, page * PAGE)
  const link = (n: number) => {
    const p = new URLSearchParams(Object.entries(f).filter(([, v]) => v))
    if (n > 1) p.set('page', String(n))
    return p.size ? `/course?${p}` : '/course'
  }
  useTitle('开课查询')
  usePageShot(show.length ? { title: '开课查询', lines: show.slice(0, 8).map((r) => [r.code, r.name, r.teacher, r.slots.map(slotText).join('，')].filter(Boolean).join(' ')) } : null)
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const p = new URLSearchParams()
    for (const [k, v] of new FormData(e.currentTarget)) if (String(v).trim()) p.set(k, String(v).trim())
    go(p.size ? `/course?${p}` : '/course')
  }
  const picks = (name: string, value: string, opts: [string, string][]) => (
    <select name={name} aria-label={opts[0][1]} defaultValue={value}>
      {opts.map(([v, t]) => (
        <option key={v} value={v}>{t}</option>
      ))}
    </select>
  )
  return (
    <>
      <form className="jw-filter" key={query.toString()} onSubmit={submit}>
        <input type="text" name="q" aria-label="课号、课名、教师或教室" placeholder="课号、课名、教师、教室" defaultValue={f.q} spellCheck={false} />
        {picks('dept', f.dept, [['', '开课单位'], ...DEPTS.map((d): [string, string] => [d, d])])}
        {picks('kind', f.kind, [['', '类别'], ...['通修', '专业', '体育', '通识', ...MODULES].map((k): [string, string] => [k, MODULES.includes(k as never) ? `通识：${k}` : k])])}
        {picks('day', f.day, [['', '星期'], ...DAYS.map((d, i): [string, string] => [String(i + 1), d])])}
        {picks('block', f.block, [['', '节次'], ...BLOCKS.map((b): [string, string] => [String(b.from), `${b.from}–${b.to} 节`])])}
        <label><input type="checkbox" name="left" value="1" defaultChecked={!!f.left} />有余量</label>
        <button>查询</button>
      </form>
      {show.length ? (
        <table className="full">
          <thead>
            <tr>
              <th>课堂号</th>
              <th>课程名称</th>
              <th>授课教师</th>
              <th>学分</th>
              <th>时间教室</th>
              <th>已选 / 容量</th>
            </tr>
          </thead>
          <tbody>
            {show.map((r) => (
              <tr key={r.code}>
                <td><A href={`/course/${r.code}`}>{r.code}</A></td>
                <td>{r.name}</td>
                <td>{r.teacher}</td>
                <td className="num">{r.credit.toFixed(1)}</td>
                <td>{r.slots.map((s) => <div key={s.day + '.' + s.from}>{slotText(s)}</div>)}</td>
                <td className="num">{seat(r, w.clock)} / {r.cap}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>{nothing(f.q)}</p>
      )}
      {pages > 1 && (
        <nav className="jw-pager" aria-label="翻页">
          {page > 1 && <A href={link(page - 1)}>上一页</A>}
          {Array.from({ length: pages }, (_, i) => (
            <A key={i} href={link(i + 1)} aria-current={page === i + 1 ? 'page' : undefined}>{i + 1}</A>
          ))}
          {page < pages && <A href={link(page + 1)}>下一页</A>}
        </nav>
      )}
    </>
  )
}
