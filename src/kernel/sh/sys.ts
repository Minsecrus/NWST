import { FREESHELL } from './box'
import { CST, UTC, columns, pad, padEnd, parseDate, strftime, width, zone } from './fmt'
import { arith, unparse } from './parse'
import { SHELL_PID, Signal, type Ctx, type ShellImpl } from './shell'
import { CmdError, defs, getopt, isDir, lines, msg, need } from './util'
import { nano } from './nano'
import { python3 } from './python'
import { tmux } from './tmux'
import { VfsError } from './vfs'
import { vim } from './vim'

const tz = (c: Ctx, at: Date) => zone(c.sh.env.TZ, at)
const name = (s: string) => /^[A-Za-z_]\w*$/.test(s)

function cd(c: Ctx) {
  if (c.args.length > 1) {
    c.err('bash: cd: too many arguments')
    return 1
  }
  const { sh } = c
  const arg = c.args[0] ?? sh.env.HOME ?? sh.opts.home
  const to = arg === '-' ? sh.env.OLDPWD : arg
  if (to === undefined) {
    c.err('bash: cd: OLDPWD not set')
    return 1
  }
  const path = sh.path(to || '.')
  const st = sh.vfs.stat(path)
  try {
    if (!st) need(c, to)
    if (st!.type !== 'dir') throw new VfsError('Not a directory')
    // 没有 x 权限的目录进不去：试着看里面的 . 一眼
    const bit = sh.opts.user === 'root' ? 1 : (st!.owner === sh.opts.user ? st!.mode >> 6 : st!.mode) & 1
    if (!bit) throw new VfsError('Permission denied')
  } catch (e) {
    c.err(`bash: cd: ${arg}: ${msg(e)}`)
    return 1
  }
  sh.env.OLDPWD = sh.cwd
  sh.cwd = sh.env.PWD = path
  if (arg === '-') c.out(path)
}

function date(c: Ctx) {
  const plus = c.args.find((a) => a.startsWith('+'))
  c.args = c.args.filter((a) => a !== plus)
  const { o, rest } = getopt(c, 'ud:r:RI:', { utc: 'u', universal: 'u', date: 'd', reference: 'r', 'rfc-email': 'R', 'iso-8601': 'i', 'rfc-3339': '3' })
  if (rest.length) throw new CmdError(/^\d+$/.test(rest[0]) ? 'cannot set date: Operation not permitted' : `invalid date '${rest[0]}'`)
  const now = c.sh.now()
  let at = now
  if (o.r) at = need(c, o.r).mtime
  if (o.d !== undefined) {
    const d = parseDate(o.d, now, o.u ? UTC : tz(c, now))
    if (!d || Number.isNaN(d.getTime())) throw new CmdError(`invalid date '${o.d}'`)
    at = d
  }
  const z = o.u ? UTC : tz(c, at)
  const iso = o.i ?? o.I
  const fmt = plus ? plus.slice(1) : o.R ? '%a, %d %b %Y %H:%M:%S %z' : iso ? (/^s/.test(iso) ? '%FT%T%:z' : /^m/.test(iso) ? '%FT%R%:z' : '%F') : o['3'] ? (/^s/.test(o['3']) ? '%F %T%:z' : '%F') : '%a %b %e %H:%M:%S %Z %Y'
  c.out(strftime(fmt, at, z))
}

function cal(c: Ctx) {
  const now = new Date(c.sh.now().getTime() + CST.off * 60000)
  const today = [now.getUTCFullYear(), now.getUTCMonth() + 1, now.getUTCDate()]
  const monday = c.args.includes('-m')
  const nums = c.args.filter((a) => !a.startsWith('-'))
  if (nums.some((a) => !/^\d+$/.test(a))) throw new CmdError(`failed to parse timestamp or unknown month name: ${nums.find((a) => !/^\d+$/.test(a))}`)
  const [a, b] = nums.map(Number)
  const year = nums.length > 1 ? b : (a ?? today[0])
  if (nums.length > 1 && (a < 1 || a > 12)) throw new CmdError('illegal month value: use 1-12')
  if (year < 1 || year > 9999) throw new CmdError('illegal year value: use positive integer')
  const month = (m: number, title: string) => {
    const first = new Date(Date.UTC(year, m - 1, 1))
    first.setUTCFullYear(year)
    const lead = (first.getUTCDay() + (monday ? 6 : 0)) % 7
    const days = new Date(Date.UTC(year, m, 0)).getUTCDate()
    const cells = [...Array(lead).fill('  '), ...Array.from({ length: days }, (_, i) => (c.tty && today[0] === year && today[1] === m && today[2] === i + 1 ? `\x1b[1;32m${pad(i + 1, 2, ' ')}\x1b[0m` : pad(i + 1, 2, ' ')))]
    const rows = Array.from({ length: 6 }, (_, r) => padEnd(cells.slice(r * 7, r * 7 + 7).join(' '), 20))
    const head = ' '.repeat(Math.max(0, Math.floor((20 - title.length) / 2))) + title
    return [padEnd(head, 20), monday ? 'Mo Tu We Th Fr Sa Su' : 'Su Mo Tu We Th Fr Sa', ...rows]
  }
  const label = (m: number) => strftime('%B', new Date(Date.UTC(2000, m - 1, 1)), UTC)
  if (nums.length === 1) {
    c.out(' '.repeat(30) + year)
    for (let q = 0; q < 4; q++) {
      const ms = [1, 2, 3].map((k) => month(q * 3 + k, label(q * 3 + k)))
      c.out('\n' + ms[0].map((_, i) => ms.map((x) => x[i]).join('  ').trimEnd()).join('\n').trimEnd())
    }
    return
  }
  const m = nums.length ? a : today[1]
  c.out(month(m, `${label(m)} ${year}`).map((l) => l.trimEnd()).join('\n').trimEnd())
}

