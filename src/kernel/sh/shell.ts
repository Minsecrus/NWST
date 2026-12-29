import type { Io } from '../term'
import { runBinary } from './build'
import type { Cmd, CmdCtx, Shell, ShellOpts, Vfs } from './types'
import { coreutils } from './coreutils'
import { plain } from './fmt'
import { manual } from './man'
import { Incomplete, SyntaxErr, arith, braces, globRegex, parse, segments, type List, type Node, type Redir, type Seg } from './parse'
import { CmdError } from './util'
import { MemFs, VfsError, dirname } from './vfs'

export interface Sink {
  write(text: string): void
  /** 直接通到屏幕。管道、重定向、命令替换里为 false，颜色和分栏据此关闭 */
  tty: boolean
}
export interface Fds {
  /** 标准输入。同一重定向里的命令共用一份，read 每次从里面取走一行 */
  feed: { text: string }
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
}

/** break / continue / return / exit */
export class Signal {
  constructor(
    public kind: 'break' | 'continue' | 'return' | 'exit',
    public n: number,
  ) {}
}
export class Capture implements Sink {
  tty = false
  text = ''
  write(t: string) {
    this.text += t
  }
}

const GIT = 'add am bisect blame branch checkout cherry-pick clean clone commit config diff fetch grep help init log merge mv pull push rebase reflog remote reset restore revert rm show stash status switch tag'.split(' ')
const ALWAYS = new Set(['cd', 'pwd', 'exit', 'logout', 'true', 'false', ':'])
const BINS = ['/bin', '/usr/bin', '/usr/local/bin', '/sbin', '/usr/sbin']
const LOOP_MAX = 5000
const LOOP_MS = 60000
const nl = (t: string) => t.replace(/\n$/, '') + '\n'

interface State {
  cwd: string
  env: Record<string, string>
  locals: Set<string>
  args: string[]
  aliases: Map<string, string>
  funcs: Map<string, Node>
}

export class ShellImpl implements Shell {
  vfs: Vfs
  cwd: string
  env: Record<string, string>
  history: string[] = []
  status = 0
  /** 没有 export 的变量名 */
  locals = new Set<string>()
  /** $0 $1 … */
  args: string[] = ['bash']
  aliases = new Map([['ll', 'ls -alF'], ['la', 'ls -A'], ['l', 'ls -CF']])
  funcs = new Map<string, Node>()
  cmds: Record<string, Cmd>
  exiting = false
  /** make 的 $(shell date) 要读真实年份，临时换掉时钟 */
  clock: (() => Date) | null = null
  private depth = 0
  private loops = 0
  private since = 0

  constructor(readonly opts: ShellOpts) {
    this.vfs = opts.vfs
    this.cwd = opts.vfs.stat(opts.home)?.type === 'dir' ? opts.home : '/'
    this.env = {
      SHELL: '/bin/bash', USER: opts.user, LOGNAME: opts.user, HOME: opts.home, HOSTNAME: opts.host, LANG: 'C.UTF-8',
      PATH: '/usr/local/bin:/usr/bin:/bin', TERM: 'xterm-256color', PWD: this.cwd, ...opts.env,
    }
    this.cmds = { ...coreutils, ...opts.cmds }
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
    return { cwd: this.cwd, env: { ...this.env }, locals: new Set(this.locals), args: this.args, aliases: new Map(this.aliases), funcs: new Map(this.funcs) }
  }
  load(s: State) {
    Object.assign(this, s)
  }

  async run(line: string, io: Io) {
    const rec: string[] = []
    const tty: Sink = {
      tty: true,
      write(t) {
        if (!t) return
        rec.push(t)
        if (/[^\n]\n$|^\n$/.test(t)) io.print(t.slice(0, -1))
        else io.write(t)
      },
    }
    const top = this.depth === 0
    if (top) {
      this.loops = 0
      this.since = Date.now()
    }
    this.depth++
    try {
      await this.source(line, { feed: { text: '' }, piped: false, out: tty, err: tty, io })
    } catch (e) {
      if (!(e instanceof Signal)) throw e
      this.status = e.n
      if (e.kind === 'exit') this.exiting = true
    } finally {
      this.depth--
    }
    const output = plain(rec.join(''))
    if (top && line.trim()) this.opts.onRun?.(line, output, this.status)
    return { output, code: this.status }
  }

