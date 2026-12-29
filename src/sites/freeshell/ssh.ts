// ssh、scp、sftp 能连到哪里：自己这台、CourseGit、一〇八的登录节点，还有 10.4.0.2 的 4102 端口
import { LAB } from '@/kernel/facts'
import { FREESHELL } from '@/kernel/sh/box'
import { holds, hostKey, keys as keyCmds, pairs, trust } from '@/kernel/sh/keys'
import { probe } from '@/kernel/sh/net'
import { ShellImpl, type Completer, type Ctx } from '@/kernel/sh/shell'
import { asTty, Interrupt, type LineOpts } from '@/kernel/sh/tty'
import type { Cmd, Vfs } from '@/kernel/sh/types'
import { CmdError, defs, getopt } from '@/kernel/sh/util'
import { basename, byteLength } from '@/kernel/sh/vfs'
import type { Io } from '@/kernel/term'
import { DNS } from '@/sites/nic/data'
import { labSession } from '@/story/lab/ssh'
import { worldNow } from '@/world/ledger'

/** ssh 进去以后敲的每条命令，带上那台机器的提示符 */
export interface Report {
  run(prompt: string, line: string, output: string): void
  screen(prompt: string, line: string, text: string): void
}
interface Target {
  user: string
  host: string
  port: number
  key?: string
}
/** 登上去的一台机器 */
interface Place {
  sh: ShellImpl
  /** 走之前把改动记回去 */
  leave(): void
  last: string
}

