import { toDate } from '@/kernel/clock'
import { act, worldNow } from '@/world/ledger'
import { stamp } from '@/world/time'
import { LIMIT, PARTS } from './jobs'
import { execute } from './node'
import { outName, read, SbatchError } from './sbatch'
import { account, home, mine, preview, QUOTA, spent, ended, type Request } from './world'

const refuse = (why: string) => ({ error: `sbatch: error: Batch job submission failed: ${why}` })
const iso = (c: number) => stamp(c).replace(' ', 'T') + ':00+08:00'

export async function submit(r: Request): Promise<{ id: number } | { error: string }> {
  const w = worldNow()
  if (account(w).state !== 'active') return refuse('Invalid account or account/partition combination specified')
  try {
    const { spec } = read(r.script, r.options, r.file)
    const used = spent(w)
    if (mine(w).filter((j) => !ended(j)).length >= LIMIT.submit) return { error: "sbatch: error: QOSMaxSubmitJobPerUserLimit\nsbatch: error: Batch job submission failed: Job violates accounting/QOS policy (job submit limit, user's size and/or time limits)" }
    if (used.cpu >= QUOTA.cpu || (spec.gpus && used.gpu >= QUOTA.gpu)) return { error: `sbatch: error: 本学期的${used.cpu >= QUOTA.cpu ? '核时' : '卡时'}已经用完\nsbatch: error: Batch job submission failed: Job violates accounting/QOS policy (job submit limit, user's size and/or time limits)` }

    const cpus = Math.ceil(spec.ntasks / spec.nodes) * spec.cpus
    const ask = { name: spec.name, part: spec.part, count: spec.nodes, cpus, gpus: spec.gpus }
    // 先排一次，知道什么时候、在哪台机器上开始，再照那个时刻跑
    const plan = preview(w, { ...ask, run: spec.limit })
    const nodes = plan.nodes.length ? plan.nodes : [{ 'cpu-epyc': 'cpu-001', 'gpu-a100': 'gpu-001', debug: 'debug-001', legacy: '' }[spec.part]]
    const start = Number.isFinite(plan.start) ? plan.start : w.clock
    const cwd = (r.cwd ?? '').replace(/^\/+|\/+$/g, '')
    const files = Object.fromEntries(Object.entries(home(w)).map(([p, f]) => [p, { text: f.text, at: iso(f.at) }]))
    for (const [p, text] of Object.entries(r.files ?? {})) files[p] = { text, at: iso(w.clock) }

    const ran = await execute({ script: r.script, args: r.args ?? [], cwd, files, start: toDate(start), alloc: { id: plan.id, name: spec.name, part: spec.part, nodes, ntasks: spec.ntasks, cpus: spec.cpus, gpus: spec.gpus, mem: spec.mem } })
    const out = outName(spec.out, { id: plan.id, name: spec.name, node: nodes[0] }).replace(/^\/home\/[^/]+\//, '')
    const path = out.startsWith('/') ? out : [cwd, out].filter(Boolean).join('/')
    // -o 指向的目录不存在，作业一启动就失败，什么都不留下
    const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : ''
    const lost = path.startsWith('/') || (dir && !Object.keys(files).some((p) => p.startsWith(dir)))
    act('hpc.submit', {
      ...(lost ? { secs: 1, code: 1, log: [], files: {} } : ran),
      job: plan.id, ...ask, mem: spec.mem, limit: spec.limit, ntasks: spec.ntasks, out: lost ? '' : path, script: r.script, file: r.file ?? '', mail: spec.mail, node: nodes[0],
    })
    return { id: plan.id }
  } catch (e) {
    if (e instanceof SbatchError) return { error: e.message }
    throw e
  }
}
export { PARTS }
