import { useEffect, useState } from 'react'
import { COURSE } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import { BLOCKS, DAYS, GHOST, LESSONS, slotText, type Lesson, type Slot } from './courses'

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

function LessonCell({ lesson, slot }: { lesson: Lesson; slot: Slot }) {
  return (
    <td rowSpan={slot.to - slot.from + 1}>
      <A href={`/course/${lesson.code}`}>{lesson.name}</A>
      <div>{lesson.code}</div>
      <div>{slot.note ? `${slot.room} ${slot.note}` : slot.room}</div>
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

export function Timetable() {
  const ending = useFlag<string>('ending')
  const going = useGoing(ending)
  const ghost = ending !== 'HALT' || going
  useTitle('我的课表')
  const g = GHOST.slots[0]
  usePageShot({
    title: '我的课表',
    lines: [
      ...LESSONS.map((l) => `${l.code} ${l.name} ${l.slots.map(slotText).join('，')}`),
      ...(ghost ? [ending === 'PASS' ? `${GHOST.code} 《${COURSE.name}》 通过（P）` : `${GHOST.code} ${DAYS[g.day - 1]} ${g.from}–${g.to} 节 ${g.room} ${GHOST.credit} 学分`] : []),
    ],
  })

  const cell = (day: number, block: (typeof BLOCKS)[number]) => {
    if (ghost && day === g.day && block.from === g.from) return <GhostCell key={day} ending={ending} going={going} />
    for (const l of LESSONS) {
      const s = l.slots.find((x) => x.day === day && x.from === block.from)
      if (s) return <LessonCell key={day} lesson={l} slot={s} />
    }
    return <td key={day} rowSpan={block.to - block.from + 1} />
  }

  return (
    <>
      <h1>2026–2027 学年秋季学期 第 3 周</h1>
      <table className="jw-grid">
        <thead>
          <tr>
            <th className="no">节</th>
            <th className="time">时间</th>
            {DAYS.map((d, i) => (
              <th key={d} className={i === 5 ? 'sat' : undefined}>{d}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {BLOCKS.flatMap((b) =>
            Array.from({ length: b.to - b.from + 1 }, (_, i) => (
              <tr key={b.from + i}>
                <th className="num">{b.from + i}</th>
                {i === 0 && (
                  <>
                    <th className="num" rowSpan={b.to - b.from + 1}>
                      {b.time[0]}
                      <br />
                      {b.time[1]}
                    </th>
                    {DAYS.map((_, d) => cell(d + 1, b))}
                  </>
                )}
              </tr>
            )),
          )}
        </tbody>
      </table>
    </>
  )
}
