import { LIMIT, PARTS, type Part } from './jobs'

/** 一份作业脚本要的东西。网页的表单和 sbatch 命令都从这里读，报错也只有这一份 */
export interface Spec {
  name: string
  part: Part
  nodes: number
  ntasks: number
  /** 每个进程几个核 */
  cpus: number
  /** 每个节点几张卡 */
  gpus: number
  /** 每个节点的内存，MB */
  mem: number
  /** 分钟 */
  limit: number
  out: string
  err: string
  /** 哪些事要发邮件 */
  mail: string[]
}
export class SbatchError extends Error {}
const fail = (...lines: string[]): never => {
  throw new SbatchError(lines.map((l) => `sbatch: error: ${l}`).join('\n'))
}
const refuse = (why: string) => fail(`Batch job submission failed: ${why}`)

const LONG: Record<string, string> = {
  'job-name': 'J', partition: 'p', nodes: 'N', ntasks: 'n', 'cpus-per-task': 'c', time: 't', output: 'o', error: 'e', gres: 'gres', gpus: 'gpus', mem: 'mem', 'mem-per-cpu': 'mem-per-cpu', 'ntasks-per-node': 'ntasks-per-node',
  'mail-type': 'mail-type', 'mail-user': 'mail-user', chdir: 'D', account: 'A', qos: 'q', array: 'a', exclusive: 'exclusive', export: 'export', comment: 'comment',
}
const FLAGS = new Set(['exclusive'])

/** 拆出选项，直到第一个不是选项的词 */
function options(words: string[], into: Record<string, string>): string[] {
  const a = [...words]
  while (a.length && /^-./.test(a[0])) {
    const w = a.shift()!
    const long = /^--([a-z][\w-]*)(?:=(.*))?$/.exec(w)
    const short = /^-([A-Za-z])(.*)$/.exec(w)
    const key = long ? LONG[long[1]] : short && Object.values(LONG).includes(short[1]) ? short[1] : undefined
    if (!key) throw new SbatchError(`sbatch: ${long ? `unrecognized option '${w.split('=')[0]}'` : `invalid option -- '${short![1]}'`}\nTry "sbatch --help" for more information`)
    if (FLAGS.has(key)) continue
    const v = (long ? long[2] : short![2]) || a.shift()
    if (!v) throw new SbatchError(`sbatch: option ${long ? `'--${long[1]}'` : 'requires an argument --'} ${long ? 'requires an argument' : `'${key}'`}\nTry "sbatch --help" for more information`)
    into[key] = v
  }
  return a
}
const words = (line: string) => (line.match(/"[^"]*"|'[^']*'|[^\s"'#][^\s"']*(?:"[^"]*"|'[^']*')?|#.*/g) ?? []).map((w) => w.replace(/["']/g, ''))

/** 脚本里写了什么就读出什么，不管合不合规。表单靠它显示 */
export function directives(script: string): Record<string, string> {
  const o: Record<string, string> = {}
  for (const line of script.split('\n').slice(1)) {
    if (line.trim() && !line.trim().startsWith('#')) break
    const m = /^#SBATCH\s+(.*)$/.exec(line)
    if (!m) continue
    try {
      options(words(m[1]).filter((w) => !w.startsWith('#')), o)
    } catch {
      /* 写错的那一行跳过 */
    }
  }
  return o
}

/** 5、5:30、1:00:00、1-12、1-12:30:00，返回分钟 */
export function minutes(text: string): number | null {
  const m = /^(?:(\d+)-)?(\d+)(?::(\d+))?(?::(\d+))?$/.exec(text)
  if (!m) return null
  const [, d, a, b, c] = m.map((x) => (x === undefined ? undefined : Number(x))) as (number | undefined)[]
  if (d !== undefined) return d * 1440 + a! * 60 + (b ?? 0) + (c ?? 0) / 60
  return c !== undefined ? a! * 60 + b! + c / 60 : a! + (b ?? 0) / 60
}
/** 90 → 01:30:00，2880 → 2-00:00:00 */
export function timeText(min: number) {
  const p = (n: number) => String(n).padStart(2, '0')
  const s = Math.round(min * 60)
  const d = Math.floor(s / 86400)
  return `${d ? d + '-' : ''}${p(Math.floor((s % 86400) / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}`
}
const megs = (text: string) => {
  const m = /^(\d+)([KMGT]?)B?$/i.exec(text)
  return m && Number(m[1]) * { K: 1 / 1024, '': 1, M: 1, G: 1024, T: 1048576 }[m[2].toUpperCase() as 'K']
}

