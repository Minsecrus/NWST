// 压缩归档、进制查看、小计算器，以及零散的 coreutils
import { CST, pad, padEnd, strftime, width } from './fmt'
import { manual } from './man'
import { globRegex } from './parse'
import type { Ctx } from './shell'
import { CmdError, defs, getopt, inputs, isDir, lines, msg, need, posixRegex } from './util'
import { VfsError, basename, dirname, fromBytes, toBytes } from './vfs'
import { crc32, gunzip, gzip, zipList, zipPack, type ZipEntry } from './zip'

const EXT: Record<string, RegExp> = { gz: /\.(gz|tgz)$/, bz2: /\.(bz2|tbz2?)$/, xz: /\.(xz|txz)$/ }
const TOOL: Record<string, string> = { gz: 'gzip', bz2: 'bzip2', xz: 'xz' }
/** gzip、bzip2、xz 三家的用法一样 */
const squeeze = (kind: 'gz' | 'bz2' | 'xz', undo = false, cat = false) => async (c: Ctx) => {
  const { o, rest } = getopt(c, 'dckfvlnqtr123456789', { decompress: 'd', uncompress: 'd', stdout: 'c', keep: 'k', force: 'f', verbose: 'v', best: '9', fast: '1' })
  const open = undo || !!o.d
  const me = TOOL[kind]
  if (!rest.length) {
    if (c.tty && !open) throw new CmdError(`compressed data not written to a terminal. Use -f to force ${me === 'gzip' ? 'compression' : ''}.\nFor help, type: ${me} -h`)
    if (!open) return c.io.write(await gzip(c.stdin, kind))
    const t = await gunzip(c.stdin)
    if (t === null) throw new CmdError(`stdin: not in ${me} format`)
    return c.io.write(t)
  }
  let code = 0
  for (const n of rest) {
    try {
      if (isDir(c, n)) throw new CmdError(`${n} is a directory -- ignored`)
      const path = c.sh.path(c.sh.vfs.stat(c.sh.path(n)) || !open ? n : `${n}.${kind}`)
      const text = (need(c, path), c.sh.vfs.read(path))
      const keep = { mtime: c.sh.vfs.stat(path)!.mtime }
      if (open) {
        if (!cat && !o.c && !EXT[kind].test(path)) throw new CmdError(`${n}: unknown suffix -- ignored`)
        const t = await gunzip(text)
        if (t === null) throw new CmdError(`${n}: not in ${me} format`)
        if (cat || o.c) c.io.write(t)
        else {
          const to = path.replace(/\.t(gz|bz2?|xz)$/, '.tar').replace(EXT[kind], '')
          if (c.sh.vfs.stat(to) && !o.f) throw new CmdError(`${to.split('/').pop()} already exists; not overwritten`)
          c.sh.vfs.write(to, t, keep)
          if (!o.k) c.sh.vfs.remove(path)
          if (o.v) c.err(`${n}:\t -- replaced with ${basename(to)}`)
        }
      } else {
        if (EXT[kind].test(path) && !o.f) throw new CmdError(`${n} already has .${kind} suffix -- unchanged`)
        const z = await gzip(text, kind)
        if (o.c) c.io.write(z)
        else {
          c.sh.vfs.write(`${path}.${kind}`, z, keep)
          if (!o.k) c.sh.vfs.remove(path)
          if (o.v) c.err(`${n}:\t ${(100 - (z.length / Math.max(1, toBytes(text).length)) * 100).toFixed(1)}% -- replaced with ${basename(path)}.${kind}`)
        }
      }
    } catch (e) {
      c.err(`${me}: ${e instanceof CmdError ? '' : n + ': '}${msg(e)}`)
      code = 1
    }
  }
  return code
}

