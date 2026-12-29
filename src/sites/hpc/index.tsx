import { useEffect, useRef, useState } from 'react'
import { A, useFlag, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { JOB } from '@/kernel/facts'
import { Modern } from '@/ui/modern'
import { About, Docs } from './docs'
import { NODES, elapsed, nodeList, queueAt, reason, running, stamp, usage, type Job } from './jobs'
import './hpc.css'

const PARTS = ['cpu-epyc', 'gpu-a100', 'legacy']

function useQueue() {
  // 时钟只走到分，补一个固定的秒数，已运行时间才不会全是整分
  const now = useGame((s) => s.clock) + 37 / 60
  const halted = useFlag<string>('ending') === 'HALT'
  return { now, jobs: queueAt(now, halted) }
}

function Queue() {
  const { query, go } = useSite()
  const { now, jobs } = useQueue()
  const part = query.get('partition') ?? ''
  const state = query.get('state') ?? ''
  const user = query.get('user') ?? ''
  const [draft, setDraft] = useState(user)
  useEffect(() => setDraft(user), [user])
  useTitle('作业队列 - 一〇八')

  const rows = jobs.filter(
    (j) => (!part || j.part === part) && (!state || (state === 'R') === running(j, now)) && (!user || j.user.toLowerCase().includes(user.toLowerCase())),
  )
  const where = (j: Job) => (running(j, now) ? nodeList(j.nodes) : reason(j, jobs, now))
  const line = (j: Job) => [j.id, j.part, j.user, j.name, ...(running(j, now) ? ['运行', elapsed(j, now)] : ['排队']), where(j)].join('  ')

  // 整张表比一屏长，那一行滚进视野才算看到；筛到十来行以内时一定在屏幕上
  const listed = rows.some((j) => j.id === JOB.id)
  const row = useRef<HTMLTableRowElement>(null)
  const [inView, setInView] = useState(false)
  useEffect(() => {
    setInView(false)
    if (!listed || !row.current) return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    io.observe(row.current)
    return () => io.disconnect()
  }, [listed, part, state, user])
  const seen = listed && (inView || rows.length <= 12)
  useSeen('job', seen)
  const at = rows.findIndex((j) => j.id === JOB.id)
  const top = seen ? rows.slice(Math.max(0, at - 2), at + 3) : rows.slice(0, 5)
  usePageShot(rows.length ? { title: '一〇八作业队列', lines: ['JOBID  分区  用户  作业名  状态  已运行  节点', ...top.map(line)], ...(seen ? { tag: 'job' } : {}) } : null)

  const filter = (patch: Record<string, string>) => {
    const next = new URLSearchParams()
    for (const [k, v] of Object.entries({ partition: part, state, user, ...patch })) if (v) next.set(k, v)
    go(`/queue${next.size ? '?' + next : ''}`)
  }

  return (
    <>
      <form
        className="hpc-filter"
        onSubmit={(e) => {
          e.preventDefault()
          filter({ user: draft.trim() })
        }}
      >
        <select value={part} onChange={(e) => filter({ partition: e.target.value })} aria-label="分区">
          <option value="">全部分区</option>
          {PARTS.map((p) => <option key={p}>{p}</option>)}
        </select>
        <select value={state} onChange={(e) => filter({ state: e.target.value })} aria-label="状态">
          <option value="">全部状态</option>
          <option value="R">运行</option>
          <option value="PD">排队</option>
        </select>
        <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="用户名" aria-label="用户名" spellCheck={false} />
        <button className="btn">查找</button>
      </form>
      {rows.length ? (
        <div className="hpc-scroll">
          <table className="hpc-queue">
            <thead>
              <tr><th>JOBID</th><th>分区</th><th>用户</th><th>作业名</th><th>状态</th><th>已运行</th><th>节点</th></tr>
            </thead>
            <tbody>
              {rows.map((j) => (
                <tr key={j.id} ref={j.id === JOB.id ? row : undefined}>
                  <td><A href={`/job/${j.id}`}>{j.id}</A></td>
                  <td>{j.part}</td>
                  <td>{j.user}</td>
                  <td>{j.name}</td>
                  <td>{running(j, now) ? '运行' : '排队'}</td>
                  <td className="t">{running(j, now) && elapsed(j, now)}</td>
                  <td>{where(j)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>没有符合条件的作业。</p>
      )}
    </>
  )
}

function JobPage({ id }: { id: string }) {
  const { now, jobs } = useQueue()
  const job = jobs.find((j) => String(j.id) === id)
  const the = job?.id === JOB.id
  useTitle(`作业 ${id} - 一〇八`)
  useSeen('job', the)
  const node = job && (running(job, now) ? nodeList(job.nodes) : '尚未分配')
  usePageShot(
    job
      ? {
          title: `作业 ${id}`,
          lines: [`分区　　　${job.part}`, `节点　　　${node}`, `提交时间　${stamp(job.submit)}`, '命令行　　仅提交者可见'],
          ...(the ? { tag: 'job' } : {}),
        }
      : null,
  )
  if (!job) return <p>队列里没有作业 {id}，可能已经结束。</p>
  return (
    <>
      <h1>{id}</h1>
      <dl className="hpc-dl">
        <dt>分区</dt><dd>{job.part}</dd>
        <dt>节点</dt><dd>{node}</dd>
        <dt>提交时间</dt><dd>{stamp(job.submit)}</dd>
        <dt>命令行</dt><dd>仅提交者可见</dd>
      </dl>
    </>
  )
}

function Nodes() {
  const { now, jobs } = useQueue()
  useTitle('节点 - 一〇八')
  const rows = NODES.map((n) => ({ n, u: usage(n, jobs, now) }))
  const line = ({ n, u }: (typeof rows)[number]) => `${n.name}  ${n.part}  ${u.state}  ${u.cpus}/${n.cpus}${n.gpus ? `  ${u.gpus}/${n.gpus}` : ''}`
  usePageShot({ title: '一〇八节点', lines: ['节点  分区  状态  CPU  GPU', line(rows[0]), line(rows[12]), ...rows.slice(-2).map(line)] })
  return (
    <div className="hpc-scroll">
      <table className="hpc-queue">
        <thead>
          <tr><th>节点</th><th>分区</th><th>状态</th><th>CPU 占用</th><th>GPU 占用</th></tr>
        </thead>
        <tbody>
          {rows.map(({ n, u }) => (
            <tr key={n.name}>
              <td>{n.name}</td>
              <td>{n.part}</td>
              <td>{u.state}</td>
              <td className="t">{u.cpus} / {n.cpus}</td>
              <td className="t">{n.gpus ? `${u.gpus} / ${n.gpus}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function Missing() {
  useTitle('一〇八')
  return <p>没有这个页面。</p>
}

export default function Site() {
  const { path } = useSite()
  const id = /^\/job\/([^/]+)$/.exec(path)?.[1]
  return (
    <Modern
      name="一〇八"
      accent="#1f5583"
      nav={[
        { href: '/queue', label: '队列', match: (p) => p === '/' || p === '/queue' || p.startsWith('/job/') },
        { href: '/nodes', label: '节点' },
        { href: '/docs', label: '入门' },
        { href: '/about', label: '关于' },
      ]}
    >
      {path === '/' || path === '/queue' ? <Queue />
        : id ? <JobPage key={id} id={id} />
        : path === '/nodes' ? <Nodes />
        : path === '/docs' ? <Docs />
        : path === '/about' ? <About />
        : <Missing />}
    </Modern>
  )
}
