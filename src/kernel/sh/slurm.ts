// 一〇八的 Slurm 客户端。队列、节点、作业都从 sites/hpc/world 取，和网页是同一份。
import { JOB, POWER } from '@/kernel/facts'
import { NODES, nodeList, PARTS, usage, type Node, type Part } from '@/sites/hpc/jobs'
import { timeText } from '@/sites/hpc/sbatch'
import { bridgeOver, cancel, ended, jobOf, jobs, mine, nowOf, submit, USER, type Live, type Mine } from '@/sites/hpc/world'
import { worldNow } from '@/world/ledger'
import { CST, strftime } from './fmt'
import type { Ctx } from './shell'
import type { Cmd } from './types'
import { CmdError, defs, getopt } from './util'
import { isBinary } from './vfs'

const EPOCH = Date.UTC(2026, 8, 20, 16)
/** 桥接作业拉起的时刻，精确到秒；agent0_bridge.py 的修改时间也是它 */
const BRIDGE_AT = `${POWER.wokeAt.replace(' ', 'T')}:07`
const DEFAULT: Part = 'cpu-epyc'

const iso = (min: number) => (Number.isFinite(min) ? strftime('%FT%T', new Date(EPOCH + min * 60000), CST) : 'Unknown')
const hash = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) >>> 0, 7)
const uid = (u: string) => (u === USER ? 26411 : (/^[a-z]{2}\d+$/.test(u) ? 20000 : 11000) + (hash(u) % 8000))
const limitOf = (p: Part) => {
  const { max } = PARTS.find((x) => x.name === p)!
  return max === null ? 'infinite' : timeText(max)
}
/** legacy-mid-01 这类名字末尾只有两位数，nodeList 只管三位的 */
const names = (ns: Node[]) => (ns.length > 1 && /-\d\d$/.test(ns[0].name) ? `${ns[0].name.slice(0, -2)}[${ns[0].name.slice(-2)}-${ns[ns.length - 1].name.slice(-2)}]` : nodeList(ns.map((n) => n.name)))
const isMine = (j: Live): j is Mine => 'act' in j
const ST: Record<Live['state'], string> = { RUNNING: 'R', PENDING: 'PD', COMPLETED: 'CD', FAILED: 'F', CANCELLED: 'CA', TIMEOUT: 'TO' }
/** 申请的时限，分钟；null 是不限 */
const limit = (j: Live) => (isMine(j) ? j.act.limit : j.part === 'legacy' ? null : Math.min(PARTS.find((p) => p.name === j.part)!.max!, 1440 + (hash(j.name) % 5) * 720))
/** 00:01:02 或 1-02:03:04 */
const runTime = (j: Live, now: number) => (j.start <= now ? timeText(Math.min(now, j.end) - j.start) : '00:00:00')