async function zip(c: Ctx) {
  const { o, rest } = getopt(c, 'rqjdu0123456789x:', { 'recurse-paths': 'r', quiet: 'q' }, 16)
  if (rest.length < 2) throw new CmdError(rest.length ? `error: Nothing to do! (${rest[0]})` : 'error: Zip file structure invalid\nUsage: zip [-r] 包名.zip 文件...', 12)
  const to = c.sh.path(/\.[^/.]+$/.test(rest[0]) ? rest[0] : rest[0] + '.zip')
  const { vfs } = c.sh
  const old = vfs.stat(to) ? await zipList(vfs.read(to)) : null
  const all = new Map<string, ZipEntry>((old ?? []).map((f) => [f.name, f]))
  const said: string[] = []
  const add = (n: string) => {
    const st = need(c, n)
    const name = (o.j ? basename(n) : n.replace(/^(\.?\/)+/, '')).replace(/\/$/, '')
    if (c.sh.path(n) === to || (o.x && globRegex(o.x).test(name))) return
    if (st.type === 'dir') {
      if (!o.j && name && name !== '.') (all.set(name, { name, dir: true, text: '', mtime: st.mtime }), said.push(name))
      if (o.r) for (const k of vfs.list(c.sh.path(n))) add(n.replace(/\/$/, '') + '/' + k)
    } else {
      all.set(name, { name, dir: false, text: vfs.read(c.sh.path(n)), mtime: st.mtime })
      said.push(name)
    }
  }
  for (const n of rest.slice(1)) {
    try {
      add(n)
    } catch (e) {
      c.err(`\tzip warning: ${msg(e) === 'No such file or directory' ? `name not matched: ${n}` : `could not open for reading: ${n}`}`)
    }
  }
  if (!said.length) throw new CmdError(`error: Nothing to do! (${basename(to)})`, 12)
  const list = [...all.values()]
  const { data, ratio } = await zipPack(list)
  vfs.write(to, data)
  if (!o.q) list.forEach((f, i) => said.includes(f.name) && c.out(`  ${old?.some((x) => x.name === f.name) ? 'updating' : 'adding'}: ${f.name}${f.dir ? '/' : ''} (${ratio[i] ? `deflated ${ratio[i]}%` : 'stored 0%'})`))
}
async function unzip(c: Ctx) {
  const { o, rest } = getopt(c, 'lvoqnjpd:tx:', {}, 10)
  if (!rest.length) throw new CmdError('用法: unzip [-l] 包名.zip [-d 目录]', 10)
  const at = [rest[0], rest[0] + '.zip'].find((n) => c.sh.vfs.stat(c.sh.path(n))?.type === 'file')
  if (!at) throw new CmdError(` cannot find or open ${rest[0]}, ${rest[0]}.zip or ${rest[0]}.ZIP.`, 9)
  const list = await zipList(c.sh.vfs.read(c.sh.path(at)))
  if (!list) throw new CmdError(`Archive:  ${at}\n  End-of-central-directory signature not found.  Either this file is not\n  a zipfile, or it constitutes one disk of a multi-part archive.`, 9)
  const pick = list.filter((f) => rest.length < 2 || rest.slice(1).some((p) => globRegex(p).test(f.name)))
  if (!o.q && !o.p) c.out(`Archive:  ${at}`)
  if (o.l || o.v) {
    c.out('  Length      Date    Time    Name\n---------  ---------- -----   ----')
    let n = 0
    for (const f of pick) {
      const len = toBytes(f.text).length
      n += len
      c.out(`${String(len).padStart(9)}  ${strftime('%Y-%m-%d %H:%M', f.mtime, CST)}   ${f.name}${f.dir ? '/' : ''}`)
    }
    return c.out(`---------                     -------\n${String(n).padStart(9)}                     ${pick.length} file${pick.length === 1 ? '' : 's'}`)
  }
  let all = !!o.o
  for (const f of pick) {
    if (o.p) {
      c.io.write(f.text)
      continue
    }
    const name = (o.d ? o.d.replace(/\/$/, '') + '/' : '') + (o.j ? basename(f.name) : f.name)
    const to = c.sh.path(name)
    if (f.dir) {
      if (!c.sh.vfs.stat(to)) c.sh.vfs.mkdir(to, true), !o.q && c.out(`   creating: ${name}/`)
      continue
    }
    if (c.sh.vfs.stat(to) && !all) {
      if (o.n) continue
      const a = (await c.sh.readLine(c.fds, `replace ${name}? [y]es, [n]o, [A]ll, [N]one, [r]ename: `)) ?? 'N'
      if (a === 'N') break
      if (a === 'A') all = true
      else if (!/^y/i.test(a)) continue
    }
    c.sh.vfs.mkdir(dirname(to), true)
    c.sh.vfs.write(to, f.text, { mtime: f.mtime })
    if (!o.q) c.out(`  inflating: ${name}`)
  }
}

