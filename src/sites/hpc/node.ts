// 一〇八的机器：计算节点和登录节点共用。作业在这里真的跑一遍。
import type { Io } from '@/kernel/term'
import type { Ctx, Fds, Sink } from '@/kernel/sh/shell'
import { ShellImpl, Signal } from '@/kernel/sh/shell'
import type { Cmd, VfsTree } from '@/kernel/sh/types'
import { CmdError, defs } from '@/kernel/sh/util'
import { MemFs, snapshot } from '@/kernel/sh/vfs'
import { ME } from '@/world/me'
import { EXAMPLES } from './examples'
import { PyExit, python } from './py'
import { MODULES, moduleOf } from './software'

export const USER = ME.id.toLowerCase()
export const HOME = `/home/${USER}`
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)

/** 家目录加上公共目录。files 的路径相对家目录 */
export function tree(files: Record<string, { text: string; at: string }>, host: string): VfsTree {
  const elf = { content: '\x7fELF\x02\x01\x01\0', mode: 0o755, mtime: '2026-08-20T10:00:00+08:00' }
  return {
    '/etc/hostname': host + '\n',
    '/etc/passwd': `root:x:0:0:root:/root:/bin/bash\n${USER}:x:26411:26411:${ME.name}:${HOME}:/bin/bash\n`,
    '/etc/group': `root:x:0:\n${USER}:x:26411:\n`,
    '/etc/os-release': 'NAME="Rocky Linux"\nVERSION="9.5 (Blue Onyx)"\nID="rocky"\nPRETTY_NAME="Rocky Linux 9.5 (Blue Onyx)"\n',
    '/tmp/': { content: '', mode: 0o1777 },
    ...Object.fromEntries(Object.entries(EXAMPLES).map(([n, content]) => [`/public/examples/${n}`, { content, mtime: '2026-08-20T10:12:00+08:00' }])),
    ...Object.fromEntries(MODULES.flatMap((m) => m.cmds.flatMap((c) => m.versions.map((v) => [`/public/apps/${m.name}/${v}/bin/${c}`, elf])))),
    [HOME + '/']: { content: '', mode: 0o700 },
    ...Object.fromEntries(Object.entries(files).map(([p, f]) => [`${HOME}/${p}`, { content: f.text, mtime: f.at, mode: f.text.startsWith('\x7fELF') || /\.sh$/.test(p) ? 0o755 : 0o644 }])),
  }
}

const loaded = (c: Ctx) => (c.sh.env.LOADEDMODULES ?? '').split(':').filter(Boolean)
const load = (c: Ctx, list: string[]) => {
  c.sh.env.LOADEDMODULES = list.join(':')
  c.sh.locals.delete('LOADEDMODULES')
}
/** 只有加载了模块才有的命令 */
const gated = (cmd: string, run: (c: Ctx) => number | void | Promise<number | void>) => (c: Ctx) => {
  if (!loaded(c).some((x) => moduleOf(x)?.m.cmds.includes(cmd))) return c.fds.err.write(`bash: ${cmd}: command not found\n`), 127
  return run(c)
}

function module(c: Ctx) {
  const [verb = 'help', ...rest] = c.args
  const err = (s: string) => c.fds.err.write(s + '\n')
  if (/^av(ail)?$/.test(verb)) return err('-------------------- /public/modulefiles --------------------\n' + MODULES.flatMap((m) => m.versions.map((v, i) => ` ${m.name}/${v}${i ? '' : ' (D)'}`)).join('\n') + '\n\n  (D): 不写版本时加载的那个')
  if (/^(li|list)$/.test(verb)) return err(loaded(c).length ? 'Currently Loaded Modules:\n' + loaded(c).map((x, i) => `  ${i + 1}) ${x}`).join('\n') : 'No modules loaded')
  if (verb === 'purge') return load(c, [])
  if (verb === 'load' || verb === 'add') {
    if (!rest.length) return err('module: load 后面要写模块名'), 1
    let list = loaded(c)
    for (const r of rest) {
      const hit = moduleOf(r)
      if (!hit) return err(`Lmod has detected the following error:  The following module(s) are unknown: "${r}"\n\nPlease check the spelling or version number. Also try "module spider ..."`), 1
      const old = list.find((x) => x.startsWith(hit.m.name + '/'))
      if (old && old !== hit.full) err(`The following have been reloaded with a version change:\n  1) ${old} => ${hit.full}`)
      list = [...list.filter((x) => x !== old), hit.full]
    }
    return load(c, list)
  }
  if (verb === 'unload' || verb === 'rm') return load(c, loaded(c).filter((x) => !rest.some((r) => x === r || x.startsWith(r + '/'))))
  if (verb === 'show' || verb === 'spider' || verb === 'whatis') {
    const hit = rest[0] && moduleOf(rest[0])
    return hit ? err(`${hit.full}\n    ${hit.m.what}\n    ${hit.m.use}`) : (err(`Unable to find: "${rest[0] ?? ''}"`), 1)
  }
  return err('用法: module avail | load 名字[/版本] | list | unload 名字 | purge')
}

