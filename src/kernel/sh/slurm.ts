import { JOB, POWER } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { NODES, elapsed, nodeList, queueAt, reason, running, usage, type Job, type Node } from '@/sites/hpc/jobs'
import type { Cmd } from './types'
import { CST, strftime } from './fmt'
import type { Ctx } from './shell'
import { CmdError, defs, getopt } from './util'

const EPOCH = Date.UTC(2026, 8, 20, 16)
const PARTS: { name: Job['part']; limit: string; max: string }[] = [
  { name: 'cpu-epyc', limit: '7-00:00:00', max: '7-00:00:00' },
  { name: 'gpu-a100', limit: '2-00:00:00', max: '2-00:00:00' },
  { name: 'legacy', limit: 'infinite', max: 'UNLIMITED' },
]
const MEM: Record<Job['part'], number> = { 'cpu-epyc': 512000, 'gpu-a100': 1024000, legacy: 128000 }

/** 桥接作业拉起的时刻，精确到秒；agent0_bridge.py 的修改时间也是它 */
const BRIDGE_AT = `${POWER.wokeAt.replace(' ', 'T')}:07`

const minutes = (d: Date) => (d.getTime() - EPOCH) / 60000
const iso = (min: number) => (Number.isFinite(min) ? strftime('%FT%T', new Date(EPOCH + min * 60000), CST) : 'Unknown')
const halted = () => game().flags['ending'] === 'HALT'
const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
const uid = (u: string) => (/^[a-z]{2}\d+$/.test(u) ? 20000 : 11000) + (hash(u) % 8000)

/** legacy-mid-01 这类名字末尾只有两位数，nodeList 只管三位的 */
const names = (ns: Node[]) => (ns.length > 1 && /-\d\d$/.test(ns[0].name) ? `${ns[0].name.slice(0, -2)}[${ns[0].name.slice(-2)}-${ns[ns.length - 1].name.slice(-2)}]` : nodeList(ns.map((n) => n.name)))

