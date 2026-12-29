// gcc 与 make。gcc 真的检查源码，产物是个占位文件，里面存着预处理后的程序，运行时交给 cc.ts 执行。
import { CError, check, execute, pack, preprocess, unpack, type Diag, type Unit } from './cc'
import { width } from './fmt'
import type { Ctx, Fds, ShellImpl } from './shell'
import { FREESHELL } from './box'
import { asTty } from './tty'
import { CmdError, defs, getopt, isDir, msg } from './util'
import { basename, dirname } from './vfs'

const ELF = '\x7fELF\x02\x01\x01\0\0\0\0\0\0\0\0\0'
const binary = (units: Unit[], exe: boolean) => `${ELF}${exe ? '\x03' : '\x01'}\0>\0\x01\0\0\0\0.text\0${pack(units)}\0.end\0`
export const contents = (text: string): { units: Unit[]; exe: boolean } | null => {
  const m = /^\x7fELF[\s\S]{12}([\x01\x03])[\s\S]*?\0\.text\0([A-Za-z0-9+/=]*)\0\.end\0/.exec(text)
  return m && { units: unpack(m[2]), exe: m[1] === '\x03' }
}

/** 运行编译产物。不是可执行文件时返回 null */
export async function runBinary(sh: ShellImpl, text: string, name: string, args: string[], fds: Fds): Promise<number | null> {
  const bin = contents(text)
  if (!bin?.exe) return null
  const host = {
    read(p: string) {
      try {
        return sh.vfs.read(sh.path(p))
      } catch {
        return null
      }
    },
    write(p: string, t: string) {
      try {
        sh.vfs.write(sh.path(p), t)
        return true
      } catch {
        return false
      }
    },
    now: () => sh.now(),
  }
  const term = fds.feed.tty ? asTty(fds.io) : null
  let input = fds.feed.text
  let more = !!term
  let shown = 0
  for (;;) {
    const r = execute(bin.units, [name, ...args], input, more, host)
    // 用满了时间：真机器上它还在转，等人来按 Ctrl+C，久了才被清掉
    const stuck = r.code === 137 && r.log[r.log.length - 1]?.[1] === 'Killed\n'
    if (stuck && term) r.log.pop()
    // 每次补上输入都从头重跑，已经显示过的部分跳过
    let at = 0
    for (const [fd, s] of r.log) {
      const from = Math.max(0, shown - at)
      at += s.length
      if (from < s.length) (fd === 3 ? fds.err : fds.out).write(s.slice(from))
    }
    shown = Math.max(shown, at)
    if (stuck && term) {
      await sh.nap(20_000, fds.io)
      fds.err.write('Killed\n')
    }
    if (!r.wait || fds.io.closed) {
      if (!fds.feed.tty) fds.feed.text = ''
      return r.code
    }
    const line = await term!.line('')
    if (line === null) more = false
    else input += line + '\n'
  }
}

const HELP = 'gcc: fatal error: no input files\ncompilation terminated.'
const tabs = (s: string) => s.replace(/\t/g, '        ')

function report(c: Ctx, diags: Diag[], src: (f: string) => string | null, state: { fn: string | null }) {
  const paint = (hue: string, s: string) => (c.fds.err.tty ? `\x1b[${hue}m${s}\x1b[0m` : s)
  for (const d of diags) {
    if (d.fn !== state.fn) c.err(`${paint('1', d.file + ':')} ${d.fn === null ? 'At top level:' : `In function ${paint('1', `‘${d.fn}’`)}:`}`)
    state.fn = d.fn
    c.err(`${paint('1', `${d.file}:${d.line}:${d.col}:`)} ${paint(d.kind === 'warning' ? '1;33' : '1;31', d.kind + ':')} ${d.msg}${d.flag ? ` [${paint(d.kind === 'warning' ? '1;33' : '1;31', d.flag)}]` : ''}`)
    const line = src(d.file)?.split('\n')[d.line - 1]
    if (line === undefined) continue
    const lead = ' '.repeat(width(tabs(line.slice(0, d.col - 1))))
    const mark = '^' + '~'.repeat(Math.max(0, width(line.slice(d.col - 1, d.col - 1 + d.len)) - 1))
    c.err(`${String(d.line).padStart(5)} | ${tabs(line)}\n      | ${lead}${paint(d.kind === 'warning' ? '1;33' : '1;31', mark)}`)
  }
}