/** 计算节点上才有的状态 */
export interface Alloc {
  id: number
  name: string
  part: string
  nodes: string[]
  ntasks: number
  cpus: number
  gpus: number
  mem: number
  /** 从作业开始算起过了多少秒 */
  clock: { t: number }
}

function pythonCmd(a: Alloc | null, version: string) {
  return (c: Ctx): number => {
    const args = [...c.args]
    while (/^-[uBEsO]$/.test(args[0] ?? '')) args.shift()
    if (args[0] === '-V' || args[0] === '--version') return c.out(`Python ${version}`), 0
    let src: string
    let file = '<stdin>'
    if (args[0] === '-c') {
      src = args[1] ?? ''
      file = '<string>'
      args.splice(0, 2, '-c')
    } else if (args.length) {
      file = args[0]
      const st = c.sh.vfs.stat(c.sh.path(file))
      if (!st) return c.err(`python: can't open file '${c.sh.path(file)}': [Errno 2] No such file or directory`), 2
      if (st.type === 'dir') return c.err(`python: can't find '__main__' module in '${file}'`), 1
      src = c.sh.vfs.read(c.sh.path(file))
    } else if (c.piped) src = c.fds.feed.text
    else return c.err('这里没有交互式的 Python，把代码写进文件再跑：python 文件名'), 1
    const dir = file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '.'
    const io = (f: () => void) => {
      try {
        f()
        return true
      } catch {
        return false
      }
    }
    const read = (p: string) => {
      let t: string | null = null
      io(() => (t = c.sh.vfs.read(c.sh.path(p))))
      return t
    }
    const t0 = Date.now()
    try {
      const code = python(src, file, {
        read,
        write: (p, t) => io(() => c.sh.vfs.write(c.sh.path(p), t)),
        exists: (p) => !!c.sh.vfs.stat(c.sh.path(p)),
        out: (t) => c.fds.out.write(t),
        err: (t) => c.fds.err.write(t),
        sleep: (s) => void (a && (a.clock.t += Math.max(0, s))),
        time: () => c.sh.now().getTime() / 1000,
        env: { ...c.sh.env, PWD: c.sh.cwd },
        argv: args.length ? args : [''],
        stdin: file === '<stdin>' ? { text: '' } : c.fds.feed,
        load: (n) => read(`${dir}/${n.replace(/\./g, '/')}.py`),
      })
      if (a) a.clock.t += (Date.now() - t0) / 1000 / 8
      return code
    } catch (e) {
      if (e instanceof PyExit) return e.code
      throw e
    }
  }
}