/** test、[、[[ 的判断 */
export function testExpr(sh: ShellImpl, a: string[]): boolean {
  let p = 0
  const st = (n: string) => sh.vfs.stat(sh.path(n))
  const can = (n: string, bit: number) => {
    const s = st(n)
    if (!s) return false
    if (sh.opts.user === 'root') return bit !== 1 || s.type === 'dir' || !!(s.mode & 0o111)
    return !!((s.owner === sh.opts.user ? s.mode >> 6 : s.mode) & bit)
  }
  const num = (s: string) => {
    if (!/^\s*-?\d+\s*$/.test(s)) throw new CmdError(`${s}: integer expression expected`, 2)
    return Number(s)
  }
  const two: Record<string, (x: string, y: string) => boolean> = {
    '=': (x, y) => x === y, '==': (x, y) => x === y, '!=': (x, y) => x !== y, '<': (x, y) => x < y, '>': (x, y) => x > y,
    '-eq': (x, y) => num(x) === num(y), '-ne': (x, y) => num(x) !== num(y), '-lt': (x, y) => num(x) < num(y), '-le': (x, y) => num(x) <= num(y), '-gt': (x, y) => num(x) > num(y), '-ge': (x, y) => num(x) >= num(y),
    '-nt': (x, y) => (st(x)?.mtime.getTime() ?? 0) > (st(y)?.mtime.getTime() ?? 0), '-ot': (x, y) => (st(x)?.mtime.getTime() ?? 0) < (st(y)?.mtime.getTime() ?? 0),
  }
  const one: Record<string, (x: string) => boolean> = {
    '-n': (x) => x !== '', '-z': (x) => x === '', '-e': (x) => !!st(x), '-a': (x) => !!st(x), '-f': (x) => st(x)?.type === 'file', '-d': (x) => st(x)?.type === 'dir',
    '-s': (x) => (st(x)?.size ?? 0) > 0, '-r': (x) => can(x, 4), '-w': (x) => can(x, 2), '-x': (x) => can(x, 1), '-L': () => false, '-h': () => false, '-O': (x) => st(x)?.owner === sh.opts.user, '-t': () => true, '-o': (x) => sh.flags.has({ errexit: 'e', nounset: 'u', xtrace: 'x', pipefail: 'pipefail' }[x] ?? x),
  }
  const prim = (): boolean => {
    if (a[p] === '!' && a.length - p > 1) return p++, !prim()
    if (a[p] === '(') {
      p++
      const v = or()
      if (a[p++] !== ')') throw new CmdError("`)' expected", 2)
      return v
    }
    const op = a[p + 1]
    if (op !== undefined && Object.hasOwn(two, op) && a[p + 2] !== undefined) return (p += 3), two[op](a[p - 3], a[p - 1])
    if (Object.hasOwn(one, a[p]) && a[p + 1] !== undefined) return (p += 2), one[a[p - 2]](a[p - 1])
    return a[p++] !== ''
  }
  const and = (): boolean => {
    let v = prim()
    while (a[p] === '-a' || a[p] === '&&') v = (p++, prim()) && v
    return v
  }
  const or = (): boolean => {
    let v = and()
    while (a[p] === '-o' || a[p] === '||') v = (p++, and()) || v
    return v
  }
  if (!a.length) return false
  const v = or()
  if (p < a.length) throw new CmdError(a.length === 2 ? `${a[0]}: unary operator expected` : 'too many arguments', 2)
  return v
}

const TRAIN = `
      ====        ________                ___________
  _D _|  |_______/        \\__I_I_____===__|_________|
   |(_)---  |   H\\________/ |   |        =|___ ___|
   /     |  |   H  |  |     |   |         ||_| |_||
  |      |  |   H  |__--------------------| [___] |
  | ________|___H__/__|_____/[][]~\\_______|       |
  |/ |   |-----------I_____I [][] []  D   |=======|__
__/ =| o |=-O=====O=====O=====O \\ ____Y___________|__
 |/-=|___|=    ||    ||    ||    |_____/~\\___/
  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/`.slice(1).split('\n')

const FORTUNES = [
  'There are only two hard things in Computer Science: cache invalidation and naming things.\n                -- Phil Karlton',
  'Premature optimization is the root of all evil.\n                -- Donald Knuth',
  'Talk is cheap. Show me the code.\n                -- Linus Torvalds',
  'Simplicity is prerequisite for reliability.\n                -- Edsger W. Dijkstra',
  'Testing shows the presence, not the absence of bugs.\n                -- Edsger W. Dijkstra',
  'Controlling complexity is the essence of computer programming.\n                -- Brian Kernighan',
  '路漫漫其修远兮，吾将上下而求索。\n                ——屈原',
  '纸上得来终觉浅，绝知此事要躬行。\n                ——陆游',
  '学而不思则罔，思而不学则殆。\n                ——《论语》',
]