/** od 与 hexdump */
function dump(c: Ctx, me: string) {
  const { o, rest } = getopt(c, 'cCxbdon:s:A:t:vN:j:', { canonical: 'C' })
  const { list, code } = inputs(c, rest, me)
  const from = Number(o.j ?? (me === 'od' ? 0 : (o.s ?? 0)))
  const max = Number((me === 'od' ? o.N : o.n) ?? Infinity)
  const b = toBytes(list.map((f) => f.text).join('')).slice(from, from + max)
  const hex = (n: number, w = 2) => n.toString(16).padStart(w, '0')
  const chars = (x: number) => ({ 0: '\\0', 7: '\\a', 8: '\\b', 9: '\\t', 10: '\\n', 11: '\\v', 12: '\\f', 13: '\\r' })[x] ?? (x > 31 && x < 127 ? String.fromCharCode(x) : x.toString(8).padStart(3, '0'))
  const how = o.C ? 'C' : o.c || o.t === 'c' ? 'c' : /^x1/.test(o.t ?? '') ? 'x1' : o.b || /^o1/.test(o.t ?? '') ? 'b' : /^[du]1/.test(o.t ?? '') ? 'd1' : o.x || me !== 'od' || /^x/.test(o.t ?? '') ? 'x' : 'o'
  const addr = (n: number) => (me !== 'od' ? hex(n, how === 'C' ? 8 : 7) : o.A === 'n' ? '' : o.A === 'x' ? hex(n, 6) : o.A === 'd' ? String(n).padStart(7, '0') : n.toString(8).padStart(7, '0'))
  let was = ''
  let star = false
  for (let i = 0; i < b.length; i += 16) {
    const row = [...b.slice(i, i + 16)]
    const same = row.join()
    if (same === was && row.length === 16 && !o.v) {
      if (!star) c.out('*')
      star = true
      continue
    }
    was = same
    star = false
    const pairs = Array.from({ length: Math.ceil(row.length / 2) }, (_, k) => row[k * 2] + (row[k * 2 + 1] ?? 0) * 256)
    if (how === 'C') c.out(`${addr(from + i)}  ${padEnd(row.map((x, k) => hex(x) + (k === 7 ? ' ' : '')).join(' '), 48)}  |${row.map((x) => (x > 31 && x < 127 ? String.fromCharCode(x) : '.')).join('')}|`)
    else if (how === 'c') c.out(addr(from + i) + row.map((x) => chars(x).padStart(4)).join(''))
    else if (how === 'x1') c.out(addr(from + i) + row.map((x) => ' ' + hex(x)).join(''))
    else if (how === 'b') c.out(addr(from + i) + row.map((x) => ' ' + x.toString(8).padStart(3, '0')).join(''))
    else if (how === 'd1') c.out(addr(from + i) + row.map((x) => String(x).padStart(4)).join(''))
    else c.out(addr(from + i) + pairs.map((x) => ' ' + (how === 'x' ? hex(x, 4) : x.toString(8).padStart(6, '0'))).join(''))
  }
  if (o.A !== 'n') c.out(addr(from + b.length))
  return code
}

