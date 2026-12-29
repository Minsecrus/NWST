import type { Io } from '../term'
import { runBinary } from './build'
import { coreutils } from './coreutils'
import { plain } from './fmt'
import { manual, versionOf } from './man'
import { Incomplete, SyntaxErr, arith, assignment, braces, globRegex, parse, segments, unparse, unparseList, type Assign, type List, type Node, type Redir, type Seg } from './parse'
import { testExpr } from './sys'
import { Interrupt, asTty, type Screen, type Tty } from './tty'
import type { Cmd, CmdCtx, Shell, ShellOpts, Vfs } from './types'
import { CmdError, posixRegex } from './util'
import { MemFs, VfsError, dirname } from './vfs'

export interface Sink {
  write(text: string): void
  /** 直接通到屏幕。管道、重定向、命令替换里为 false，颜色和分栏据此关闭 */
  tty: boolean
}
/** 标准输入。同一重定向里的命令共用一份，read 每次从里面取走一行。tty 为真时要现场向键盘要 */
export interface Feed {
  text: string
  tty?: boolean
}
export interface Fds {
  feed: Feed
  piped: boolean
  out: Sink
  err: Sink
  io: Io
}
/** 内置命令实际拿到的上下文，比公开接口多几样。out/err 会补换行，不想换行用 io.write */
export interface Ctx extends CmdCtx {
  sh: ShellImpl
  tty: boolean
  fds: Fds
  /** 真终端，测试和管道里为 null */
  term: Tty | null
  /** 占住整个屏幕。没有终端时返回 null */
  screen(): Screen | null
  /** 一段一段地读标准输入：键盘上是一行一段，别的来源一次给完 */
  chunks(): AsyncGenerator<string>
}

/** break / continue / return / exit */
export class Signal {
  constructor(
    public kind: 'break' | 'continue' | 'return' | 'exit',
    public n: number,
  ) {}
}
/** 命令要读标准输入，而它接着键盘 */
class NeedStdin {}
/** 下游不要了 */
class Broken {}
export class Capture implements Sink {
  tty = false
  text = ''
  constructor(private max = Infinity) {}
  write(t: string) {
    this.text += t
    if (this.text.length > this.max) throw new Broken()
  }
}

export interface Arr {
  /** declare -A 的关联数组 */
  assoc: boolean
  v: Map<string, string>
}
export interface Job {
  n: number
  pid: number
  text: string
  state: string
  code: number
  sh: ShellImpl
  done: Promise<void>
}
/** Tab 补全：words 是已经敲完的词，cur 是正在敲的 */
export type Completer = (words: string[], cur: string, sh: ShellImpl) => string[] | null
type FullCmd = Cmd & { complete?: Completer }

const ALWAYS = new Set(['cd', 'pwd', 'exit', 'logout', 'true', 'false', ':'])
const BINS = ['/bin', '/usr/bin', '/usr/local/bin', '/sbin', '/usr/sbin']
const DECL = new Set(['declare', 'typeset', 'local', 'export', 'readonly'])
/** 一行一行各管各的，键盘输入时敲一行出一行 */
const LINEWISE = new Set(['grep', 'egrep', 'fgrep', 'tr', 'cut', 'rev'])
/** 没有终端可以按 Ctrl+C 的时候，循环最多转这么多圈 */
const LOOP_MAX = 5000
const LOOP_MS = 60000
const PROCS = 48
export const SHELL_PID = 20417
const nl = (t: string) => t.replace(/\n$/, '') + '\n'

interface State {
  cwd: string
  env: Record<string, string>
  locals: Set<string>
  arrays: Map<string, Arr>
  readonly: Set<string>
  args: string[]
  aliases: Map<string, string>
  funcs: Map<string, Node>
  flags: Set<string>
  traps: Map<string, string>
  script: boolean
  frames: Map<string, string | undefined>[]
}
const PS1 = '\\[\\e[1;32m\\]\\u@\\h\\[\\e[0m\\]:\\[\\e[1;34m\\]\\w\\[\\e[0m\\]\\$ '

export class ShellImpl implements Shell {
  vfs: Vfs
  cwd: string
  env: Record<string, string>
  history: string[] = []
  status = 0
  /** 没有 export 的变量名 */
  locals = new Set<string>()
  arrays = new Map<string, Arr>()
  readonly = new Set<string>()
  /** $0 $1 … */
  args: string[] = ['bash']
  aliases = new Map([['ll', 'ls -alF'], ['la', 'ls -A'], ['l', 'ls -CF']])
  funcs = new Map<string, Node>()
  /** set -e 之类 */
  flags = new Set<string>()
  traps = new Map<string, string>()
  /** 正在跑脚本文件，报错要带行号 */
  script = false
  lineno = 0
  frames: State['frames'] = []
  cmds: Record<string, FullCmd>
  jobs: Job[] = []
  dirs: string[] = []
  exiting = false
  /** 刚才那条命令前面的提示符 */
  asked = ''
  /** make 的 $(shell date) 要读真实年份，临时换掉时钟 */
  clock: (() => Date) | null = null
  /** 后台任务收到的信号 */
  killed = 0
  lastPid = 0
  private depth = 0
  private nest = 0
  private loops = 0
  private since = 0
  private mark = 0
  /** set -e 不管 if、&& 里的失败 */
  private lenient = 0
  /** 后台任务与派生它的 shell 共用，防止无限繁殖 */
  private pgrp = { n: 0, dead: false }
  private top = ''

  constructor(readonly opts: ShellOpts) {
    this.vfs = opts.vfs
    this.cwd = opts.vfs.stat(opts.home)?.type === 'dir' ? opts.home : '/'
    this.env = {
      SHELL: '/bin/bash', USER: opts.user, LOGNAME: opts.user, HOME: opts.home, HOSTNAME: opts.host, LANG: 'C.UTF-8',
      PATH: '/usr/local/bin:/usr/bin:/bin', TERM: 'xterm-256color', PWD: this.cwd, PS1, ...opts.env,
    }
    this.locals.add('PS1')
    this.cmds = { ...coreutils, ...opts.cmds }
    for (const n of opts.without ?? []) delete this.cmds[n]
    if (this.vfs instanceof MemFs) {
      this.vfs.user = opts.user
      this.vfs.now = () => this.now()
    }
  }

  now = () => this.clock?.() ?? this.opts.now?.() ?? new Date()
  path = (p: string) => this.vfs.resolve(this.cwd, p, this.opts.home)
  allowed = (name: string) => !this.opts.allow || ALWAYS.has(name) || this.opts.allow.includes(name)
  has = (name: string) => Object.hasOwn(this.cmds, name) && this.allowed(name)
  names = () => Object.keys(this.cmds).filter(this.allowed).sort()
  /** 报错的开头：交互时是 bash，脚本里带文件名和行号 */
  get me() {
    return this.script ? `${this.args[0]}: line ${this.lineno}: ` : 'bash: '
  }

  /** 查 /etc/passwd，没有这个文件时给普通用户 1000 */
  uid(user: string): number {
    if (user === 'root') return 0
    let passwd = ''
    try {
      passwd = this.vfs.read('/etc/passwd')
    } catch {
      /* 有的机器没放这个文件 */
    }
    return Number(new RegExp(`^${user}:[^:]*:(\\d+)`, 'm').exec(passwd)?.[1] ?? 1000)
  }

  gid(user: string): number {
    try {
      return Number(new RegExp(`^${user}:[^:]*:\\d+:(\\d+)`, 'm').exec(this.vfs.read('/etc/passwd'))?.[1] ?? this.uid(user))
    } catch {
      return this.uid(user)
    }
  }
  /** 用户的主组名，查 /etc/passwd 与 /etc/group，查不到就与用户名相同 */
  group(user: string): string {
    try {
      const gid = new RegExp(`^${user}:[^:]*:\\d+:(\\d+)`, 'm').exec(this.vfs.read('/etc/passwd'))?.[1]
      return new RegExp(`^([^:]+):[^:]*:${gid}:`, 'm').exec(this.vfs.read('/etc/group'))?.[1] ?? user
    } catch {
      return user
    }
  }