/** 一段真的会随超参数变化的训练曲线：学习率太小学不动，太大就发散 */
function mnist(a: Alloc | null) {
  return (c: Ctx): number => {
    const opt = (k: string, d: number) => {
      const i = c.args.findIndex((x) => x === `--${k}` || x.startsWith(`--${k}=`))
      if (i < 0) return d
      return Number(c.args[i].split('=')[1] ?? c.args[i + 1])
    }
    const [epochs, lr, batch, seed] = [opt('epochs', 3), opt('lr', 0.05), opt('batch', 128), opt('seed', 1)]
    if (c.args.includes('--help') || [epochs, lr, batch].some((x) => !(x > 0))) return c.out('usage: mnist_train [--epochs N] [--lr LR] [--batch N] [--seed N]'), c.args.includes('--help') ? 0 : 2
    if (!a?.gpus) return c.err('RuntimeError: No CUDA GPUs are available'), 1
    if (batch > 60000) return c.err(`torch.cuda.OutOfMemoryError: CUDA out of memory. Tried to allocate ${(batch / 780).toFixed(2)} GiB. GPU 0 has a total capacity of 39.39 GiB of which 38.87 GiB is free.`), (a.clock.t += 6), 1
    c.out(`device: NVIDIA A100-SXM4-40GB x${a.gpus}\ntrain 60000, test 10000, batch ${batch}, lr ${lr}`)
    a.clock.t += 7
    const rnd = (i: number) => (hash(`${seed}-${lr}-${batch}-${i}`) % 1000) / 1000 - 0.5
    const step = (60000 / batch) * lr
    const wild = lr > 1.2 * Math.sqrt(batch / 128) + 0.3
    let loss = 2.303
    for (let e = 1; e <= Math.min(epochs, 200); e++) {
      a.clock.t += (5.2 + 640 / batch) / Math.max(1, a.gpus * 0.9)
      if (wild) {
        loss = e > 1 ? NaN : 11.4 + rnd(e) * 6
        c.out(`epoch ${String(e).padStart(3)}  loss ${Number.isNaN(loss) ? '   nan' : loss.toFixed(4)}  test acc ${(9.8).toFixed(2)}%`)
        continue
      }
      const seen = step * e
      loss = 2.303 * Math.exp(-Math.sqrt(seen) * 0.62) + 0.021 + rnd(e) * 0.006
      const acc = Math.min(99.31, 99.4 - 89.6 * Math.exp(-(seen ** 0.42) * 1.35)) + rnd(e + 500) * 0.12
      c.out(`epoch ${String(e).padStart(3)}  loss ${loss.toFixed(4)}  test acc ${Math.max(9.8, acc).toFixed(2)}%`)
    }
    return 0
  }
}

function smi(a: Alloc | null) {
  return (c: Ctx): number => {
    if (!a || !(a.part === 'gpu-a100' || a.part === 'debug')) return c.fds.err.write('bash: nvidia-smi: command not found\n'), 127
    if (!a.gpus) return c.out('No devices were found'), 6
    const bus = ['07', '0A', '47', '4D', '87', '8D', 'B7', 'BD']
    const row = (s: string) => `| ${s.padEnd(77)} |`
    const bar = '+-------------------------------------------------------------------------------+'
    const lines = Array.from({ length: a.gpus }, (_, i) => `${row(`  ${i}  NVIDIA A100-SXM4-40GB   On   | 00000000:${bus[(hash(a.nodes[0]) + i) % 8]}:00.0 Off |        0`)}\n${row(` N/A   ${31 + ((hash(a.nodes[0]) + i) % 6)}C    P0    ${52 + i}W / 400W  |      4MiB / 40960MiB  |      0%   Default`)}`)
    return c.out([bar, row('NVIDIA-SMI 550.90.07       Driver Version: 550.90.07       CUDA Version: 12.4'), bar, ...lines, bar].join('\n')), 0
  }
}

/** srun：把后面的命令起 n 份。各份同时跑，用的时间取最长的 */
function srun(a: Alloc | null): (c: Ctx) => Promise<number> {
  return async (c) => {
    const args = [...c.args]
    let n = a?.ntasks ?? 1
    let label = false
    while (args[0]?.startsWith('-')) {
      const x = args.shift()!
      const m = /^(?:-n|--ntasks=?)(\d*)$/.exec(x)
      if (m) n = Number(m[1] || args.shift())
      else if (x === '-l' || x === '--label') label = true
      else if (/^-[NcpJto]$/.test(x)) args.shift()
      else if (!/^--?[\w-]+(=.*)?$|^-[NcpJto].+/.test(x)) break
    }
    if (!a) return c.err('srun: 登录节点上不要直接跑，写成脚本用 sbatch 提交'), 1
    if (!args.length) return c.err('srun: fatal: No command given to execute.'), 1
    if (!(n >= 1) || n > a.ntasks) return c.err(`srun: error: Unable to create step for job ${a.id}: More processors requested than permitted`), 1
    const { sh } = c
    const [name] = args
    const keep = { ...sh.env }
    const t0 = a.clock.t
    let [end, code] = [t0, 0]
    for (let i = 0; i < n; i++) {
      a.clock.t = t0
      const node = a.nodes[Math.min(a.nodes.length - 1, Math.floor((i * a.nodes.length) / n))]
      Object.assign(sh.env, { SLURM_PROCID: String(i), SLURM_LOCALID: String(i), SLURM_NTASKS: String(n), SLURMD_NODENAME: node })
      const tag = (s: Sink): Sink => (label ? { tty: false, write: (t) => s.write(t.replace(/^(?=.|\n)/gm, `${String(i).padStart(String(n - 1).length)}: `)) } : s)
      let r = 0
      if (!name.includes('/') && !sh.has(name)) {
        c.err(`slurmstepd: error: execve(): ${name}: No such file or directory`)
        r = 2
      } else {
        try {
          r = await sh.exec(args, { ...c.fds, out: tag(c.fds.out), err: tag(c.fds.err) })
        } catch (e) {
          if (!(e instanceof Signal)) throw e
          r = e.n
        }
      }
      end = Math.max(end, a.clock.t)
      if (r) c.err(`srun: error: ${node}: task ${i}: ${r === 137 ? 'Killed' : r === 139 ? 'Segmentation fault (core dumped)' : `Exited with exit code ${r}`}`)
      code ||= r
    }
    a.clock.t = end
    for (const k of Object.keys(sh.env)) if (!(k in keep)) delete sh.env[k]
    Object.assign(sh.env, keep)
    return code
  }
}

