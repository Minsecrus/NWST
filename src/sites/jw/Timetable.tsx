import { Fragment, useEffect, useState } from 'react'
import { COURSE } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import { taken, type Taken } from '@/world/courses'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { dateOf, feast, held, LAST, nowWeek, swapOf, WEEKS } from './calendar'
import { BLOCKS, DAYS, GHOST, slotText, type Slot } from './courses'
import { ics } from './ics'
import { ghost as ghostOf } from './pick'

/** 现实中的北京时间，周四 11–12 节 */
function inSession() {
  const d = new Date(Date.now() + 8 * 3600000)
  const m = d.getUTCHours() * 60 + d.getUTCMinutes()
  return d.getUTCDay() === 4 && m >= 19 * 60 + 30 && m < 21 * 60 + 5
}

function useInSession() {
  const [on, setOn] = useState(inSession)
  useEffect(() => {
    const t = setInterval(() => setOn(inSession()), 20000)
    return () => clearInterval(t)
  }, [])
  return on
}

/** 清课后第一次看到课表时，那一格闪几下再没。之后就是真的没有了。 */
function useGoing(ending?: string) {
  const { tabId } = useSite()
  const visible = useGame((s) => s.active === tabId)
  const cleared = useFlag<boolean>('jw.cleared')
  const going = ending === 'HALT' && !cleared
  useEffect(() => {
    if (!going || !visible) return
    const t = setTimeout(() => game().flag('jw.cleared', true), 1400)
    return () => clearTimeout(t)
  }, [going, visible])
  return going
}

const markLegacy = (el: HTMLTableCellElement | null) => {
  if (!el) return
  const note = document.createComment(` TODO(jw_migration, 2018-08): ${COURSE.oldDept} 历史实验课兜底映射暂留，待旧同步表清退后移除 `)
  el.before(note)
  return () => note.remove()
}

function LessonCell({ list }: { list: { c: Taken; s: Slot }[] }) {
  const { from, to } = list[0].s
  return (
    <td rowSpan={to - from + 1}>
      {list.map(({ c, s }) => (
        <Fragment key={c.code}>
          <A href={`/course/${c.code}`}>{c.name}</A>
          <div>{c.code.split('.')[0]}<wbr />.{c.code.split('.')[1]}</div>
          <div>{s.note ? `${s.room} ${s.note}` : s.room}</div>
        </Fragment>
      ))}
    </td>
  )
}

function GhostCell({ ending, going }: { ending?: string; going: boolean }) {
  const live = useInSession()
  const passed = ending === 'PASS'
  return (
    <td ref={markLegacy} className={passed ? undefined : going ? 'ghost going' : 'ghost'} rowSpan={2} data-legacy-ref={COURSE.oldCode} data-dept={COURSE.oldDept}>
      {passed ? (
        <>
          <A href={`/course/${COURSE.code}`}>《{COURSE.name}》</A>
          <div>{COURSE.code}</div>
          <div>通过（P）</div>
        </>
      ) : (
        <>
          <div>
            <A href={`/course/${COURSE.code}`}>{COURSE.code}</A>
          </div>
          <div>{COURSE.credit} 学分</div>
          <div>{COURSE.room}</div>
          {live && !ending && '上课中'}
        </>
      )}
    </td>
  )
}