function gcc(c: Ctx) {
  const { vfs } = c.sh
  const defines: Record<string, string> = {}
  const inputs: string[] = []
  const dirs: string[] = []
  let out = ''
  let [only, wall, werror, quiet] = [false, false, false, false]
  let std = 'gnu17'
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i]
    const val = (n: number) => {
      const v = a.slice(n) || c.args[++i]
      if (v === undefined) throw new CmdError(`error: missing argument to ‘${a}’`)
      return v
    }
    if (a === '--version' || a === '-v') return c.out(`gcc ${(c.sh.opts.box ?? FREESHELL).gcc}`)
    if (!a.startsWith('-') || a === '-') inputs.push(a)
    else if (/^-o/.test(a)) out = val(2)
    else if (/^-D/.test(a)) {
      const [k, v] = val(2).split(/=(.*)/s)
      defines[k] = v ?? '1'
    } else if (/^-I/.test(a)) dirs.push(val(2))
    else if (/^-[lLUx]/.test(a)) val(2)
    else if (a === '-c') only = true
    else if (/^-std=/.test(a)) std = a.slice(5)
    else if (a === '-ansi') std = 'c89'
    else if (a === '-Wall' || a === '-Wextra' || a === '-W') wall = true
    else if (a === '-Werror') werror = true
    else if (a === '-w') quiet = true
    else if (a === '-E' || a === '-S') throw new CmdError(`error: 这台机器上的 gcc 是精简版，不带 ${a}`)
    else if (!/^-(W|O[0-3sgz]?$|O$|g|f|m|pedantic|static|shared|pipe|no-pie|pthread|s$|M)/.test(a)) throw new CmdError(`error: unrecognized command-line option ‘${a}’`)
  }
  if (!inputs.length) {
    c.err(HELP)
    return 1
  }
  if (only && out && inputs.length > 1) throw new CmdError('fatal error: cannot specify ‘-o’ with ‘-c’, ‘-S’ or ‘-E’ with multiple files\ncompilation terminated.')
  const opt = { wall: wall && !quiet, std }
  const units: Unit[] = []
  let bad = false
  const state: { fn: string | null } = { fn: null }
  const text = (f: string) => {
    try {
      return vfs.read(c.sh.path(f))
    } catch {
      return null
    }
  }
  for (const f of inputs) {
    if (!vfs.stat(c.sh.path(f))) {
      if (/\.c$/.test(f)) c.err(`cc1: fatal error: ${f}: No such file or directory\ncompilation terminated.`)
      else c.err(`/usr/bin/ld: cannot find ${f}: No such file or directory\ncollect2: error: ld returned 1 exit status`)
      return 1
    }
    const src = vfs.read(c.sh.path(f))
    const obj = contents(src)
    if (obj && !obj.exe) {
      units.push(...obj.units)
      continue
    }
    if (/\.h$/.test(f)) continue
    if (!/\.c$/.test(f)) {
      c.err(`/usr/bin/ld:${f}: file format not recognized; treating as linker script\n/usr/bin/ld:${f}:1: syntax error\ncollect2: error: ld returned 1 exit status`)
      return 1
    }
    state.fn = null
    let diags: Diag[]
    try {
      const unit = preprocess(f, src, (p) => text(p) ?? dirs.map((d) => text(d + '/' + p.split('/').pop())).find((x) => x !== null) ?? null, defines)
      diags = check([unit], opt).diags
      units.push(unit)
    } catch (e) {
      if (!(e instanceof CError)) throw e
      diags = [e.d]
    }
    if (quiet) diags = diags.filter((d) => d.kind !== 'warning')
    if (werror) diags = diags.map((d) => (d.kind === 'warning' ? { ...d, kind: 'error', flag: d.flag?.replace('-W', '-Werror=') } : d))
    report(c, diags, text, state)
    const last = diags[diags.length - 1]
    if (last?.kind === 'fatal error') c.err('compilation terminated.')
    if (werror && diags.length) c.err('cc1: all warnings being treated as errors')
    if (diags.some((d) => d.kind !== 'warning')) bad = true
    else if (only) vfs.write(c.sh.path(out || basename(f).replace(/\.c$/, '.o')), binary([units[units.length - 1]], false), { mode: 0o644 })
  }
  if (bad) return 1
  if (only) return 0
  const r = check(units, { wall: false, std: 'gnu89' })
  const obj = (f: string) => `/usr/bin/ld: /tmp/cc${[...f].reduce((h, ch) => (h * 33 + ch.charCodeAt(0)) >>> 0, 5381).toString(36).padStart(6, 'x').slice(0, 6)}.o`
  if (!r.main) c.err("/usr/bin/ld: /usr/lib/gcc/x86_64-linux-gnu/12/../../../x86_64-linux-gnu/Scrt1.o: in function `_start':\n(.text+0x17): undefined reference to `main'")
  for (const d of r.dup) c.err(`${obj(d.file)}: in function \`${d.name}':\n${d.file}:(.text+0x0): multiple definition of \`${d.name}'`)
  const seen = new Set<string>()
  for (const u of r.missing) {
    if (seen.has(u.name + u.fn)) continue
    seen.add(u.name + u.fn)
    c.err(`${obj(u.file)}: ${u.fn ? `in function \`${u.fn}':\n` : ''}${u.file}:(.text+0x${(16 + seen.size * 11).toString(16)}): undefined reference to \`${u.name}'`)
  }
  if (!r.main || r.dup.length || r.missing.length) {
    c.err('collect2: error: ld returned 1 exit status')
    return 1
  }
  const to = c.sh.path(out || 'a.out')
  try {
    vfs.write(to, binary(units, true), { mode: 0o755 })
  } catch (e) {
    c.err(`/usr/bin/ld: cannot open output file ${out || 'a.out'}: ${msg(e)}\ncollect2: error: ld returned 1 exit status`)
    return 1
  }
}

