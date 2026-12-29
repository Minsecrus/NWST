import { useState } from 'react'
import { COURSE, LIN } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { CODES } from './mapping'
import { GHOST, LESSONS, slotText, type Lesson } from './courses'
import { requestDrop } from './drop'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function Drop({ lesson }: { lesson: Lesson }) {
  const { go } = useSite()
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const click = async () => {
    if (lesson !== GHOST) return setMsg('本课程为培养方案规定的必修课程，不能自行退选。确需办理的，请联系本学院教学秘书。')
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
    </div>
  )
}

function Detail({ lesson: l }: { lesson: Lesson }) {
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
            <td>{l.teacher}</td>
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
      <Drop lesson={l} />
    </>
  )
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
  return l ? <Detail key={code} lesson={l} /> : <Missing />
}

/** 当前能查到的课堂 */
export const openLessons = () => (game().flags.ending === 'HALT' ? LESSONS : [...LESSONS, GHOST])
export const matchLessons = (q: string) => (q ? openLessons().filter((l) => l.code.startsWith(q.toUpperCase()) || (l.name && l.name.includes(q))) : [])

function notFound(q: string) {
  if (!q) return '请输入课程号。'
  if (/^\d{6}$/.test(q))
    return (
      <>
        {q} 是 2018 年改版前的旧课程号，本系统不支持按旧号查询课堂。现行课程号请查<A href="/codes">新旧课程编号对照</A>。
      </>
    )
  const bare = q.toUpperCase().replace(/\..*$/, '')
  if (CODES.some((c) => c.now === bare || c.name === q)) return `${q} 本学期没有您可以查看的课堂。`
  if (/^[A-Z]+\d{4}[A-Z]?$/.test(bare)) return `未查询到课程号为 ${q} 的课堂。`
  return '课程号格式不正确，应为 MATH1001 或 MATH1001.03 的形式。'
}

export function Find({ q }: { q: string }) {
  const found = matchLessons(q)
  useTitle('课程查询')
  usePageShot(null)
  if (!found.length) return <p>{notFound(q)}</p>
  return (
    <table>
      <thead>
        <tr>
          <th>课堂号</th>
          <th>课程名称</th>
          <th>授课教师</th>
        </tr>
      </thead>
      <tbody>
        {found.map((l) => (
          <tr key={l.code}>
            <td>
              <A href={`/course/${l.code}`}>{l.code}</A>
            </td>
            <td>{l.name}</td>
            <td>{l.teacher}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
