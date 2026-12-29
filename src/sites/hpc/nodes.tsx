import { JOB } from '@/kernel/facts'
import { A, usePageShot, useSeen, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { usage, type Node } from './jobs'
import { JobTable } from './queue'
import { jobs, NODES, nowOf } from './world'

const CPU: Record<Node['part'], string> = { 'cpu-epyc': 'AMD EPYC 7763 × 2，512 GB', 'gpu-a100': 'AMD EPYC 7543 × 2，1 TB', debug: 'AMD EPYC 7543 × 2，256 GB', legacy: 'Intel Xeon E5-2650 v2 × 2，128 GB' }

export function Nodes() {
  const w = useWorld()
  const list = jobs(w)
  useTitle('节点 - 一〇八')
  const rows = NODES.map((n) => ({ n, u: usage(n, list, nowOf(w)) }))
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
              <td><A href={`/node/${n.name}`}>{n.name}</A></td>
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

export function NodePage({ name }: { name: string }) {
  const w = useWorld()
  const list = jobs(w)
  const n = NODES.find((x) => x.name === name)
  const on = list.filter((j) => j.state === 'RUNNING' && j.nodes.includes(name))
  const seen = on.some((j) => j.id === JOB.id)
  useTitle(n ? `${name} - 一〇八` : '一〇八')
  useSeen('job', seen)
  const u = n && usage(n, list, nowOf(w))
  usePageShot(n && u ? { title: `节点 ${name}`, lines: [`分区　${n.part}`, `状态　${u.state}`, `CPU　${u.cpus} / ${n.cpus}`, ...on.slice(0, 6).map((j) => `${j.id}  ${j.user}  ${j.name}  ${j.time}`)], ...(seen ? { tag: 'job' } : {}) } : null)
  if (!n || !u) return <p>没有叫 {name} 的节点。</p>
  return (
    <>
      <h1>{name}</h1>
      <dl className="hpc-dl">
        <dt>分区</dt><dd>{n.part}</dd>
        <dt>状态</dt><dd>{u.state}{n.down && '，内存校验错误，9 月 18 日 10:21 起不接新作业'}</dd>
        <dt>配置</dt><dd>{CPU[n.part]}{n.gpus ? `，A100 40GB × ${n.gpus}` : ''}</dd>
        <dt>CPU</dt><dd>{u.cpus} / {n.cpus}</dd>
        {n.gpus > 0 && <><dt>GPU</dt><dd>{u.gpus} / {n.gpus}</dd></>}
      </dl>
      {on.length > 0 && <><h2>正在运行</h2><JobTable rows={on} node /></>}
    </>
  )
}
