import { useState } from 'react'
import { dateText } from '@/world/time'
import { useWorld } from '@/world/ledger'
import { useHub, visible } from './hub'

const DAY = 1440
/** 一格一天，一列一周，周一在上 */
export function Calendar({ user }: { user: string }) {
  const hub = useHub()
  const { clock } = useWorld()
  const seen = new Set(hub.repos.filter((r) => visible(hub, r)).map((r) => r.path))
  const count = new Map<number, number>()
  // 派生出来的仓库里带着原来的提交，按哈希只数一次
  const done = new Set<string>()
  for (const e of hub.events) {
    if (e.by !== user || e.t === 'star' || !seen.has(e.repo) || done.has(e.id)) continue
    done.add(e.id)
    const d = Math.floor(e.at / DAY)
    count.set(d, (count.get(d) ?? 0) + 1)
  }
  const today = Math.floor(clock / DAY)
  const year = (d: number) => dateText(d * DAY).slice(0, 4)
  const years = [...new Set([...count.keys()].map(year))].sort().reverse()
  const recent = [...count.keys()].some((d) => d > today - 365)
  const [pick, setPick] = useState('')
  if (!count.size) return null
  const now = pick || (recent ? '' : years[0])
  // 选了某一年就画那一年，缺省画到今天为止的一年
  const end = now ? Math.min(today, Math.round((Date.UTC(+now, 11, 31) - Date.UTC(2026, 8, 21)) / 86400000)) : today
  const first = now ? Math.round((Date.UTC(+now, 0, 1) - Date.UTC(2026, 8, 21)) / 86400000) : end - 364
  const start = first - (((first % 7) + 7) % 7)
  const weeks = Array.from({ length: Math.ceil((end - start + 1) / 7) }, (_, i) => start + i * 7)
  const level = (n: number) => (n === 0 ? 0 : n === 1 ? 1 : n <= 3 ? 2 : n <= 6 ? 3 : 4)
  const text = (d: number) => {
    const [y, m, day] = dateText(d * DAY).split('-').map(Number)
    return `${y} 年 ${m} 月 ${day} 日`
  }
  return (
    <div className="git-cal">
      <div className="git-months" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
        {weeks.map((w, i) => {
          const m = dateText(w * DAY).slice(5, 7)
          return (i === 0 ? weeks.length > 3 && dateText(weeks[2] * DAY).slice(5, 7) === m : dateText((w - 7) * DAY).slice(5, 7) !== m) && i < weeks.length - 2 ? <span key={w} style={{ gridColumn: i + 1 }}>{Number(m)}月</span> : null
        })}
      </div>
      <div className="git-cells" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }} role="img" aria-label="每天的提交、议题和合并请求">
        {weeks.flatMap((w, c) => Array.from({ length: 7 }, (_, k) => {
          const d = w + k
          if (d < first || d > end) return null
          const n = count.get(d) ?? 0
          return <i key={d} className={`l${level(n)}`} style={{ gridColumn: c + 1, gridRow: k + 1 }} title={n ? `${text(d)}，${n} 次` : text(d)} />
        }))}
      </div>
      {(years.length > 1 || (years.length === 1 && !recent)) && (
        <select aria-label="年份" value={now} onChange={(e) => setPick(e.target.value)}>
          {recent && <option value="">最近一年</option>}
          {years.map((y) => <option key={y} value={y}>{y}</option>)}
        </select>
      )}
    </div>
  )
}