function expr(c: Ctx) {
  const a = c.args
  let p = 0
  const num = (s: string) => {
    if (!/^-?\d+$/.test(s)) throw new CmdError('non-integer argument', 2)
    return BigInt(s)
  }
  const isNum = (s: string) => /^-?\d+$/.test(s)
  const atom = (): string => {
    const t = a[p++]
    if (t === undefined) throw new CmdError(`syntax error: missing argument after ‘${a[p - 2] ?? ''}’`, 2)
    if (t === '(') {
      const v = or()
      if (a[p++] !== ')') throw new CmdError(`syntax error: expecting ')' after ‘${a[p - 2]}’`, 2)
      return v
    }
    if (t === 'length' && a[p] !== undefined) return String([...a[p++]].length)
    if (t === 'substr' && a[p + 2] !== undefined) return ((s, i, n) => [...s].slice(Number(i) - 1, Number(i) - 1 + Number(n)).join(''))(a[p++], a[p++], a[p++])
    if (t === 'index' && a[p + 1] !== undefined) return ((s, set) => String([...s].findIndex((x) => set.includes(x)) + 1))(a[p++], a[p++])
    if (t === 'match' && a[p + 1] !== undefined) return match(a[p++], a[p++])
    return t
  }
  const match = (s: string, re: string) => {
    const m = posixRegex(`^${re}`, false).exec(s)
    return /\\\(/.test(re) ? (m?.[1] ?? '') : String(m?.[0].length ?? 0)
  }
  const level = (ops: string[], next: () => string, f: (op: string, x: string, y: string) => string) => () => {
    let v = next()
    while (ops.includes(a[p])) v = f(a[p++], v, next())
    return v
  }
  const colon = level([':'], atom, (_, x, y) => match(x, y))
  const mul = level(['*', '/', '%'], colon, (op, x, y) => {
    const [m, n] = [num(x), num(y)]
    if (op !== '*' && !n) throw new CmdError('division by zero', 2)
    return String(op === '*' ? m * n : op === '/' ? m / n : m % n)
  })
  const add = level(['+', '-'], mul, (op, x, y) => String(op === '+' ? num(x) + num(y) : num(x) - num(y)))
  const cmp = level(['<', '<=', '=', '==', '!=', '>=', '>'], add, (op, x, y) => {
    const d = isNum(x) && isNum(y) ? Number(num(x) - num(y)) : x < y ? -1 : x > y ? 1 : 0
    return ({ '<': d < 0, '<=': d <= 0, '=': !d, '==': !d, '!=': !!d, '>=': d >= 0, '>': d > 0 } as Record<string, boolean>)[op] ? '1' : '0'
  })
  const and = level(['&'], cmp, (_, x, y) => (x && x !== '0' && y && y !== '0' ? x : '0'))
  const or: () => string = level(['|'], and, (_, x, y) => (x && x !== '0' ? x : y || '0'))
  if (!a.length) throw new CmdError("missing operand\nTry 'expr --help' for more information.", 2)
  const v = or()
  if (p < a.length) throw new CmdError(`syntax error: unexpected argument ‘${a[p]}’`, 2)
  c.out(v)
  return v === '' || v === '0' ? 1 : 0
}

// ---- bc：定点大数 ----

interface Num {
  n: bigint
  s: number
}
class Bc {
  scale = 0
  obase = 10
  vars = new Map<string, Num>()
  constructor(private math: boolean) {
    if (math) this.scale = 20
  }
  private to = (x: Num, s: number): bigint => (s >= x.s ? x.n * 10n ** BigInt(s - x.s) : x.n / 10n ** BigInt(x.s - s))
  private float = (x: Num) => Number(x.n) / 10 ** x.s
  private from = (v: number, s: number): Num => {
    const t = v.toFixed(Math.min(s, 20))
    return { n: BigInt(t.replace('.', '')), s: Math.min(s, 20) }
  }
  show(x: Num): string {
    if (this.obase !== 10 && x.s === 0) return x.n.toString(this.obase).toUpperCase()
    const neg = x.n < 0n
    const d = String(neg ? -x.n : x.n).padStart(x.s + 1, '0')
    const [i, f] = [d.slice(0, d.length - x.s), x.s ? d.slice(-x.s) : '']
    return x.n === 0n ? '0' : (neg ? '-' : '') + (i === '0' && f ? '' : i) + (f ? '.' + f : '')
  }
  run(line: string): string | null {
    const toks = line.match(/\d*\.\d+|\d+\.?|[A-F\d]+(?![a-z])|[a-z]\w*|[<>=!]=|\+\+|--|[-+*/%^]=|\S/g) ?? []
    let p = 0
    let quiet = false
    const bad = () => new CmdError(`(standard_in) 1: syntax error`)
    const atom = (): Num => {
      const t = toks[p++]
      if (t === undefined) throw bad()
      if (t === '(') {
        const v = rel()
        if (toks[p++] !== ')') throw bad()
        return v
      }
      if (t === '-') return ((x) => ({ n: -x.n, s: x.s }))(pow())
      if (/^[\d.]/.test(t)) return { n: BigInt(t.replace('.', '') || '0'), s: (t.split('.')[1] ?? '').length }
      if (toks[p] === '(') {
        p++
        const x = rel()
        if (toks[p++] !== ')') throw bad()
        if (t === 'sqrt') {
          const s = Math.max(this.scale, x.s)
          const n = this.to(x, s * 2)
          if (n < 0n) throw new CmdError('Runtime error (func=(main), adr=4): Square root of a negative number')
          let r = BigInt(Math.floor(Math.sqrt(Number(n))))
          while (r * r > n) r--
          while ((r + 1n) * (r + 1n) <= n) r++
          return { n: r, s }
        }
        if (t === 'length') return { n: BigInt(String(x.n < 0n ? -x.n : x.n).length), s: 0 }
        if (t === 'scale') return { n: BigInt(x.s), s: 0 }
        const f = this.math ? ({ s: Math.sin, c: Math.cos, a: Math.atan, l: Math.log, e: Math.exp } as Record<string, (v: number) => number>)[t] : undefined
        if (!f) throw new CmdError(`Runtime error (func=(main), adr=5): Function ${t} not defined.`)
        return this.from(f(this.float(x)), this.scale)
      }
      if (t === 'scale' || t === 'obase' || t === 'ibase') return { n: BigInt(t === 'scale' ? this.scale : t === 'obase' ? this.obase : 10), s: 0 }
      if (/^[a-z]/.test(t)) return this.vars.get(t) ?? { n: 0n, s: 0 }
      throw bad()
    }
    const pow = (): Num => {
      const b = atom()
      if (toks[p] !== '^') return b
      p++
      const e = pow()
      const k = Number(e.n / 10n ** BigInt(e.s))
      if (Math.abs(k) > 5000) throw new CmdError('Runtime error (func=(main), adr=6): exponent too large in raise')
      if (k < 0) return { n: 10n ** BigInt(this.scale + b.s * -k) / b.n ** BigInt(-k), s: this.scale }
      const full = b.s * k
      const s = Math.min(full, Math.max(this.scale, b.s))
      return { n: this.to({ n: b.n ** BigInt(k), s: full }, s), s }
    }
    const mul = (): Num => {
      let a = pow()
      while (/^[*/%]$/.test(toks[p] ?? '')) {
        const op = toks[p++]
        const b = pow()
        if (op === '*') {
          const s = Math.min(a.s + b.s, Math.max(this.scale, a.s, b.s))
          a = { n: this.to({ n: a.n * b.n, s: a.s + b.s }, s), s }
        } else {
          if (b.n === 0n) throw new CmdError('Runtime error (func=(main), adr=3): Divide by zero')
          const q: Num = { n: (a.n * 10n ** BigInt(this.scale + b.s)) / (b.n * 10n ** BigInt(a.s)), s: this.scale }
          if (op === '/') a = q
          else {
            const s = Math.max(this.scale + b.s, a.s)
            a = { n: this.to(a, s) - this.to({ n: q.n * b.n, s: q.s + b.s }, s), s }
          }
        }
      }
      return a
    }
    const add = (): Num => {
      let a = mul()
      while (toks[p] === '+' || toks[p] === '-') {
        const op = toks[p++]
        const b = mul()
        const s = Math.max(a.s, b.s)
        a = { n: op === '+' ? this.to(a, s) + this.to(b, s) : this.to(a, s) - this.to(b, s), s }
      }
      return a
    }
    const rel = (): Num => {
      const name = toks[p]
      const op = toks[p + 1]
      if (name && /^[a-z]\w*$/.test(name) && op && /^([-+*/%^])?=$/.test(op)) {
        p += 2
        let v = rel()
        if (op !== '=') v = this.eval([name, op[0], '(', this.show(v), ')'])
        quiet = true
        if (name === 'scale') this.scale = Number(v.n)
        else if (name === 'obase') this.obase = Number(v.n)
        else if (name !== 'ibase') this.vars.set(name, v)
        return v
      }
      const a = add()
      if (!/^([<>]|[<>=!]=)$/.test(toks[p] ?? '')) return a
      const cmp = toks[p++]
      const b = add()
      const s = Math.max(a.s, b.s)
      const d = this.to(a, s) - this.to(b, s)
      return { n: ({ '<': d < 0n, '>': d > 0n, '<=': d <= 0n, '>=': d >= 0n, '==': d === 0n, '!=': d !== 0n } as Record<string, boolean>)[cmp] ? 1n : 0n, s: 0 }
    }
    const v = rel()
    if (p < toks.length) throw bad()
    return quiet && toks[0] !== '(' ? null : this.show(v)
  }
  private eval(toks: string[]): Num {
    const t = this.run(toks.join(' '))!
    return { n: BigInt(t.replace('.', '').replace(/^(-?)$/, '$10')), s: (t.split('.')[1] ?? '').length }
  }
}
async function bc(c: Ctx) {
  const m = new Bc(c.args.some((a) => /^-\w*l/.test(a)))
  const files = c.args.filter((a) => !a.startsWith('-'))
  const line = (l: string) => {
    for (const s of l.replace(/\/\*.*?\*\//g, '').replace(/#.*/, '').split(';')) {
      if (!s.trim()) continue
      if (/^\s*(quit|halt)\s*$/.test(s)) return false
      const q = /^\s*(?:print\s+)?"([^"]*)"\s*$/.exec(s)
      if (q) {
        c.io.write(q[1].replace(/\\n/g, '\n'))
        continue
      }
      try {
        const v = m.run(s)
        if (v !== null) c.out(v)
      } catch (e) {
        c.err(msg(e))
      }
    }
    return true
  }
  for (const f of files) if (!lines(c.sh.vfs.read(c.sh.path(f))).every(line)) return
  if (c.fds.feed.tty) c.out('bc 1.07.1\nCopyright 1991-1994, 1997, 1998, 2000, 2004, 2006, 2008, 2012-2017 Free Software Foundation, Inc.\nThis is free software with ABSOLUTELY NO WARRANTY.\nFor details type `warranty\'. ')
  for await (const t of c.chunks()) if (!lines(t).every(line)) return
}