  /** 解析并执行一段文本，语法错误打印到 err */
  async source(text: string, fds: Fds): Promise<number> {
    try {
      return await this.list(parse(text), fds)
    } catch (e) {
      if (!(e instanceof SyntaxErr || e instanceof Incomplete)) throw e
      fds.err.write(`bash: ${e.message}\n`)
      return (this.status = 2)
    }
  }

  /** 在子 shell 里执行并取回输出 */
  async capture(text: string, fds: Fds): Promise<string> {
    const cap = new Capture()
    await this.isolated(() => this.source(text, { ...fds, out: cap }))
    return cap.text
  }

  /** 子 shell：目录与变量的改动不外泄，exit 只退出子 shell */
  async isolated(f: () => Promise<number>): Promise<number> {
    const keep = this.save()
    try {
      return await f()
    } catch (e) {
      if (e instanceof Signal && e.kind !== 'break' && e.kind !== 'continue') return (this.status = e.n)
      throw e
    } finally {
      this.load(keep)
    }
  }

  async script(text: string, name: string, args: string[], fds: Fds) {
    return this.isolated(() => {
      this.args = [name, ...args]
      return this.source(text, fds)
    })
  }

  private async list(l: List, fds: Fds): Promise<number> {
    for (const { op, pipe } of l) {
      if (fds.io.closed) return this.status
      if ((op === '&&' && this.status) || (op === '||' && !this.status)) continue
      await this.pipeline(pipe, fds)
    }
    return this.status
  }