const short = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`

export function Timetable() {
  const w = useWorld()
  const { query, go } = useSite()
  const ending = useFlag<string>('ending')
  const going = useGoing(ending)
  const ghost = ending !== 'HALT' || going
  const now = nowWeek(w.clock)
  const asked = Number(query.get('week'))
  const week = Number.isInteger(asked) && asked >= 1 && asked <= WEEKS ? asked : now
  const mine = taken(w)
  useTitle('我的课表')
  const g = GHOST.slots[0]
  usePageShot({
    title: week === now ? '我的课表' : `我的课表 第 ${week} 周`,
    lines: [
      ...mine.map((l) => `${l.code} ${l.name} ${l.slots.map(slotText).join('，')}`),
      ...(ghost ? [ending === 'PASS' ? `${GHOST.code} 《${COURSE.name}》 通过（P）` : `${GHOST.code} ${DAYS[g.day - 1]} ${g.from}–${g.to} 节 ${g.room} ${GHOST.credit} 学分`] : []),
    ],
  })

  const days = DAYS.map((name, i) => {
    const date = dateOf(week, i + 1)
    return { name, day: i + 1, date, off: feast(date), as: swapOf(date), list: held(mine, week, i + 1) }
  })
  const span = (b: (typeof BLOCKS)[number]) => b.to - b.from + 1
  const cell = (d: (typeof days)[number], i: number) => {
    const block = BLOCKS[i]
    if (ghost && !d.off && d.day === g.day && block.from === g.from) return <GhostCell key={d.day} ending={ending} going={going} />
    const at = (n: number) => d.list.filter(({ s }) => s.from === BLOCKS[n].from)
    if (at(i).length) return <LessonCell key={d.day} list={at(i)} />
    if (!d.off) return <td key={d.day} rowSpan={span(block)} />
    // 放假的日子竖着连成一格
    if (i > 0 && !at(i - 1).length) return null
    let rows = 0
    for (let n = i; n < BLOCKS.length && !at(n).length; n++) rows += span(BLOCKS[n])
    const missed = d.day <= 5 || (!d.list.length && mine.some((c) => c.slots.some((s) => s.day === d.day)))
    return <td key={d.day} rowSpan={rows}>{i === 0 && missed && `${d.off}放假`}</td>
  }
  const to = (n: number) => (n === now ? '/timetable' : `/timetable?week=${n}`)

  return (
    <>
      <div className="jw-print">
        <h1>2026–2027 学年秋季学期 第 {week} 周</h1>
        {week > LAST ? (
          <p>第 17、18 周为考试周，不上课。<A href="/exams">考试安排</A>在第 13 周公布。</p>
        ) : (
          <table className="jw-grid">
            <thead>
              <tr>
                <th className="no">节</th>
                <th className="time">时间</th>
                {days.map((d) => (
                  <th key={d.name} className={d.day === 6 && !d.list.length ? 'sat' : undefined}>
                    {d.name}
                    <div>{short(d.date)}</div>
                    {d.as && <div>上 {short(d.as)} 的课</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {BLOCKS.flatMap((b, n) =>
                Array.from({ length: span(b) }, (_, i) => (
                  <tr key={b.from + i}>
                    <th className="num">{b.from + i}</th>
                    {i === 0 && (
                      <>
                        <th className="num" rowSpan={span(b)}>
                          {b.time[0]}
                          <br />
                          {b.time[1]}
                        </th>
                        {days.map((d) => cell(d, n))}
                      </>
                    )}
                  </tr>
                )),
              )}
            </tbody>
          </table>
        )}
      </div>
      <div className="jw-bar">
        {week > 1 && <A href={to(week - 1)}>上一周</A>}
        <select aria-label="周次" value={week} onChange={(e) => go(to(Number(e.target.value)))}>
          {Array.from({ length: WEEKS }, (_, i) => (
            <option key={i} value={i + 1}>第 {i + 1} 周</option>
          ))}
        </select>
        {week < WEEKS && <A href={to(week + 1)}>下一周</A>}
        {week !== now && <A href="/timetable">本周</A>}
        <span />
        <button onClick={() => saveFile(w, '2026秋季学期课表.ics', ics([...mine, ...ghostOf(w)]), 'jw.nwst.edu.cn')}>导出日历文件</button>
        <button onClick={() => window.print()}>打印</button>
      </div>
    </>
  )
}

/** 按学期列出 */
export function TermList() {
  const w = useWorld()
  const ending = useFlag<string>('ending')
  const list = [...taken(w), ...ghostOf(w)]
  const total = list.reduce((n, c) => n + c.credit, 0) + (ending === 'PASS' ? Number(COURSE.credit) : 0)
  useTitle('本学期课程')
  usePageShot({ title: '2026–2027 学年秋季学期课程', lines: list.map((c) => `${c.code} ${c.name} ${c.credit.toFixed(1)} 学分`) })
  return (
    <div className="jw-print">
      <h1>2026–2027 学年秋季学期课程</h1>
      <table className="full">
        <thead>
          <tr>
            <th>课堂号</th>
            <th>课程名称</th>
            <th>教师</th>
            <th>学分</th>
            <th>时间教室</th>
          </tr>
        </thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.code}>
              <td><A href={`/course/${c.code}`}>{c.code}</A></td>
              <td>{c.name}</td>
              <td>{c.teacher}</td>
              <td className="num">{c.credit.toFixed(1)}</td>
              <td>{c.slots.map((s) => <div key={s.day + '.' + s.from}>{slotText(s)}</div>)}</td>
            </tr>
          ))}
          {ending === 'PASS' && (
            <tr>
              <td><A href={`/course/${COURSE.code}`}>{COURSE.code}</A></td>
              <td>《{COURSE.name}》</td>
              <td />
              <td className="num">{COURSE.credit}</td>
              <td>通过（P）</td>
            </tr>
          )}
          <tr>
            <td colSpan={3}>合计</td>
            <td className="num" colSpan={2}>{total.toFixed(1)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  )
}