  save(): State {
    const { cwd, args, script } = this
    return {
      cwd, args, script,
      env: { ...this.env }, locals: new Set(this.locals), readonly: new Set(this.readonly), aliases: new Map(this.aliases), funcs: new Map(this.funcs), flags: new Set(this.flags), traps: new Map(this.traps), frames: [...this.frames],
      arrays: new Map([...this.arrays].map(([k, a]) => [k, { assoc: a.assoc, v: new Map(a.v) }])),
    }
  }
  load(s: State) {
    Object.assign(this, s)
  }
  /** 另起一个进程：状态抄一份，文件系统还是同一个 */
  fork(): ShellImpl {
    const kid = Object.create(this) as ShellImpl
    kid.load(this.save())
    Object.assign(kid, {
      jobs: [], killed: 0, history: this.history, nest: 0, loops: 0, since: Date.now(), mark: Infinity, lenient: 0, exiting: false, depth: 1,
      procs: [],
      path: (p: string) => kid.vfs.resolve(kid.cwd, p, kid.opts.home),
      getVar: (n: string) => ShellImpl.prototype.read.call(kid, n),
      setVar: (n: string, v: string) => ShellImpl.prototype.assignVar.call(kid, n, v),
    })
    return kid
  }

  async run(line: string, io: Io) {
    const rec: string[] = []
    let size = 0
    const tty: Sink = {
      tty: true,
      write(t) {
        if (!t) return
        // 记下来给截屏和线索用，太长的只记前面
        if (size < 300_000) rec.push(t)
        size += t.length
        if (/[^\n]\n$|^\n$/.test(t)) io.print(t.slice(0, -1))
        else io.write(t)
      },
    }
    const top = this.depth === 0
    if (top) {
      this.loops = 0
      this.since = Date.now()
      this.mark = asTty(io)?.ints ?? 0
      this.pgrp = { n: 0, dead: false }
      this.top = line
    }
    this.depth++
    try {
      await this.source(line, { feed: { text: '', tty: !!asTty(io) }, piped: false, out: tty, err: tty, io })
    } catch (e) {
      if (e instanceof Interrupt) {
        this.status = 130
        this.nest = 0
        this.frames = []
      } else if (e instanceof Signal) {
        this.status = e.n
        if (e.kind === 'exit') this.exiting = true
      } else throw e
    } finally {
      this.depth--
    }
    const output = plain(rec.join(''))
    if (top && line.trim()) this.opts.onRun?.(line, output, this.status)
    return { output, code: this.status }
  }

  /** 解析并执行一段文本，语法错误打印到 err */
  async source(text: string, fds: Fds): Promise<number> {
    let list: List
    try {
      list = parse(text)
    } catch (e) {
      if (!(e instanceof SyntaxErr || e instanceof Incomplete)) throw e
      if (this.script) {
        const n = e instanceof SyntaxErr && e.line ? e.line : text.split('\n').length
        const row = text.split('\n')[n - 1]
        fds.err.write(`${this.args[0]}: line ${n}: ${e.message}\n`)
        if (e instanceof SyntaxErr && row !== undefined && e.message.includes('near unexpected')) fds.err.write(`${this.args[0]}: line ${n}: \`${row}'\n`)
      } else fds.err.write(`bash: ${e.message}\n`)
      return (this.status = 2)
    }
    try {
      return await this.list(list, fds)
    } catch (e) {
      if (!(e instanceof SyntaxErr)) throw e
      fds.err.write(`${this.me}${e.message}\n`)
      return (this.status = 1)
    }
  }

  /** 在子 shell 里执行并取回输出 */
  async capture(text: string, fds: Fds): Promise<string> {
    const cap = new Capture(4_000_000)
    try {
      await this.isolated(() => this.source(text, { ...fds, out: cap }))
    } catch (e) {
      if (!(e instanceof Broken)) throw e
    }
    return cap.text
  }

  /** 子 shell：目录与变量的改动不外泄，exit 只退出子 shell */
  async isolated(f: () => Promise<number>): Promise<number> {
    const keep = this.save()
    try {
      return await f()
    } catch (e) {
      if (e instanceof Signal && e.kind !== 'break' && e.kind !== 'continue' && !this.killed) return (this.status = e.n)
      throw e
    } finally {
      this.load(keep)
    }
  }

  async runScript(text: string, name: string, args: string[], fds: Fds) {
    return this.isolated(async () => {
      this.args = [name, ...args]
      this.script = true
      this.flags = new Set()
      this.traps = new Map()
      const bye = async () => {
        const t = this.traps.get('EXIT')
        this.traps.delete('EXIT')
        if (t) await this.source(t, fds)
      }
      try {
        const code = await this.source(text, fds)
        await bye()
        return code
      } catch (e) {
        if (e instanceof Interrupt) {
          const t = this.traps.get('INT')
          this.mark = asTty(fds.io)?.ints ?? this.mark
          if (t !== undefined) {
            await this.source(t, fds)
            await bye()
            return 130
          }
        }
        if (e instanceof Signal || e instanceof Interrupt) await bye()
        throw e
      }
    })
  }

  private async list(l: List, fds: Fds): Promise<number> {
    for (let i = 0; i < l.length; ) {
      if (fds.io.closed) return this.status
      this.check(fds)
      // a && b || c 是一组，& 管的是整组
      let j = i + 1
      while (j < l.length && l[j].op !== ';') j++
      const group = l.slice(i, j)
      i = j
      if (group[group.length - 1].bg) {
        this.spawn(group.map((x) => ({ ...x, bg: false })), fds)
        this.status = 0
        continue
      }
      for (let k = 0; k < group.length; k++) {
        const { op, pipe } = group[k]
        if ((op === '&&' && this.status) || (op === '||' && !this.status)) continue
        const last = k === group.length - 1
        if (!last) this.lenient++
        try {
          await this.pipeline(pipe, fds)
        } finally {
          if (!last) this.lenient--
        }
        if (last && this.status && !pipe.neg && !this.lenient && this.flags.has('e') && this.script) throw new Signal('exit', this.status)
      }
    }
    return this.status
  }

  /** 放到后台 */
  private spawn(l: List, fds: Fds) {
    if (this.pgrp.dead) return
    if (++this.pgrp.n > PROCS) {
      this.pgrp.dead = true
      fds.err.write('bash: fork: retry: Resource temporarily unavailable\nbash: fork: Resource temporarily unavailable\n')
      return
    }
    const kid = this.fork()
    const n = Math.max(0, ...this.jobs.map((x) => x.n)) + 1
    const pid = SHELL_PID + 40 + this.lastPid++ * 7
    const job: Job = { n, pid, text: unparseList(l), state: 'Running', code: 0, sh: kid, done: Promise.resolve() }
    this.env['!'] = String(pid)
    this.locals.add('!')
    if (!this.script && this.depth <= 1) fds.err.write(`[${n}] ${pid}\n`)
    const run = async () => {
      // 让前台先往下走
      await fds.io.sleep(0)
      try {
        job.code = await kid.list(l, { ...fds, feed: { text: '' }, piped: false })
        job.state = job.code ? `Exit ${job.code}` : 'Done'
      } catch (e) {
        if (!(e instanceof Signal || e instanceof Interrupt || e instanceof Broken)) throw e
        job.code = e instanceof Signal ? e.n : 130
        job.state = kid.killed ? (kid.killed === 9 ? 'Killed' : 'Terminated') : job.code ? `Exit ${job.code}` : 'Done'
      } finally {
        this.pgrp.n--
      }
    }
    job.done = run()
    this.jobs.push(job)
  }
  /** 结束了的后台任务，说一声就忘掉 */
  reap(io: Io, quiet = false) {
    for (const j of this.jobs.filter((x) => x.state !== 'Running')) {
      if (!quiet) io.print(`[${j.n}]${j === this.jobs[this.jobs.length - 1] ? '+' : '-'}  ${j.state.padEnd(24)}${j.text}`)
      this.jobs.splice(this.jobs.indexOf(j), 1)
    }
  }