  private async pipeline({ cmds, neg }: { cmds: Node[]; neg: boolean }, fds: Fds) {
    if (cmds.length === 1) this.status = await this.node(cmds[0], fds)
    else {
      let input: Pick<Fds, 'feed' | 'piped'> = fds
      for (let i = 0; i < cmds.length; i++) {
        const cap = i < cmds.length - 1 ? new Capture() : null
        const from = input
        this.status = await this.isolated(() => this.node(cmds[i], { ...fds, feed: from.feed, piped: from.piped, out: cap ?? fds.out }))
        if (cap) input = { feed: { text: cap.text }, piped: true }
      }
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
          fds.err.write(`bash: write error: ${(e as Error).message}\n`)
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
        fds.err.write(`bash: ${r.target}: ambiguous redirect\n`)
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
        fds.err.write(`bash: ${w}: ${e.message}\n`)
        return null
      }
    }
    return [cur, done]
  }

  private guard(fds: Fds) {
    if (++this.loops < LOOP_MAX && Date.now() - this.since < LOOP_MS) return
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
    try {
      switch (n.k) {
        case 'sub':
          return await this.isolated(() => this.list(n.body, fds))
        case 'group':
          return await this.list(n.body, fds)
        case 'if':
          for (const [cond, body] of n.arms) if ((await this.list(cond, fds)) === 0) return await this.list(body, fds)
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
          for (const w of words) {
            this.guard(fds)
            this.set(n.name, w)
            if (await this.body(n.body, fds)) break
          }
          return this.status
        }
        case 'while': {
          let last = 0
          for (;;) {
            this.guard(fds)
            if (fds.io.closed) break
            if (((await this.list(n.cond, fds)) === 0) === n.until) break
            const stop = await this.body(n.body, fds)
            last = this.status
            if (stop) break
            if (this.loops % 50 === 0) await fds.io.sleep(0)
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

  set(name: string, value: string) {
    if (!(name in this.env)) this.locals.add(name)
    this.env[name] = value
  }

  private async simple(n: Extract<Node, { k: 'simple' }>, outer: Fds, seen: string[] = []): Promise<number> {
    const alias = n.words.length ? this.aliases.get(n.words[0]) : undefined
    if (alias !== undefined && !seen.includes(n.words[0])) {
      const ast = parse([alias, ...n.words.slice(1)].join(' '))
      const only = ast.length === 1 && ast[0].pipe.cmds.length === 1 ? ast[0].pipe.cmds[0] : null
      if (only?.k === 'simple')
        return this.simple({ ...only, assigns: [...n.assigns, ...only.assigns], redirs: [...only.redirs, ...n.redirs] }, outer, [...seen, n.words[0]])
      return this.node({ k: 'group', body: ast, redirs: n.redirs }, outer)
    }
    let argv: string[]
    const assigns: [string, string][] = []
    try {
      argv = await this.expand(n.words, outer)
      for (const [k, raw] of n.assigns) assigns.push([k, await this.text(this.tilde(segments(raw)), outer)])
    } catch (e) {
      if (!(e instanceof SyntaxErr)) throw e
      outer.err.write(`bash: ${e.message}\n`)
      return 1
    }
    const r = await this.redirect(n.redirs, outer)
    if (!r) return 1
    const [fds, done] = r
    try {
      if (!argv.length) {
        for (const [k, v] of assigns) this.set(k, v)
        return n.words.length || n.assigns.some(([, raw]) => /\$\(|`/.test(raw)) ? this.status : 0
      }
      if (!assigns.length) return await this.exec(argv, fds)
      const keep = { ...this.env }
      const locals = new Set(this.locals)
      Object.assign(this.env, Object.fromEntries(assigns))
      for (const [k] of assigns) this.locals.delete(k)
      try {
        return await this.exec(argv, fds)
      } finally {
        for (const [k] of assigns) {
          if (k in keep) this.env[k] = keep[k]
          else delete this.env[k]
          if (locals.has(k)) this.locals.add(k)
        }
      }
    } finally {
      done()
    }
  }

  /** 执行一条已经展开好的命令 */
  async exec(argv: string[], fds: Fds): Promise<number> {
    const [name, ...args] = argv
    const fn = this.funcs.get(name)
    if (fn) {
      this.guard(fds)
      const keep = this.args
      this.args = [keep[0], ...args]
      try {
        return await this.node(fn, fds)
      } catch (e) {
        if (e instanceof Signal && e.kind === 'return') return (this.status = e.n)
        throw e
      } finally {
        this.args = keep
      }
    }
    let cmd = name
    if (name.includes('/')) {
      const path = this.path(name)
      const base = path.slice(path.lastIndexOf('/') + 1)
      if (BINS.includes(dirname(path)) && this.has(base)) cmd = base
      else return this.file(name, args, fds)
    }
    if (!this.has(cmd)) {
      fds.err.write(`bash: ${name}: command not found\n`)
      return 127
    }
    return this.call(cmd, args, fds)
  }

  private async call(name: string, args: string[], f: Fds): Promise<number> {
    const own = this.cmds[name] !== coreutils[name]
    const help = !own && args.length === 1 && args[0] === '--help' && !!manual(name)
    // 外来命令不知道自己是否在管道里，颜色码由这里去掉
    const wrap = (s: Sink): Sink => (own && !s.tty ? { tty: false, write: (t) => s.write(plain(t)) } : s)
    const fds: Fds = { ...f, out: wrap(f.out), err: wrap(f.err) }
    const io: Io = {
      print: (t = '') => fds.out.write(nl(t)),
      write: (t) => fds.out.write(t),
      ask: (p, o) => f.io.ask(p, o),
      clear: () => fds.out.tty && f.io.clear(),
      sleep: (ms) => f.io.sleep(ms),
      get closed() {
        return f.io.closed
      },
    }
    const ctx: Ctx = { sh: this, args: help ? [name] : args, stdin: fds.feed.text, piped: fds.piped, out: io.print, err: (t) => fds.err.write(nl(t)), io, tty: fds.out.tty, fds }
    try {
      return (await (help ? coreutils.man : this.cmds[name])(ctx)) ?? 0
    } catch (e) {
      if (e instanceof Signal) throw e
      fds.err.write(`${name}: ${(e as Error).message}\n`)
      if (!(e instanceof VfsError)) console.error(e)
      return e instanceof CmdError ? e.code : 1
    }
  }

  /** ./程序：脚本、编译出来的占位文件，或者报错 */
  private async file(name: string, args: string[], fds: Fds): Promise<number> {
    const path = this.path(name)
    const fail = (msg: string, code: number) => {
      fds.err.write(`bash: ${name}: ${msg}\n`)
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
    return this.script(text, name, args, fds)
  }

  // ---- 展开 ----

  private tilde(segs: Seg[]): Seg[] {
    const s = segs[0]
    if (s?.t === 'lit' && !s.q && /^~(\/|$)/.test(s.v) && (s.v.length > 1 || segs.length === 1))
      return [{ t: 'lit', v: this.env.HOME ?? this.opts.home, q: true }, { ...s, v: s.v.slice(1) }, ...segs.slice(1)]
    return segs
  }

  private async value(s: Exclude<Seg, { t: 'lit' }>, fds: Fds): Promise<string> {
    if (s.t === 'cmd') return (await this.capture(s.src, fds)).replace(/\n+$/, '')
    if (s.t === 'math') return String(arith(await this.text(segments(s.src, true), fds), (n) => this.env[n] ?? ''))
    const { name, op } = s
    let v: string | undefined
    if (/^\d$/.test(name)) v = this.args[Number(name)]
    else if (name === '?') v = String(this.status)
    else if (name === '$') v = '20417'
    else if (name === '#') v = String(this.args.length - 1)
    else if (name === '@' || name === '*') v = this.args.slice(1).join(' ')
    else if (name === '-') v = 'himBHs'
    else if (name === '!') v = ''
    else if (name === 'PWD') v = this.cwd
    else if (name === 'RANDOM') v = String(Math.floor(Math.random() * 32768))
    else if (Object.hasOwn(this.env, name)) v = this.env[name]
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
      case ':': {
        const [from, len] = (await arg()).split(':').map(Number)
        const chars = [...(v ?? '')]
        const a = from < 0 ? Math.max(0, chars.length + from) : from || 0
        return chars.slice(a, len === undefined ? undefined : len < 0 ? len : a + len).join('')
      }
      case '#':
      case '##':
      case '%':
      case '%%': {
        const text = v ?? ''
        const re = globRegex(await this.pattern(s.arg, fds))
        const cuts = Array.from({ length: text.length + 1 }, (_, i) => i)
        if (op === '##' || op === '%') cuts.reverse()
        for (const i of cuts) {
          if (op[0] === '#' ? re.test(text.slice(0, i)) : re.test(text.slice(i))) return op[0] === '#' ? text.slice(i) : text.slice(0, i)
        }
        return text
      }
      case '/':
      case '//': {
        const at = s.arg.search(/(?<!\\)\//)
        const from = await this.pattern(at < 0 ? s.arg : s.arg.slice(0, at), fds)
        const to = at < 0 ? '' : await this.text(segments(s.arg.slice(at + 1)), fds)
        return (v ?? '').replace(new RegExp(globRegex(from, false).source, op === '//' ? 'gu' : 'u'), () => to)
      }
      case '^':
        return (v ?? '').replace(/^./u, (c) => c.toUpperCase())
      case '^^':
        return (v ?? '').toUpperCase()
      case ',':
        return (v ?? '').replace(/^./u, (c) => c.toLowerCase())
      case ',,':
        return (v ?? '').toLowerCase()
    }
    return v ?? ''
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
      for (const seg of this.tilde(segments(raw))) {
        if (seg.t === 'lit') {
          if (seg.v || seg.q) add(seg.v, seg.q)
        } else if (seg.t === 'var' && seg.name === '@' && !seg.op) {
          this.args.slice(1).forEach((a, i) => {
            if (i) cut()
            add(a, seg.q)
          })
        } else {
          const v = await this.value(seg, fds)
          if (seg.q) add(v, true)
          else
            v.split(/[ \t\n]+/).forEach((part, i) => {
              if (i) cut()
              if (part) add(part, false)
            })
        }
      }
      cut()
      for (const f of fields) {
        const hits = f.glob ? this.glob(f.pat) : []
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
    while (/^[A-Za-z_]\w*=/.test(words[0] ?? '') || (['sudo', 'time', 'xargs', 'env'].includes(words[0]) && !cur.startsWith('-'))) words.shift()

    const finish = (prefix: string, hits: string[], show = hits): { line: string; list?: string[] } => {
      if (!hits.length) return { line }
      let common = hits[0]
      for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1)
      const q = (s: string) => (quote ? quote + s : s.replace(/[\s'"\\$&|;<>()*?[\]`!#]/g, '\\$&').replace(/^\\([$])(?=\w*$)/, '$1'))
      if (hits.length === 1) {
        const dir = common.endsWith('/')
        return { line: head + q(prefix + common) + (dir ? '' : quote + ' ') }
      }
      if ((prefix + common).length > cur.length) return { line: head + q(prefix + common) }
      return { line, list: show }
    }

    if (/^\$\w*$/.test(cur) && quote !== "'") return finish('$', Object.keys(this.env).filter((k) => k.startsWith(cur.slice(1))).sort())
    const aboutCmds = words.length === 1 && ['man', 'which', 'type', 'help'].includes(words[0])
    if ((!words.length || aboutCmds) && !/^[~/.]|\//.test(cur)) {
      const all = new Set([...this.names().filter((n) => /^\w/.test(n)), ...(aboutCmds ? [] : [...this.aliases.keys(), ...this.funcs.keys()])])
      return finish('', [...all].filter((n) => n.startsWith(cur)).sort())
    }
    if (words.length === 1 && words[0] === 'git' && !cur.startsWith('-')) return finish('', GIT.filter((n) => n.startsWith(cur)))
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
    return `\x1b[1;32m${user}@${host}\x1b[0m:\x1b[1;34m${where}\x1b[0m${user === 'root' ? '#' : '$'} `
  }

  /** !! !n !-n !开头 !$，没用到时原样返回 */
  private bang(line: string): string | null {
    let bad: string | null = null
    const out = line.replace(/'[^']*'|\\.|!(!|\$|-?\d+|[A-Za-z][\w.-]*)/g, (all, ref?: string) => {
      if (!ref) return all
      const last = this.history[this.history.length - 1]
      let hit: string | undefined
      if (ref === '!') hit = last
      else if (ref === '$') hit = last?.trim().split(/\s+/).pop()
      else if (/^-?\d+$/.test(ref)) hit = this.history[Number(ref) < 0 ? this.history.length + Number(ref) : Number(ref) - 1]
      else hit = this.history.findLast((h) => h.startsWith(ref))
      if (hit === undefined) bad ??= all
      return hit ?? all
    })
    if (bad) throw new Error(`bash: ${bad}: event not found`)
    return out === line ? null : out
  }

  repl = async (io: Io) => {
    this.exiting = false
    while (!this.exiting && !io.closed) {
      let line = await io.ask(this.prompt(), { history: this.history, complete: (l) => this.complete(l) })
      if (!line.trim()) continue
      try {
        const real = this.bang(line)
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
            line += '\n' + (await io.ask('> '))
            continue
          }
        }
        break
      }
      if (!line.startsWith(' ') && line !== this.history[this.history.length - 1]) this.history.push(line)
      let tail = '\n'
      const keepLine: Io = Object.create(io, {
        write: { value: (t: string) => ((tail = t || tail), io.write(t)) },
        print: { value: (t?: string) => ((tail = '\n'), io.print(t)) },
      })
      await this.run(line, keepLine)
      // 输出没有以换行结尾时补一个，免得下一条命令的回显接在后面
      if (!tail.endsWith('\n')) io.write('\n')
    }
  }
}

const esc = (s: string) => s.replace(/[\\*?[\]]/g, '\\$&')

export const createShell = (opts: ShellOpts): Shell => new ShellImpl(opts)