const SIZE: Record<string, number> = { '': 1, c: 1, w: 2, b: 512, K: 1024, k: 1024, M: 1048576, G: 1073741824, kB: 1000, MB: 1e6 }
const bytesOf = (s: string) => {
  const m = /^(\d+)([a-zA-Z]*)$/.exec(s)
  if (!m || !(m[2] in SIZE)) throw new CmdError(`invalid number: ‘${s}’`)
  return Number(m[1]) * SIZE[m[2]]
}

export const extra = defs({
  gzip: squeeze('gz'),
  gunzip: squeeze('gz', true),
  zcat: squeeze('gz', true, true),
  bzip2: squeeze('bz2'),
  bunzip2: squeeze('bz2', true),
  bzcat: squeeze('bz2', true, true),
  xz: squeeze('xz'),
  unxz: squeeze('xz', true),
  xzcat: squeeze('xz', true, true),
  zip,
  unzip,
  od: (c) => dump(c, 'od'),
  hexdump: (c) => dump(c, 'hexdump'),
  hd(c) {
    c.args.unshift('-C')
    return dump(c, 'hexdump')
  },
  expr,
  bc,
  cksum(c) {
    const { list, code } = inputs(c, c.args, 'cksum')
    for (const f of list) c.out(`${crc32(toBytes(f.text))} ${toBytes(f.text).length}${f.name ? ' ' + f.name : ''}`)
    return code
  },
  column(c) {
    const { o, rest } = getopt(c, 'ts:o:c:nx', { table: 't', separator: 's', 'output-separator': 'o' })
    const { list, code } = inputs(c, rest, 'column')
    const ls = list.flatMap((f) => lines(f.text)).filter((l) => l.trim())
    if (o.t) {
      const rows = ls.map((l) => (o.s ? l.split(new RegExp(`[${o.s.replace(/[\\\]^-]/g, '\\$&')}]`)) : l.trim().split(/\s+/)))
      const w = rows.reduce<number[]>((a, r) => (r.forEach((x, i) => (a[i] = Math.max(a[i] ?? 0, width(x)))), a), [])
      rows.forEach((r) => c.out(r.map((x, i) => (i === r.length - 1 ? x : padEnd(x, w[i]))).join(o.o ?? '  ')))
      return code
    }
    const w = Math.max(...ls.map(width)) + 8 - (Math.max(...ls.map(width)) % 8)
    const cols = Math.max(1, Math.floor((Number(c.sh.env.COLUMNS) || 80) / w))
    const n = Math.ceil(ls.length / cols)
    for (let r = 0; r < n; r++) c.out(Array.from({ length: cols }, (_, i) => ls[i * n + r] ?? '').map((x) => padEnd(x, w)).join('').trimEnd())
    return code
  },
  dd(c) {
    const o = Object.fromEntries(c.args.map((a) => a.split(/=(.*)/s) as [string, string]))
    const odd = Object.keys(o).find((k) => !/^(if|of|bs|ibs|obs|count|skip|seek|conv|status)$/.test(k))
    if (odd) throw new CmdError(`unrecognized operand ‘${odd}’`)
    const bs = bytesOf(o.bs ?? '512')
    const path = o.if && c.sh.path(o.if)
    let data: string
    const want = o.count === undefined ? Infinity : Number(o.count) * bs
    if (path && /^\/dev\/(zero|u?random)$/.test(path)) {
      if (want > 2_000_000) throw new CmdError(o.of ? `error writing '${o.of}': Disk quota exceeded` : 'memory exhausted')
      data = path.endsWith('zero') ? '\0'.repeat(want) : Array.from({ length: want }, () => String.fromCharCode(Math.floor(Math.random() * 128))).join('')
    } else {
      try {
        data = path ? c.sh.vfs.read(path) : c.stdin
      } catch (e) {
        throw new CmdError(`failed to open '${o.if}': ${msg(e)}`)
      }
      const b = toBytes(data)
      const from = Number(o.skip ?? 0) * bs
      if (from || want < b.length) data = fromBytes(b.slice(from, from + want))
    }
    if (/ucase/.test(o.conv ?? '')) data = data.toUpperCase()
    if (/lcase/.test(o.conv ?? '')) data = data.toLowerCase()
    const n = toBytes(data).length
    if (o.of) {
      try {
        c.sh.vfs.write(c.sh.path(o.of), data)
      } catch (e) {
        throw new CmdError(`failed to open '${o.of}': ${msg(e)}`)
      }
    } else c.io.write(data)
    const rec = `${Math.floor(n / bs)}+${n % bs ? 1 : 0} records`
    const s = n / 3.1e8 + 0.0002
    if (o.status !== 'none') c.err(`${rec} in\n${rec} out\n${n} byte${n === 1 ? '' : 's'}${n > 1000 ? ` (${n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : (n / 1e3).toFixed(1) + ' kB'}, ${n > 1048576 ? (n / 1048576).toFixed(1) + ' MiB' : (n / 1024).toFixed(1) + ' KiB'})` : ''} copied, ${s.toPrecision(6)} s, ${(n / s / 1e6).toFixed(1)} MB/s`)
  },
  split(c) {
    const { o, rest } = getopt(c, 'l:b:n:da:', { lines: 'l', bytes: 'b', 'numeric-suffixes': 'd' })
    const text = rest[0] && rest[0] !== '-' ? (need(c, rest[0]), c.sh.vfs.read(c.sh.path(rest[0]))) : c.stdin
    const ls = text.match(/[^\n]*\n|[^\n]+$/g) ?? []
    const n = Number(o.l ?? 1000)
    const size = o.b ? bytesOf(o.b) : 0
    const parts = size ? Array.from({ length: Math.ceil(text.length / size) }, (_, i) => text.slice(i * size, (i + 1) * size)) : Array.from({ length: Math.ceil(ls.length / n) }, (_, i) => ls.slice(i * n, (i + 1) * n).join(''))
    parts.forEach((p, i) => c.sh.vfs.write(c.sh.path((rest[1] ?? 'x') + (o.d ? pad(i) : String.fromCharCode(97 + Math.floor(i / 26), 97 + (i % 26)))), p))
  },
  truncate(c) {
    const { o, rest } = getopt(c, 'cs:', { size: 's' })
    if (o.s === undefined) throw new CmdError("you must specify either ‘--size’ or ‘--reference’\nTry 'truncate --help' for more information.")
    if (!rest.length) throw new CmdError("missing file operand\nTry 'truncate --help' for more information.")
    for (const n of rest) {
      const old = c.sh.vfs.stat(c.sh.path(n)) ? c.sh.vfs.read(c.sh.path(n)) : ''
      const m = /^([-+])?(.+)$/.exec(o.s)!
      const size = m[1] ? Math.max(0, old.length + (m[1] === '-' ? -1 : 1) * bytesOf(m[2])) : bytesOf(m[2])
      c.sh.vfs.write(c.sh.path(n), old.slice(0, size).padEnd(size, '\0'))
    }
  },
  mktemp(c) {
    const { o, rest } = getopt(c, 'dup:t', { directory: 'd', tmpdir: 'p' })
    const rand = (s: string) => s.replace(/X{3,}(?=[^X]*$)/, (x) => Array.from(x, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(Math.random() * 62)]).join(''))
    if (rest[0] && !/XXX/.test(rest[0])) throw new CmdError(`too few X's in template ‘${rest[0]}’`)
    const p = rest[0] && !o.t && !o.p ? rand(rest[0]) : `${o.p ?? '/tmp'}/${rand(rest[0] ?? 'tmp.XXXXXXXXXX')}`
    if (o.d) (c.sh.vfs.mkdir(c.sh.path(p)), c.sh.vfs.chmod(c.sh.path(p), 0o700))
    else if (!o.u) c.sh.vfs.write(c.sh.path(p), '', { mode: 0o600 })
    c.out(p)
  },
  factor(c) {
    for (const s of c.args.length ? c.args : c.stdin.split(/\s+/).filter(Boolean)) {
      if (!/^\d+$/.test(s)) {
        c.err(`factor: ‘${s}’ is not a valid positive integer`)
        continue
      }
      let n = BigInt(s)
      const f: bigint[] = []
      for (let p = 2n; p * p <= n && p < 3_000_000n; p += p === 2n ? 1n : 2n) while (n % p === 0n) f.push(p), (n /= p)
      if (n > 1n) f.push(n)
      c.out(`${s}: ${f.join(' ')}`.trimEnd())
    }
  },
  comm(c) {
    const { o, rest } = getopt(c, '123i')
    if (rest.length !== 2) throw new CmdError(rest.length ? `missing operand after ‘${rest[0]}’` : 'missing operand')
    const { list, code } = inputs(c, rest, 'comm')
    if (code) return code
    const [a, b] = list.map((f) => lines(f.text))
    let [i, j] = [0, 0]
    const tab = (k: number) => '\t'.repeat([!o['1'], !o['2']].slice(0, k).filter(Boolean).length)
    while (i < a.length || j < b.length) {
      if (j >= b.length || (i < a.length && a[i] < b[j])) o['1'] || c.out(a[i]), i++
      else if (i >= a.length || a[i] > b[j]) o['2'] || c.out(tab(1) + b[j]), j++
      else o['3'] || c.out(tab(2) + a[i]), i++, j++
    }
  },
  join(c) {
    const { o, rest } = getopt(c, 't:1:2:j:')
    if (rest.length !== 2) throw new CmdError('missing operand')
    const { list, code } = inputs(c, rest, 'join')
    if (code) return code
    const cut = (l: string) => (o.t ? l.split(o.t) : l.trim().split(/\s+/))
    const [x, y] = [Number(o['1'] ?? o.j ?? 1) - 1, Number(o['2'] ?? o.j ?? 1) - 1]
    const [a, b] = list.map((f) => lines(f.text).map(cut))
    for (const r of a) for (const s of b) if (r[x] === s[y]) c.out([r[x], ...r.filter((_, i) => i !== x), ...s.filter((_, i) => i !== y)].join(o.t ?? ' '))
  },
  fold(c) {
    const { o, rest } = getopt(c, 'w:sb', { width: 'w', spaces: 's' })
    const { list, code } = inputs(c, rest, 'fold')
    const w = Number(o.w ?? 80)
    for (const l of list.flatMap((f) => lines(f.text))) {
      let cur = ''
      for (const ch of l) {
        if (width(cur + ch) > w) {
          const sp = o.s ? cur.lastIndexOf(' ') + 1 : 0
          c.out(sp ? cur.slice(0, sp) : cur)
          cur = sp ? cur.slice(sp) : ''
        }
        cur += ch
      }
      c.out(cur)
    }
    return code
  },
  fmt(c) {
    const { o, rest } = getopt(c, 'w:', { width: 'w' })
    const { list, code } = inputs(c, rest, 'fmt')
    for (const para of list.map((f) => f.text).join('').split(/\n\s*\n/)) {
      let cur = ''
      for (const w of para.split(/\s+/).filter(Boolean)) {
        if (cur && width(cur + ' ' + w) > Number(o.w ?? 75)) c.out(cur), (cur = '')
        cur += (cur && ' ') + w
      }
      c.out(cur)
    }
    return code
  },
  expand(c) {
    const { o, rest } = getopt(c, 't:i', { tabs: 't' })
    const { list, code } = inputs(c, rest, 'expand')
    const n = Number(o.t ?? 8)
    for (const l of list.flatMap((f) => lines(f.text))) c.out([...l].reduce((s, ch) => s + (ch === '\t' ? ' '.repeat(n - (width(s) % n)) : ch), ''))
    return code
  },
  whereis(c) {
    for (const n of c.args.filter((a) => !a.startsWith('-'))) c.out(`${n}:${c.sh.has(n) ? ` /usr/bin/${n}` : ''}${manual(n) ? ` /usr/share/man/man1/${n}.1.gz` : ''}`)
  },
  whatis(c) {
    let code = 0
    for (const n of c.args) {
      const m = manual(n)
      if (m && c.sh.allowed(n)) c.out(`${n} (1)`.padEnd(20) + ' - ' + m.split('\n')[1].replace(/^.*? - /, ''))
      else c.err(`${n}: nothing appropriate.`), (code = 16)
    }
    return code
  },
  apropos(c) {
    const hit = c.sh.names().map((n) => [n, manual(n)?.split('\n')[1] ?? ''] as const).filter(([n, l]) => l && c.args.some((a) => n.includes(a) || l.includes(a)))
    if (!hit.length) return c.err(`${c.args.join(' ')}: nothing appropriate.`), 16
    hit.forEach(([n, l]) => c.out(`${n} (1)`.padEnd(20) + ' - ' + l.replace(/^.*? - /, '')))
  },
  install(c) {
    const { o, rest } = getopt(c, 'dm:o:g:vD')
    if (o.d) return rest.forEach((d) => c.sh.vfs.mkdir(c.sh.path(d), true))
    if (rest.length < 2) throw new CmdError('missing file operand')
    const dst = rest.pop()!
    for (const s of rest) {
      need(c, s)
      const to = isDir(c, dst) ? c.sh.path(dst) + '/' + basename(s) : c.sh.path(dst)
      try {
        c.sh.vfs.write(to, c.sh.vfs.read(c.sh.path(s)), { mode: parseInt(o.m ?? '755', 8) })
      } catch (e) {
        if (e instanceof VfsError) throw new CmdError(`cannot create regular file '${dst}': ${e.message}`)
        throw e
      }
    }
  },
  sync: () => 0,
})
