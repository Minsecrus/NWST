import { CST, UTC, columns, human, pad, padEnd, parseDate, strftime, width, zone } from './fmt'
import { arith, globRegex } from './parse'
import { Signal, type Ctx } from './shell'
import { CmdError, defs, getopt, isDir, lines, msg, need, posixRegex } from './util'
import { VfsError } from './vfs'

const tz = (c: Ctx, at: Date) => zone(c.sh.env.TZ, at)
const name = (s: string) => /^[A-Za-z_]\w*$/.test(s)
const quote = (s: string) => `"${s.replace(/["\\$`]/g, '\\$&')}"`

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

/** test 与 [ 的判断 */
function check(c: Ctx, a: string[]): boolean {
  let p = 0
  const st = (n: string) => c.sh.vfs.stat(c.sh.path(n))
  const can = (n: string, bit: number) => {
    const s = st(n)
    if (!s) return false
    if (c.sh.opts.user === 'root') return bit !== 1 || s.type === 'dir' || !!(s.mode & 0o111)
    return !!((s.owner === c.sh.opts.user ? s.mode >> 6 : s.mode) & bit)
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
    '-s': (x) => (st(x)?.size ?? 0) > 0, '-r': (x) => can(x, 4), '-w': (x) => can(x, 2), '-x': (x) => can(x, 1), '-L': () => false, '-h': () => false,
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

/** 普通用户在共用机器上只看得到自己的进程 */
function processes(c: Ctx, cmd: string) {
  const now = c.sh.now()
  const start = strftime('%H:%M', new Date(now.getTime() - 9 * 60000), CST)
  return [
    { pid: 20391, tty: '?', stat: 'S', start, time: '0:00', cpu: 0, rss: 6812, vsz: 17940, cmd: `sshd: ${c.sh.opts.user}@pts/3` },
    { pid: 20417, tty: 'pts/3', stat: 'Ss', start, time: '0:00', cpu: 0, rss: 5264, vsz: 8276, cmd: '-bash' },
    { pid: 21000 + (Math.floor(now.getTime() / 60000) % 900), tty: 'pts/3', stat: 'R+', start: strftime('%H:%M', now, CST), time: '0:00', cpu: 0, rss: 3340, vsz: 11492, cmd },
  ]
}

function ps(c: Ctx) {
  const a = c.args.join(' ')
  const all = processes(c, ['ps', ...c.args].join(' '))
  const user = c.sh.opts.user
  const u = user.length > 8 ? user.slice(0, 7) + '+' : user
  if (/-?\w*u\w*x|-?a\w*u/.test(a)) {
    c.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND')
    for (const p of all) c.out(`${u.padEnd(8)} ${pad(p.pid, 7, ' ')}  0.0  ${(p.rss / 20316).toFixed(1)} ${pad(p.vsz, 6, ' ')} ${pad(p.rss, 5, ' ')} ${p.tty.padEnd(8)} ${p.stat.padEnd(4)} ${p.start}   ${p.time} ${p.cmd}`)
  } else if (/-\w*f/.test(a)) {
    c.out('UID          PID    PPID  C STIME TTY          TIME CMD')
    all.forEach((p, i) => (/-\w*[eA]/.test(a) || i) && c.out(`${u.padEnd(8)} ${pad(p.pid, 7, ' ')} ${pad(i ? all[i - 1].pid : 20380, 7, ' ')}  0 ${p.start} ${p.tty.padEnd(8)} 00:00:00 ${p.cmd}`))
  } else {
    c.out('    PID TTY          TIME CMD')
    for (const p of all.slice(1)) c.out(`${pad(p.pid, 7, ' ')} ${p.tty.padEnd(8)} 00:00:00 ${p.cmd.replace(/^-/, '').split(' ')[0]}`)
  }
}

interface Box {
  release: string
  version: string
  /** 开机时间 */
  boot: string
  users: number
  load: string
}
const FREESHELL: Box = { release: '6.1.0-39-amd64', version: '#1 SMP PREEMPT_DYNAMIC Debian 6.1.148-1 (2026-08-26)', boot: '2026-08-28T03:12:00+08:00', users: 6, load: '0.21, 0.17, 0.11' }
/** 地下那台 2010 年的机器，9 月 3 日凌晨被唤醒 */
const B4: Box = { release: '2.6.32-5-amd64', version: '#1 SMP Fri May 10 08:43:19 UTC 2013', boot: '2026-09-03T02:09:00+08:00', users: 1, load: '1.02, 1.00, 1.00' }
const box = (c: Ctx) => (['b4', '4102'].includes(c.sh.opts.host) ? B4 : FREESHELL)

const up = (c: Ctx) => {
  const now = c.sh.now()
  const b = box(c)
  const min = Math.max(0, Math.floor((now.getTime() - Date.parse(b.boot)) / 60000))
  const d = Math.floor(min / 1440)
  const h = Math.floor((min % 1440) / 60)
  return ` ${strftime('%T', now, tz(c, now))} up ${d ? `${d} day${d > 1 ? 's' : ''}, ` : ''}${h ? `${pad(h, 2, ' ')}:${pad(min % 60)}` : `${min % 60} min`},  ${b.users} user${b.users > 1 ? 's' : ''},  load average: ${b.load}`
}

/** 总量、已用、空闲、共享、缓存、可用，单位 KiB */
const MEM = [2031616, 612340, 731204, 2184, 688072, 1258912]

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

const editor = (c: Ctx, cmd: string) => {
  const f = c.args.find((a) => !/^[-+]/.test(a)) ?? '文件名'
  c.err(`${cmd}: 网页终端没有全屏模式，打不开编辑器。改一处可以用 sed -i 's/旧/新/' ${f}，整个重写用 cat > ${f} <<EOF，写完单独一行 EOF 结束。`)
  return 1
}

function lookup(c: Ctx, n: string): string | null {
  const { sh } = c
  if (n.includes('/')) return isDir(c, n) || !sh.vfs.stat(sh.path(n)) ? null : n
  return sh.has(n) ? (BUILTIN.has(n) ? '' : `/usr/bin/${n}`) : null
}
export const BUILTIN = new Set('cd pwd exit logout export unset alias unalias source . type history help echo printf read test [ [[ true false : set let shift return break continue local declare eval exec wait umask'.split(' '))

export const sys = defs({
  cd,
  date,
  cal,
  ncal: cal,
  ps,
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
  wait: () => 0,
  set: () => 0,
  umask: (c) => (c.args.length ? undefined : c.out('0022')),
  shift(c) {
    const n = Number(c.args[0] ?? 1)
    if (n > c.sh.args.length - 1) return 1
    c.sh.args = [c.sh.args[0], ...c.sh.args.slice(1 + n)]
  },
  let(c) {
    let v = 0
    for (const a of c.args) {
      const m = /^\s*([A-Za-z_]\w*)\s*([-+*/%]?)=(?!=)(.*)$/.exec(a)
      const get = (n: string) => c.sh.env[n] ?? ''
      const inc = /^\s*(?:(\+\+|--)([A-Za-z_]\w*)|([A-Za-z_]\w*)(\+\+|--))\s*$/.exec(a)
      if (inc) {
        const [n, by] = [inc[2] ?? inc[3], (inc[1] ?? inc[4]) === '++' ? 1 : -1]
        const old = arith(n, get)
        c.sh.set(n, String(old + by))
        v = inc[1] ? old + by : old
      } else if (m) c.sh.set(m[1], String((v = arith(m[2] ? `${m[1]}${m[2]}(${m[3]})` : m[3], get))))
      else v = arith(a, get)
    }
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
    try {
      return await c.sh.source(c.sh.vfs.read(c.sh.path(c.args[0])), c.fds)
    } catch (e) {
      if (e instanceof Signal && e.kind === 'return') return e.n
      c.err(`bash: ${c.args[0]}: ${msg(e)}`)
      return 1
    }
  },
  sh: (c) => c.sh.exec(['bash', ...c.args], c.fds),
  async bash(c) {
    if (c.args[0] === '-c') return c.sh.script(c.args[1] ?? '', c.args[2] ?? 'bash', c.args.slice(3), c.fds)
    if (c.args[0] === '--version') return c.out('GNU bash, version 5.2.15(1)-release (x86_64-pc-linux-gnu)')
    const f = c.args.find((a) => !a.startsWith('-'))
    if (!f) return c.piped ? c.sh.script(c.stdin, 'bash', [], c.fds) : 0
    try {
      return await c.sh.script(c.sh.vfs.read(c.sh.path(f)), f, c.args.slice(c.args.indexOf(f) + 1), c.fds)
    } catch (e) {
      c.err(`bash: ${f}: ${msg(e)}`)
      return 127
    }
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
      return check(c, c.args) ? 0 : 1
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
      return check(c, c.args.slice(0, -1)) ? 0 : 1
    } catch (e) {
      c.err(`bash: [: ${msg(e)}`)
      return 2
    }
  },
  '[[': (c) => {
    const a = c.args.slice(0, -1)
    if (c.args[c.args.length - 1] !== ']]') {
      c.err("bash: syntax error in conditional expression")
      return 2
    }
    if (a.length === 3 && ['=', '==', '!='].includes(a[1])) return globRegex(a[2]).test(a[0]) === (a[1] !== '!=') ? 0 : 1
    if (a.length === 3 && a[1] === '=~') return posixRegex(a[2], true).test(a[0]) ? 0 : 1
    return check(c, a) ? 0 : 1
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
  export(c) {
    const args = c.args.filter((a) => a !== '-p')
    if (!args.length) return c.out(Object.entries(c.sh.env).filter(([k]) => !c.sh.locals.has(k)).sort().map(([k, v]) => `declare -x ${k}=${quote(v)}`).join('\n'))
    let code = 0
    for (const a of args) {
      const [k, v] = a.split(/=(.*)/s)
      if (!name(k)) {
        c.err(`bash: export: \`${a}': not a valid identifier`)
        code = 1
      } else {
        if (v !== undefined) c.sh.env[k] = v
        c.sh.locals.delete(k)
      }
    }
    return code
  },
  local(c) {
    for (const a of c.args) {
      const [k, v] = a.split(/=(.*)/s)
      if (name(k)) c.sh.set(k, v ?? '')
    }
  },
  declare: (c) => c.sh.exec(['local', ...c.args.filter((a) => !a.startsWith('-'))], c.fds),
  unset(c) {
    for (const a of c.args.filter((x) => !x.startsWith('-'))) {
      delete c.sh.env[a]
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
      else if (c.sh.funcs.has(a)) c.out(`${a} is a function`)
      else if (p === '') c.out(`${a} is a shell builtin`)
      else if (p) c.out(`${a} is ${p}`)
      else {
        c.err(`bash: type: ${a}: not found`)
        code = 1
      }
    }
    return code
  },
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
  users: (c) => c.out(c.sh.opts.user),
  who: (c) => c.out(`${c.sh.opts.user.padEnd(8)} pts/3        ${strftime('%F %R', new Date(c.sh.now().getTime() - 9 * 60000), CST)}`),
  hostname(c) {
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
  nproc: (c) => c.out('2'),
  uptime: (c) => c.out(up(c)),
  w(c) {
    c.out(`${up(c)}\nUSER     TTY      LOGIN@   IDLE   JCPU   PCPU WHAT`)
    c.out(`${c.sh.opts.user.padEnd(8)} pts/3    ${strftime('%R', new Date(c.sh.now().getTime() - 9 * 60000), CST)}    1.00s  0.03s  0.00s w`)
  },
  top(c) {
    const m = MEM.map((k) => (k / 1024).toFixed(1).padStart(8))
    c.out(`top -${up(c).replace(/^ /, ' ')}\nTasks:   3 total,   1 running,   2 sleeping,   0 stopped,   0 zombie`)
    c.out(`%Cpu(s):  1.3 us,  0.7 sy,  0.0 ni, 97.9 id,  0.0 wa,  0.0 hi,  0.1 si,  0.0 st\nMiB Mem : ${m[0]} total, ${m[2]} free, ${m[1]} used, ${m[4]} buff/cache\nMiB Swap:      0.0 total,      0.0 free,      0.0 used. ${m[5]} avail Mem`)
    c.out('\n    PID USER      PR  NI    VIRT    RES  %CPU  %MEM     TIME+ COMMAND')
    for (const p of processes(c, 'top').reverse()) c.out(`${pad(p.pid, 7, ' ')} ${c.sh.opts.user.slice(0, 8).padEnd(8)}  20   0 ${pad(p.vsz, 7, ' ')} ${pad(p.rss, 6, ' ')} ${p.cmd === 'top' ? '  0.3' : '  0.0'} ${(p.rss / 20316).toFixed(1).padStart(5)}   0:00.0${p.cmd === 'top' ? 1 : 3} ${p.cmd.replace(/^-|:.*/g, '')}`)
  },
  free(c) {
    const { o } = getopt(c, 'hmgkbt', { human: 'h', mebi: 'm', gibi: 'g' })
    const f = (k: number) => (o.h ? (k ? human(k * 1024) + 'i' : '0B') : String(Math.floor(o.m ? k / 1024 : o.g ? k / 1048576 : k))).padStart(12)
    c.out('               total        used        free      shared  buff/cache   available')
    c.out(`Mem:    ${MEM.map(f).join('')}\nSwap:   ${[0, 0, 0].map(f).join('')}`)
  },
  history(c) {
    if (c.args[0] === '-c') {
      c.sh.history.length = 0
      return
    }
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
    // 命令执行时没法按 Ctrl+C，睡得太久就等于卡死，十秒封顶
    for (let left = Math.min(s, 10) * 1000; left > 0 && !c.io.closed; left -= 500) await c.io.sleep(Math.min(left, 500))
    if (s > 10) {
      c.err('Terminated')
      return 143
    }
  },
  sudo(c) {
    if (!c.args.length) {
      c.err('usage: sudo -h | -K | -k | -V\nusage: sudo [-u user] [VAR=value] [command [arg ...]]')
      return 1
    }
    c.err(`${c.sh.opts.user} is not in the sudoers file.  This incident will be reported.`)
    return 1
  },
  su: (c) => (c.err('su: Authentication failure'), 1),
  apt(c) {
    if (/^(install|remove|purge|update|upgrade|autoremove|full-upgrade)$/.test(c.args[0] ?? '')) {
      c.err('E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?')
      return 100
    }
    c.out('apt 2.6.1 (amd64)')
  },
  'apt-get': (c) => c.sh.exec(['apt', ...c.args], c.fds),
  vim: (c) => editor(c, 'vim'),
  vi: (c) => editor(c, 'vi'),
  nano: (c) => editor(c, 'nano'),
  emacs: (c) => editor(c, 'emacs'),
  tmux: (c) => (c.err('open terminal failed: missing or unsuitable terminal'), 1),
  screen: (c) => (c.err('Cannot open your terminal: missing or unsuitable terminal'), 1),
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
    const all = c.sh.names().filter((n) => /^[a-z]/.test(n) && !['return', 'break', 'continue', 'local', 'declare', 'wait', 'let', 'shift', 'exec', 'eval', 'command', 'set', 'umask', 'dir', 'egrep', 'fgrep', 'gawk', 'mawk', 'ncal', 'cc', 'cowsay', 'sl', 'reset', 'users', 'logname', 'emacs'].includes(n))
    c.out(columns(all, Number(c.sh.env.COLUMNS) || 80).join('\n') + (c.sh.has('man') ? '\n\nman 命令名  看某个命令怎么用' : ''))
  },
})