export function makeSlurm({ privileged }: { privileged: boolean }): Record<string, Cmd> {
  const queue = (c: Ctx) => {
    const now = minutes(c.sh.now())
    return { now, jobs: queueAt(now, halted()) }
  }

  function sinfo(c: Ctx) {
    const { o } = getopt(c, 'p:Nlhs', { partition: 'p', Node: 'N', long: 'l', noheader: 'h', summarize: 's' })
    const { now, jobs } = queue(c)
    const short: Record<string, string> = { mixed: 'mix', allocated: 'alloc', drained: 'drain', idle: 'idle' }
    const want = PARTS.filter((p) => !o.p || o.p.split(',').includes(p.name))
    if (o.N) {
      const ns = NODES.filter((n) => want.some((p) => p.name === n.part))
      const w = Math.max(...ns.map((n) => n.name.length))
      if (!o.h) c.out(`${'NODELIST'.padEnd(w)}   NODES PARTITION STATE`)
      for (const n of ns) c.out(`${n.name.padEnd(w)}       1 ${n.part.padStart(9)} ${short[usage(n, jobs, now).state]}`)
      return
    }
    if (!o.h) c.out('PARTITION AVAIL  TIMELIMIT  NODES  STATE NODELIST')
    for (const p of want) {
      const groups = new Map<string, Node[]>()
      for (const n of NODES.filter((x) => x.part === p.name)) {
        const s = short[usage(n, jobs, now).state]
        groups.set(s, [...(groups.get(s) ?? []), n])
      }
      for (const s of ['drain', 'mix', 'alloc', 'idle']) {
        const ns = groups.get(s)
        if (ns) c.out(`${(p.name + (p.name === 'cpu-epyc' ? '*' : '')).padEnd(9)} ${'up'.padStart(5)} ${p.limit.padStart(10)} ${String(ns.length).padStart(6)} ${s.padStart(6)} ${names(ns)}`)
      }
    }
  }

  function squeue(c: Ctx) {
    const { o } = getopt(c, 'u:p:t:j:n:w:hlaS:', { user: 'u', partition: 'p', states: 't', jobs: 'j', name: 'n', nodelist: 'w', noheader: 'h', long: 'l', all: 'a', me: 'M' })
    const { now, jobs } = queue(c)
    if (o.p) for (const p of o.p.split(',')) if (!PARTS.some((x) => x.name === p)) throw new CmdError(`error: Invalid partition specified: ${p}`)
    const user = o.M ? c.sh.opts.user : o.u
    const state = (j: Job) => (running(j, now) ? 'R' : 'PD')
    const states = o.t?.toUpperCase().split(',').map((s) => ({ RUNNING: 'R', PENDING: 'PD' })[s] ?? s)
    const rows = jobs.filter((j) => (!user || user.split(',').includes(j.user)) && (!o.p || o.p.split(',').includes(j.part)) && (!states || states.includes(state(j))) && (!o.j || o.j.split(',').includes(String(j.id))) && (!o.n || o.n.split(',').includes(j.name)) && (!o.w || j.nodes.includes(o.w)))
    if (o.j && !rows.length && /^\d+$/.test(o.j)) throw new CmdError('slurm_load_jobs error: Invalid job id specified')
    // 列宽跟着内容走，屏幕窄的时候少折几行
    const table = [
      ...(o.h ? [] : [['JOBID', 'PARTITION', 'NAME', 'USER', 'ST', 'TIME', ' NODES', 'NODELIST(REASON)']]),
      ...rows.map((j) => [String(j.id), j.part, j.name, j.user, state(j), elapsed(j, now), String(j.count), running(j, now) ? nodeList(j.nodes) : reason(j, jobs, now)]),
    ]
    const w = Array.from({ length: 7 }, (_, i) => Math.max([6, 0, 8, 8][i] ?? 0, ...table.map((r) => r[i].length)))
    if (table.length) c.out(table.map((r) => r.map((x, i) => (i < 7 ? x.padStart(w[i]) : x)).join(' ')).join('\n'))
  }

  const showJob = (c: Ctx, j: Job, jobs: Job[], now: number) => {
    const on = running(j, now)
    const bridge = j.id === JOB.id
    const mine = j.user === c.sh.opts.user || privileged && bridge
    const part = PARTS.find((p) => p.name === j.part)!
    const home = `/home/${j.user}`
    const work = !mine ? '(null)' : bridge ? '/srv/b4/4102/' : home
    const hours = 24 + (hash(j.name) % 5) * 12
    const end = part.max === 'UNLIMITED' ? 'Unlimited' : iso((on ? j.start : now) + hours * 60)
    const row = (...x: string[]) => c.out('   ' + x.join(' '))
    c.out(`JobId=${j.id} JobName=${j.name}`)
    row(`UserId=${j.user}(${uid(j.user)}) GroupId=${j.user}(${uid(j.user)}) MCS_label=N/A`)
    row(`Priority=${4294901760 - (j.id - 180000)} Nice=0 Account=${bridge ? 'smartcampus' : 'default'} QOS=normal`)
    row(`JobState=${on ? 'RUNNING' : 'PENDING'} Reason=${on ? 'None' : reason(j, jobs, now).slice(1, -1)} Dependency=(null)`)
    row('Requeue=1 Restarts=0 BatchFlag=1 Reboot=0 ExitCode=0:0')
    row(`RunTime=${on ? elapsed(j, now).replace(/^(\d+:\d\d)$/, '00:$1').replace(/^00:(\d):/, '00:0$1:') : '00:00:00'} TimeLimit=${part.max === 'UNLIMITED' ? 'UNLIMITED' : `${Math.floor(hours / 24)}-${String(hours % 24).padStart(2, '0')}:00:00`} TimeMin=N/A`)
    row(`SubmitTime=${bridge ? BRIDGE_AT : iso(j.submit)} EligibleTime=${bridge ? BRIDGE_AT : iso(j.submit)}`)
    row(`StartTime=${bridge ? BRIDGE_AT : on ? iso(j.start) : 'Unknown'} EndTime=${on ? end : 'Unknown'} Deadline=N/A`)
    row(`Partition=${j.part} AllocNode:Sid=${bridge ? 'b4:1187' : `login0${1 + (hash(j.user) % 2)}:${20000 + (hash(j.name) % 9000)}`}`)
    row('ReqNodeList=(null) ExcNodeList=(null)')
    row(`NodeList=${on ? nodeList(j.nodes) : '(null)'}`)
    if (on) row(`BatchHost=${j.nodes[0]}`)
    row(`NumNodes=${j.count} NumCPUs=${j.cpus * j.count} NumTasks=${j.count} CPUs/Task=${j.cpus} ReqB:S:C:T=0:0:*:*`)
    if (j.gpus) row(`TresPerNode=gres:gpu:${j.gpus}`)
    row(`Command=${!mine ? '(null)' : bridge ? 'python3 agent0_bridge.py' : `${home}/job.sh`}`)
    row(`WorkDir=${work}`)
    if (mine) {
      if (bridge) row('Comment=sync_cs0114 archived_pilot')
      const out = bridge ? `/srv/b4/4102/slurm-${j.id}.out` : `${home}/slurm-${j.id}.out`
      row(`StdErr=${out}`)
      row('StdIn=/dev/null')
      row(`StdOut=${out}`)
    }
  }

  const showNode = (c: Ctx, n: Node, jobs: Job[], now: number) => {
    const u = usage(n, jobs, now)
    const legacy = n.part === 'legacy'
    const mem = MEM[n.part]
    c.out(
      `NodeName=${n.name} Arch=x86_64 CoresPerSocket=${legacy ? 8 : n.cpus / 2}\n   CPUAlloc=${u.cpus} CPUTot=${n.cpus} CPULoad=${(u.cpus * 0.97).toFixed(2)}\n   AvailableFeatures=(null)\n   ActiveFeatures=(null)\n   Gres=${n.gpus ? `gpu:a100:${n.gpus}` : '(null)'}\n` +
        `   NodeAddr=${n.name} NodeHostName=${n.name}\n   OS=${legacy ? 'Linux 3.10.0-1160.el7.x86_64' : 'Linux 5.14.0-503.el9_5.x86_64'}\n   RealMemory=${mem} AllocMem=${Math.round((mem * u.cpus) / n.cpus)} Sockets=2 Boards=1\n` +
        `   State=${n.down ? 'IDLE+DRAIN' : u.state.toUpperCase()} ThreadsPerCore=${legacy ? 2 : 1} TmpDisk=0 Weight=1 Owner=N/A MCS_label=N/A\n   Partitions=${n.part}\n   BootTime=${iso(legacy ? -18 * 1440 + 118 : -61 * 1440 + 512)}${n.down ? `\n   Reason=memory error [root@${iso(-3 * 1440 + 621)}]` : ''}`,
    )
  }

  function scontrol(c: Ctx) {
    const [verb, kind = '', ...rest] = c.args
    if (!verb) throw new CmdError('用法: scontrol show job|node|partition [编号或名字]')
    if (/^(ping)$/.test(verb)) return c.out('Slurmctld(primary) at mgmt01 is UP')
    if (/^(update|hold|release|requeue|suspend|resume|reconfigure|cancel)/.test(verb)) throw new CmdError('slurm_update error: Access/permission denied')
    if (!'show'.startsWith(verb)) throw new CmdError(`invalid keyword: ${verb}`)
    const [k, eq] = kind.split('=')
    const id = eq ?? rest[0]
    const { now, jobs } = queue(c)
    if (/^jobs?(id)?$/i.test(k)) {
      const hits = id ? jobs.filter((j) => String(j.id) === id) : jobs
      if (!hits.length) throw new CmdError('slurm_load_jobs error: Invalid job id specified')
      hits.forEach((j, i) => {
        if (i) c.out('')
        showJob(c, j, jobs, now)
      })
    } else if (/^nodes?$/i.test(k)) {
      const hits = id ? NODES.filter((n) => n.name === id) : NODES
      if (!hits.length) return c.out(`Node ${id} not found`), 1
      hits.forEach((n, i) => {
        if (i) c.out('')
        showNode(c, n, jobs, now)
      })
    } else if (/^part(ition)?s?$/i.test(k)) {
      const hits = id ? PARTS.filter((p) => p.name === id) : PARTS
      if (!hits.length) return c.out(`Partition ${id} not found`), 1
      hits.forEach((p, i) => {
        const ns = NODES.filter((n) => n.part === p.name)
        const cpus = ns.reduce((s, n) => s + n.cpus, 0)
        if (i) c.out('')
        c.out(`PartitionName=${p.name}\n   AllowGroups=ALL AllowAccounts=ALL AllowQos=ALL\n   Default=${i || id ? (p.name === 'cpu-epyc' ? 'YES' : 'NO') : 'YES'} DefaultTime=01:00:00 DisableRootJobs=NO Hidden=NO\n   MaxNodes=UNLIMITED MaxTime=${p.max} MinNodes=0\n   Nodes=${names(ns)}\n   PriorityTier=1 RootOnly=NO OverSubscribe=NO PreemptMode=OFF\n   State=UP TotalCPUs=${cpus} TotalNodes=${ns.length}`)
      })
    } else if (/^config$/i.test(k)) c.out(`Configuration data as of ${iso(now)}\nClusterName             = nwst108\nPrivateData             = usage\nSelectType              = select/cons_tres\nSLURM_VERSION           = 23.02.7`)
    else throw new CmdError(kind ? `invalid entity:${kind} for keyword:show` : 'too few arguments for keyword:show')
  }

  function scancel(c: Ctx) {
    const { o, rest } = getopt(c, 'u:t:n:v', { user: 'u', me: 'M', state: 't', name: 'n' })
    const { jobs } = queue(c)
    if (!rest.length) {
      if (o.M || o.u === c.sh.opts.user) return
      if (o.u) return c.err(`scancel: error: Kill job error: Access/permission denied`), 1
      throw new CmdError('error: No job identification provided')
    }
    let code = 0
    for (const id of rest) {
      const j = jobs.find((x) => String(x.id) === id)
      if (!/^\d+$/.test(id)) c.err(`scancel: error: Invalid job id ${id}`)
      else if (!j) c.err(`scancel: error: Kill job error on job id ${id}: Invalid job id specified`)
      // 哪怕是提交账号，远程登录也撤不掉它；处置权在 4102 的本地控制台
      else c.err(`scancel: error: Kill job error on job id ${id}: Access/permission denied`)
      code = 1
    }
    return code
  }

  return defs({
    sinfo,
    squeue,
    scontrol,
    scancel,
    sbatch(c) {
      const f = c.args.find((a) => !a.startsWith('-'))
      if (f && !c.sh.vfs.stat(c.sh.path(f))) throw new CmdError(`error: Unable to open file ${f}`)
      const script = f ? c.sh.vfs.read(c.sh.path(f)) : c.stdin
      const part = /(?:^|\s)(?:-p\s*|--partition[= ])(\S+)/.exec(c.args.slice(0, f ? c.args.indexOf(f) : undefined).join(' ')) ?? /^#SBATCH\s+(?:-p\s*|--partition[= ])(\S+)/m.exec(script)
      if (!/^#!/.test(script)) throw new CmdError('error: This does not look like a batch script.  The first\nsbatch: error: line must start with #! followed by the path to an interpreter.\nsbatch: error: For instance: #!/bin/sh')
      if (part && !PARTS.some((p) => p.name === part[1])) throw new CmdError(`error: invalid partition specified: ${part[1]}\nsbatch: error: Batch job submission failed: Invalid partition name specified`)
      throw new CmdError('error: Batch job submission failed: Invalid account or account/partition combination specified')
    },
  })
}

export const slurmCmds = makeSlurm({ privileged: false })
