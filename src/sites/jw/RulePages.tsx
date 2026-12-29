import { useEffect } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { dateOf, feast, LAST, nowWeek, swapOf, TERM, WEEKS } from './calendar'
import { DAYS } from './courses'
import { mainId, ruleOf, RULES } from './rules'

export function RuleList() {
  useTitle('规章制度')
  usePageShot({ title: '规章制度', lines: RULES.map((r) => r.title) })
  return (
    <table className="full">
      <thead>
        <tr>
          <th>名称</th>
          <th>发布单位</th>
          <th>时间</th>
        </tr>
      </thead>
      <tbody>
        {RULES.map((r) => (
          <tr key={r.title}>
            <td><A href={`/rules/${mainId(r)}`}>{r.title}</A></td>
            <td>{r.dept}</td>
            <td>{r.date}</td>
          </tr>
        ))}
        <tr>
          <td><A href="/calendar">2026–2027 学年校历</A></td>
          <td>党政办公室</td>
          <td>2026 年 5 月公布</td>
        </tr>
      </tbody>
    </table>
  )
}

/** 正文里的 [文字](地址) */
const rich = (s: string) =>
  s.split(/(\[[^\]]+\]\([^)]+\))/).map((x, i) => {
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x)
    return m ? <A key={i} href={m[2]}>{m[1]}</A> : x
  })

export function RulePage({ id }: { id: string }) {
  const r = ruleOf(id)
  const { tabId } = useSite()
  const focus = r && id !== mainId(r) ? r.ids[id] : []
  useTitle(r?.title ?? '没有这份文件')
  usePageShot(r ? { title: r.title, lines: (focus.length ? r.body.filter((b): b is string => typeof b === 'string' && focus.some((f) => b.startsWith(f + ' '))) : r.body.filter((b): b is string => typeof b === 'string' && !b.endsWith('章')).slice(0, 5)).map((s) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')) } : null)
  useEffect(() => {
    if (focus.length) document.querySelector('.page:not([hidden]) .jw-rule .at')?.scrollIntoView({ block: 'center' })
  }, [id, tabId])
  if (!r) return <p>没有这份文件。<A href="/rules">规章制度</A></p>
  return (
    <article className="jw-rule">
      <h1>{r.title}</h1>
      <p>{r.dept}，{r.date}</p>
      {r.body.map((b, i) =>
        typeof b !== 'string' ? (
          <table key={i}>
            <thead><tr>{b.head.map((h, k) => <th key={k}>{h}</th>)}</tr></thead>
            <tbody>{b.rows.map((row, k) => <tr key={k}>{row.map((c, n) => <td key={n}>{c}</td>)}</tr>)}</tbody>
          </table>
        ) : /^第.+章 /.test(b) ? (
          <h2 key={i}>{b}</h2>
        ) : (
          <p key={i} className={focus.some((f) => b.startsWith(f + ' ')) ? 'at' : undefined}>{rich(b)}</p>
        ),
      )}
    </article>
  )
}

/** 秋季学期校历，与学校主页同一份数据 */
export function Calendar() {
  const now = nowWeek(useGame((s) => s.clock))
  useTitle('校历')
  usePageShot({ title: '2026–2027 学年秋季学期校历', lines: TERM.notes.map((n) => n.join(' ')) })
  return (
    <div className="jw-print">
      <h1>2026–2027 学年秋季学期校历</h1>
      <table className="jw-cal">
        <thead>
          <tr>
            <th>周次</th>
            {DAYS.map((d) => <th key={d}>{d}</th>)}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: WEEKS }, (_, i) => i + 1).map((week) => (
            <tr key={week} className={week === now ? 'now' : undefined}>
              <th>
                {week > LAST ? `第 ${week} 周` : <A href={`/timetable?week=${week}`}>第 {week} 周</A>}
              </th>
              {DAYS.map((_, d) => {
                const date = dateOf(week, d + 1)
                const [, m, n] = date.split('-').map(Number)
                const mark = TERM.marks[date]
                return (
                  <td key={d} className={feast(date) || (d > 4 && !swapOf(date)) ? 'off' : undefined}>
                    {n === 1 || (week === 1 && d === 0) ? `${m}/${n}` : n}
                    {mark && <div>{mark}</div>}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <h2>日程</h2>
      <table>
        <tbody>
          {TERM.notes.map(([a, b]) => (
            <tr key={a + b}>
              <th>{a}</th>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