export interface SlurmOpts {
  /** 用提交账号登录在 b4 上，看得到 184209 的详情 */
  privileged: boolean
  /** squeue --me 认的用户名 */
  me: string
  /** 从 Freeshell 提交：作业在一〇八那边跑，要把当前目录带过去 */
  away?: boolean
}
export function makeSlurm({ privileged, me, away }: SlurmOpts): Record<string, Cmd> {
  const queue = () => {
    const w = worldNow()
    return { w, now: nowOf(w), list: jobs(w) }
  }
  const mineToo = (j: Live) => j.user === me || (privileged && j.id === JOB.id)

  function sinfo(c: Ctx) {
    const { o } = getopt(c, 'p:Nlhsn:t:Ro:', { partition: 'p', Node: 'N', long: 'l', noheader: 'h', summarize: 's', nodes: 'n', states: 't', format: 'o', 'list-reasons': 'R' })
    const { now, list } = queue()
    const short: Record<string, string> = { mixed: 'mix', allocated: 'alloc', drained: 'drain', idle: 'idle' }
    const state = (n: Node) => short[usage(n, list, now).state]
    if (o.p) for (const p of o.p.split(',')) if (!PARTS.some((x) => x.name === p)) return c.out('PARTITION AVAIL  TIMELIMIT  NODES  STATE NODELIST')
    const want = PARTS.filter((p) => !o.p || o.p.split(',').includes(p.name))
    const ok = (n: Node) => (!o.n || o.n.split(',').includes(n.name)) && (!o.t || o.t.toLowerCase().split(',').some((s) => s.startsWith(state(n)) || state(n).startsWith(s)))
    if (o.R) {
      c.out('REASON               USER      TIMESTAMP           NODELIST')
      for (const n of NODES.filter((x) => x.down)) c.out(`memory error         root      ${iso(-3 * 1440 + 621)} ${n.name}`)
      return
    }
    if (o.N) {
      const ns = NODES.filter((n) => ok(n) && want.some((p) => p.name === n.part))
      const w = Math.max(8, ...ns.map((n) => n.name.length))
      if (!o.h) c.out(`${'NODELIST'.padEnd(w)}   NODES ${o.l ? 'PARTITION       STATE CPUS   MEMORY REASON' : 'PARTITION STATE'}`)
      for (const n of ns) {
        const p = n.part + (n.part === DEFAULT ? '*' : '')
        c.out(`${n.name.padEnd(w)}       1 ${p.padStart(9)} ` + (o.l ? `${usage(n, list, now).state.padStart(11)} ${String(n.cpus).padStart(4)} ${String(PARTS.find((x) => x.name === n.part)!.mem).padStart(8)} ${n.down ? 'memory error' : 'none'}` : state(n)))
      }
      return
    }
    const wide = Math.max(9, ...want.map((p) => p.name.length + Number(p.name === DEFAULT)))
    if (o.s) {
      if (!o.h) c.out(`${'PARTITION'.padEnd(wide)} AVAIL  TIMELIMIT   NODES(A/I/O/T) NODELIST`)
      for (const p of want) {
        const ns = NODES.filter((n) => n.part === p.name)
        const k = (f: (s: string) => boolean) => ns.filter((n) => f(state(n))).length
        c.out(`${(p.name + (p.name === DEFAULT ? '*' : '')).padEnd(wide)} ${'up'.padStart(5)} ${limitOf(p.name).padStart(10)} ${`${k((s) => s === 'mix' || s === 'alloc')}/${k((s) => s === 'idle')}/${k((s) => s === 'drain')}/${ns.length}`.padStart(16)} ${names(ns)}`)
      }
      return
    }
    if (!o.h) c.out(`${'PARTITION'.padEnd(wide)} AVAIL  TIMELIMIT  NODES  STATE NODELIST`)
    for (const p of want) {
      const groups = new Map<string, Node[]>()
      for (const n of NODES.filter((x) => x.part === p.name && ok(x))) groups.set(state(n), [...(groups.get(state(n)) ?? []), n])
      const row = (count: number, s: string, ns: string) => c.out(`${(p.name + (p.name === DEFAULT ? '*' : '')).padEnd(wide)} ${'up'.padStart(5)} ${limitOf(p.name).padStart(10)} ${String(count).padStart(6)} ${s.padStart(6)} ${ns}`)
      for (const s of ['drain', 'mix', 'alloc', 'idle']) {
        const ns = groups.get(s)
        if (ns) row(ns.length, s, names(ns))
      }
      if (!groups.size) row(0, 'n/a', '')
    }
  }

  const FIELD: Record<string, [head: string, (j: Live, now: number) => string]> = {
    i: ['JOBID', (j) => String(j.id)], A: ['JOBID', (j) => String(j.id)], P: ['PARTITION', (j) => j.part], j: ['NAME', (j) => j.name], u: ['USER', (j) => j.user], U: ['UID', (j) => String(uid(j.user))],
    t: ['ST', (j) => ST[j.state]], T: ['STATE', (j) => j.state], M: ['TIME', (j) => j.time], l: ['TIME_LIMIT', (j) => (limit(j) === null ? 'UNLIMITED' : timeText(limit(j)!))], D: ['NODES', (j) => String(j.count)], C: ['CPUS', (j) => String(j.cpus * j.count)],
    R: ['NODELIST(REASON)', (j) => j.where || `(${j.reason})`], N: ['NODELIST', (j) => j.where], r: ['REASON', (j) => j.reason || 'None'], S: ['START_TIME', (j) => (Number.isFinite(j.start) ? iso(j.start) : 'N/A')], V: ['SUBMIT_TIME', (j) => iso(j.submit)], Q: ['PRIORITY', (j) => String(4294901760 - (j.id - 180000))], b: ['TRES_PER_NODE', (j) => (j.gpus ? `gres/gpu:${j.gpus}` : 'N/A')],
  }
  function squeue(c: Ctx) {
    const { o } = getopt(c, 'u:p:t:j:n:w:hlaS:o:i:v', { user: 'u', partition: 'p', states: 't', jobs: 'j', name: 'n', nodelist: 'w', noheader: 'h', long: 'l', all: 'a', me: 'M', start: 'B', sort: 'S', format: 'o' })
    const { now, list } = queue()
    if (o.p) for (const p of o.p.split(',')) if (!PARTS.some((x) => x.name === p)) throw new CmdError(`error: Invalid partition specified: ${p}`)
    const user = o.M ? me : o.u
    if (o.u && !o.M) for (const u of o.u.split(',')) if (u !== me && !list.some((j) => j.user === u) && !/^[a-z]{2}\d{6,}$|^[a-z_]+$/.test(u)) throw new CmdError(`error: Invalid user: ${u}`)
    const states = o.t?.toUpperCase().split(',').map((s) => ({ RUNNING: 'R', PENDING: 'PD' })[s] ?? s)
    const rows = list.filter((j) => (!user || user.split(',').includes(j.user)) && (!o.p || o.p.split(',').includes(j.part)) && (!states || states.includes('ALL') || states.includes(ST[j.state])) && (!o.j || o.j.split(',').includes(String(j.id))) && (!o.n || o.n.split(',').includes(j.name)) && (!o.w || j.nodes.includes(o.w)) && (!o.B || j.state === 'PENDING'))
    if (o.j && !rows.length && /^\d+$/.test(o.j)) throw new CmdError('slurm_load_jobs error: Invalid job id specified')
    if (o.o) {
      const line = (j: Live | null) => o.o.replace(/%(\.?)(\d*)([A-Za-z])/g, (all, right, w, f) => {
        const d = FIELD[f]
        if (!d) return all
        const v = j ? d[1](j, now) : d[0]
        return w ? (right ? v.slice(0, +w).padStart(+w) : v.slice(0, +w).padEnd(+w)) : v
      })
      if (!o.h) c.out(line(null))
      for (const j of rows) c.out(line(j))
      return
    }
    // 列宽跟着内容走，屏幕窄的时候少折几行
    const cols = o.B ? 'iPjutSDNr' : o.l ? 'iPjuTMlDR' : 'iPjutMDR'
    const table = [...(o.h ? [] : [[...cols].map((f) => (f === 'D' ? ' NODES' : f === 'r' && o.B ? 'NODELIST(REASON)' : FIELD[f][0]))]), ...rows.map((j) => [...cols].map((f) => (f === 'r' && o.B ? `(${j.reason})` : FIELD[f][1](j, now))))]
    const last = cols.length - 1
    const w = Array.from({ length: last }, (_, i) => Math.max([6, 0, 8, 8][i] ?? 0, ...table.map((r) => r[i].length)))
    if (o.l && !o.h) c.out(strftime('%a %b %d %H:%M:%S %Y', c.sh.now(), CST))
    if (table.length) c.out(table.map((r) => r.map((x, i) => (i < last ? x.padStart(w[i]) : x)).join(' ')).join('\n'))
  }

  const showJob = (c: Ctx, j: Live, now: number) => {
    const on = j.start <= now
    const bridge = j.id === JOB.id
    const open = mineToo(j)
    const home = `/home/${j.user}`
    const own = isMine(j) ? j.act : null
    const max = limit(j)
    const over = ended(j)
    const why = over ? (j.state === 'FAILED' ? 'NonZeroExitCode' : j.state === 'TIMEOUT' ? 'TimeLimit' : 'None') : on ? 'None' : j.reason
    const cwd = own ? home + (own.out.includes('/') && !own.out.startsWith('/') ? '/' + own.out.slice(0, own.out.lastIndexOf('/')) : '') : bridge ? '/srv/b4/4102/' : home
    const row = (...x: string[]) => c.out('   ' + x.join(' '))
    c.out(`JobId=${j.id} JobName=${j.name}`)
    row(`UserId=${j.user}(${uid(j.user)}) GroupId=${j.user}(${uid(j.user)}) MCS_label=N/A`)
    row(`Priority=${4294901760 - (j.id - 180000)} Nice=0 Account=${bridge ? 'smartcampus' : 'default'} QOS=normal`)
    row(`JobState=${j.state} Reason=${why} Dependency=(null)`)
    row(`Requeue=1 Restarts=0 BatchFlag=1 Reboot=0 ExitCode=${own && j.state === 'FAILED' ? own.code : 0}:0`)
    row(`RunTime=${runTime(j, now)} TimeLimit=${max === null ? 'UNLIMITED' : timeText(max)} TimeMin=N/A`)
    row(`SubmitTime=${bridge ? BRIDGE_AT : iso(j.submit)} EligibleTime=${bridge ? BRIDGE_AT : iso(j.submit)}`)
    row(`StartTime=${bridge ? BRIDGE_AT : iso(j.start)} EndTime=${over ? iso(j.end) : !on ? 'Unknown' : max === null ? 'Unlimited' : iso(j.start + max)} Deadline=N/A`)
    row(`Partition=${j.part} AllocNode:Sid=${bridge ? 'b4:1187' : `login0${1 + (hash(j.user) % 2)}:${20000 + (hash(j.name) % 9000)}`}`)
    row('ReqNodeList=(null) ExcNodeList=(null)')
    row(`NodeList=${on ? j.where : '(null)'}`)
    if (on) row(`BatchHost=${j.nodes[0]}`)
    row(`NumNodes=${j.count} NumCPUs=${j.cpus * j.count} NumTasks=${own?.ntasks ?? j.count} CPUs/Task=${own ? Math.max(1, Math.round((j.cpus * j.count) / own.ntasks)) : j.cpus} ReqB:S:C:T=0:0:*:*`)
    if (own) row(`MinMemoryNode=${own.mem}M`)
    if (j.gpus) row(`TresPerNode=gres:gpu:${j.gpus}`)
    row(`Command=${!open ? '(null)' : bridge ? 'python3 agent0_bridge.py' : own ? (own.file ? `${home}/${own.file}` : '(null)') : `${home}/job.sh`}`)
    row(`WorkDir=${open ? cwd : '(null)'}`)
    if (open) {
      if (bridge) row('Comment=sync_cs0114 archived_pilot')
      const out = bridge ? `/srv/b4/4102/slurm-${j.id}.out` : own ? (own.out.startsWith('/') ? own.out : `${home}/${own.out}`) : `${home}/slurm-${j.id}.out`
      row(`StdErr=${out}`)
      row('StdIn=/dev/null')
      row(`StdOut=${out}`)
    }
  }

  const showNode = (c: Ctx, n: Node, list: Live[], now: number) => {
    const u = usage(n, list, now)
    const legacy = n.part === 'legacy'
    const { mem } = PARTS.find((p) => p.name === n.part)!
    c.out(
      `NodeName=${n.name} Arch=x86_64 CoresPerSocket=${legacy ? 8 : n.cpus / 2}\n   CPUAlloc=${u.cpus} CPUTot=${n.cpus} CPULoad=${(u.cpus * 0.97).toFixed(2)}\n   AvailableFeatures=(null)\n   ActiveFeatures=(null)\n   Gres=${n.gpus ? `gpu:a100:${n.gpus}` : '(null)'}\n` +
        `   NodeAddr=${n.name} NodeHostName=${n.name}\n   OS=${legacy ? 'Linux 3.10.0-1160.el7.x86_64' : 'Linux 5.14.0-503.el9_5.x86_64'}\n   RealMemory=${mem} AllocMem=${Math.round((mem * u.cpus) / n.cpus)} Sockets=2 Boards=1\n` +
        `   State=${n.down ? 'IDLE+DRAIN' : u.state.toUpperCase()} ThreadsPerCore=${legacy ? 2 : 1} TmpDisk=0 Weight=1 Owner=N/A MCS_label=N/A\n   Partitions=${n.part}\n   BootTime=${iso(legacy ? -18 * 1440 + 118 : -61 * 1440 + 512)}${n.down ? `\n   Reason=memory error [root@${iso(-3 * 1440 + 621)}]` : ''}`,
    )
  }

  function scontrol(c: Ctx) {
    const [verb, kind = '', ...rest] = c.args.filter((a) => !/^-[ado]$/.test(a))
    if (!verb) throw new CmdError('用法: scontrol show job|node|partition [编号或名字]')
    if (verb === 'ping') return c.out('Slurmctld(primary) at mgmt01 is UP')
    if (verb === 'version' || c.args[0] === '-V') return c.out('slurm 23.02.7')
    if (/^(update|hold|uhold|release|requeue|suspend|resume|reconfigure|cancel|create|delete)$/.test(verb)) throw new CmdError('slurm_update error: Access/permission denied')
    if (!'show'.startsWith(verb)) throw new CmdError(`invalid keyword: ${verb}`)
    const [k, eq] = kind.split('=')
    const id = eq ?? rest[0]
    const { w, now, list } = queue()
    if (/^jobs?(id)?$/i.test(k)) {
      const one = id && /^\d+$/.test(id) ? jobOf(w, +id) : undefined
      const hits: Live[] = id ? (one && (!ended(one) || mineToo(one) || one.end > now - 5) ? [one] : []) : list
      if (!hits.length) throw new CmdError('slurm_load_jobs error: Invalid job id specified')
      hits.forEach((j, i) => {
        if (i) c.out('')
        showJob(c, j, now)
      })
    } else if (/^nodes?$/i.test(k)) {
      const hits = id ? NODES.filter((n) => n.name === id) : NODES
      if (!hits.length) return c.out(`Node ${id} not found`), 1
      hits.forEach((n, i) => {
        if (i) c.out('')
        showNode(c, n, list, now)
      })
    } else if (/^part(ition)?s?$/i.test(k)) {
      const hits = id ? PARTS.filter((p) => p.name === id) : PARTS
      if (!hits.length) return c.out(`Partition ${id} not found`), 1
      hits.forEach((p, i) => {
        const ns = NODES.filter((n) => n.part === p.name)
        const cpus = ns.reduce((s, n) => s + n.cpus, 0)
        if (i) c.out('')
        c.out(`PartitionName=${p.name}\n   AllowGroups=${p.name === 'legacy' ? 'teach' : 'ALL'} AllowAccounts=ALL AllowQos=ALL\n   Default=${p.name === DEFAULT ? 'YES' : 'NO'} DefaultTime=${p.max && p.max < 60 ? timeText(p.max) : '01:00:00'} DisableRootJobs=NO Hidden=NO\n   MaxNodes=UNLIMITED MaxTime=${p.max === null ? 'UNLIMITED' : timeText(p.max)} MinNodes=0\n   Nodes=${names(ns)}\n   PriorityTier=1 RootOnly=NO OverSubscribe=NO PreemptMode=OFF\n   State=UP TotalCPUs=${cpus} TotalNodes=${ns.length}`)
      })
    } else if (/^config$/i.test(k)) c.out(`Configuration data as of ${iso(now)}\nClusterName             = nwst108\nPrivateData             = usage\nSelectType              = select/cons_tres\nSLURM_VERSION           = 23.02.7`)
    else throw new CmdError(kind ? `invalid entity:${kind} for keyword:show` : 'too few arguments for keyword:show')
  }

  function scancel(c: Ctx) {
    const { o, rest } = getopt(c, 'u:t:n:p:vif', { user: 'u', me: 'M', state: 't', name: 'n', jobname: 'n', partition: 'p', verbose: 'v', interactive: 'i' })
    const { w, list } = queue()
    const state = o.t?.toUpperCase()
    const pick = (j: Live) => (!state || ST[j.state] === state || j.state === state) && (!o.n || j.name === o.n) && (!o.p || j.part === o.p)
    if (!rest.length) {
      if (!o.M && !o.u && !o.n && !o.t && !o.p) throw new CmdError('error: No job identification provided')
      if (o.u && o.u !== me) return c.err('scancel: error: Kill job error: Access/permission denied'), 1
      if (me === USER) for (const j of mine(w)) if (!ended(j) && pick(j)) cancel(j.id)
      return
    }
    let code = 0
    for (const id of rest) {
      // 哪怕是提交账号，远程登录也撤不掉 184209；处置权在 4102 的本地控制台
      const said = me === USER ? cancel(id) : !/^\d+$/.test(id) ? `scancel: error: Invalid job id ${id}` : `scancel: error: Kill job error on job id ${id}: ${list.some((j) => String(j.id) === id) ? 'Access/permission denied' : 'Invalid job id specified'}`
      if (said) c.err(said), (code = 1)
    }
    return code
  }

  /** 已经交过的作业，b4 上还能查到 184209 */
  function sacct(c: Ctx) {
    const { o } = getopt(c, 'j:S:E:s:o:u:XanPpl', { jobs: 'j', starttime: 'S', endtime: 'E', state: 's', format: 'o', user: 'u', allocations: 'X', allusers: 'a', noheader: 'n', parsable: 'p', parsable2: 'P', name: 'N', long: 'l' })
    const { w, now, list } = queue()
    const all: Live[] = me === USER ? mine(w, now).reverse() : [bridgeOver(w) ? jobOf(w, JOB.id)! : list.find((j) => j.id === JOB.id)!].filter(Boolean)
    if (o.u && o.u !== me) return c.err(`sacct: error: Slurmdbd: Access/permission denied`), 1
    const want = o.s?.toUpperCase().split(',')
    const rows = all.filter((j) => (!o.j || o.j.split(',').includes(String(j.id))) && (!want || want.includes(ST[j.state]) || want.includes(j.state)))
    const F: Record<string, [string, number, (j: Live, step: string) => string]> = {
      jobid: ['JobID', 12, (j, s) => j.id + s], jobname: ['JobName', 10, (j, s) => (s ? s.slice(1) : j.name)], partition: ['Partition', 10, (j, s) => (s ? '' : j.part)], account: ['Account', 10, (j) => (j.id === JOB.id ? 'smartcampus' : 'default')],
      alloccpus: ['AllocCPUS', 10, (j) => String(j.start <= now ? j.cpus * j.count : 0)], ncpus: ['NCPUS', 10, (j) => String(j.cpus * j.count)], state: ['State', 10, (j) => (j.state === 'CANCELLED' ? 'CANCELLED+' : j.state)], exitcode: ['ExitCode', 8, (j) => `${isMine(j) && j.state === 'FAILED' ? j.act.code : 0}:${j.state === 'CANCELLED' || j.state === 'TIMEOUT' ? 15 : 0}`],
      elapsed: ['Elapsed', 10, (j) => runTime(j, now)], start: ['Start', 19, (j) => iso(j.start)], end: ['End', 19, (j) => (ended(j) ? iso(j.end) : 'Unknown')], submit: ['Submit', 19, (j) => iso(j.submit)], user: ['User', 9, (j, s) => (s ? '' : j.user)], nodelist: ['NodeList', 15, (j) => j.where || 'None assigned'], nnodes: ['NNodes', 8, (j) => String(j.count)], reqmem: ['ReqMem', 10, (j) => (isMine(j) ? `${j.act.mem}M` : '')], timelimit: ['Timelimit', 10, (j, s) => (s ? '' : limit(j) === null ? 'UNLIMITED' : timeText(limit(j)!))], maxrss: ['MaxRSS', 10, (j, s) => (s && j.start <= now ? `${1200 + (hash(j.name + s) % 9000)}K` : '')],
    }
    const cols = (o.o ?? 'JobID,JobName,Partition,Account,AllocCPUS,State,ExitCode').split(',').map((x) => {
      const [n, w1] = x.split('%')
      const f = F[n.toLowerCase()]
      if (!f) throw new CmdError(`error: Invalid field requested: "${n}"`)
      return [f[0], w1 ? Math.abs(+w1) : f[1], f[2]] as const
    })
    const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '+' : s)
    const show = (cells: string[]) => c.out(o.P || o.p ? cells.join('|') + (o.p ? '|' : '') : cells.map((x, i) => (cols[i][0] === 'JobID' ? cut(x, cols[i][1]).padEnd(cols[i][1]) : cut(x, cols[i][1]).padStart(cols[i][1]))).join(' ') + ' ')
    if (!o.n) {
      show(cols.map((x) => x[0]))
      if (!o.P && !o.p) c.out(cols.map((x) => '-'.repeat(x[1])).join(' ') + ' ')
    }
    for (const j of rows) for (const s of o.X || j.start > now ? [''] : ['', '.batch', '.extern']) show(cols.map((x) => x[2](j, s)))
  }

  async function sbatch(c: Ctx) {
    const args = [...c.args]
    if (args.includes('--help')) return c.out('Usage: sbatch [OPTIONS(0)... [ : [OPTIONS(N)...]]] script(0) [args(0)...]')
    // 选项里带参数的那些，跳过它的参数才找得到脚本名
    let at = 0
    while (at < args.length && args[at].startsWith('-')) at += /^-[JpNnctoeADqa]$/.test(args[at]) || (/^--[a-z-]+$/.test(args[at]) && !/^--(exclusive|parsable|wait|hold|test-only|requeue|no-requeue|verbose|quiet)$/.test(args[at])) ? 2 : 1
    const extra = args.slice(0, at)
    const flags = extra.filter((a) => /^(--(parsable|wait|test-only|verbose|quiet|requeue|no-requeue)|-[vQW])$/.test(a))
    const wrap = extra.findIndex((a) => /^--wrap(=|$)/.test(a))
    let script: string
    let file: string | undefined
    const options = extra.filter((a) => !flags.includes(a))
    if (wrap >= 0) {
      const text = extra[wrap].includes('=') ? extra[wrap].slice(7) : (extra[wrap + 1] ?? '')
      script = `#!/bin/sh\n# This script was created by sbatch --wrap.\n\n${text}\n`
      file = 'wrap'
      const i = options.findIndex((a) => /^--wrap(=|$)/.test(a))
      options.splice(i, extra[wrap].includes('=') ? 1 : 2)
    } else if (args[at] !== undefined) {
      file = args[at]
      const path = c.sh.path(file)
      if (c.sh.vfs.stat(path)?.type !== 'file') throw new CmdError(`error: Unable to open file ${file}`)
      script = c.sh.vfs.read(path)
    } else script = c.stdin
    if (me !== USER) throw new CmdError('error: Batch job submission failed: Invalid account or account/partition combination specified')
    const home = c.sh.opts.home
    const cwd = away || !(c.sh.cwd + '/').startsWith(home + '/') ? '' : c.sh.cwd.slice(home.length + 1)
    const r = await submit({ script, file: file?.split('/').pop(), options, args: args.slice(at + 1), cwd, ...(away && { files: carry(c) }) })
    if ('error' in r) return c.err(r.error), 1
    c.out(flags.includes('--parsable') ? String(r.id) : `Submitted batch job ${r.id}`)
    if (away) c.err('sbatch: 作业在一〇八那边你的家目录里跑，输出也写在那里：next.108.nwst.edu.cn/files')
  }
  /** 从 Freeshell 提交时，当前目录里不大的文件一起带过去 */
  const carry = (c: Ctx) => {
    const out: Record<string, string> = {}
    let size = 0
    for (const n of c.sh.vfs.list(c.sh.cwd)) {
      const p = c.sh.path(n)
      const st = c.sh.vfs.stat(p)
      if (st?.type !== 'file' || n.startsWith('.')) continue
      let text: string
      try {
        text = c.sh.vfs.read(p)
      } catch {
        continue
      }
      if (isBinary(text) || (size += text.length) > 100_000) continue
      out[n] = text
    }
    return out
  }

  return defs({
    sinfo,
    squeue,
    scontrol,
    scancel,
    sacct,
    sbatch,
    ...(away && { srun: (c: Ctx) => (c.err('srun: 这里没有接计算节点，写成脚本用 sbatch 提交，或者 ssh 到 next.108.nwst.edu.cn'), 1) }),
    salloc: (c) => (c.err('salloc: error: 平台不开放交互式分配，写成脚本用 sbatch 提交'), 1),
  })
}

/** 开物社 Freeshell 上的 */
export const slurmCmds = makeSlurm({ privileged: false, me: USER, away: true })