const noInput = (text: string, code = 1) => (c: Ctx) => (c.err(text), code)
/** 平台上比普通 Linux 多出来的命令。a 为 null 是登录节点 */
export function clusterCmds(a: Alloc | null): Record<string, Cmd> {
  const node = (c: Ctx) => c.sh.env.SLURMD_NODENAME ?? c.sh.opts.host
  return defs({
    module,
    ml: (c) => module(Object.assign(Object.create(c), { args: c.args.length ? (/^(av|avail|list|purge|load|unload|spider|show)$/.test(c.args[0]) ? c.args : ['load', ...c.args]) : ['list'] }) as Ctx),
    srun: srun(a),
    mnist_train: gated('mnist_train', mnist(a)),
    python: gated('python', (c) => pythonCmd(a, loaded(c).find((x) => x.startsWith('python/')) === 'python/3.10' ? '3.10.14' : '3.12.4')(c)),
    python3: (c) => pythonCmd(a, loaded(c).some((x) => x === 'python/3.12') ? '3.12.4' : loaded(c).some((x) => x === 'python/3.10') ? '3.10.14' : '3.9.21')(c),
    pip: noInput("WARNING: Retrying (Retry(total=0)) after connection broken by 'NewConnectionError: Network is unreachable'\nERROR: No matching distribution found"),
    'nvidia-smi': smi(a),
    nvcc: gated('nvcc', noInput('nvcc fatal   : No input files specified; use option --help for more information')),
    mpicc: gated('mpicc', (c) => c.sh.exec(['gcc', ...c.args], c.fds)),
    mpirun: gated('mpirun', (c) => c.sh.exec(['srun', ...c.args.map((x) => (x === '-np' ? '-n' : x))], c.fds)),
    cmake: gated('cmake', noInput('CMake Error: The source directory does not appear to contain CMakeLists.txt.')),
    julia: gated('julia', noInput('ERROR: could not open file: No such file or directory')),
    gmx: gated('gmx', noInput("\nProgram:     gmx\n\nFatal error:\nFile 'topol.tpr' does not exist or is not accessible.")),
    lmp: gated('lmp', noInput('LAMMPS (29 Aug 2024)\nERROR: Cannot open input script')),
    'pw.x': gated('pw.x', noInput('\n %%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%\n     Error in routine read_namelists (1):\n      reading namelist control\n %%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%%\n     stopping ...')),
    vasp_std: gated('vasp_std', noInput('vasp_std: 当前账号不在授权的课题组里', 126)),
    vasp_gam: gated('vasp_gam', noInput('vasp_gam: 当前账号不在授权的课题组里', 126)),
    hostname: (c) => c.out(node(c)),
    nproc: (c) => c.out(String(a ? a.cpus * Math.max(1, Math.ceil(a.ntasks / a.nodes.length)) : 32)),
    uname: (c) => c.out(c.args[0]?.startsWith('-') && c.args[0] !== '-s' ? (c.args[0] === '-n' ? node(c) : c.args[0] === '-r' ? '5.14.0-503.el9_5.x86_64' : c.args[0] === '-m' ? 'x86_64' : `Linux ${node(c)} 5.14.0-503.el9_5.x86_64 #1 SMP PREEMPT_DYNAMIC x86_64 GNU/Linux`) : 'Linux'),
    lscpu: (c) => c.out('Architecture:            x86_64\nCPU(s):                  128\nModel name:              AMD EPYC 7763 64-Core Processor\nThread(s) per core:      1\nCore(s) per socket:      64\nSocket(s):               2'),
    ...(a && {
      sleep(c) {
        let s = 0
        for (const x of c.args) {
          const m = /^(\d*\.?\d+)([smhd]?)$/.exec(x)
          if (!m) throw new CmdError(`invalid time interval '${x}'\nTry 'sleep --help' for more information.`)
          s += Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]!
        }
        if (!c.args.length) throw new CmdError("missing operand\nTry 'sleep --help' for more information.")
        a.clock.t += s
      },
      sbatch: noInput('sbatch: error: Batch job submission failed: Access/permission denied'),
      scancel: noInput('scancel: error: Kill job error: Access/permission denied'),
      sudo: noInput(`${USER} is not in the sudoers file.`),
    }),
  })
}