class Hangup {}
/** 对面的登录提示会一直问下去，留条退路：~. 是 ssh 自己的断开键，Ctrl+C、Ctrl+D、敲 exit 也行 */
function leash(io: Io): Io {
  const tty = asTty(io)
  const at = (p: string) => /^login: ?$/.test(p)
  const line = async (p: string, o?: LineOpts): Promise<string | null> => {
    let l: string | null
    try {
      l = tty ? await tty.line(p, o) : await io.ask(p, o)
    } catch (e) {
      if (e instanceof Interrupt && !/[$#>] $/.test(p)) throw new Hangup()
      throw e
    }
    if (l === '~.' || (at(p) && (l === null || /^\s*(exit|quit|logout)\s*$/.test(l)))) throw new Hangup()
    return l
  }
  return Object.create(io, {
    ...(tty && { line: { value: line } }),
    ask: {
      async value(p: string, o?: LineOpts) {
        for (;;) {
          const l = await line(p, o)
          if (l !== null) return l
          throw new Hangup()
        }
      },
    },
  }) as Io
}

/** 10.4.0.2 的 4102。中途自己断开的返回 false */
export async function lab(io: Io, report: Report): Promise<boolean> {
  try {
    await labSession(leash(io), report.run, report.screen)
    return true
  } catch (e) {
    if (!(e instanceof Hangup)) throw e
    return false
  }
}

/** ~/.ssh/config 里的 Host */
function config(c: Ctx, name: string): Record<string, string> {
  const out: Record<string, string> = {}
  const f = `${c.sh.opts.home}/.ssh/config`
  if (!c.sh.vfs.stat(f)) return out
  let on = true
  for (const l of c.sh.vfs.read(f).split('\n')) {
    const m = /^\s*(\w+)(?:\s*=\s*|\s+)(.+?)\s*$/.exec(l.replace(/#.*/, ''))
    if (!m) continue
    if (/^host$/i.test(m[1])) on = m[2].split(/\s+/).some((p) => new RegExp('^' + p.replace(/[.+]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(name))
    else if (on) out[m[1].toLowerCase()] ??= m[2]
  }
  return out
}
/** user@host、ssh://user@host:port 加上配置文件里写的 */
function target(c: Ctx, spec: string, o: { user?: string; port?: string; key?: string }): Target {
  const url = /^(?:ssh|sftp|scp):\/\/(.*?)\/?$/.exec(spec)
  const m = /^(?:(.*)@)?([^@]*)$/.exec(url ? url[1] : spec)!
  let host = m[2]
  let port = o.port
  const hp = url && /^(.*):(\d+)$/.exec(host)
  if (hp) [host, port] = [hp[1], hp[2]]
  const conf = config(c, host)
  const n = Number(port ?? conf.port ?? 22)
  if (!Number.isInteger(n) || n < 1 || n > 65535) throw new CmdError(`Bad port '${port ?? conf.port}'`, 255)
  return { user: m[1] ?? o.user ?? conf.user ?? c.sh.opts.user, host: (conf.hostname ?? host).toLowerCase(), port: n, key: o.key ?? conf.identityfile }
}

/** 连上去、验明身份。成功返回那台机器，'git' 是 CourseGit；失败时已经说过原因 */
async function connect(c: Ctx, t: Target, report?: Report): Promise<Place | 'git' | null> {
  const say = (s: string) => (c.fds.err.write(s + '\n'), null)
  const r = probe(c, t.host)
  if (typeof r === 'string') return say(`ssh: Could not resolve hostname ${t.host}: ${r === 'down' ? 'Temporary failure in name resolution' : 'Name or service not known'}`)
  if (r.lost || !r.up) {
    await c.io.sleep(r.lost ? 300 : 1800)
    return say(`ssh: connect to host ${t.host} port ${t.port}: ${r.lost ? 'Network is unreachable' : 'Connection timed out'}`)
  }
  await c.io.sleep(r.via.length * 60)
  if (t.port !== 22 || !r.open.includes(22)) return say(`ssh: connect to host ${t.host} port ${t.port}: Connection refused`)
  if (!(await trust(c, t.host, r.ip))) return null
  const denied = (how: string) => say(`${t.user}@${t.host}: Permission denied (${how}).`)
  if (r.ip === DNS['git.lug.nwst.edu.cn']) {
    const { keys } = await import('@/sites/git/world')
    const { keys: mine, warn } = pairs(c, t.key)
    if (warn) say(warn.trimEnd())
    const list = keys(worldNow()).map((k) => k.key)
    return t.user === 'git' && mine.some((k) => holds(list, k.pub)) ? 'git' : denied('publickey')
  }
  if (r.ip === DNS['next.108.nwst.edu.cn']) {
    const { account, USER } = await import('@/sites/hpc/world')
    if (t.user !== USER || account(worldNow()).state !== 'active') return denied('publickey,gssapi-with-mic')
    const { loginNode } = await import('./login')
    const sh = loginNode({
      now: c.sh.opts.now,
      onRun: (l, out) => report?.run(sh.asked, l, out),
      onScreen: (l, text) => report?.screen(sh.asked, l, text),
    })
    if (sh.vfs.stat(`${sh.opts.home}/.bashrc`)) await sh.run('. ~/.bashrc', quiet)
    return { sh, leave: () => sh.push(), last: 'Last login: Mon Sep 21 08:12:40 2026 from 10.1.8.6\n' + sh.vfs.read('/etc/motd') }
  }
  if (r.ip.startsWith('127.') || r.ip === (c.sh.opts.box ?? FREESHELL).ip) {
    // 同一台机器，网页登录时换来的票据还能用
    if (t.user !== c.sh.opts.user) return denied('publickey,gssapi-with-mic')
    const sh = new ShellImpl({ ...c.sh.opts, onRun: (l, out) => (c.sh.opts.onRun?.('', '', 0), report?.run(sh.asked, l, out)), onScreen: (l, text) => report?.screen(sh.asked, l, text) })
    if (sh.vfs.stat(`${sh.opts.home}/.bashrc`)) await sh.run('. ~/.bashrc', quiet)
    return { sh, leave() {}, last: `Last login: Mon Sep 21 09:30:12 2026 from ${r.ip}\n` }
  }
  return denied('publickey')
}
const quiet: Io = { print() {}, write() {}, ask: async () => '', clear() {}, sleep: async () => {}, closed: false }

const ssh = (report: Report): Cmd =>
  async function (this: void, raw) {
    const c = raw as Ctx
    const a = [...c.args]
    const o: { user?: string; port?: string; key?: string } = {}
    let spec = ''
    let print = false
    while (a.length) {
      const x = a.shift()!
      if (x === '-V') return c.err('OpenSSH_9.2p1 Debian-2+deb12u7, OpenSSL 3.0.17 1 Jul 2025')
      if (x === '-G') print = true
      else if (/^-[plioFLRDJbcEeIkmOQSWw]/.test(x)) {
        const v = x.slice(2) || a.shift()
        if (v === undefined) return c.err(`ssh: option requires an argument -- ${x[1]}`), 255
        if (x[1] === 'l') o.user = v
        if (x[1] === 'p') o.port = v
        if (x[1] === 'i') {
          o.key = v
          if (!c.sh.vfs.stat(c.sh.path(v))) c.err(`Warning: Identity file ${v} not accessible: No such file or directory.`)
        }
      } else if (/^-[^46AaCfGgKkMNnqsTtVvXxYy]/.test(x)) return c.err(`unknown option -- ${x[1]}\nusage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-l login_name] [-p port] destination [command]`), 255
      else if (!x.startsWith('-')) {
        spec = x
        // 主机名后面如果还是选项就接着读，否则是要在远端执行的命令
        if (!a[0]?.startsWith('-')) break
      }
    }
    if (!spec) return c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-l login_name] [-p port] destination [command]'), 255
    const t = target(c, spec, o)
    if (print) return c.out(`user ${t.user}\nhostname ${t.host}\nport ${t.port}${t.key ? `\nidentityfile ${t.key}` : ''}`)
    const closed = () => (c.sh.rearm(c.fds), c.fds.err.write(`Connection to ${t.host} closed.\n`))
    const io = leash(c.io)
    if (t.host === LAB.host && t.port === LAB.port) {
      const r = probe(c, t.host)
      if (typeof r !== 'string' && !r.up) {
        await c.io.sleep(1800)
        return c.err(`ssh: connect to host ${t.host} port ${t.port}: Connection timed out`), 255
      }
      const ok = await lab(c.io, report)
      return closed(), ok ? 0 : 255
    }
    if (t.host === LAB.host && t.port > 4100 && t.port < 4109) {
      await c.io.sleep(400)
      return c.err(`kex_exchange_identification: Connection closed by remote host\nConnection closed by ${t.host} port ${t.port}`), 255
    }
    const got = await connect(c, t, report)
    if (!got) return 255
    if (got === 'git') return c.err(`Hi ${c.sh.opts.user}! You've successfully authenticated, but CourseGit does not provide shell access.`), closed(), 1
    try {
      if (a.length) return await got.sh.runScript(a.join(' '), 'bash', [], c.fds)
      c.fds.out.write(got.last)
      await got.sh.repl(io)
      c.io.print('logout')
      return closed(), got.sh.status
    } catch (e) {
      if (!(e instanceof Hangup)) throw e
      return closed(), 255
    } finally {
      got.leave()
    }
  }

/** scp、sftp 的一头：哪个文件系统、谁、什么路径 */
interface End {
  sh: ShellImpl
  path: string
  leave?(): void
}
const rate = (n: number) => `${n < 1024 ? `${n}  ` : n < 1048576 ? `${Math.round(n / 1024)}KB` : `${(n / 1048576).toFixed(1)}MB`}`
const progress = (name: string, n: number, cols: number) => {
  const tail = `100% ${rate(n).padStart(6)} ${`${(n / 1024 / 0.004).toFixed(1)}KB/s`.padStart(11)}   00:00    `
  return name.slice(0, Math.max(10, cols - tail.length - 1)).padEnd(Math.max(10, cols - tail.length - 1)) + ' ' + tail
}
/** 拷一个文件或目录 */
function copy(c: Ctx, from: End, to: End, deep: boolean, q: boolean, name = 'scp'): number {
  const a: Vfs = from.sh.vfs
  const b: Vfs = to.sh.vfs
  const src = from.sh.vfs.resolve(from.sh.cwd, from.path || '.', from.sh.opts.home)
  const st = a.stat(src)
  if (!st) return c.err(`${name}: ${from.path}: No such file or directory`), 1
  if (st.type === 'dir' && !deep) return c.err(`${name}: ${from.path}: not a regular file`), 1
  let dst = b.resolve(to.sh.cwd, to.path || '.', to.sh.opts.home)
  if (b.stat(dst)?.type === 'dir') dst = `${dst === '/' ? '' : dst}/${basename(src)}`
  const go = (s: string, d: string): void => {
    const x = a.stat(s)!
    if (x.type === 'dir') {
      if (!b.stat(d)) b.mkdir(d)
      for (const n of a.list(s)) go(`${s}/${n}`, `${d}/${n}`)
      return
    }
    const text = a.read(s)
    b.write(d, text, { mode: x.mode & 0o777 })
    if (!q) c.out(progress(basename(s), byteLength(text), c.term?.cols ?? 80))
  }
  try {
    go(src, dst)
    return 0
  } catch (e) {
    return c.err(`${name}: ${to.path || dst}: ${(e as Error).message}`), 1
  }
}

const scp = async (c: Ctx) => {
  const { o, rest } = getopt(c, 'rP:i:pqCv46Bl:o:TO', { recursive: 'r' })
  if (rest.length < 2) return c.err('usage: scp [-346ABCOpqRrsTv] [-c cipher] [-i identity_file] [-P port] source ... target'), 1
  const open = new Map<string, Place>()
  const end = async (spec: string): Promise<End | null> => {
    const m = /^((?:[^@/:]+@)?[^/:]+):(.*)$/.exec(spec)
    if (!m) return { sh: c.sh, path: spec }
    let place = open.get(m[1])
    if (!place) {
      const got = await connect(c, target(c, m[1], { port: o.P, key: o.i }))
      if (!got || got === 'git') return c.err('scp: Connection closed'), null
      open.set(m[1], (place = got))
    }
    // 对面的路径从那边的家目录算起
    place.sh.cwd = place.sh.opts.home
    return { sh: place.sh, path: m[2] }
  }
  let code = 0
  try {
    const to = await end(rest[rest.length - 1])
    if (!to) return 255
    const into = to.sh.vfs.stat(to.sh.vfs.resolve(to.sh.cwd, to.path || '.', to.sh.opts.home))
    if (rest.length > 2 && into?.type !== 'dir') return c.err(`scp: ${to.path}: Not a directory`), 1
    for (const s of rest.slice(0, -1)) {
      const from = await end(s)
      if (!from) return 255
      code ||= copy(c, from, to, !!o.r, !!o.q || !c.tty)
    }
    return code
  } finally {
    open.forEach((p) => p.leave())
  }
}

const sftp = async (c: Ctx) => {
  const { o, rest } = getopt(c, 'P:i:o:qrC')
  if (!rest[0]) return c.err('usage: sftp [-46AaCfNpqrv] [-i identity_file] [-P port] destination'), 1
  const got = await connect(c, target(c, rest[0].replace(/:.*$/, ''), { port: o.P, key: o.i }))
  if (!got || got === 'git') return c.err('Connection closed'), 255
  const far = got.sh
  far.cwd = far.opts.home
  c.out(`Connected to ${rest[0].replace(/^.*@/, '')}.`)
  const history: string[] = []
  try {
    for (;;) {
      const l = c.term ? await c.term.line('sftp> ', { history }) : (c.stdin, null)
      if (l === null) return 0
      history.push(l)
      const [cmd, ...a] = (l.match(/"[^"]*"|\S+/g) ?? []).map((x) => x.replace(/^"|"$/g, ''))
      if (!cmd) continue
      const deep = a[0] === '-r' && !!a.shift()
      const cd = (sh: ShellImpl, p = '~') => {
        const to = sh.vfs.resolve(sh.cwd, p, sh.opts.home)
        if (sh.vfs.stat(to)?.type === 'dir') sh.cwd = to
        else c.err(`stat ${p}: No such file or directory`)
      }
      if (/^(bye|exit|quit)$/.test(cmd)) return 0
      if (cmd === 'pwd') c.out(`Remote working directory: ${far.cwd}`)
      else if (cmd === 'lpwd') c.out(`Local working directory: ${c.sh.cwd}`)
      else if (cmd === 'cd') cd(far, a[0])
      else if (cmd === 'lcd') cd(c.sh, a[0])
      else if (cmd === 'get' || cmd === 'put') {
        if (!a[0]) c.err(`You must specify at least one path after a ${cmd} command.`)
        else {
          const [x, y] = cmd === 'get' ? [far, c.sh] : [c.sh, far]
          c.out(cmd === 'get' ? `Fetching ${x.vfs.resolve(x.cwd, a[0], x.opts.home)} to ${a[1] ?? basename(a[0])}` : `Uploading ${a[0]} to ${y.vfs.resolve(y.cwd, a[1] ?? basename(a[0]), y.opts.home)}`)
          copy(c, { sh: x, path: a[0] }, { sh: y, path: a[1] ?? '.' }, deep, false, 'sftp')
        }
      } else if (/^(l?ls|mkdir|rm|rmdir|rename|chmod)$/.test(cmd)) await (cmd === 'lls' ? c.sh : far).exec([cmd === 'lls' ? 'ls' : cmd === 'rename' ? 'mv' : cmd, ...a], c.fds)
      else if (cmd === 'help' || cmd === '?') c.out('Available commands:\nbye  cd  chmod  exit  get  help  lcd  lls  lpwd  ls  mkdir  put  pwd  quit  rename  rm  rmdir')
      else c.err('Invalid command.')
    }
  } finally {
    got.leave()
  }
}

async function copyId(c: Ctx) {
  const { o, rest } = getopt(c, 'i:p:o:fn')
  if (!rest[0]) return c.err('Usage: /usr/bin/ssh-copy-id [-h|-?|-f|-n|-s] [-i [identity_file]] [-p port] [user@]hostname'), 1
  const me = '/usr/bin/ssh-copy-id'
  const base = o.i?.replace(/\.pub$/, '')
  const [key] = pairs(c, base).keys.slice(-1)
  const file = `${base ? c.sh.path(base) : key?.path}.pub`
  if (!key || !c.sh.vfs.stat(file)) return c.err(`${me}: ERROR: No identities found`), 1
  c.err(`${me}: INFO: Source of key(s) to be installed: "${file}"\n${me}: INFO: attempting to log in with the new key(s), to filter out any that are already installed`)
  const got = await connect(c, target(c, rest[0], { port: o.p }))
  if (!got || got === 'git') return got ? (c.err('CourseGit 的公钥在网页上加：git.lug.nwst.edu.cn/settings/keys'), 1) : 1
  try {
    const { vfs, opts: { home } } = got.sh
    const f = `${home}/.ssh/authorized_keys`
    if (vfs.stat(f) && holds(vfs.read(f).split('\n'), key.pub)) return c.err(`\n${me}: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n`)
    vfs.mkdir(`${home}/.ssh`, true)
    vfs.chmod(`${home}/.ssh`, 0o700)
    vfs.write(f, c.sh.vfs.read(file), { append: true, mode: 0o600 })
    c.out(`\nNumber of key(s) added: 1\n\nNow try logging into the machine, with:   "ssh '${rest[0]}'"\nand check to make sure that only the key(s) you wanted were added.\n`)
  } finally {
    got.leave()
  }
}

/** 连过的、配置里写的、hosts 里有的主机名 */
const hosts: Completer = (words, cur, sh) => {
  if (cur.startsWith('-') || cur.includes('/') || cur.includes(':')) return null
  const at = cur.lastIndexOf('@') + 1
  const read = (p: string) => (sh.vfs.stat(p) ? sh.vfs.read(p).split('\n') : [])
  const all = new Set([
    ...read(`${sh.opts.home}/.ssh/known_hosts`).flatMap((l) => l.split(' ')[0].split(',')),
    ...read(`${sh.opts.home}/.ssh/config`).flatMap((l) => (/^\s*Host\s+(.+)/i.exec(l)?.[1] ?? '').split(/\s+/).filter((x) => !/[*?]/.test(x))),
    ...read('/etc/hosts').flatMap((l) => l.replace(/#.*/, '').trim().split(/\s+/).slice(1)),
  ])
  const hit = [...all].filter((h) => h && !h.startsWith('[') && h.startsWith(cur.slice(at))).sort()
  return hit.length && (words[0] !== 'scp' || cur) ? hit.map((h) => cur.slice(0, at) + h) : null
}

export const sshCmds = (report: Report): Record<string, Cmd> => {
  const all: Record<string, Cmd> = { ...keyCmds, ssh: ssh(report), slogin: ssh(report), ...defs({ scp, sftp, 'ssh-copy-id': copyId, 'ssh-keyscan': async (c) => {
    for (const h of c.args.filter((a) => !a.startsWith('-'))) {
      const r = probe(c, h)
      if (typeof r === 'string') c.err(`getaddrinfo ${h}: ${r === 'down' ? 'Temporary failure in name resolution' : 'Name or service not known'}`)
      else if (r.up && r.open.includes(22)) c.err(`# ${h}:22 SSH-2.0-OpenSSH_9.2p1 Debian-2+deb12u7`), c.out(`${h} ssh-ed25519 ${hostKey(r.ip)}`)
    }
  } }) }
  for (const n of ['ssh', 'scp', 'sftp', 'ssh-copy-id'] as const) all[n] = Object.assign(all[n].bind(null), { complete: hosts })
  return all
}