/** 脚本开头的 #SBATCH，遇到第一条命令为止；命令行上写的盖过脚本里的。不合规就抛出 sbatch 的原话 */
export function read(script: string, argv: string[] = [], file = ''): { spec: Spec; rest: string[] } {
  if (!script.trim()) fail(`Batch script is empty!`)
  if (!/^#!/.test(script)) fail('This does not look like a batch script.  The first', 'line must start with #! followed by the path to an interpreter.', 'For instance: #!/bin/sh')
  if (/^#!.*\r/.test(script)) fail('Batch script contains DOS line breaks (\\r\\n)', 'instead of expected UNIX line breaks (\\n).')
  const o: Record<string, string> = {}
  for (const line of script.split('\n').slice(1)) {
    if (line.trim() && !line.trim().startsWith('#')) break
    const m = /^#SBATCH\s+(.*)$/.exec(line)
    if (m) options(words(m[1]).filter((w) => !w.startsWith('#')), o)
  }
  const rest = options(argv, o)
  const int = (k: string, long: string, d: number) => {
    if (o[k] === undefined) return d
    if (!/^\d+$/.test(o[k]) || +o[k] < 1) fail(`Invalid numeric value "${o[k]}" for ${long}.`)
    return +o[k]
  }

  if (o.a) refuse('Invalid job array specification')
  const part = PARTS.find((p) => p.name === (o.p ?? 'cpu-epyc')) ?? fail(`invalid partition specified: ${o.p}`, 'Batch job submission failed: Invalid partition name specified')
  if (part.name === 'legacy') refuse("User's group not permitted to use this partition")
  const [ntasks0, cpus, per] = [int('n', '--ntasks', 0), int('c', '--cpus-per-task', 1), int('ntasks-per-node', '--ntasks-per-node', 0)]
  const nodes = int('N', '--nodes', ntasks0 ? Math.max(1, Math.ceil((ntasks0 * cpus) / part.cpus)) : 1)
  const ntasks = ntasks0 || Math.max(1, per) * nodes

  let gpus = 0
  const gres = o.gres ?? (o.gpus && `gpu:${o.gpus}`)
  if (gres) {
    const m = /^gpu(?::(?:a100|A100))?(?::(\d+))?$/.exec(gres)
    if (!m) refuse('Invalid generic resource (gres) specification')
    gpus = Number(m![1] ?? 1)
  }
  if (part.name === 'gpu-a100' && !gpus) fail('gpu-a100 分区的作业要写明用几张卡，例如 --gres=gpu:1', 'Batch job submission failed: Unspecified error')

  let limit = Math.min(60, part.max ?? 60)
  if (o.t) {
    const t = minutes(o.t) ?? fail('Invalid --time specification')
    if (!t || t > part.max!) refuse('Requested time limit is invalid (missing or exceeds some limit)')
    limit = t
  }
  const each = Math.ceil(ntasks / nodes) * cpus
  let mem = each * 2048
  for (const k of ['mem', 'mem-per-cpu']) {
    if (!o[k]) continue
    const v = megs(o[k])
    if (!v) fail(`Invalid --${k} specification`)
    mem = k === 'mem' ? v! : v! * each
  }
  const have = PARTS.find((p) => p.name === part.name)!
  if (mem > have.mem) refuse('Memory required by task is not available')
  if (each > have.cpus || gpus > have.gpus || nodes > { 'cpu-epyc': 11, 'gpu-a100': 8, debug: 1, legacy: 0 }[part.name]) refuse('Requested node configuration is not available')
  // 超过每人上限的作业永远排不到，提交时就拦下来
  if (each * nodes > LIMIT.cpus || gpus * nodes > LIMIT.gpus) fail(each * nodes > LIMIT.cpus ? 'QOSMaxCpuPerUserLimit' : 'QOSMaxGRESPerUser', "Batch job submission failed: Job violates accounting/QOS policy (job submit limit, user's size and/or time limits)")

  const out = o.o ?? 'slurm-%j.out'
  return {
    spec: { name: (o.J ?? (file.split('/').pop() || 'sbatch')).slice(0, 60), part: part.name, nodes, ntasks, cpus, gpus, mem, limit, out, err: o.e ?? out, mail: (o['mail-type'] ?? '').toUpperCase().split(',').filter(Boolean) },
    rest,
  }
}

/** 改脚本里的一条 #SBATCH。value 为空则去掉这一行 */
export function setDirective(script: string, key: 'J' | 'p' | 'N' | 'n' | 'c' | 't' | 'gres', value: string): string {
  const long = Object.keys(LONG).find((k) => LONG[k] === key)!
  const re = new RegExp(`^#SBATCH\\s+(?:-${key}\\s*|--${long}[=\\s])(\\S+)`)
  const rows = script.split('\n')
  const at = rows.findIndex((r) => re.test(r))
  const line = `#SBATCH ${key.length > 1 ? `--${key}=${value}` : `-${key} ${value}`}`
  if (at >= 0) {
    if (!value) rows.splice(at, 1)
    else rows[at] = line + (/\s+#.*$/.exec(rows[at].slice(7))?.[0] ?? '')
  } else if (value) {
    let last = 0
    rows.forEach((r, i) => i < 40 && /^#(!|SBATCH)/.test(r) && (last = i))
    rows.splice(/^#!/.test(rows[0]) ? last + 1 : 0, 0, line)
  }
  return rows.join('\n')
}
/** %j %x %u %N 换成实际的值 */
export const outName = (pat: string, j: { id: number; name: string; node?: string }) =>
  pat.replace(/%(\d*)([jJxuNA%])/g, (_, w, k) => (k === '%' ? '%' : ({ j: String(j.id), J: String(j.id), A: String(j.id), x: j.name, u: 'pb26110204', N: j.node ?? '' } as Record<string, string>)[k].padStart(+w || 0, '0')))