  private async pipeline({ cmds, neg }: { cmds: Node[]; neg: boolean }, fds: Fds) {
    if (neg) this.lenient++
    try {
      if (cmds.length === 1) this.status = await this.node(cmds[0], fds)
      else {
        let input: Pick<Fds, 'feed' | 'piped'> = fds
        const codes: number[] = []
        for (let i = 0; i < cmds.length; i++) {
          const cap = i < cmds.length - 1 ? new Capture(2_000_000) : null
          const from = input
          this.status = await this.isolated(async () => {
            try {
              return await this.node(cmds[i], { ...fds, feed: from.feed, piped: from.piped, out: cap ?? fds.out })
            } catch (e) {
              if (e instanceof Broken) return 141
              throw e
            }
          })
          codes.push(this.status)
          if (cap) input = { feed: { text: cap.text }, piped: true }
        }
        this.arrays.set('PIPESTATUS', { assoc: false, v: new Map(codes.map((c, i) => [String(i), String(c)])) })
        if (this.flags.has('pipefail')) this.status = codes.reduce((a, b) => b || a, 0)
      }
    } finally {
      if (neg) this.lenient--
    }
    if (neg) this.status = this.status ? 0 : 1
  }

  /** 打开重定向，返回新的一组描述符和收尾函数；失败时返回 null */
  private async redirect(redirs: Redir[], fds: Fds): Promise<[Fds, () => void] | null> {
    const cur = { ...fds }
    const files: { path: string; sink: Capture }[] = []
    const done = () => {
      for (const { path, sink } of files) {
        if (!sink.text) continue
        try {
          this.vfs.write(path, sink.text, { append: true })
        } catch (e) {
          fds.err.write(`${this.me}write error: ${(e as Error).message}\n`)
          this.status = 1
        }
        sink.text = ''
      }
    }
    for (const r of redirs) {
      if (r.op === '<<') {
        cur.feed = { text: r.expand ? await this.text(segments(r.target, true), fds) : r.target }
        cur.piped = true
        continue
      }
      if (r.op === '<<<') {
        cur.feed = { text: (await this.text(segments(r.target), fds)) + '\n' }
        cur.piped = true
        continue
      }
      const words = await this.expand([r.target], fds)
      if (words.length !== 1) {
        fds.err.write(`${this.me}${r.target}: ambiguous redirect\n`)
        return null
      }
      const [w] = words
      if (r.op === '>&' && /^[012-]$/.test(w)) {
        const to = w === '1' ? cur.out : w === '2' ? cur.err : { tty: false, write() {} }
        if (r.fd === 2) cur.err = to
        else if (r.fd === 1) cur.out = to
        continue
      }
      const path = this.path(w)
      try {
        if (r.op === '<') {
          if (w === '') throw new VfsError('No such file or directory')
          if (path === '/dev/tty') {
            cur.feed = { text: '', tty: !!asTty(fds.io) }
            cur.piped = false
            continue
          }
          if (path !== '/dev/stdin') cur.feed = { text: path === '/dev/null' ? '' : this.vfs.read(path) }
          cur.piped = true
          continue
        }
        let sink: Sink
        if (path === '/dev/null') sink = { tty: false, write() {} }
        else if (path === '/dev/tty' || path === '/dev/stdout') sink = fds.out
        else if (path === '/dev/stderr') sink = fds.err
        else {
          if (w === '') throw new VfsError('No such file or directory')
          this.vfs.write(w.endsWith('/') ? path + '/' : path, '', { append: r.op.endsWith('>>') })
          const cap = new Capture()
          files.push({ path, sink: cap })
          sink = cap
        }
        const both = r.op.startsWith('&') || (r.op === '>&' && r.fd === 1)
        if (both || r.fd === 1) cur.out = sink
        if (both || r.fd === 2) cur.err = sink
      } catch (e) {
        if (!(e instanceof VfsError)) throw e
        fds.err.write(`${this.me}${w}: ${e.message}\n`)
        return null
      }
    }
    return [cur, done]
  }

  /** 被打断、被杀掉就从这里抛出去 */
  check(fds: { io: Io }) {
    if (this.killed) throw new Signal('exit', 128 + this.killed)
    if (this.pgrp.dead) throw new Signal('exit', 254)
    if ((asTty(fds.io)?.ints ?? 0) > this.mark) throw new Interrupt()
  }
  /** 程序自己接住了 Ctrl+C，往后从头算起 */
  rearm(fds: { io: Io }) {
    this.mark = asTty(fds.io)?.ints ?? this.mark
  }
  /** 能被 Ctrl+C 打断的等待 */
  async nap(ms: number, io: Io) {
    for (let left = ms; ; left -= 80) {
      this.check({ io })
      if (left <= 0 || io.closed) return
      await io.sleep(Math.min(left, 80))
    }
  }
  private async guard(fds: Fds) {
    this.check(fds)
    this.loops++
    if (this.loops % 40 === 0) await fds.io.sleep(0)
    if (asTty(fds.io) || (this.loops < LOOP_MAX && Date.now() - this.since < LOOP_MS)) return
    fds.err.write('Killed\n')
    throw new Signal('return', 137)
  }

  private async node(n: Node, outer: Fds): Promise<number> {
    if (n.k === 'simple') return this.simple(n, outer)
    if (n.k === 'func') {
      this.funcs.set(n.name, n.body)
      return 0
    }
    const r = await this.redirect(n.redirs, outer)
    if (!r) return 1
    const [fds, done] = r
    const cond = async (l: List) => {
      this.lenient++
      try {
        return await this.list(l, fds)
      } finally {
        this.lenient--
      }
    }
    try {
      switch (n.k) {
        case 'cond':
          this.lineno = n.line
          return (await this.cond(n.items, fds)) ? 0 : 1
        case 'sub':
          return await this.isolated(() => this.list(n.body, fds))
        case 'group':
          return await this.list(n.body, fds)
        case 'if':
          for (const [c, body] of n.arms) if ((await cond(c)) === 0) return await this.list(body, fds)
          return n.other ? await this.list(n.other, fds) : (this.status = 0)
        case 'case': {
          const text = await this.text(this.tilde(segments(n.word)), fds)
          this.status = 0
          for (const arm of n.arms) for (const pat of arm.pats) if (globRegex(await this.pattern(pat, fds)).test(text)) return await this.list(arm.body, fds)
          return 0
        }
        case 'for': {
          const words = n.words ? await this.expand(n.words, fds) : this.args.slice(1)
          this.status = 0
          if (n.pick) return await this.select(n, words, fds)
          for (const w of words) {
            await this.guard(fds)
            this.set(n.name, w)
            if (await this.body(n.body, fds)) break
          }
          return this.status
        }
        case 'cfor': {
          const calc = async (s: string) => arith(await this.text(segments(s, true), fds), this.getVar, this.setVar)
          await calc(n.init)
          this.status = 0
          for (; !n.cond.trim() || (await calc(n.cond)); await calc(n.step)) {
            await this.guard(fds)
            if (await this.body(n.body, fds)) break
          }
          return this.status
        }
        case 'while': {
          let last = 0
          for (;;) {
            await this.guard(fds)
            if (fds.io.closed) break
            if (((await cond(n.cond)) === 0) === n.until) break
            const stop = await this.body(n.body, fds)
            last = this.status
            if (stop) break
          }
          return (this.status = last)
        }
      }
    } finally {
      done()
    }
  }
  /** 执行一次循环体，返回是否要跳出 */
  private async body(l: List, fds: Fds): Promise<boolean> {
    try {
      await this.list(l, fds)
      return false
    } catch (e) {
      if (!(e instanceof Signal) || (e.kind !== 'break' && e.kind !== 'continue')) throw e
      if (e.n > 1) throw new Signal(e.kind, e.n - 1)
      return e.kind === 'break'
    }
  }
  private async select(n: Extract<Node, { k: 'for' }>, words: string[], fds: Fds) {
    const menu = words.map((w, i) => `${i + 1}) ${w}\n`).join('')
    fds.err.write(menu)
    for (;;) {
      await this.guard(fds)
      const l = await this.readLine(fds, '#? ')
      if (l === null) return 1
      if (!l.trim()) {
        fds.err.write(menu)
        continue
      }
      this.set('REPLY', l)
      this.set(n.name, words[Number(l) - 1] ?? '')
      if (await this.body(n.body, fds)) return this.status
    }
  }
  /** 从标准输入取一行。没有了返回 null */
  async readLine(fds: Fds, prompt = '', secret = false): Promise<string | null> {
    if (fds.feed.tty && !fds.feed.text) return (await asTty(fds.io)?.line(prompt, { secret })) ?? null
    if (!fds.feed.text) return null
    const e = fds.feed.text.indexOf('\n')
    const l = e < 0 ? fds.feed.text : fds.feed.text.slice(0, e)
    fds.feed.text = e < 0 ? '' : fds.feed.text.slice(e + 1)
    return l
  }

