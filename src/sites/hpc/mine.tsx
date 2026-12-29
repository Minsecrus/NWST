import { useState } from 'react'
import { JOB } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { brief } from '@/world/time'
import { stamp as exact } from './jobs'
import { timeText } from './sbatch'
import { account, cancel, ended, jobOf, mine, nowOf, output, submit, type Live, type Mine as Job, type State } from './world'

export const WORD: Record<State, string> = { PENDING: '排队', RUNNING: '运行中', COMPLETED: '已完成', FAILED: '失败', CANCELLED: '已取消', TIMEOUT: '超时终止' }

/** 没有账号时，要用账号的页面都给这一段 */
export function NoAccount() {
  const { state } = account(useWorld())
  usePageShot(null)
  return state === 'pending' ? <p>账号还在审核，开通以后会发邮件。</p> : <><p>要先有一〇八的账号。</p><p><A className="btn hpc-go" href="/account">申请账号</A></p></>
}

export function Mine() {
  const w = useWorld()
  const list = mine(w)
  useTitle('我的作业 - 一〇八')
  usePageShot(list.length ? { title: '我的作业', lines: list.slice(0, 8).map((j) => `${j.id}  ${j.name}  ${j.part}  ${WORD[j.state]}`) } : null)
  if (account(w).state !== 'active') return <NoAccount />
  return (
    <>
      <p><A className="btn hpc-go" href="/submit">提交作业</A></p>
      {list.length > 0 && (
        <div className="hpc-scroll">
          <table className="hpc-queue hpc-mine">
            <thead><tr><th>作业号</th><th>作业名</th><th>分区</th><th>状态</th><th>用时</th><th>提交</th></tr></thead>
            <tbody>
              {list.map((j) => (
                <tr key={j.id}>
                  <td><A href={`/job/${j.id}`}>{j.id}</A></td>
                  <td>{j.name}</td>
                  <td>{j.part}</td>
                  <td>{WORD[j.state]}{j.state === 'PENDING' && ` (${j.reason})`}</td>
                  <td className="t">{j.start <= nowOf(w) && j.time}</td>
                  <td className="t">{brief(j.submit, w.clock)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function Own({ j }: { j: Job }) {
  const { go } = useSite()
  const w = useWorld()
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const now = nowOf(w)
  const { act: a } = j
  const text = output(j, now)
  const over = ended(j)
  usePageShot({ title: `作业 ${j.id} ${j.name}`, lines: [`状态　${WORD[j.state]}`, `分区　${j.part}`, `节点　${j.where || '尚未分配'}`, ...text.trimEnd().split('\n').slice(-14)] })
  const again = async () => {
    setBusy(true)
    const r = await submit({ script: a.script, file: a.file || undefined, cwd: a.file.includes('/') ? a.file.slice(0, a.file.lastIndexOf('/')) : '' })
    setBusy(false)
    if ('error' in r) setError(r.error)
    else go(`/job/${r.id}`)
  }
  return (
    <>
      <h1>{j.id} {j.name}</h1>
      <dl className="hpc-dl">
        <dt>状态</dt>
        <dd>
          {WORD[j.state]}
          {j.state === 'PENDING' && `，${j.reason}`}
          {j.state === 'FAILED' && `，退出码 ${a.code}`}
        </dd>
        {j.state === 'PENDING' && Number.isFinite(j.start) && <><dt>预计开始</dt><dd>{exact(j.start).slice(0, 16)}</dd></>}
        <dt>分区</dt><dd>{j.part}</dd>
        <dt>节点</dt><dd>{j.where ? (j.nodes.length === 1 ? <A href={`/node/${j.where}`}>{j.where}</A> : j.where) : '尚未分配'}</dd>
        <dt>申请</dt><dd>{a.count > 1 && `${a.count} 个节点，每个 `}{a.cpus} 核，{a.gpus ? `${a.gpus} 张卡，` : ''}{a.mem >= 1024 ? `${+(a.mem / 1024).toFixed(1)} GB` : `${Math.round(a.mem)} MB`}，时限 {timeText(a.limit)}</dd>
        <dt>提交</dt><dd>{exact(j.submit)}</dd>
        {j.start <= now && <><dt>开始</dt><dd>{exact(j.start)}</dd></>}
        {over && <><dt>结束</dt><dd>{exact(j.end)}</dd></>}
        {j.start <= now && <><dt>用时</dt><dd>{j.time}</dd></>}
        {j.start <= now && <><dt>输出文件</dt><dd>{a.out ? <A href={`/files/${a.out}`}>{a.out}</A> : '没有生成，-o 指向的目录不存在'}</dd></>}
      </dl>
      <p className="hpc-acts">
        {!over && (sure ? <>确定取消这个作业？<button className="btn plain" onClick={() => (setError(cancel(j.id)), setSure(false))}>取消作业</button><button className="btn plain" onClick={() => setSure(false)}>不取消</button></> : <button className="btn plain" onClick={() => setSure(true)}>取消作业</button>)}
        {over && <button className="btn plain" disabled={busy} onClick={() => void again()}>{busy ? '提交中' : '重新提交'}</button>}
        <A className="btn plain" href={`/submit?job=${j.id}`}>改一改再交</A>
      </p>
      {error && <pre className="hpc-err">{error}</pre>}
      {text && <><h2>输出</h2><pre>{text.trimEnd()}</pre></>}
      <h2>脚本</h2>
      <pre>{a.script.trimEnd()}</pre>
    </>
  )
}

function Other({ j }: { j: Live }) {
  const the = j.id === JOB.id
  useSeen('job', the)
  const node = j.where || '尚未分配'
  const rows: [string, React.ReactNode, string][] = [
    ['分区', j.part, j.part],
    ['节点', j.nodes.length === 1 && j.where ? <A href={`/node/${j.where}`}>{node}</A> : node, node],
    ['提交时间', exact(j.submit), exact(j.submit)],
    ...(ended(j) ? ([['结束时间', exact(j.end), exact(j.end)], ['状态', j.state, j.state]] as [string, string, string][]) : []),
    ['命令行', '仅提交者可见', '仅提交者可见'],
  ]
  usePageShot({ title: `作业 ${j.id}`, lines: rows.map(([k, , v]) => k + '　'.repeat(5 - k.length) + v), ...(the ? { tag: 'job' } : {}) })
  return (
    <>
      <h1>{j.id}</h1>
      <dl className="hpc-dl">{rows.map(([k, v]) => [<dt key={k}>{k}</dt>, <dd key={k + 'v'}>{v}</dd>])}</dl>
    </>
  )
}

const isMine = (j: Live | Job): j is Job => 'act' in j

export function JobPage({ id }: { id: string }) {
  const w = useWorld()
  const j = /^\d+$/.test(id) ? jobOf(w, +id) : undefined
  useTitle(`作业 ${id} - 一〇八`)
  if (!j) return <NoJob id={id} />
  return isMine(j) ? <Own j={j} /> : <Other j={j} />
}
function NoJob({ id }: { id: string }) {
  usePageShot(null)
  return <p>队列里没有作业 {id}，可能已经结束。</p>
}