function lookup(c: Ctx, n: string): string | null {
  const { sh } = c
  if (n.includes('/')) return isDir(c, n) || !sh.vfs.stat(sh.path(n)) ? null : n
  return sh.has(n) ? (BUILTIN.has(n) ? '' : `/usr/bin/${n}`) : null
}
export const BUILTIN = new Set('cd pwd exit logout export unset alias unalias source . type history help echo printf read test [ true false : set let shift return break continue local declare typeset readonly eval exec wait umask kill jobs fg bg disown trap ulimit pushd popd dirs command builtin hash getopts mapfile readarray shopt times bind'.split(' '))
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', 'function', 'select', 'time', '[[', '{', '}', '!'])
const FLAGS: Record<string, string> = { errexit: 'e', nounset: 'u', xtrace: 'x', noglob: 'f', pipefail: 'pipefail', noclobber: 'C', verbose: 'v', vi: 'vi', emacs: 'emacs' }
const box = (c: Ctx) => c.sh.opts.box ?? FREESHELL
/** pushd 那一叠目录，家目录写成 ~ */
const stack = (c: Ctx) => [c.sh.cwd, ...c.sh.dirs].map((d) => (d === c.sh.opts.home ? '~' : d.startsWith(c.sh.opts.home + '/') ? '~' + d.slice(c.sh.opts.home.length) : d)).join(' ')
const SIGNALS = ['', 'HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT', 'CHLD', 'CONT', 'STOP', 'TSTP', 'TTIN', 'TTOU', 'URG', 'XCPU', 'XFSZ', 'VTALRM', 'PROF', 'WINCH', 'IO', 'PWR', 'SYS']
export const signalNo = (s: string) => (/^\d+$/.test(s) ? Number(s) : SIGNALS.indexOf(s.toUpperCase().replace(/^SIG/, '')))
/** %1、%%、%+ 或 pid → 后台任务 */
const jobOf = (c: Ctx, s: string) => {
  const js = c.sh.jobs
  if (/^\d+$/.test(s)) return js.find((j) => j.pid === Number(s))
  if (s === '%%' || s === '%+' || s === '%') return js[js.length - 1]
  if (s === '%-') return js[js.length - 2]
  if (/^%\d+$/.test(s)) return js.find((j) => j.n === Number(s.slice(1)))
  return s[0] === '%' ? js.find((j) => j.text.startsWith(s.slice(1))) : undefined
}
/** 给进程发信号。返回报错，成功为 null */
export function sendSignal(c: Ctx, target: string, sig: number): string | null {
  const j = jobOf(c, target)
  if (j) {
    if (sig && ![18, 19, 20].includes(sig)) j.sh.killed = sig
    return null
  }
  if (target[0] === '%') return `${target}: no such job`
  const pid = Number(target)
  if (!Number.isInteger(pid)) return `${target}: arguments must be process or job IDs`
  if (pid === SHELL_PID || pid === SHELL_PID - 26) {
    if (sig === 9 || sig === 1 || (sig === 15 && pid !== SHELL_PID)) throw new Signal('exit', 128 + sig)
    return null
  }
  const other = pid === 1 || box(c).procs.some((p) => p.pid === pid)
  if (other && c.sh.opts.user !== 'root') return `(${pid}) - Operation not permitted`
  if (other) return null
  return `(${pid}) - No such process`
}

export const sys = defs({
  cd,
  date,
  cal,
  ncal: cal,
  pwd: (c) => c.out(c.sh.cwd),
  exit(c) {
    if (c.args[0] && !/^-?\d+$/.test(c.args[0])) {
      c.err(`bash: exit: ${c.args[0]}: numeric argument required`)
      throw new Signal('exit', 2)
    }
    throw new Signal('exit', c.args[0] ? Number(c.args[0]) & 255 : c.sh.status)
  },
  logout: (c) => {
    throw new Signal('exit', c.sh.status)
  },
  return: (c) => {
    throw new Signal('return', c.args[0] ? Number(c.args[0]) & 255 : c.sh.status)
  },
  break: (c) => {
    throw new Signal('break', Number(c.args[0] ?? 1))
  },
  continue: (c) => {
    throw new Signal('continue', Number(c.args[0] ?? 1))
  },
  true: () => 0,
  ':': () => 0,
  false: () => 1,
  async wait(c) {
    const js = c.args.length ? c.args.map((a) => jobOf(c, a)).filter((j) => !!j) : [...c.sh.jobs]
    for (const j of js) while (j.state === 'Running') await c.io.sleep(80)
    const code = js[js.length - 1]?.code ?? (c.args.length ? 127 : 0)
    if (c.args.length && !js.length) c.err(`bash: wait: pid ${c.args[0]} is not a child of this shell`)
    return code
  },
  jobs(c) {
    const js = c.sh.jobs
    js.forEach((j, i) => c.out(c.args.includes('-p') ? String(j.pid) : `[${j.n}]${i === js.length - 1 ? '+' : i === js.length - 2 ? '-' : ' '}  ${c.args.includes('-l') ? j.pid + ' ' : ''}${j.state.padEnd(24)}${j.text}${j.state === 'Running' ? ' &' : ''}`))
    if (js.some((j) => j.state !== 'Running')) c.sh.reap(c.io, true)
  },
  async fg(c) {
    const j = jobOf(c, c.args[0] ?? '%%')
    if (!j) return c.err(`bash: fg: ${c.args[0] ?? 'current'}: no such job`), 1
    c.out(j.text)
    try {
      while (j.state === 'Running') await c.io.sleep(80)
    } catch (e) {
      j.sh.killed = 2
      throw e
    } finally {
      c.sh.jobs = c.sh.jobs.filter((x) => x !== j)
    }
    return j.code
  },
  bg(c) {
    const j = jobOf(c, c.args[0] ?? '%%')
    if (!j) return c.err(`bash: bg: ${c.args[0] ?? 'current'}: no such job`), 1
    c.err(`bash: bg: job ${j.n} already in background`)
  },
  disown(c) {
    c.sh.jobs = c.args.length ? c.sh.jobs.filter((j) => !c.args.some((a) => jobOf(c, a) === j)) : c.sh.jobs.slice(0, -1)
  },
  kill(c) {
    let sig = 15
    const to: string[] = []
    for (let i = 0; i < c.args.length; i++) {
      const a = c.args[i]
      if (a === '-l' || a === '-L') {
        if (c.args[i + 1]) return c.out(SIGNALS[Number(c.args[i + 1]) & 127] ?? String(signalNo(c.args[i + 1])))
        const all = SIGNALS.slice(1).map((n, k) => `${pad(k + 1, 2, ' ')}) SIG${n}`)
        return c.out(Array.from({ length: Math.ceil(all.length / 5) }, (_, r) => all.slice(r * 5, r * 5 + 5).map((x) => x.padEnd(15)).join('').trimEnd()).join('\n'))
      }
      if (a === '-s' || a === '-n') sig = signalNo(c.args[++i] ?? '')
      else if (/^-\w/.test(a) && !to.length) sig = signalNo(a.slice(1))
      else if (a !== '--') to.push(a)
      if (sig < 0 || sig >= 65) return c.err(`bash: kill: ${a.replace(/^-/, '')}: invalid signal specification`), 1
    }
    if (!to.length) {
      c.err('kill: usage: kill [-s sigspec | -n signum | -sigspec] pid | jobspec ... or kill -l [sigspec]')
      return 2
    }
    let code = 0
    for (const t of to) {
      const why = sendSignal(c, t, sig)
      if (why) c.err(`bash: kill: ${why}`), (code = 1)
    }
    return code
  },
  trap(c) {
    const { traps } = c.sh
    if (!c.args.length || c.args[0] === '-p') return [...traps].forEach(([k, v]) => c.out(`trap -- '${v}' ${k === 'EXIT' ? k : 'SIG' + k}`))
    if (c.args[0] === '-l') return c.sh.exec(['kill', '-l'], c.fds)
    const [what, ...on] = c.args[0] === '--' ? c.args.slice(1) : c.args
    for (const s of on.length ? on : [what]) {
      const k = /^(0|EXIT)$/i.test(s) ? 'EXIT' : (SIGNALS[signalNo(s)] ?? (/^(ERR|DEBUG|RETURN)$/i.test(s) ? s.toUpperCase() : ''))
      if (!k) return c.err(`bash: trap: ${s}: invalid signal specification`), 1
      if (what === '-' || !on.length) traps.delete(k)
      else traps.set(k, what)
    }
  },
  ulimit(c) {
    const all: [string, string, string][] = [['core file size', '(blocks, -c)', '0'], ['data seg size', '(kbytes, -d)', 'unlimited'], ['file size', '(blocks, -f)', 'unlimited'], ['open files', '(-n)', '1024'], ['stack size', '(kbytes, -s)', '8192'], ['cpu time', '(seconds, -t)', 'unlimited'], ['max user processes', '(-u)', '48'], ['virtual memory', '(kbytes, -v)', 'unlimited']]
    const f = c.args.find((a) => /^-[a-zA-Z]+$/.test(a) && !/^-[SH]$/.test(a))
    if (f === '-a') return c.out(all.map(([n, u, v]) => `${n.padEnd(20)} ${u.padStart(15)} ${v}`).join('\n'))
    const row = all.find(([, u]) => u.includes(f ?? '-f'))
    if (!row) return c.err(`bash: ulimit: ${f}: invalid option`), 2
    const to = c.args.find((a) => !a.startsWith('-'))
    if (to === undefined) return c.out(row[2])
    if (row[2] !== 'unlimited' && (to === 'unlimited' || Number(to) > Number(row[2]))) return c.err(`bash: ulimit: ${row[0]}: cannot modify limit: Operation not permitted`), 1
  },
  async pushd(c) {
    const { sh } = c
    const to = c.args[0]
    if (to === undefined || /^[+-]\d+$/.test(to)) {
      if (!sh.dirs.length) return c.err('bash: pushd: no other directory'), 1
      const all = [sh.cwd, ...sh.dirs]
      const n = to === undefined ? 1 : to[0] === '+' ? Number(to.slice(1)) : all.length - 1 - Number(to.slice(1))
      const turned = to === undefined ? [all[1], all[0], ...all.slice(2)] : [...all.slice(n), ...all.slice(0, n)]
      if (await sh.exec(['cd', turned[0]], c.fds)) return 1
      sh.dirs = turned.slice(1)
      return c.out(stack(c))
    }
    const from = sh.cwd
    if (await sh.exec(['cd', to], c.fds)) return 1
    sh.dirs = [from, ...sh.dirs]
    c.out(stack(c))
  },
  async popd(c) {
    const { sh } = c
    if (!sh.dirs.length) return c.err('bash: popd: directory stack empty'), 1
    const [to, ...rest] = sh.dirs
    if (await sh.exec(['cd', to], c.fds)) return 1
    sh.dirs = rest
    c.out(stack(c))
  },
  dirs(c) {
    if (c.args.includes('-c')) return void (c.sh.dirs = [])
    c.out(c.args.includes('-v') ? stack(c).split(' ').map((d, i) => `${pad(i, 2, ' ')}  ${d}`).join('\n') : stack(c))
  },
  set(c) {
    const { sh } = c
    if (!c.args.length) return c.out(Object.entries(sh.env).filter(([k]) => /^\w+$/.test(k)).sort().map(([k, v]) => `${k}=${/^[\w./:@%+,-]*$/.test(v) ? v : `'${v}'`}`).join('\n'))
    for (let i = 0; i < c.args.length; i++) {
      const a = c.args[i]
      if (a === '--') return void (sh.args = [sh.args[0], ...c.args.slice(i + 1)])
      if (a === '-o' || a === '+o') {
        const n = c.args[++i]
        if (!n) return c.out(Object.entries(FLAGS).map(([k, f]) => `${k.padEnd(15)}\t${sh.flags.has(f) ? 'on' : 'off'}`).join('\n'))
        if (!FLAGS[n]) return c.err(`bash: set: ${n}: invalid option name`), 2
        if (a === '-o') sh.flags.add(FLAGS[n])
        else sh.flags.delete(FLAGS[n])
      } else if (/^[-+][a-zA-Z]+$/.test(a)) {
        // set -euo pipefail 里的 o 要带走后面那个词
        for (const f of a.slice(1)) {
          if (f === 'o') c.args.splice(i + 1, 0, a[0] + 'o')
          else if (a[0] === '-') sh.flags.add(f)
          else sh.flags.delete(f)
        }
      } else return void (sh.args = [sh.args[0], ...c.args.slice(i)])
    }
  },
  shopt: () => 0,
  bind: () => 0,
  hash: () => 0,
  times: (c) => c.out('0m0.021s 0m0.008s\n0m0.034s 0m0.012s'),
  getopts(c) {
    const [spec, name, ...rest] = c.args
    if (!name) return c.err('getopts: usage: getopts optstring name [arg ...]'), 2
    const { sh } = c
    const args = rest.length ? rest : sh.args.slice(1)
    const [at, sub] = (sh.env.OPTIND ?? '1').split('.').map(Number)
    const a = args[at - 1]
    if (!a || !/^-./.test(a) || a === '--') return sh.set(name, '?'), 1
    const f = a[(sub || 0) + 1]
    const i = spec.indexOf(f)
    const more = a.length > (sub || 0) + 2
    const next = () => sh.set('OPTIND', more ? `${at}.${(sub || 0) + 1}` : String(at + 1))
    if (i < 0 || f === ':') {
      next()
      sh.set(name, '?')
      if (spec[0] === ':') sh.set('OPTARG', f)
      else c.err(`${sh.args[0]}: illegal option -- ${f}`)
      return
    }
    if (spec[i + 1] !== ':') return next(), sh.set(name, f)
    const v = more ? a.slice((sub || 0) + 2) : args[at]
    sh.set('OPTIND', String(at + (more ? 1 : 2)))
    if (v === undefined) {
      sh.set(name, spec[0] === ':' ? ':' : '?')
      if (spec[0] !== ':') c.err(`${sh.args[0]}: option requires an argument -- ${f}`)
      return
    }
    sh.set('OPTARG', v)
    sh.set(name, f)
  },
  mapfile(c) {
    const n = c.args.filter((a) => !a.startsWith('-'))[0] ?? 'MAPFILE'
    const strip = c.args.includes('-t')
    c.sh.arrays.set(n, { assoc: false, v: new Map(lines(c.stdin).map((l, i) => [String(i), strip ? l : l + '\n'])) })
  },
  readarray: (c) => c.sh.exec(['mapfile', ...c.args], c.fds),
  async read(c) {
    const { sh } = c
    const names: string[] = []
    let [prompt, raw, secret, arr, count] = ['', false, false, '', 0]
    for (let i = 0; i < c.args.length; i++) {
      const a = c.args[i]
      const m = /^-([a-z]+)(.*)$/.exec(a)
      if (!m) names.push(a)
      else
        for (let j = 1; j < a.length; j++) {
          const f = a[j]
          if (f === 'r') raw = true
          else if (f === 's') secret = true
          else if (f === 'e') continue
          else if ('ptnadu'.includes(f)) {
            const v = a.slice(j + 1) || (c.args[++i] ?? '')
            if (f === 'p') prompt = v
            if (f === 'a') arr = v
            if (f === 'n') count = Number(v)
            break
          } else return c.err(`bash: read: -${f}: invalid option`), 2
        }
    }
    let l = await sh.readLine(c.fds, prompt, secret)
    if (l === null) {
      for (const n of names) sh.set(n, '')
      return 1
    }
    if (count) l = l.slice(0, count)
    if (!raw) {
      while (l.endsWith('\\')) l = l.slice(0, -1) + ((await sh.readLine(c.fds, '> ')) ?? '')
      l = l.replace(/\\(.)/g, '$1')
    }
    const ifs = sh.env.IFS ?? ' \t\n'
    const sep = new RegExp(`[${ifs.replace(/[\\\]^-]/g, '\\$&') || '\\0'}]${/\s/.test(ifs) ? '+' : ''}`)
    if (arr) return void sh.arrays.set(arr, { assoc: false, v: new Map(l.trim().split(sep).filter(Boolean).map((x, i) => [String(i), x])) })
    if (!names.length) return sh.set('REPLY', l)
    let rest = /\s/.test(ifs) ? l.trim() : l
    names.forEach((n, i) => {
      const m = i < names.length - 1 ? sep.exec(rest) : null
      sh.set(n, m ? rest.slice(0, m.index) : rest)
      rest = m ? rest.slice(m.index + m[0].length) : i < names.length - 1 ? '' : rest
    })
  },
  umask: (c) => (c.args.length ? undefined : c.out('0022')),
  shift(c) {
    const n = Number(c.args[0] ?? 1)
    if (n > c.sh.args.length - 1) return 1
    c.sh.args = [c.sh.args[0], ...c.sh.args.slice(1 + n)]
  },
  let(c) {
    let v = 0
    for (const a of c.args) v = arith(a, c.sh.getVar, c.sh.setVar)
    return v ? 0 : 1
  },
  eval: (c) => c.sh.source(c.args.join(' '), c.fds),
  exec: (c) => (c.args.length ? c.sh.exec(c.args, c.fds) : 0),
  '.': (c) => c.sh.exec(['source', ...c.args], c.fds),
  async source(c) {
    if (!c.args.length) {
      c.err('bash: source: filename argument required')
      return 2
    }
    const keep = c.sh.args
    try {
      if (c.args.length > 1) c.sh.args = [keep[0], ...c.args.slice(1)]
      return await c.sh.source(c.sh.vfs.read(c.sh.path(c.args[0])), c.fds)
    } catch (e) {
      if (e instanceof Signal && e.kind === 'return') return e.n
      c.err(`bash: ${c.args[0]}: ${msg(e)}`)
      return 1
    } finally {
      c.sh.args = keep
    }
  },
  sh: (c) => c.sh.exec(['bash', ...c.args], c.fds),
  async bash(c) {
    const flags = c.args.filter((a) => /^-[a-z]+$/.test(a)).join('')
    const at = c.args.findIndex((a) => !a.startsWith('-'))
    if (c.args.includes('--version')) return c.out(`GNU bash, version ${box(c).bash}`)
    const pre = (['e', 'x', 'u'] as const).filter((f) => flags.includes(f)).map((f) => `set -${f}; `).join('')
    if (flags.includes('c')) {
      if (at < 0) return c.err('bash: -c: option requires an argument'), 2
      return c.sh.runScript(pre + c.args[at], c.args[at + 1] ?? 'bash', c.args.slice(at + 2), c.fds)
    }
    if (flags.includes('n') && at >= 0) {
      const { parse } = await import('./parse')
      try {
        parse(c.sh.vfs.read(c.sh.path(c.args[at])))
        return 0
      } catch (e) {
        c.err(`${c.args[at]}: ${(e as Error).message}`)
        return 2
      }
    }
    if (at < 0) {
      if (!c.term || !c.fds.feed.tty) return c.sh.runScript(pre + c.stdin, 'bash', [], c.fds)
      // 再开一层交互的 shell，exit 只退掉这一层
      const kid = c.sh.fork()
      await kid.session(c.fds.io)
      return kid.status
    }
    let text: string
    try {
      text = c.sh.vfs.read(c.sh.path(c.args[at]))
    } catch (e) {
      c.err(`bash: ${c.args[at]}: ${msg(e)}`)
      return 127
    }
    return c.sh.runScript(pre + text, c.args[at], c.args.slice(at + 1), c.fds)
  },
  async time(c) {
    const t0 = Date.now()
    const code = c.args.length ? await c.sh.exec(c.args, c.fds) : 0
    const s = (Date.now() - t0) / 1000
    c.err(`\nreal\t0m${s.toFixed(3)}s\nuser\t0m${(s * 0.6).toFixed(3)}s\nsys\t0m${(s * 0.1).toFixed(3)}s`)
    return code
  },
  test: (c) => {
    try {
      return testExpr(c.sh, c.args) ? 0 : 1
    } catch (e) {
      c.err(`bash: test: ${msg(e)}`)
      return 2
    }
  },
  '[': (c) => {
    if (c.args[c.args.length - 1] !== ']') {
      c.err("bash: [: missing `]'")
      return 2
    }
    try {
      return testExpr(c.sh, c.args.slice(0, -1)) ? 0 : 1
    } catch (e) {
      c.err(`bash: [: ${msg(e)}`)
      return 2
    }
  },
  env(c) {
    const args = [...c.args]
    const keep = { ...c.sh.env }
    const extra: Record<string, string> = {}
    while (args.length && (args[0].startsWith('-') || /^\w+=/.test(args[0]))) {
      const a = args.shift()!
      const m = /^(\w+)=(.*)$/s.exec(a)
      if (m) extra[m[1]] = m[2]
    }
    if (!args.length) {
      const out = Object.entries({ ...c.sh.env, ...extra, PWD: c.sh.cwd }).filter(([k]) => !c.sh.locals.has(k))
      c.out([...out.map(([k, v]) => `${k}=${v}`), '_=/usr/bin/env'].join('\n'))
      return
    }
    c.sh.env = { ...c.sh.env, ...extra }
    return c.sh.exec(args, c.fds).finally(() => (c.sh.env = keep))
  },
  printenv(c) {
    if (!c.args.length) return c.sh.exec(['env'], c.fds)
    const hit = c.args.filter((a) => a in c.sh.env && !c.sh.locals.has(a))
    hit.forEach((a) => c.out(c.sh.env[a]))
    return hit.length === c.args.length ? 0 : 1
  },
  unset(c) {
    for (const a of c.args.filter((x) => !x.startsWith('-'))) {
      const m = /^(\w+)\[(.+)\]$/.exec(a)
      if (m) {
        c.sh.arrays.get(m[1])?.v.delete(m[2])
        continue
      }
      if (c.sh.readonly.has(a)) return c.err(`bash: unset: ${a}: cannot unset: readonly variable`), 1
      delete c.sh.env[a]
      c.sh.arrays.delete(a)
      c.sh.locals.delete(a)
      c.sh.funcs.delete(a)
    }
  },
  alias(c) {
    const show = (k: string) => c.out(`alias ${k}='${c.sh.aliases.get(k)}'`)
    if (!c.args.length) return [...c.sh.aliases.keys()].sort().forEach(show)
    let code = 0
    for (const a of c.args) {
      const [k, v] = a.split(/=(.*)/s)
      if (v !== undefined) c.sh.aliases.set(k, v)
      else if (c.sh.aliases.has(k)) show(k)
      else {
        c.err(`bash: alias: ${k}: not found`)
        code = 1
      }
    }
    return code
  },
  unalias(c) {
    if (c.args[0] === '-a') return c.sh.aliases.clear()
    for (const a of c.args)
      if (!c.sh.aliases.delete(a)) {
        c.err(`bash: unalias: ${a}: not found`)
        return 1
      }
  },
  which(c) {
    let code = 0
    for (const a of c.args.filter((x) => !x.startsWith('-'))) {
      const p = lookup(c, a)
      if (p) c.out(p)
      else code = 1
    }
    return code
  },
  type(c) {
    let code = 0
    for (const a of c.args.filter((x) => !x.startsWith('-'))) {
      const p = lookup(c, a)
      if (c.sh.aliases.has(a)) c.out(`${a} is aliased to \`${c.sh.aliases.get(a)}'`)
      else if (KEYWORDS.has(a)) c.out(`${a} is a shell keyword`)
      else if (c.sh.funcs.has(a)) c.out(`${a} is a function\n${unparse({ k: 'func', name: a, body: c.sh.funcs.get(a)!, redirs: [] })}`)
      else if (p === '') c.out(`${a} is a shell builtin`)
      else if (p) c.out(`${a} is ${p}`)
      else {
        c.err(`bash: type: ${a}: not found`)
        code = 1
      }
    }
    return code
  },
  builtin: (c) => (c.args.length ? c.sh.exec(c.args, c.fds) : 0),
  command: (c) => (c.args[0] === '-v' ? c.sh.exec(['which', ...c.args.slice(1)], c.fds) : c.args.length ? c.sh.exec(c.args, c.fds) : 0),
  whoami: (c) => c.out(c.sh.opts.user),
  logname: (c) => c.out(c.sh.opts.user),
  id(c) {
    const { o, rest } = getopt(c, 'ugnGr', { user: 'u', group: 'g', name: 'n', groups: 'G' })
    const who = rest[0] ?? c.sh.opts.user
    let known = who === 'root' || who === c.sh.opts.user
    try {
      known ||= new RegExp(`^${who}:`, 'm').test(c.sh.vfs.read('/etc/passwd'))
    } catch {
      /* 没有 passwd 就只认自己和 root */
    }
    if (!known) throw new CmdError(`‘${who}’: no such user`)
    const [uid, gid, group] = [c.sh.uid(who), c.sh.gid(who), c.sh.group(who)]
    if (o.u) return c.out(o.n ? who : String(uid))
    if (o.g || o.G) return c.out(o.n ? group : String(gid))
    c.out(`uid=${uid}(${who}) gid=${gid}(${group}) groups=${gid}(${group})`)
  },
  groups: (c) => c.out(c.sh.group(c.sh.opts.user)),
  users: (c) => c.out([...box(c).logins.map((l) => l[0]), c.sh.opts.user].sort().join(' ')),
  hostname(c) {
    if (c.args[0] === '-I' || c.args[0] === '-i') return c.out(box(c).ip + (c.args[0] === '-I' ? ' ' : ''))
    if (c.args[0] === '-f') return c.out(c.sh.opts.host === 'freeshell' ? 'shell.lug.nwst.edu.cn' : c.sh.opts.host)
    if (c.args[0] && !c.args[0].startsWith('-')) throw new CmdError('you must be root to change the host name')
    c.out(c.sh.opts.host)
  },
  uname(c) {
    const { o } = getopt(c, 'asnrvmpio', { all: 'a', 'kernel-name': 's', nodename: 'n', 'kernel-release': 'r', 'kernel-version': 'v', machine: 'm', 'operating-system': 'o' })
    const f: [string, string][] = [['s', 'Linux'], ['n', c.sh.opts.host], ['r', box(c).release], ['v', box(c).version], ['m', 'x86_64'], ['o', 'GNU/Linux']]
    const pick = f.filter(([k]) => o.a || o[k])
    c.out((pick.length ? pick : f.slice(0, 1)).map(([, v]) => v).join(' '))
  },
  arch: (c) => c.out('x86_64'),
  nproc: (c) => c.out(String(box(c).cpus)),
  history(c) {
    if (c.args[0] === '-c') {
      c.sh.history.length = 0
      return
    }
    if (c.args[0] === '-d') return void c.sh.history.splice(Number(c.args[1]) - 1, 1)
    if (/^-[awrn]$/.test(c.args[0] ?? '')) return
    const h = c.sh.history
    const n = c.args[0] === undefined ? h.length : Number(c.args[0])
    if (!Number.isInteger(n) || n < 0) {
      c.err(`bash: history: ${c.args[0]}: numeric argument required`)
      return 1
    }
    const from = Math.max(0, h.length - n)
    if (h.length > from) c.out(h.slice(from).map((l, i) => `${pad(from + i + 1, 5, ' ')}  ${l}`).join('\n'))
  },
  clear: (c) => c.io.clear(),
  reset: (c) => c.io.clear(),
  async sleep(c) {
    if (!c.args.length) throw new CmdError("missing operand\nTry 'sleep --help' for more information.")
    let s = 0
    for (const a of c.args) {
      const m = /^(\d*\.?\d+)([smhd]?)$/.exec(a)
      if (!m) throw new CmdError(`invalid time interval '${a}'\nTry 'sleep --help' for more information.`)
      s += Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]!
    }
    await c.io.sleep(s * 1000)
  },
  tmux,
  python3: (c) => python3(c),
  pip(c) {
    if (c.args[0] === '--version' || c.args[0] === '-V') return c.out('pip 23.0.1 from /usr/lib/python3/dist-packages/pip (python 3.11)')
    if (c.args[0] === 'list') return c.out('Package    Version\n---------- -------\npip        23.0.1\nsetuptools 66.1.1\nwheel      0.38.4')
    if (c.args[0] === 'config') return
    if (c.args[0] === 'install' || c.args[0] === 'uninstall')
      return c.err('error: externally-managed-environment\n\n× This environment is externally managed\n╰─> To install Python packages system-wide, try apt install\n    python3-xyz, where xyz is the package you are trying to\n    install.\n\nnote: If you believe this is a mistake, please contact your Python installation or OS distribution provider.'), 1
    c.out('\nUsage:\n  pip <command> [options]\n\nCommands:\n  install                     Install packages.\n  list                        List installed packages.')
  },
  pip3: (c) => c.sh.exec(['pip', ...c.args], c.fds),
  vim: (c) => vim(c),
  vi: (c) => vim(c),
  view: (c) => vim(c, 'view'),
  nano,
  editor: nano,
  pico: nano,
  async sl(c) {
    const cols = 72
    if (!c.tty) return c.out(TRAIN.join('\n'))
    for (let x = cols; x > -54 && !c.io.closed; x -= 4) {
      c.io.clear()
      c.io.write(TRAIN.map((l) => (x >= 0 ? ' '.repeat(x) + l : l.slice(-x)).slice(0, cols)).join('\n') + '\n')
      await c.io.sleep(90)
    }
    c.io.clear()
  },
  fortune: (c) => c.out(FORTUNES[Math.floor(Math.random() * FORTUNES.length)]),
  cowsay(c) {
    const text = lines(c.args.join(' ') || c.stdin)
    const w = Math.max(0, ...text.map(width))
    const n = text.length
    const side = (i: number) => (n === 1 ? '<>' : i === 0 ? '/\\' : i === n - 1 ? '\\/' : '||')
    c.out([` ${'_'.repeat(w + 2)}`, ...text.map((l, i) => `${side(i)[0]} ${padEnd(l, w)} ${side(i)[1]}`), ` ${'-'.repeat(w + 2)}`, '        \\   ^__^', '         \\  (oo)\\_______', '            (__)\\       )\\/\\', '                ||----w |', '                ||     ||'].join('\n'))
  },
  help(c) {
    if (c.args.length) return c.sh.exec(['man', c.args[0]], c.fds)
    const all = c.sh.names().filter((n) => /^[a-z]/.test(n) && !['return', 'break', 'continue', 'local', 'declare', 'wait', 'let', 'shift', 'exec', 'eval', 'command', 'set', 'umask', 'dir', 'egrep', 'fgrep', 'gawk', 'mawk', 'ncal', 'cc', 'cowsay', 'sl', 'reset', 'users', 'logname', 'typeset', 'readonly', 'shopt', 'bind', 'hash', 'times', 'readarray', 'mapfile', 'builtin', 'getopts', 'disown', 'dirs', 'popd', 'pushd', 'ulimit', 'trap'].includes(n))
    c.out(columns(all, Number(c.sh.env.COLUMNS) || 80).join('\n') + (c.sh.has('man') ? '\n\nman 命令名  看某个命令怎么用' : ''))
  },
})