// ---- make ----

interface Rule {
  deps: string[]
  recipe: { text: string; line: number }[]
}
class MakeError extends Error {}

async function make(c: Ctx): Promise<number> {
  const { sh } = c
  const level = Number(sh.env.MAKELEVEL ?? 0)
  const me = level ? `make[${level}]` : 'make'
  const given: Record<string, string> = {}
  c.args = c.args.filter((a) => {
    const m = /^([A-Za-z_]\w*):?=(.*)$/s.exec(a)
    if (m) given[m[1]] = m[2]
    return !m
  })
  if (c.args.includes('--version') || c.args.includes('-v')) {
    c.out('GNU Make 4.3\nBuilt for x86_64-pc-linux-gnu')
    return 0
  }
  const { o, rest: goals } = getopt(c, 'nBsikC:f:j:l:w', { 'dry-run': 'n', 'just-print': 'n', 'always-make': 'B', silent: 's', quiet: 's', 'ignore-errors': 'i', 'keep-going': 'k', directory: 'C', file: 'f', jobs: 'j', 'no-print-directory': 'q' }, 2)
  const dir = o.C ? sh.path(o.C) : sh.cwd
  if (o.C && !isDir(c, o.C)) throw new CmdError(`*** ${o.C}: No such file or directory.  Stop.`, 2)
  return sh.isolated(async () => {
    sh.cwd = dir
    sh.env.MAKELEVEL = String(level + 1)
    const say = (!!o.C || level > 0 || !!o.w) && !o.q
    if (say) c.out(`${me}: Entering directory '${dir}'`)
    let code = 0
    try {
      code = await run()
    } catch (e) {
      if (!(e instanceof MakeError)) throw e
      c.err(`${me}: *** ${e.message}`)
      code = 2
    }
    if (say) c.out(`${me}: Leaving directory '${dir}'`)
    return code
  })

  async function run(): Promise<number> {
    const { vfs } = sh
    const file = o.f ?? ['GNUmakefile', 'makefile', 'Makefile'].find((f) => vfs.stat(sh.path(f))?.type === 'file')
    if (o.f && !vfs.stat(sh.path(o.f))) throw new MakeError(`${o.f}: No such file or directory\n${me}: *** No rule to make target '${o.f}'.  Stop.`)
    const src = file ? vfs.read(sh.path(file)) : ''

    const vars: Record<string, { v: string; lazy: boolean }> = Object.fromEntries(Object.entries({ CC: 'cc', MAKE: 'make', RM: 'rm -f', CFLAGS: '', CPPFLAGS: '', LDFLAGS: '', LDLIBS: '', CURDIR: dir }).map(([k, v]) => [k, { v, lazy: true }]))
    for (const [k, v] of Object.entries(given)) vars[k] = { v, lazy: true }
    const rules = new Map<string, Rule>()
    const patterns: { target: string; rule: Rule }[] = []
    const phony = new Set<string>()
    let first = ''

    const words = (s: string) => s.split(/\s+/).filter(Boolean)
    const pattern = (p: string) => new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('%', '(.+)') + '$')
    const patsubst = (from: string, to: string, s: string) => {
      const re = pattern(from.includes('%') ? from : '%' + from)
      const dst = from.includes('%') ? to : '%' + to
      return words(s).map((w) => w.replace(re, (_, stem: string) => dst.replace('%', stem))).join(' ')
    }
    /** 展开 $(变量) 与 $(函数 ...) */
    const expand = async (s: string, auto: Record<string, string> = {}): Promise<string> => {
      let out = ''
      for (let i = 0; i < s.length; i++) {
        if (s[i] !== '$') {
          out += s[i]
          continue
        }
        const open = s[++i]
        if (open === '$' || open === undefined) {
          out += '$'
          continue
        }
        if (open !== '(' && open !== '{') {
          out += auto[open] ?? (await value(open, auto))
          continue
        }
        const close = open === '(' ? ')' : '}'
        let depth = 1
        const from = i + 1
        while (++i < s.length && (s[i] === open ? ++depth : s[i] === close ? --depth : depth));
        if (depth) throw new MakeError(`${file}: unterminated variable reference.  Stop.`)
        out += await call(s.slice(from, i), auto)
      }
      return out
    }
    const value = async (n: string, auto: Record<string, string>) => {
      const v = Object.hasOwn(vars, n) ? vars[n] : undefined
      return v ? (v.lazy ? expand(v.v, auto) : v.v) : (sh.env[n] ?? '')
    }
    const call = async (body: string, auto: Record<string, string>): Promise<string> => {
      const fn = /^([a-z-]+)\s+([\s\S]*)$/.exec(body)
      if (fn) {
        const raw: string[] = ['']
        let d = 0
        for (const ch of fn[2]) {
          if (ch === '(' || ch === '{') d++
          if (ch === ')' || ch === '}') d--
          if (ch === ',' && !d && fn[1] !== 'shell') raw.push('')
          else raw[raw.length - 1] += ch
        }
        const arg = (i: number) => expand(raw[i] ?? '', auto)
        const map = async (f: (w: string) => string, i = 0) => words(await arg(i)).map(f).join(' ')
        switch (fn[1]) {
          case 'shell': {
            const line = await arg(0)
            // 彩蛋要的是今年，不是游戏里的 2026
            const keep = sh.clock
            sh.clock = () => new Date()
            const text = await sh.capture(line, c.fds)
            sh.clock = keep
            return text.replace(/\n+$/, '').replace(/\n/g, ' ')
          }
          case 'wildcard':
            return words(await arg(0)).flatMap((p) => sh.glob(p)).join(' ')
          case 'patsubst':
            return patsubst(await arg(0), await arg(1), await arg(2))
          case 'subst':
            return (await arg(2)).split(await arg(0)).join(await arg(1))
          case 'filter':
          case 'filter-out': {
            const ps = words(await arg(0)).map(pattern)
            return words(await arg(1)).filter((w) => ps.some((p) => p.test(w)) === (fn[1] === 'filter')).join(' ')
          }
          case 'notdir':
            return map(basename)
          case 'dir':
            return map((w) => (w.includes('/') ? w.slice(0, w.lastIndexOf('/') + 1) : './'))
          case 'basename':
            return map((w) => w.replace(/\.[^./]*$/, ''))
          case 'addprefix': {
            const pre = await arg(0)
            return map((w) => pre + w, 1)
          }
          case 'addsuffix': {
            const suf = await arg(0)
            return map((w) => w + suf, 1)
          }
          case 'sort':
            return [...new Set(words(await arg(0)))].sort().join(' ')
          case 'strip':
            return words(await arg(0)).join(' ')
          case 'words':
            return String(words(await arg(0)).length)
          case 'word':
            return words(await arg(1))[Number(await arg(0)) - 1] ?? ''
          case 'firstword':
            return words(await arg(0))[0] ?? ''
          case 'if':
            return (await arg(0)).trim() ? arg(1) : arg(2)
          case 'foreach': {
            const n = (await arg(0)).trim()
            const res: string[] = []
            for (const w of words(await arg(1))) res.push(await expand(raw[2] ?? '', { ...auto, [n]: w }))
            return res.join(' ')
          }
          case 'info':
          case 'warning':
            c.out(await arg(0))
            return ''
          case 'error':
            throw new MakeError(`${await arg(0)}.  Stop.`)
        }
      }
      const name = await expand(body, auto)
      const sub = /^([^:]+):([^=]*)=(.*)$/.exec(name)
      if (sub) return patsubst(sub[1 + 1], sub[3], await value(sub[1], auto))
      if (/^[@<^?*+][DF]$/.test(name)) return words(auto[name[0]] ?? '').map((w) => (name[1] === 'F' ? basename(w) : w.includes('/') ? dirname(w) : '.')).join(' ')
      return Object.hasOwn(auto, name) ? auto[name] : value(name, auto)
    }

    // 读 Makefile
    const ls = src.split('\n')
    const conds: { on: boolean; done: boolean }[] = []
    let cur: Rule[] = []
    for (let i = 0; i < ls.length; i++) {
      const at = i + 1
      let l = ls[i]
      while (l.endsWith('\\') && i + 1 < ls.length) l = l.slice(0, -1) + (l[0] === '\t' ? '\\\n' : ' ') + ls[++i].replace(/^\s+/, '')
      const bare = l.replace(/(^|[^\\])#.*$/, '$1').trim()
      const cnd = /^(ifeq|ifneq|ifdef|ifndef|else|endif)\b\s*(.*)$/.exec(l[0] === '\t' ? '' : bare)
      if (cnd) {
        const [, k, x] = cnd
        if (k === 'endif') conds.pop()
        else if (k === 'else') {
          const t = conds.pop()
          if (!t) throw new MakeError(`${file}:${at}: extraneous 'else'.  Stop.`)
          conds.push({ on: !t.done, done: true })
        } else {
          let on: boolean
          if (k === 'ifdef' || k === 'ifndef') on = !!(await value(x.trim(), {})) === (k === 'ifdef')
          else {
            const m = /^\((.*),(.*)\)$/.exec(x) ?? /^["'](.*?)["']\s*["'](.*?)["']$/.exec(x)
            if (!m) throw new MakeError(`${file}:${at}: invalid syntax in conditional.  Stop.`)
            on = ((await expand(m[1])).trim() === (await expand(m[2])).trim()) === (k === 'ifeq')
          }
          conds.push({ on, done: on })
        }
        continue
      }
      if (!conds.every((x) => x.on)) continue
      if (l[0] === '\t') {
        if (cur.length) cur.forEach((r) => r.recipe.push({ text: l.slice(1), line: at }))
        else if (bare) throw new MakeError(`${file}:${at}: recipe commences before first target.  Stop.`)
        continue
      }
      if (!bare) continue
      const set = /^(?:export\s+)?([^\s:#=+?!]+)\s*(:=|::=|\?=|\+=|=)\s*([\s\S]*)$/.exec(l.replace(/(^|[^\\])#.*$/, '$1').trimEnd())
      if (set) {
        const [, n, op, v] = set
        if (n in given) continue
        if (op === '=') vars[n] = { v, lazy: true }
        else if (op === '?=') {
          if (!(n in vars) && !(n in sh.env)) vars[n] = { v, lazy: true }
        } else if (op === '+=') {
          const old = vars[n] ?? { v: '', lazy: true }
          vars[n] = { v: (old.v + ' ' + (old.lazy ? v : await expand(v))).trim(), lazy: old.lazy }
        } else vars[n] = { v: await expand(v), lazy: false }
        continue
      }
      if (/^-?include\s/.test(bare)) continue
      const text = await expand(bare)
      const r = /^([^:]*)::?(?:\s*(.*))?$/.exec(text)
      if (!r) throw new MakeError(`${file}:${at}: ${/^ +\S/.test(l) ? 'missing separator (did you mean TAB instead of 8 spaces?)' : 'missing separator'}.  Stop.`)
      const [names, inline] = [words(r[1]), (r[2] ?? '').split(/;(.*)/s)]
      const deps = words(inline[0]).filter((d) => d !== '|')
      cur = names.map((n) => {
        if (n === '.PHONY') {
          deps.forEach((d) => phony.add(d))
          return { deps: [], recipe: [] }
        }
        if (n.includes('%')) {
          const rule: Rule = { deps, recipe: [] }
          patterns.push({ target: n, rule })
          return rule
        }
        const old = rules.get(n)
        const rule = old ?? { deps: [], recipe: [] }
        rule.deps.push(...deps)
        rules.set(n, rule)
        if (!first && !/^\./.test(n)) first = n
        // 重复写同一个目标只是补依赖；真带了命令时以后面的为准
        if (old?.recipe.length) return { deps: [], recipe: [] }
        return rule
      })
      if (inline[1]) cur.forEach((x) => x.recipe.push({ text: inline[1].trim(), line: at }))
    }
    if (conds.length) throw new MakeError(`${file}:${ls.length}: missing 'endif'.  Stop.`)

    if (!goals.length) {
      if (!file) throw new MakeError('No targets specified and no makefile found.  Stop.')
      if (!first) throw new MakeError('No targets.  Stop.')
      goals.push(first)
    }
    const builtin: typeof patterns = [
      { target: '%.o', rule: { deps: ['%.c'], recipe: [{ text: '$(CC) $(CFLAGS) $(CPPFLAGS) $(TARGET_ARCH) -c -o $@ $<', line: 0 }] } },
      { target: '%', rule: { deps: ['%.c'], recipe: [{ text: '$(CC) $(CFLAGS) $(CPPFLAGS) $(LDFLAGS) $(TARGET_ARCH) $< $(LOADLIBES) $(LDLIBS) -o $@', line: 0 }] } },
    ]
    const stat = (n: string) => vfs.stat(sh.path(n))
    const time = (n: string) => stat(n)?.mtime.getTime()
    const done = new Map<string, boolean>()

    /** 做一个目标，返回它有没有被重做 */
    const update = async (n: string, by: string, trail: string[]): Promise<boolean> => {
      const known = done.get(n)
      if (known !== undefined) return known
      let rule = rules.get(n)
      let stem = ''
      if (!rule?.recipe.length && !phony.has(n)) {
        for (const p of [...patterns, ...builtin]) {
          const m = pattern(p.target).exec(n)
          if (!m || !p.rule.deps.every((d) => stat(d.replace('%', m[1])) || rules.has(d.replace('%', m[1])))) continue
          stem = m[1]
          rule = { deps: [...p.rule.deps.map((d) => d.replace('%', stem)), ...(rule?.deps ?? [])], recipe: p.rule.recipe }
          break
        }
      }
      if (!rule) {
        if (phony.has(n)) return false
        if (stat(n)) {
          if (!by) c.out(`${me}: Nothing to be done for '${n}'.`)
          return false
        }
        throw new MakeError(`No rule to make target '${n}'${by ? `, needed by '${by}'` : ''}.  Stop.`)
      }
      const newer: string[] = []
      for (const d of [...new Set(rule.deps)]) {
        if (trail.includes(d) || d === n) {
          c.err(`${me}: Circular ${n} <- ${d} dependency dropped.`)
          continue
        }
        const remade = await update(d, n, [...trail, n])
        if (remade || (time(d) ?? Infinity) > (time(n) ?? -Infinity)) newer.push(d)
      }
      const t = time(n)
      if (!(t === undefined || newer.length || phony.has(n) || o.B)) {
        if (!by) c.out(`${me}: '${n}' is up to date.`)
        done.set(n, false)
        return false
      }
      const deps = [...new Set(rule.deps)]
      const auto = { '@': n, '<': deps[0] ?? '', '^': deps.join(' '), '+': rule.deps.join(' '), '?': newer.join(' '), '*': stem }
      let ran = false
      for (const r of rule.recipe) {
        let line = (await expand(r.text, auto)).trim()
        const flags = /^[@+\-\s]*/.exec(line)![0]
        line = line.slice(flags.length)
        if (!line) continue
        ran = true
        if (o.n || !(flags.includes('@') || o.s)) c.out(line)
        if (o.n && !/\bmake\b/.test(line)) continue
        const code = await sh.isolated(() => sh.source(line, c.fds))
        if (c.io.closed) return false
        if (!code) continue
        const where = `[${r.line ? `${file}:${r.line}` : '<builtin>'}: ${n}]`
        if (!flags.includes('-') && !o.i) throw new MakeError(`${where} Error ${code}`)
        c.err(`${me}: ${where} Error ${code} (ignored)`)
      }
      if (!ran && !by && !newer.some((d) => done.get(d))) c.out(`${me}: Nothing to be done for '${n}'.`)
      done.set(n, ran || newer.some((d) => done.get(d)))
      return done.get(n)!
    }
    for (const g of goals) await update(g, '', [])
    return 0
  }
}

export const build = defs({ gcc, cc: gcc, make })