const MAX_LOG = 48_000
/** 在计算节点上执行一个脚本 */
export async function execute(o: { script: string; args: string[]; cwd: string; files: Record<string, { text: string; at: string }>; start: Date; alloc: Omit<Alloc, 'clock'> }) {
  const a: Alloc = { ...o.alloc, clock: { t: 0 } }
  const spool = `/var/spool/slurmd/job${a.id}/slurm_script`
  const vfs = new MemFs({ ...tree(o.files, a.nodes[0]), [spool]: { content: o.script, mode: 0o500, owner: USER } }, { quota: 400_000 })
  const now = () => new Date(o.start.getTime() + a.clock.t * 1000)
  const each = a.cpus * Math.max(1, Math.ceil(a.ntasks / a.nodes.length))
  const sh = new ShellImpl({
    vfs, user: USER, host: a.nodes[0], home: HOME, now, cmds: clusterCmds(a),
    env: {
      TERM: 'dumb', SLURM_JOB_ID: String(a.id), SLURM_JOBID: String(a.id), SLURM_JOB_NAME: a.name, SLURM_JOB_PARTITION: a.part, SLURM_NTASKS: String(a.ntasks), SLURM_NPROCS: String(a.ntasks), SLURM_JOB_NUM_NODES: String(a.nodes.length), SLURM_NNODES: String(a.nodes.length), SLURM_CPUS_PER_TASK: String(a.cpus), SLURM_CPUS_ON_NODE: String(each),
      SLURM_JOB_NODELIST: a.nodes.join(','), SLURM_NODELIST: a.nodes.join(','), SLURM_SUBMIT_DIR: `${HOME}${o.cwd ? '/' + o.cwd : ''}`, SLURM_MEM_PER_NODE: String(a.mem), SLURM_JOB_USER: USER, SLURMD_NODENAME: a.nodes[0], OMP_NUM_THREADS: String(a.cpus),
      ...(a.gpus && { CUDA_VISIBLE_DEVICES: Array.from({ length: a.gpus }, (_, i) => i).join(','), SLURM_GPUS_ON_NODE: String(a.gpus) }),
    },
  })
  sh.cwd = o.cwd ? `${HOME}/${o.cwd}` : HOME
  const log: [number, string][] = []
  let size = 0
  const write = (t: string) => {
    if (!t || size > MAX_LOG) return
    size += t.length
    if (size > MAX_LOG) t = t.slice(0, 200) + '\n[输出太长，后面的没有保存]\n'
    const s = Math.round(a.clock.t * 10) / 10
    const last = log.at(-1)
    if (last && last[0] === s) last[1] += t
    else log.push([s, t])
  }
  const sink: Sink = { tty: false, write }
  const io: Io = { print: (t = '') => write(t + '\n'), write, ask: async () => '', clear() {}, sleep: async () => {}, closed: false }
  const fds: Fds = { feed: { text: '' }, piped: true, out: sink, err: sink, io }
  sh.cmds = { ...sh.cmds, ...defs({ __run: (c) => c.sh.exec([spool, ...o.args], fds) }) }
  const { code } = await sh.run('__run', io)
  const files: Record<string, string> = {}
  for (const [p, f] of Object.entries(snapshot(vfs).set)) if (p.startsWith(HOME + '/') && f.c !== undefined) files[p.slice(HOME.length + 1)] = f.c
  return { secs: Math.round((a.clock.t + 0.8) * 10) / 10, code, log, files }
}