  // ---- 变量 ----

  getVar = (n: string): string => this.read(n)
  setVar = (n: string, v: string) => this.assignVar(n, v)
  read(n: string): string {
    const m = /^(\w+)\[(.*)\]$/.exec(n)
    if (m) return this.item(m[1], m[2]) ?? ''
    if (/^\d$/.test(n)) return this.args[Number(n)] ?? ''
    return this.arrays.get(n)?.v.get('0') ?? this.env[n] ?? ''
  }
  assignVar(n: string, v: string) {
    const m = /^(\w+)\[(.*)\]$/.exec(n)
    if (m) this.setItem(m[1], m[2], v)
    else this.set(n, v)
  }
  /** 下标：普通数组要算成数，负数从末尾数 */
  private index(a: Arr | undefined, sub: string) {
    if (a?.assoc) return sub.replace(/^(["'])(.*)\1$/, '$2')
    const i = arith(sub.replace(/\$\{?(\w+)\}?/g, (_, n: string) => this.getVar(n)), this.getVar)
    return String(i < 0 ? Math.max(0, ...[...(a?.v.keys() ?? [])].map((k) => Number(k) + 1)) + i : i)
  }
  item(name: string, sub: string): string | undefined {
    const a = this.arrays.get(name)
    if (!a) return sub === '0' ? this.env[name] : undefined
    return a.v.get(this.index(a, sub))
  }
  private setItem(name: string, sub: string, v: string) {
    let a = this.arrays.get(name)
    if (!a) {
      a = { assoc: false, v: new Map(this.env[name] === undefined ? [] : [['0', this.env[name]]]) }
      this.arrays.set(name, a)
      delete this.env[name]
    }
    a.v.set(this.index(a, sub), v)
    if (!a.assoc) a.v = new Map([...a.v].sort((x, y) => Number(x[0]) - Number(y[0])))
  }
  set(name: string, value: string) {
    if (this.readonly.has(name)) throw new SyntaxErr(`${name}: readonly variable`)
    const a = this.arrays.get(name)
    if (a) return void a.v.set('0', value)
    if (!(name in this.env)) this.locals.add(name)
    this.env[name] = value
  }
  /** 函数里的局部变量：记下原来的值，返回时放回去 */
  own(name: string) {
    const f = this.frames[this.frames.length - 1]
    if (f && !f.has(name)) f.set(name, this.env[name])
  }
  private async assign(a: Assign, fds: Fds) {
    if (this.readonly.has(a.name)) throw new SyntaxErr(`${a.name}: readonly variable`)
    if (a.list) {
      const old = this.arrays.get(a.name)
      const arr: Arr = a.add && old ? old : { assoc: old?.assoc ?? false, v: new Map() }
      let i = Math.max(-1, ...[...arr.v.keys()].map(Number)) + 1
      for (const w of a.list) {
        const m = /^\[([^\]]*)\]=([\s\S]*)$/.exec(w)
        if (m) {
          const k = this.index(arr, await this.text(segments(m[1]), fds))
          arr.v.set(k, await this.text(segments(m[2]), fds))
          i = Number(k) + 1
        } else for (const x of await this.expand([w], fds)) arr.v.set(String(i++), x)
      }
      delete this.env[a.name]
      this.arrays.set(a.name, arr)
      return
    }
    const v = await this.text(this.tilde(segments(a.raw)), fds)
    if (a.sub !== undefined) {
      const sub = await this.text(segments(a.sub), fds)
      this.setItem(a.name, sub, (a.add ? (this.item(a.name, sub) ?? '') : '') + v)
    } else this.set(a.name, (a.add ? this.getVar(a.name) : '') + v)
  }
  /** declare、local、export、readonly。它们的参数可以是数组赋值，所以不走普通的展开 */
  private async declare(cmd: string, words: string[], fds: Fds): Promise<number> {
    let flags = ''
    const names: (Assign | string)[] = []
    for (const w of words) {
      const a = assignment(w)
      if (a) names.push(a)
      else for (const x of await this.expand([w], fds)) if (/^[-+]\w+$/.test(x)) flags += x.slice(1)
      else names.push(assignment(x) ?? x)
    }
    if (cmd === 'local' && !this.frames.length) {
      fds.err.write(`${this.me}local: can only be used in a function\n`)
      return 1
    }
    if (!names.length || flags.includes('p')) {
      const q = (s: string) => `"${s.replace(/["\\$`]/g, '\\$&')}"`
      const all = Object.keys(this.env).filter((k) => /^\w+$/.test(k) && (cmd !== 'export' || !this.locals.has(k)) && (cmd !== 'readonly' || this.readonly.has(k)))
      const want = names.map((x) => (typeof x === 'string' ? x : x.name))
      for (const k of (want.length ? want : [...all, ...(cmd === 'export' ? [] : this.arrays.keys())]).sort()) {
        const arr = this.arrays.get(k)
        if (arr) fds.out.write(`declare -${arr.assoc ? 'A' : 'a'} ${k}=(${[...arr.v].map(([i, v]) => `[${i}]=${q(v)}`).join(' ')})\n`)
        else if (k in this.env) fds.out.write(`declare -${this.readonly.has(k) ? 'r' : ''}${this.locals.has(k) ? (this.readonly.has(k) ? '' : '-') : 'x'} ${k}=${q(this.env[k])}\n`)
        else {
          fds.err.write(`${this.me}${cmd}: ${k}: not found\n`)
          return 1
        }
      }
      return 0
    }
    let code = 0
    for (const x of names) {
      const name = typeof x === 'string' ? x : x.name
      if (!/^[A-Za-z_]\w*$/.test(name)) {
        fds.err.write(`${this.me}${cmd}: \`${typeof x === 'string' ? x : name}': not a valid identifier\n`)
        code = 1
        continue
      }
      if (cmd !== 'export' && cmd !== 'readonly' && this.frames.length) {
        this.own(name)
        if (typeof x === 'string' && !/[aA]/.test(flags)) this.set(name, '')
      }
      if (/[aA]/.test(flags) && !this.arrays.has(name)) this.arrays.set(name, { assoc: flags.includes('A'), v: new Map() })
      if (typeof x !== 'string') {
        await this.assign(x, fds)
        if (flags.includes('i')) this.env[name] = String(arith(this.env[name], this.getVar))
      }
      if (cmd === 'export' || flags.includes('x')) {
        if (name in this.env) this.locals.delete(name)
      }
      if (cmd === 'readonly' || flags.includes('r')) this.readonly.add(name)
    }
    return code
  }

  // ---- 命令 ----

  private async simple(n: Extract<Node, { k: 'simple' }>, outer: Fds, seen: string[] = []): Promise<number> {
    this.lineno = n.line
    const alias = n.words.length && !this.script ? this.aliases.get(n.words[0]) : undefined
    if (alias !== undefined && !seen.includes(n.words[0])) {
      const ast = parse([alias, ...n.words.slice(1)].join(' '))
      const only = ast.length === 1 && ast[0].pipe.cmds.length === 1 ? ast[0].pipe.cmds[0] : null
      if (only?.k === 'simple')
        return this.simple({ ...only, line: n.line, assigns: [...n.assigns, ...only.assigns], redirs: [...only.redirs, ...n.redirs] }, outer, [...seen, n.words[0]])
      return this.node({ k: 'group', body: ast, redirs: n.redirs }, outer)
    }
    let argv: string[]
    const tmp: string[] = []
    const after: (() => Promise<unknown>)[] = []
    this.procs.push({ tmp, after })
    try {
      if (DECL.has(n.words[0])) {
        const r = await this.redirect(n.redirs, outer)
        if (!r) return 1
        try {
          return await this.declare(n.words[0], n.words.slice(1), r[0])
        } finally {
          r[1]()
        }
      }
      argv = await this.expand(n.words, outer)
      const r = await this.redirect(n.redirs, outer)
      if (!r) return 1
      const [fds, done] = r
      try {
        if (!argv.length) {
          const before = this.status
          this.status = 0
          for (const a of n.assigns) await this.assign(a, outer)
          return n.words.length ? before : this.status
        }
        if (this.flags.has('x')) fds.err.write(`+ ${argv.map((a) => (/^[\w./:=@%+,-]+$/.test(a) ? a : `'${a.replace(/'/g, "'\\''")}'`)).join(' ')}\n`)
        if (!n.assigns.length) return await this.exec(argv, fds)
        const keep = { ...this.env }
        const locals = new Set(this.locals)
        for (const a of n.assigns) {
          await this.assign(a, outer)
          this.locals.delete(a.name)
        }
        try {
          return await this.exec(argv, fds)
        } finally {
          for (const { name: k } of n.assigns) {
            if (k in keep) this.env[k] = keep[k]
            else delete this.env[k]
            if (locals.has(k)) this.locals.add(k)
          }
        }
      } finally {
        done()
      }
    } catch (e) {
      if (!(e instanceof SyntaxErr)) throw e
      outer.err.write(`${this.me}${e.message}\n`)
      if (this.script) throw new Signal('exit', 1)
      return 1
    } finally {
      this.procs.pop()
      for (const f of after) await f()
      if (this.vfs instanceof MemFs) for (const p of tmp) this.vfs.pipes.delete(p)
    }
  }
  /** 正在展开的命令用到的 <( ) 和 >( ) */
  private procs: { tmp: string[]; after: (() => Promise<unknown>)[] }[] = []

  /** 执行一条已经展开好的命令 */
  async exec(argv: string[], fds: Fds): Promise<number> {
    const [name, ...args] = argv
    this.check(fds)
    const fn = this.funcs.get(name)
    if (fn) {
      await this.guard(fds)
      if (this.nest > 400) {
        fds.err.write(`${this.me}${name}: maximum function nesting level exceeded (400)\n`)
        throw new Signal('exit', 1)
      }
      const keep = this.args
      const frame = new Map<string, string | undefined>()
      this.args = [keep[0], ...args]
      this.frames = [...this.frames, frame]
      this.nest++
      try {
        return await this.node(fn, fds)
      } catch (e) {
        if (e instanceof Signal && e.kind === 'return') return (this.status = e.n)
        throw e
      } finally {
        this.nest--
        this.args = keep
        this.frames = this.frames.slice(0, -1)
        for (const [k, v] of frame) {
          if (v === undefined) delete this.env[k]
          else this.env[k] = v
        }
      }
    }
    let cmd = name
    if (name.includes('/')) {
      if (this.opts.visit?.(name)) return 0
      const path = this.path(name)
      const base = path.slice(path.lastIndexOf('/') + 1)
      if (BINS.includes(dirname(path)) && this.has(base)) cmd = base
      else return this.file(name, args, fds)
    }
    if (!this.has(cmd)) {
      // 装在自己 ~/bin 里的
      const own = !name.includes('/') && name && (this.env.PATH ?? '').split(':').filter((d) => d && !BINS.includes(d)).map((d) => this.path(d) + '/' + name).find((p) => this.vfs.stat(p)?.type === 'file')
      if (own) return this.file(own, args, fds)
      fds.err.write(`${this.me}${name}: command not found\n`)
      return 127
    }
    return this.call(cmd, args, fds)
  }

  private async call(name: string, args: string[], f: Fds): Promise<number> {
    const own = this.cmds[name] !== coreutils[name]
    const help = !own && args.length === 1 && args[0] === '--help' && !!manual(name)
    // 自己会答的（gcc、git、python3）不在 VERSIONS 里
    const version = !own && args.length === 1 && args[0] === '--version' ? versionOf(name, !!this.opts.box?.bash.startsWith('4')) : null
    if (version) return f.out.write(version + '\n'), 0
    // 外来命令不知道自己是否在管道里，颜色码由这里去掉
    const wrap = (s: Sink): Sink => (own && !s.tty ? { tty: false, write: (t) => s.write(plain(t)) } : s)
    const err = wrap(f.err)
    const fds: Fds = { ...f, out: wrap(f.out), err: this.script ? { tty: err.tty, write: (t) => err.write(t.replace(/^bash: /, () => this.me)) } : err }
    const io: Io = {
      print: (t = '') => fds.out.write(nl(t)),
      write: (t) => fds.out.write(t),
      ask: (p, o) => f.io.ask(p, o),
      clear: () => fds.out.tty && f.io.clear(),
      sleep: (ms) => this.nap(ms, f.io),
      get closed() {
        return f.io.closed
      },
    }
    const term = asTty(f.io)
    const { opts, top } = this
    const ctx = (feed: Feed): Ctx => ({
      sh: this,
      args: help ? [name] : [...args],
      get stdin() {
        if (feed.tty) throw new NeedStdin()
        return feed.text
      },
      piped: f.piped || !feed.tty && feed !== f.feed,
      out: io.print,
      err: (t) => fds.err.write(nl(t)),
      io,
      tty: fds.out.tty,
      fds: { ...fds, feed },
      term,
      screen: () => {
        if (!term || !fds.out.tty) return null
        const s = term.screen()
        return {
          get rows() {
            return s.rows
          },
          get cols() {
            return s.cols
          },
          key: s.key,
          close: s.close,
          draw: (lines, cursor) => (s.draw(lines, cursor), opts.onScreen?.(top, lines.map(plain).join('\n'))),
        }
      },
      async *chunks() {
        if (!feed.tty) return void (yield feed.text)
        for (let l = await term!.line(''); l !== null; l = await term!.line('')) yield l + '\n'
      },
    })
    const go = async (feed: Feed) => (await (help ? coreutils.man : this.cmds[name])(ctx(feed))) ?? 0
    try {
      try {
        return await go(fds.feed)
      } catch (e) {
        if (!(e instanceof NeedStdin)) throw e
      }
      // 标准输入接着键盘：收到 Ctrl+D 为止
      const each = LINEWISE.has(name) && args.every((a) => !a.startsWith('-') || /^-[iEFwvodsf]/.test(a))
      let all = ''
      let code = 1
      for (;;) {
        const l = await term!.line('')
        if (l === null) break
        if (each) code = Math.min(code, await go({ text: l + '\n' }))
        else all += l + '\n'
      }
      return each ? code : await go({ text: all })
    } catch (e) {
      if (e instanceof Signal || e instanceof Interrupt || e instanceof Broken || e instanceof SyntaxErr) throw e
      fds.err.write(`${name}: ${(e as Error).message}\n`)
      if (!(e instanceof VfsError)) console.error(e)
      return e instanceof CmdError ? e.code : 1
    }
  }

  /** ./程序：脚本、编译出来的占位文件，或者报错 */
  private async file(name: string, args: string[], fds: Fds): Promise<number> {
    const path = this.path(name)
    const fail = (msg: string, code: number) => {
      fds.err.write(`${this.me}${name}: ${msg}\n`)
      return code
    }
    const st = this.vfs.stat(path)
    if (!st) return fail('No such file or directory', 127)
    if (st.type === 'dir') return fail('Is a directory', 126)
    const bit = this.opts.user === 'root' ? 0o111 : st.owner === this.opts.user ? 0o100 : 0o001
    if (!(st.mode & bit)) return fail('Permission denied', 126)
    let text: string
    try {
      text = this.vfs.read(path)
    } catch (e) {
      return fail((e as Error).message, 126)
    }
    if (text.startsWith('\x7fELF')) {
      const r = await runBinary(this, text, name, args, fds)
      return r ?? fail('cannot execute binary file: Exec format error', 126)
    }
    const bang = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(text)
    if (bang) {
      const prog = bang[1].endsWith('/env') ? (bang[2] ?? '') : bang[1].split('/').pop()!
      if (prog !== 'bash' && prog !== 'sh') {
        if (this.has(prog)) return this.call(prog, bang[1].endsWith('/env') || !bang[2] ? [path, ...args] : [bang[2], path, ...args], fds)
        if (bang[1].endsWith('/env')) {
          fds.err.write(`/usr/bin/env: ‘${prog}’: No such file or directory\n`)
          return 127
        }
        return fail(`${bang[1]}: bad interpreter: No such file or directory`, 126)
      }
    }
    return this.runScript(text, name, args, fds)
  }

  // ---- [[ ]] ----

  private async cond(items: string[], fds: Fds): Promise<boolean> {
    let p = 0
    const bad = (t?: string) => new SyntaxErr(t === undefined ? 'unexpected argument to conditional binary operator' : `syntax error in conditional expression near \`${t}'`)
    const word = (raw: string) => this.text(this.tilde(segments(raw)), fds)
    const END = new Set(['&&', '||', ')', undefined])
    const prim = async (skip: boolean): Promise<boolean> => {
      const t = items[p]
      if (t === undefined || t === ')') throw bad(t)
      if (t === '!') return p++, !(await prim(skip))
      if (t === '(') {
        p++
        const v = await or(skip)
        if (items[p++] !== ')') throw bad("expected `)'")
        return v
      }
      if (/^-[a-zA-Z]$/.test(t) && !END.has(items[p + 1])) {
        const x = items[p + 1]
        p += 2
        if (skip) return false
        if (t === '-v') return this.getVar(x) !== '' || x in this.env || this.arrays.has(x)
        return testExpr(this, [t, await word(x)])
      }
      p++
      if (END.has(items[p])) return skip ? false : (await word(t)) !== ''
      const op = items[p++]
      const b = items[p++]
      if (b === undefined) throw bad()
      if (skip) return false
      const a = await word(t)
      if (op === '==' || op === '=' || op === '!=') return globRegex(await this.pattern(b, fds)).test(a) === (op !== '!=')
      if (op === '=~') {
        const m = posixRegex(await word(b), true).exec(a)
        this.arrays.set('BASH_REMATCH', { assoc: false, v: new Map((m ?? []).map((x, i) => [String(i), x ?? ''])) })
        return !!m
      }
      const y = await word(b)
      if (op === '<') return a < y
      if (op === '>') return a > y
      if (/^-(eq|ne|lt|le|gt|ge)$/.test(op)) return testExpr(this, [String(arith(a, this.getVar)), op, String(arith(y, this.getVar))])
      if (/^-(nt|ot|ef)$/.test(op)) return testExpr(this, [a, op, y])
      throw bad(op)
    }
    const and = async (skip: boolean): Promise<boolean> => {
      let v = await prim(skip)
      while (items[p] === '&&') p++, (v = (await prim(skip || !v)) && v)
      return v
    }
    const or = async (skip: boolean): Promise<boolean> => {
      let v = await and(skip)
      while (items[p] === '||') p++, (v = (await and(skip || v)) || v)
      return v
    }
    const v = await or(false)
    if (p < items.length) throw bad(items[p])
    return v
  }

  // ---- 展开 ----

  private tilde(segs: Seg[]): Seg[] {
    const s = segs[0]
    if (s?.t === 'lit' && !s.q && /^~(\/|$)/.test(s.v) && (s.v.length > 1 || segs.length === 1))
      return [{ t: 'lit', v: this.env.HOME ?? this.opts.home, q: true }, { ...s, v: s.v.slice(1) }, ...segs.slice(1)]
    return segs
  }

  /** $@、$*、${数组[@]} 这类一次给出好几个值的。不是这类时返回 null */
  private async items(s: Extract<Seg, { t: 'var' }>, fds: Fds): Promise<string[] | null> {
    const all = s.sub === '@' || s.sub === '*'
    if (!all && s.name !== '@' && s.name !== '*') return null
    if (s.op === 'len') return null
    const arr = this.arrays.get(s.name)
    if (s.op === 'ref') return all ? [...(arr?.v.keys() ?? (s.name in this.env ? ['0'] : []))] : null
    let v = all ? [...(arr?.v.values() ?? (s.name in this.env ? [this.env[s.name]] : []))] : this.args.slice(1)
    if (!s.op) return v
    if (s.op === ':') {
      const [from, len] = (await this.text(segments(s.arg), fds)).split(':').map((x) => arith(x, this.getVar))
      if (!all) v = [this.args[0], ...v]
      const a = from < 0 ? v.length + from : from
      return v.slice(a, len === undefined ? undefined : a + len)
    }
    if (/^:?[-+=?]$/.test(s.op)) return v.length ? (s.op.includes('+') ? [await this.text(segments(s.arg), fds)] : v) : s.op.includes('+') ? [] : [await this.text(segments(s.arg), fds)]
    return Promise.all(v.map((x) => this.modify(s, x, fds)))
  }

  private async value(s: Exclude<Seg, { t: 'lit' }>, fds: Fds): Promise<string> {
    if (s.t === 'cmd') return (await this.capture(s.src, fds)).replace(/\n+$/, '')
    if (s.t === 'math') return String(arith(await this.text(segments(s.src, true), fds), this.getVar, this.setVar))
    if (s.t === 'proc') {
      if (!(this.vfs instanceof MemFs)) return '/dev/null'
      const { vfs } = this
      const { tmp, after } = this.procs[this.procs.length - 1] ?? { tmp: [], after: [] }
      const p = `/dev/fd/${63 - vfs.pipes.size}`
      vfs.pipes.set(p, s.into ? '' : await this.capture(s.src, fds))
      tmp.push(p)
      if (s.into) after.push(() => this.isolated(() => this.source(s.src, { ...fds, feed: { text: vfs.pipes.get(p) ?? '' }, piped: true })))
      return p
    }
    const { name, op } = s
    const list = await this.items(s, fds)
    if (list) return list.join(' ')
    if (op === 'len' && (s.sub === '@' || s.sub === '*')) return String(this.arrays.get(name)?.v.size ?? (name in this.env ? 1 : 0))
    if (op === 'ref') return this.getVar(this.getVar(name))
    let v: string | undefined
    if (s.sub !== undefined) v = this.item(name, await this.text(segments(s.sub), fds))
    else if (/^\d+$/.test(name)) v = this.args[Number(name)]
    else if (name === '?') v = String(this.status)
    else if (name === '$') v = String(SHELL_PID)
    else if (name === '#' || name === '@' || name === '*') v = String(this.args.length - 1)
    else if (name === '-') v = 'himBHs'
    else if (name === '!') v = this.env['!'] ?? ''
    else if (name === 'PWD') v = this.cwd
    else if (name === 'RANDOM') v = String(Math.floor(Math.random() * 32768))
    else if (name === 'SECONDS') v = String(Math.floor((Date.now() - this.since) / 1000))
    else if (name === 'LINENO') v = String(this.lineno)
    else if (this.arrays.has(name)) v = this.arrays.get(name)!.v.get('0')
    else if (Object.hasOwn(this.env, name)) v = this.env[name]
    if (v === undefined && this.flags.has('u') && !/^:?[-+=?]/.test(op)) {
      fds.err.write(`${this.me}${name}: unbound variable\n`)
      throw new Signal('exit', 1)
    }
    if (!op) return v ?? ''
    if (op === 'len') return String([...(v ?? '')].length)
    const arg = () => this.text(segments(s.arg), fds)
    const missing = op.startsWith(':') ? !v : v === undefined
    switch (op.replace(/^:(?=.)/, '')) {
      case '-':
        return missing ? arg() : v!
      case '=':
        if (missing) this.set(name, (v = await arg()))
        return v!
      case '+':
        return missing ? '' : arg()
      case '?':
        if (missing) throw new SyntaxErr(`${name}: ${(await arg()) || 'parameter null or not set'}`)
        return v!
    }
    return this.modify(s, v ?? '', fds)
  }

  /** ${v#模式} ${v/旧/新} ${v:起:长} ${v^^} 这些改写 */
  private async modify(s: Extract<Seg, { t: 'var' }>, text: string, fds: Fds): Promise<string> {
    const { op } = s
    switch (op) {
      case ':': {
        const [from, len] = (await this.text(segments(s.arg), fds)).split(':').map((x) => arith(x, this.getVar))
        const chars = [...text]
        const a = from < 0 ? Math.max(0, chars.length + from) : from || 0
        return chars.slice(a, len === undefined ? undefined : len < 0 ? len : a + len).join('')
      }
      case '#':
      case '##':
      case '%':
      case '%%': {
        const re = globRegex(await this.pattern(s.arg, fds))
        const cuts = Array.from({ length: text.length + 1 }, (_, i) => i)
        if (op === '##' || op === '%') cuts.reverse()
        for (const i of cuts) if (op[0] === '#' ? re.test(text.slice(0, i)) : re.test(text.slice(i))) return op[0] === '#' ? text.slice(i) : text.slice(0, i)
        return text
      }
      case '/':
      case '//': {
        const at = s.arg.search(/(?<!\\)\//)
        const from = await this.pattern(at < 0 ? s.arg : s.arg.slice(0, at), fds)
        const to = at < 0 ? '' : await this.text(segments(s.arg.slice(at + 1)), fds)
        return text.replace(new RegExp(globRegex(from, false).source, op === '//' ? 'gu' : 'u'), () => to)
      }
      case '^':
        return text.replace(/^./u, (c) => c.toUpperCase())
      case '^^':
        return text.toUpperCase()
      case ',':
        return text.replace(/^./u, (c) => c.toLowerCase())
      case ',,':
        return text.toLowerCase()
    }
    return text
  }

  private async pattern(raw: string, fds: Fds): Promise<string> {
    let out = ''
    for (const s of segments(raw)) out += s.t === 'lit' ? (s.q ? esc(s.v) : s.v) : s.q ? esc(await this.value(s, fds)) : await this.value(s, fds)
    return out
  }

  /** 展开成一个字符串，不分词也不通配 */
  private async text(segs: Seg[], fds: Fds): Promise<string> {
    let out = ''
    for (const s of segs) out += s.t === 'lit' ? s.v : await this.value(s, fds)
    return out
  }

  private async expand(words: string[], fds: Fds): Promise<string[]> {
    const out: string[] = []
    const ifs = this.env.IFS ?? ' \t\n'
    const cutAt = new RegExp(`[${ifs.replace(/[\\\]^-]/g, '\\$&') || '\\0'}]+`)
    for (const raw of words.flatMap(braces)) {
      let cur: { s: string; pat: string; glob: boolean } | null = null
      const fields: { s: string; pat: string; glob: boolean }[] = []
      const add = (s: string, q: boolean) => {
        cur ??= { s: '', pat: '', glob: false }
        cur.s += s
        cur.pat += q ? esc(s) : s
        cur.glob ||= !q && /[*?[]/.test(s)
      }
      const cut = () => {
        if (cur) fields.push(cur)
        cur = null
      }
      const split = (v: string) =>
        v.split(cutAt).forEach((part, i) => {
          if (i) cut()
          if (part) add(part, false)
        })
      for (const seg of this.tilde(segments(raw))) {
        if (seg.t === 'lit') {
          if (seg.v || seg.q) add(seg.v, seg.q)
          continue
        }
        const list = seg.t === 'var' ? await this.items(seg, fds) : null
        if (list && seg.t === 'var') {
          if (seg.q && (seg.sub ?? seg.name) === '*') add(list.join(ifs[0] ?? ''), true)
          else
            list.forEach((a, i) => {
              if (i) cut()
              if (seg.q) add(a, true)
              else split(a)
            })
        } else {
          const v = await this.value(seg, fds)
          if (seg.q) add(v, true)
          else split(v)
        }
      }
      cut()
      for (const f of fields) {
        const hits = f.glob && !this.flags.has('f') ? this.glob(f.pat) : []
        out.push(...(hits.length ? hits : [f.s]))
      }
    }
    return out
  }

  glob(pat: string): string[] {
    const abs = pat.startsWith('/')
    let found = [abs ? '/' : '']
    const parts = pat.split('/').filter((x, i, a) => x || i === a.length - 1)
    parts.forEach((part, i) => {
      const last = i === parts.length - 1
      const next: string[] = []
      for (const base of found) {
        if (!part) {
          if (this.vfs.stat(this.path(base || '.'))?.type === 'dir') next.push(base)
          continue
        }
        const add = (name: string) => next.push(base + name + (last ? '' : '/'))
        if (!/(?<!\\)[*?[]/.test(part)) {
          const name = part.replace(/\\(.)/g, '$1')
          const st = this.vfs.stat(this.path(base + name))
          if (st && (last || st.type === 'dir')) add(name)
          continue
        }
        const re = globRegex(part)
        let names: string[] = []
        try {
          names = this.vfs.list(this.path(base || '.'))
        } catch {
          continue
        }
        for (const name of names) {
          if (name.startsWith('.') && !part.startsWith('.')) continue
          if (re.test(name) && (last || this.vfs.stat(this.path(base + name))?.type === 'dir')) add(name)
        }
      }
      found = next
    })
    return found.filter(Boolean)
  }

  // ---- 补全 ----

  complete(line: string): { line: string; list?: string[] } {
    let start = 0
    let quote = ''
    let words: string[] = []
    let i = 0
    const end = () => {
      if (i > start) words.push(line.slice(start, i))
    }
    while (i < line.length) {
      const c = line[i]
      if (quote) {
        if (c === '\\' && quote === '"') i++
        else if (c === quote) quote = ''
      } else if (c === '\\') i++
      else if (c === "'" || c === '"') quote = c
      else if (/\s/.test(c)) {
        end()
        start = i + 1
      } else if (/[|&;()`]/.test(c)) {
        words = []
        start = i + 1
      } else if (/[<>]/.test(c)) {
        end()
        words = words.length ? words : ['']
        start = i + 1
      }
      i++
    }
    const raw = line.slice(start)
    const head = line.slice(0, start)
    const open = quote ? raw.indexOf(quote) : -1
    const cur = (open >= 0 ? raw.slice(0, open) + raw.slice(open + 1) : raw).replace(/\\(.)/g, '$1').replace(/^(['"])(.*)\1$/, '$2')
    while (/^[A-Za-z_]\w*=/.test(words[0] ?? '') || (['sudo', 'time', 'xargs', 'env', 'nohup'].includes(words[0]) && !cur.startsWith('-'))) words.shift()
    const alias = this.aliases.get(words[0])
    if (alias) words = [...alias.split(/\s+/), ...words.slice(1)]

    const finish = (prefix: string, hits: string[], show = hits): { line: string; list?: string[] } => {
      if (!hits.length) return { line }
      let common = hits[0]
      for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1)
      const q = (s: string) => (quote ? quote + s : s.replace(/[\s'"\\$&|;<>()*?[\]`!#]/g, '\\$&').replace(/^\\([$])(?=\w*$)/, '$1'))
      if (hits.length === 1) {
        const dir = common.endsWith('/') || common.endsWith(':')
        return { line: head + q(prefix + common) + (dir ? '' : quote + ' ') }
      }
      if ((prefix + common).length > cur.length) return { line: head + q(prefix + common) }
      return { line, list: show }
    }

    if (/^\$\w*$/.test(cur) && quote !== "'") return finish('$', [...new Set([...Object.keys(this.env), ...this.arrays.keys()])].filter((k) => /^\w/.test(k) && k.startsWith(cur.slice(1))).sort())
    const aboutCmds = words.length === 1 && ['man', 'which', 'type', 'help', 'whatis'].includes(words[0])
    if ((!words.length || aboutCmds) && !/^[~/.]|\//.test(cur)) {
      const all = new Set([...this.names().filter((n) => /^\w/.test(n)), ...(aboutCmds ? [] : [...this.aliases.keys(), ...this.funcs.keys()])])
      return finish('', [...all].filter((n) => n.startsWith(cur)).sort())
    }
    const own = Object.hasOwn(this.cmds, words[0]) ? this.cmds[words[0]].complete?.(words, cur, this) : null
    if (own) return finish('', own.filter((n) => n.startsWith(cur)))
    if (cur === '~') return { line: line + '/' }

    const at = cur.lastIndexOf('/') + 1
    const [dir, base] = [cur.slice(0, at), cur.slice(at)]
    let names: string[] = []
    try {
      names = this.vfs.list(this.path(dir || '.')).filter((n) => n.startsWith(base))
    } catch {
      return { line }
    }
    const isDir = (n: string) => this.vfs.stat(this.path(dir + n))?.type === 'dir'
    if (['cd', 'rmdir', 'pushd'].includes(words[0])) names = names.filter(isDir)
    else if (!words.length) names = names.filter((n) => isDir(n) || (this.vfs.stat(this.path(dir + n))?.mode ?? 0) & 0o111)
    return finish(dir, names.map((n) => (isDir(n) ? n + '/' : n)))
  }

  // ---- 交互 ----

  prompt() {
    if (this.opts.prompt) return this.opts.prompt(this)
    const { user, host, home } = this.opts
    const where = this.cwd === home ? '~' : this.cwd.startsWith(home + '/') ? '~' + this.cwd.slice(home.length) : this.cwd
    const at = this.now()
    const p = (n: number) => String(n).padStart(2, '0')
    const cst = new Date(at.getTime() + 8 * 3600000)
    const f: Record<string, () => string> = {
      u: () => user, h: () => host.split('.')[0], H: () => host, w: () => where, W: () => (where === '~' ? '~' : where.split('/').pop() || '/'), $: () => (user === 'root' ? '#' : '$'),
      n: () => '\n', e: () => '\x1b', '[': () => '', ']': () => '', '\\': () => '\\', s: () => 'bash', j: () => String(this.jobs.length), '!': () => String(this.history.length + 1),
      t: () => `${p(cst.getUTCHours())}:${p(cst.getUTCMinutes())}:${p(cst.getUTCSeconds())}`, A: () => `${p(cst.getUTCHours())}:${p(cst.getUTCMinutes())}`,
      d: () => cst.toUTCString().replace(/^(\w+), (\d+) (\w+).*/, '$1 $3 $2'),
    }
    return (this.env.PS1 ?? '')
      .replace(/\\(033|.)/gs, (all, c: string) => (c === '033' ? '\x1b' : (f[c]?.() ?? all)))
      .replace(/\$\{?(\w+|\?)\}?/g, (_, n: string) => (n === '?' ? String(this.status) : this.getVar(n)))
  }

  /** !! !n !-n !开头 !$ !*，以及 ^旧^新。没用到时返回 null */
  private bang(line: string): string | null {
    let bad: string | null = null
    const last = this.history[this.history.length - 1]
    const quick = /^\^([^^]+)\^([^^]*)\^?$/.exec(line)
    if (quick) {
      if (!last?.includes(quick[1])) throw new Error(`bash: ${line}: substitution failed`)
      return last.replace(quick[1], () => quick[2])
    }
    const out = line.replace(/'[^']*'|\\.|!(!|\$|\*|\^|-?\d+|[A-Za-z][\w.-]*)/g, (all, ref?: string) => {
      if (!ref) return all
      const words = last?.trim().split(/\s+/) ?? []
      let hit: string | undefined
      if (ref === '!') hit = last
      else if (ref === '$') hit = words[words.length - 1]
      else if (ref === '^') hit = words[1]
      else if (ref === '*') hit = words.slice(1).join(' ')
      else if (/^-?\d+$/.test(ref)) hit = this.history[Number(ref) < 0 ? this.history.length + Number(ref) : Number(ref) - 1]
      else hit = this.history.findLast((h) => h.startsWith(ref))
      if (hit === undefined) bad ??= all
      return hit ?? all
    })
    if (bad) throw new Error(`bash: ${bad}: event not found`)
    return out === line ? null : out
  }

  /** bash 里再敲 bash：里面那层自己收发，退出后回到外面 */
  async session(io: Io) {
    this.depth = 0
    this.killed = 0
    await ShellImpl.loop(this, io)
  }
  repl = (io: Io) => ShellImpl.loop(this, io)

  private static async loop(sh: ShellImpl, io: Io) {
    sh.exiting = false
    const term = asTty(io)
    const ask = async (p: string, main: boolean): Promise<string | null> => {
      const o = main ? { history: sh.history, complete: (l: string) => sh.complete(l) } : {}
      return term ? term.line(p, o) : io.ask(p, o)
    }
    while (!sh.exiting && !io.closed) {
      sh.reap(io)
      let line: string | null
      try {
        const p = sh.prompt()
        sh.asked = plain(p)
        line = await ask(p, true)
        if (line === null) {
          // Ctrl+D 等于敲了 exit
          io.print('exit')
          sh.exiting = true
          sh.opts.onRun?.('exit', '', sh.status)
          return
        }
        if (!line.trim()) continue
        try {
          const real = sh.bang(line)
          if (real) io.print((line = real))
        } catch (e) {
          io.print((e as Error).message)
          continue
        }
        for (;;) {
          try {
            parse(line)
          } catch (e) {
            if (e instanceof Incomplete) {
              const more = await ask('> ', false)
              if (more !== null) {
                line += '\n' + more
                continue
              }
              io.print('')
            }
          }
          break
        }
      } catch (e) {
        if (!(e instanceof Interrupt)) throw e
        sh.status = 130
        continue
      }
      if (!line.startsWith(' ') && line !== sh.history[sh.history.length - 1]) sh.history.push(line)
      let tail = '\n'
      const keepLine: Io = Object.create(io, {
        write: { value: (t: string) => ((tail = t || tail), io.write(t)) },
        print: { value: (t?: string) => ((tail = '\n'), io.print(t)) },
        ...(term && { line: { value: (p: string, o?: object) => ((tail = '\n'), term.line(p, o)) } }),
      })
      await sh.run(line, keepLine)
      // 输出没有以换行结尾时补一个，免得下一条命令的回显接在后面
      if (!tail.endsWith('\n') && !(term && term.ints > sh.mark)) io.write('\n')
    }
  }
}

const esc = (s: string) => s.replace(/[\\*?[\]]/g, '\\$&')

export const createShell = (opts: ShellOpts): Shell => new ShellImpl(opts)
