import { useEffect, useRef, useState } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { JOB } from '@/kernel/facts'
import { useWorld } from '@/world/ledger'
import { PARTS } from './jobs'
import { jobs, type Live } from './world'

const HEAD = [['id', 'JOBID'], ['part', '分区'], ['user', '用户'], ['name', '作业名'], ['state', '状态'], ['time', '已运行'], ['where', '节点']] as const
type Col = (typeof HEAD)[number][0]
const ON = (j: Live) => j.state === 'RUNNING'
const val = (j: Live, c: Col): number | string => (c === 'id' ? j.id : c === 'time' ? (ON(j) ? -j.start : -Infinity) : c === 'state' ? (ON(j) ? 0 : 1) : c === 'where' ? j.where || j.reason : j[c])

/** 分到的节点，单个的可以点开 */
export const Where = ({ j }: { j: Pick<Live, 'where' | 'reason' | 'nodes'> }) =>
  !j.where ? <>({j.reason})</> : j.nodes.length === 1 ? <A href={`/node/${j.where}`}>{j.where}</A> : <>{j.where}</>

/** node 表示已经在某个节点的页面里，不再重复分区、状态和节点 */
export function JobTable({ rows, row, sort, onSort, node }: { rows: Live[]; node?: boolean; row?: React.RefObject<HTMLTableRowElement | null>; sort?: string; onSort?(c: Col): void }) {
  return (
    <div className="hpc-scroll">
      <table className="hpc-queue">
        <thead>
          <tr>
            {HEAD.filter(([c]) => !node || !['part', 'state', 'where'].includes(c)).map(([c, label]) => {
              const dir = sort === c ? 'ascending' : sort === '-' + c ? 'descending' : undefined
              return <th key={c} aria-sort={dir}>{onSort ? <button onClick={() => onSort(c)}>{label}{dir && (dir === 'ascending' ? ' ↑' : ' ↓')}</button> : label}</th>
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((j) => (
            <tr key={j.id} ref={j.id === JOB.id ? row : undefined}>
              <td><A href={`/job/${j.id}`}>{j.id}</A></td>
              {!node && <td>{j.part}</td>}
              <td><A href={`/queue?q=${j.user}`}>{j.user}</A></td>
              <td>{j.name}</td>
              {!node && <td>{ON(j) ? '运行' : '排队'}</td>}
              <td className="t">{ON(j) && j.time}</td>
              {!node && <td><Where j={j} /></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function Queue() {
  const { query, go } = useSite()
  const w = useWorld()
  const part = query.get('partition') ?? ''
  const state = query.get('state') ?? ''
  const q = query.get('q') ?? query.get('user') ?? ''
  const sort = query.get('sort') ?? ''
  const [draft, setDraft] = useState(q)
  useEffect(() => setDraft(q), [q])
  useTitle('作业队列 - 一〇八')

  const k = q.toLowerCase()
  const rows = jobs(w).filter((j) => (!part || j.part === part) && (!state || (state === 'R') === ON(j)) && (!k || j.user.includes(k) || j.name.toLowerCase().includes(k) || String(j.id).includes(k)))
  if (sort) {
    const c = sort.replace('-', '') as Col
    rows.sort((a, b) => ((val(a, c) < val(b, c) ? -1 : val(a, c) > val(b, c) ? 1 : 0) * (sort[0] === '-' ? -1 : 1)))
  }
  const line = (j: Live) => [j.id, j.part, j.user, j.name, ...(ON(j) ? ['运行', j.time] : ['排队']), j.where || `(${j.reason})`].join('  ')

  // 整张表比一屏长，那一行滚进视野才算看到；筛到十来行以内时一定在屏幕上
  const at = rows.findIndex((j) => j.id === JOB.id)
  const listed = at >= 0
  const row = useRef<HTMLTableRowElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    setInView(false)
    if (!listed || !row.current) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(row.current)
    return () => io.disconnect()
  }, [listed, part, state, q, sort])
  const seen = listed && (inView || rows.length <= 12)
  useSeen('job', seen)
  const top = seen ? rows.slice(Math.max(0, at - 2), at + 3) : rows.slice(0, 5)
  usePageShot(rows.length ? { title: '一〇八作业队列', lines: ['JOBID  分区  用户  作业名  状态  已运行  节点', ...top.map(line)], ...(seen ? { tag: 'job' } : {}) } : null)

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams()
    for (const [key, v] of Object.entries({ partition: part, state, q, sort, ...patch })) if (v) next.set(key, v)
    go(`/queue${next.size ? '?' + next : ''}`)
  }
  return (
    <>
      <form className="hpc-filter" onSubmit={(e) => (e.preventDefault(), set({ q: draft.trim() }))}>
        <select value={part} onChange={(e) => set({ partition: e.target.value })} aria-label="分区">
          <option value="">全部分区</option>
          {PARTS.map((p) => <option key={p.name}>{p.name}</option>)}
        </select>
        <select value={state} onChange={(e) => set({ state: e.target.value })} aria-label="状态">
          <option value="">全部状态</option>
          <option value="R">运行</option>
          <option value="PD">排队</option>
        </select>
        <input type="search" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="用户、作业名或作业号" aria-label="查找" spellCheck={false} />
        <button className="btn">查找</button>
      </form>
      {rows.length ? <JobTable rows={rows} row={row} sort={sort} onSort={(c) => set({ sort: sort === c ? '-' + c : sort === '-' + c ? '' : c })} /> : <p>没有符合条件的作业。</p>}
    </>
  )
}
