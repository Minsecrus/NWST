// 一个小的 C 解释器：预处理、带类型的语法分析、直接在字节内存上执行。
// gcc 用它检查源码并给出警告，编译出来的占位文件运行时再用它执行。
// 覆盖大一作业用得到的部分；goto、可变参数函数、位域没有做，遇到时如实报 unimplemented。
import { sprintf } from './fmt'
import { arith } from './parse'

export interface Diag {
  file: string
  line: number
  col: number
  len: number
  kind: 'warning' | 'error' | 'fatal error' | 'sorry, unimplemented'
  msg: string
  flag?: string
  /** 所在函数，null 为文件层 */
  fn: string | null
}
export class CError extends Error {
  constructor(public d: Diag) {
    super(d.msg)
  }
}
interface Tok {
  k: 'id' | 'num' | 'str' | 'chr' | 'p' | 'eof'
  v: string
  f: string
  l: number
  c: number
  sp: boolean
  bol: boolean
}
/** 预处理完的一个源文件 */
export interface Unit {
  file: string
  toks: Tok[]
  headers: string[]
}

const RE = /((?:\s|\\\n|\/\/[^\n]*|\/\*[\s\S]*?\*\/)+)|([A-Za-z_]\w*)|(0[xX][0-9a-fA-F]+[uUlL]*|(?:\d+\.\d*|\.\d+|\d+(?=[eE]))(?:[eE][-+]?\d+)?[fFlL]?|\d+[uUlL]*)|("(?:\\[\s\S]|[^"\\\n])*")|('(?:\\.|[^'\\\n])+')|(\.\.\.|<<=|>>=|->|\+\+|--|&&|\|\||<<|>>|[-+*/%&|^<>=!]=|##|[-+*/%&|^~!<>=?:;,.(){}[\]#\\@$`])/y
const KINDS = ['id', 'num', 'str', 'chr', 'p'] as const

const stop = (t: Pick<Tok, 'f' | 'l' | 'c' | 'v'>, msg: string, kind: Diag['kind'] = 'error', fn: string | null = null): never => {
  throw new CError({ file: t.f, line: t.l, col: t.c, len: Math.max(1, t.v.length), kind, msg, fn })
}

function lex(file: string, text: string): Tok[] {
  const out: Tok[] = []
  let [i, l, start, sp, bol] = [0, 1, 0, false, true]
  while (i < text.length) {
    RE.lastIndex = i
    const m = RE.exec(text)
    if (!m) {
      const at = { f: file, l, c: i - start + 1, v: text[i] }
      if (text[i] === '"') stop({ ...at, v: text.slice(i).split('\n')[0] }, 'missing terminating " character')
      if (text[i] === "'") stop(at, "missing terminating ' character")
      if (text.startsWith('/*', i)) stop({ ...at, v: '/*' }, 'unterminated comment')
      stop(at, `stray ‘\\${text.charCodeAt(i).toString(8)}’ in program`)
    }
    const s = m![0]
    if (m![1]) {
      sp = true
      if (/(^|[^\\])\n/.test(s.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\\\n/g, ' '))) bol = true
      l += s.split('\n').length - 1
      if (s.includes('\n')) start = i + s.lastIndexOf('\n') + 1
    } else {
      out.push({ k: KINDS[m!.slice(2).findIndex((x) => x !== undefined)], v: s, f: file, l, c: i - start + 1, sp, bol })
      sp = bol = false
    }
    i += s.length
  }
  return out
}

/** 系统头文件里用得到的宏 */
const HEADERS: Record<string, Record<string, string>> = {
  'stdio.h': { NULL: '((void *)0)', EOF: '(-1)', BUFSIZ: '8192', SEEK_SET: '0', SEEK_CUR: '1', SEEK_END: '2' },
  'stdlib.h': { NULL: '((void *)0)', EXIT_SUCCESS: '0', EXIT_FAILURE: '1', RAND_MAX: '2147483647' },
  'string.h': { NULL: '((void *)0)' }, 'strings.h': {}, 'ctype.h': {}, 'stddef.h': { NULL: '((void *)0)' }, 'time.h': { NULL: '((void *)0)' }, 'unistd.h': { NULL: '((void *)0)' },
  'math.h': { M_PI: '3.14159265358979323846', M_E: '2.7182818284590452354' },
  'limits.h': { INT_MAX: '2147483647', INT_MIN: '(-2147483647 - 1)', UINT_MAX: '4294967295U', CHAR_BIT: '8', CHAR_MAX: '127', CHAR_MIN: '(-128)', UCHAR_MAX: '255', SHRT_MAX: '32767', SHRT_MIN: '(-32768)', USHRT_MAX: '65535', LONG_MAX: '9223372036854775807L' },
  'stdint.h': { INT32_MAX: '2147483647', INT32_MIN: '(-2147483647 - 1)', UINT32_MAX: '4294967295U', UINT8_MAX: '255', UINT16_MAX: '65535' }, 'inttypes.h': {},
  'stdbool.h': { bool: '_Bool', true: '1', false: '0' }, 'assert.h': { }, 'float.h': { DBL_MAX: '1.7976931348623157e308', DBL_EPSILON: '2.220446049250313e-16', FLT_MAX: '3.40282347e38F', FLT_EPSILON: '1.19209290e-07F' }, 'errno.h': {},
}

interface Macro {
  params: string[] | null
  body: Tok[]
}
const same = (a: Tok, v: string) => (a.k === 'p' || a.k === 'id') && a.v === v

export function preprocess(file: string, text: string, load: (path: string) => string | null, defs: Record<string, string>): Unit {
  const macros = new Map<string, Macro>()
  const headers = new Set<string>()
  const define = (n: string, v: string) => macros.set(n, { params: null, body: lex('<command-line>', v) })
  for (const [k, v] of Object.entries({ __STDC__: '1', __GNUC__: '12', __linux__: '1', __x86_64__: '1', ...defs })) define(k, v)
  const out: Tok[] = []

  const expand = (toks: Tok[], hide: string[]): Tok[] => {
    const res: Tok[] = []
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i]
      const m = t.k === 'id' && !hide.includes(t.v) ? macros.get(t.v) : undefined
      if (t.k === 'id' && (t.v === '__LINE__' || t.v === '__FILE__')) {
        res.push({ ...t, k: t.v === '__LINE__' ? 'num' : 'str', v: t.v === '__LINE__' ? String(t.l) : JSON.stringify(t.f) })
        continue
      }
      if (!m) {
        res.push(t)
        continue
      }
      // 展开出来的词都算在使用宏的那个位置上
      const here = (x: Tok): Tok => ({ ...x, f: t.f, l: t.l, c: t.c })
      if (!m.params) {
        res.push(...expand(m.body.map(here), [...hide, t.v]))
        continue
      }
      if (!toks[i + 1] || !same(toks[i + 1], '(')) {
        res.push(t)
        continue
      }
      const args: Tok[][] = [[]]
      let depth = 0
      let j = i + 1
      for (; j < toks.length; j++) {
        const x = toks[j]
        if (same(x, '(') && depth++ === 0) continue
        if (same(x, ')') && --depth === 0) break
        if (same(x, ',') && depth === 1) args.push([])
        else args[args.length - 1].push(x)
      }
      if (j >= toks.length) stop(t, `unterminated argument list invoking macro "${t.v}"`)
      const want = m.params.length
      if (args.length !== want && !(want === 0 && args.length === 1 && !args[0].length)) stop(t, `macro "${t.v}" ${args.length < want ? 'requires' : 'passed'} ${args.length < want ? want : args.length} arguments, but ${args.length < want ? `only ${args.length} given` : `takes just ${want}`}`)
      const body: Tok[] = []
      m.body.forEach((x, k) => {
        const arg = (y: Tok | undefined) => (y?.k === 'id' ? m.params!.indexOf(y.v) : -1)
        if (same(x, '#') && arg(m.body[k + 1]) >= 0) {
          const s = args[arg(m.body[k + 1])].map((y, n) => (n && y.sp ? ' ' : '') + y.v).join('')
          body.push(here({ ...x, k: 'str', v: `"${s.replace(/["\\]/g, '\\$&')}"` }))
        } else if (k && same(m.body[k - 1], '#') && arg(x) >= 0) return
        else if (same(x, '##')) return
        else {
          const paste = !!m.body[k - 1] && same(m.body[k - 1], '##')
          const near = paste || (!!m.body[k + 1] && same(m.body[k + 1], '##'))
          const part = arg(x) >= 0 ? (near ? args[arg(x)] : expand(args[arg(x)], hide)).map((y, n) => ({ ...y, sp: n ? y.sp : x.sp })) : [here(x)]
          const last = body[body.length - 1]
          if (paste && last && part.length) body[body.length - 1] = { ...lex(t.f, last.v + part[0].v)[0], f: last.f, l: last.l, c: last.c, sp: last.sp }
          body.push(...(paste ? part.slice(1) : part))
        }
      })
      res.push(...expand(body, [...hide, t.v]))
      i = j
    }
    return res
  }

  const truth = (toks: Tok[]) => {
    const flat: string[] = []
    for (let i = 0; i < toks.length; i++) {
      if (toks[i].v !== 'defined') {
        flat.push(...expand([toks[i]], []).map((t) => (t.k === 'id' ? '0' : t.v.replace(/[uUlL]+$/, ''))))
        continue
      }
      const paren = toks[i + 1]?.v === '('
      flat.push(macros.has(toks[i + (paren ? 2 : 1)]?.v) ? '1' : '0')
      i += paren ? 3 : 1
    }
    return arith(flat.join(' '), () => '0') !== 0
  }

  const run = (name: string, src: string, depth: number) => {
    const toks = lex(name, src)
    let chunk: Tok[] = []
    const flush = () => {
      out.push(...expand(chunk, []))
      chunk = []
    }
    /** 每层 #if：现在是否有效，是否已经有分支有效过 */
    const conds: { on: boolean; done: boolean; at: Tok }[] = []
    const live = () => conds.every((c) => c.on)
    for (let i = 0; i < toks.length; ) {
      const t = toks[i]
      if (!(t.bol && same(t, '#'))) {
        if (live()) chunk.push(t)
        i++
        continue
      }
      flush()
      const line: Tok[] = []
      for (i++; i < toks.length && !toks[i].bol; i++) line.push(toks[i])
      const [cmd, ...rest] = line
      if (!cmd) continue
      if (/^(if|ifdef|ifndef)$/.test(cmd.v)) {
        const on = live() && (cmd.v === 'if' ? truth(rest) : macros.has(rest[0]?.v) === (cmd.v === 'ifdef'))
        conds.push({ on, done: on, at: t })
      } else if (cmd.v === 'else' || cmd.v === 'elif') {
        const c = conds.pop()
        if (!c) stop(cmd, `#${cmd.v} without #if`)
        const on = !c!.done && live() && (cmd.v === 'else' || truth(rest))
        conds.push({ on, done: c!.done || on, at: c!.at })
      } else if (cmd.v === 'endif') {
        if (!conds.pop()) stop(cmd, '#endif without #if')
      } else if (!live()) continue
      else if (cmd.v === 'define') {
        const [n, ...body] = rest
        if (!n || n.k !== 'id') stop(n ?? cmd, 'macro names must be identifiers')
        let params: string[] | null = null
        if (body[0] && same(body[0], '(') && !body[0].sp) {
          const e = body.findIndex((x) => same(x, ')'))
          params = body.slice(1, e).filter((x) => x.k === 'id').map((x) => x.v)
          body.splice(0, e + 1)
        }
        macros.set(n.v, { params, body })
      } else if (cmd.v === 'undef') macros.delete(rest[0]?.v)
      else if (cmd.v === 'include') {
        const raw = rest.map((x) => x.v).join('')
        const m = /^"([^"]+)"$|^<([^>]+)>$/.exec(raw)
        if (!m) stop(cmd, '#include expects "FILENAME" or <FILENAME>')
        const dir = name.includes('/') ? name.slice(0, name.lastIndexOf('/') + 1) : ''
        const local = m![1] !== undefined ? load(dir + m![1]) : null
        const inc = m![1] ?? m![2]
        if (local !== null) {
          if (depth > 40) stop(rest[0], '#include nested depth 200 exceeds maximum of 200', 'fatal error')
          run(dir + inc, local, depth + 1)
        } else if (Object.hasOwn(HEADERS, inc)) {
          headers.add(inc)
          for (const [k, v] of Object.entries(HEADERS[inc])) define(k, v)
          if (inc === 'assert.h') macros.set('assert', { params: ['e'], body: lex('assert.h', '((void)((e) || (__assert_fail(#e, __FILE__, __LINE__), 0)))') })
        } else stop({ ...rest[0], v: raw }, `${inc}: No such file or directory`, 'fatal error')
      } else if (cmd.v === 'error') stop(cmd, `#error ${rest.map((x) => (x.sp ? ' ' : '') + x.v).join('').trim()}`)
    }
    if (conds.length) stop(conds[0].at, 'unterminated #if')
    flush()
  }
  run(file, text, 0)
  return { file, toks: out, headers: [...headers] }
}

// ---- 类型 ----

type T =
  | { k: 'void' }
  | { k: 'int'; size: 1 | 2 | 4 | 8; u: boolean; name: string }
  | { k: 'flt'; size: 4 | 8 }
  | { k: 'ptr'; to: T }
  | { k: 'arr'; of: T; n: number }
  | { k: 'func'; ret: T; params: T[] | null; va: boolean }
  | { k: 'struct'; tag: string; union: boolean; size: number; align: number; fields: Map<string, { t: T; off: number }> | null }

const int = (size: 1 | 2 | 4 | 8, u: boolean, name: string): T => ({ k: 'int', size, u, name })
const VOID: T = { k: 'void' }
const CHAR = int(1, false, 'char')
const INT = int(4, false, 'int')
const UINT = int(4, true, 'unsigned int')
const LONG = int(8, false, 'long int')
const ULONG = int(8, true, 'long unsigned int')
const LLONG = int(8, false, 'long long int')
const ULLONG = int(8, true, 'long long unsigned int')
const FLOAT: T = { k: 'flt', size: 4 }
const DOUBLE: T = { k: 'flt', size: 8 }
const ptr = (to: T): T => ({ k: 'ptr', to })
const FILE: T = { k: 'struct', tag: '_IO_FILE', union: false, size: 216, align: 8, fields: new Map() }

const sizeOf = (t: T): number => (t.k === 'int' || t.k === 'flt' || t.k === 'struct' ? t.size : t.k === 'ptr' ? 8 : t.k === 'arr' ? Math.max(0, t.n) * sizeOf(t.of) : 1)
const alignOf = (t: T): number => (t.k === 'arr' ? alignOf(t.of) : t.k === 'struct' ? t.align : sizeOf(t))
const up = (n: number, a: number) => Math.ceil(n / a) * a
const arithT = (t: T): t is Extract<T, { size: number; k: 'int' | 'flt' }> => t.k === 'int' || t.k === 'flt'
const scalar = (t: T) => arithT(t) || t.k === 'ptr'
function show(t: T): string {
  switch (t.k) {
    case 'void':
      return 'void'
    case 'int':
      return t.name
    case 'flt':
      return t.size === 4 ? 'float' : 'double'
    case 'ptr':
      return t.to.k === 'func' ? `${show(t.to.ret)} (*)()` : show(t.to) + (t.to.k === 'ptr' ? '*' : ' *')
    case 'arr':
      return `${show(t.of)}[${t.n < 0 ? '' : t.n}]`
    case 'func':
      return `${show(t.ret)} ()`
    case 'struct':
      return t === FILE ? 'FILE' : `${t.union ? 'union' : 'struct'} ${t.tag || '<anonymous>'}`
  }
}

type Ev = () => number
interface E {
  t: T
  ev: Ev
  /** 左值的地址 */
  lv?: Ev
  /** 编译期就能算出来 */
  k?: boolean
  str?: string
  tok: Tok
  set?: boolean
}
interface Fn {
  name: string
  t: Extract<T, { k: 'func' }>
  frame: number
  params: { off: number; t: T }[]
  body: Ev | null
  native?: (a: number[], ts: T[]) => number
  addr: number
  used: Tok | null
  at: Tok | null
}
interface Glob {
  addr: number
  t: T
  defined: boolean
  used: Tok | null
}
type Sym = { k: 'loc'; t: T; off: number; used: boolean; at: Tok } | { k: 'glob'; g: Glob } | { k: 'type'; t: T } | { k: 'const'; v: number } | { k: 'fn'; f: Fn }

class Exit {
  constructor(
    public code: number,
    public note = '',
  ) {}
}
class NeedInput {}

const SIZE = 6 << 20
const FN = 0x70000000
const segv = (): never => {
  throw new Exit(139, 'Segmentation fault (core dumped)')
}
const bin = (s: string) => Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('')
const txt = (b: string) => new TextDecoder().decode(Uint8Array.from(b, (c) => c.charCodeAt(0)))

export interface Host {
  read(path: string): string | null
  write(path: string, text: string): boolean
  now(): Date
}
interface Stream {
  path: string
  data: string
  pos: number
  mode: string
  eof: boolean
}

class Machine {
  dv = new DataView(new ArrayBuffer(SIZE))
  u8 = new Uint8Array(this.dv.buffer)
  fp = 0
  sp = SIZE - 64
  /** 全局区与堆的顶端 */
  top = 4096
  ret = 0
  steps = 0
  deadline = 0
  fns: Fn[] = []
  sizes = new Map<number, number>()
  log: [number, string][] = []
  files = new Map<number, Stream>()
  exits: Fn[] = []
  constructor(
    public host: Host | null,
    public stdin: string,
    public more: boolean,
  ) {
    this.files.set(1, { path: '', data: stdin, pos: 0, mode: 'r', eof: false })
  }
  alloc(n: number, align = 16) {
    const a = up(this.top, align)
    this.top = a + n
    if (this.top > SIZE - (1 << 20)) return 0
    return a
  }
  str(a: number) {
    if (a < 4096) segv()
    let s = ''
    for (; this.u8[a]; a++) s += String.fromCharCode(this.u8[a])
    return s
  }
  put(a: number, s: string) {
    if (a < 4096 || a + s.length >= SIZE) segv()
    for (let i = 0; i < s.length; i++) this.u8[a + i] = s.charCodeAt(i)
    this.u8[a + s.length] = 0
  }
  out(fd: number, s: string) {
    if (!s) return
    const f = this.files.get(fd)
    if (fd === 2 || fd === 3) {
      const last = this.log[this.log.length - 1]
      if (last?.[0] === fd) last[1] += s
      else this.log.push([fd, s])
      if (last && last[1].length > 400000) throw new Exit(137, 'Killed')
    } else if (f && f.mode !== 'r') f.data += s
  }
  tick() {
    if ((++this.steps & 0x3fff) === 0 && Date.now() > this.deadline) throw new Exit(137, 'Killed')
  }
  call(f: Fn, a: number[], ts: T[]): number {
    if (f.native) return f.native(a, ts)
    if (!f.body) segv()
    this.tick()
    const { fp, sp } = this
    this.sp = sp - f.frame
    if (this.sp < this.top) segv()
    this.fp = this.sp
    for (let i = 0; i < f.params.length; i++) {
      const p = f.params[i]
      if (p.t.k === 'struct') this.u8.copyWithin(this.fp + p.off, a[i], a[i] + p.t.size)
      else storer(this, p.t)(this.fp + p.off, conv(p.t)(a[i] ?? 0))
    }
    this.ret = 0
    f.body!()
    this.fp = fp
    this.sp = sp
    return this.ret
  }
  fnAt(a: number): Fn {
    return this.fns[(a - FN) / 16] ?? segv()
  }
}

function loader(m: Machine, t: T): (a: number) => number {
  const { dv } = m
  if (t.k === 'ptr') return (a) => (a < 4096 ? segv() : dv.getFloat64(a, true))
  if (t.k === 'flt') return t.size === 4 ? (a) => (a < 4096 ? segv() : dv.getFloat32(a, true)) : (a) => (a < 4096 ? segv() : dv.getFloat64(a, true))
  if (t.k !== 'int') return (a) => a
  switch (t.size) {
    case 1:
      return t.u ? (a) => (a < 4096 ? segv() : dv.getUint8(a)) : (a) => (a < 4096 ? segv() : dv.getInt8(a))
    case 2:
      return t.u ? (a) => (a < 4096 ? segv() : dv.getUint16(a, true)) : (a) => (a < 4096 ? segv() : dv.getInt16(a, true))
    case 4:
      return t.u ? (a) => (a < 4096 ? segv() : dv.getUint32(a, true)) : (a) => (a < 4096 ? segv() : dv.getInt32(a, true))
    case 8:
      return t.u ? (a) => (a < 4096 ? segv() : Number(dv.getBigUint64(a, true))) : (a) => (a < 4096 ? segv() : Number(dv.getBigInt64(a, true)))
  }
}
function storer(m: Machine, t: T): (a: number, v: number) => void {
  const { dv } = m
  const g = (f: (a: number, v: number) => void) => (a: number, v: number) => (a < 4096 ? segv() : f(a, v))
  // 指针在内存里按浮点存放，值域足够，程序也看不出来
  if (t.k === 'ptr') return g((a, v) => dv.setFloat64(a, v, true))
  if (t.k === 'flt') return t.size === 4 ? g((a, v) => dv.setFloat32(a, v, true)) : g((a, v) => dv.setFloat64(a, v, true))
  if (t.k === 'int' && t.size === 1) return g((a, v) => dv.setInt8(a, v))
  if (t.k === 'int' && t.size === 2) return g((a, v) => dv.setInt16(a, v, true))
  if (t.k === 'int' && t.size === 8) return g((a, v) => dv.setBigInt64(a, BigInt(Math.trunc(v)), true))
  return g((a, v) => dv.setInt32(a, v, true))
}
function conv(t: T): (v: number) => number {
  if (t.k === 'flt') return t.size === 4 ? Math.fround : (v) => v
  if (t.k !== 'int') return (v) => v
  if (t.name === '_Bool') return (v) => (v ? 1 : 0)
  switch (t.size) {
    case 1:
      return t.u ? (v) => v & 255 : (v) => (v << 24) >> 24
    case 2:
      return t.u ? (v) => v & 65535 : (v) => (v << 16) >> 16
    case 4:
      return t.u ? (v) => v >>> 0 : (v) => v | 0
    case 8:
      return t.u ? (v) => (v < 0 ? Math.trunc(v) + 2 ** 64 : Math.trunc(v)) : (v) => (v >= 2 ** 63 ? v - 2 ** 64 : Math.trunc(v))
  }
}

// ---- 标准库 ----

const RET: Record<string, T> = { i: INT, v: VOID, s: ptr(CHAR), p: ptr(VOID), l: LONG, z: ULONG, d: DOUBLE, F: ptr(FILE), u: UINT }
type Native = [head: string, ret: string, f: (m: Machine, a: number[], ts: T[]) => number]
const SPEC = /%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(?:hh|ll|[hlLzjt])?([diouxXeEfFgGcsp%])/g

/** 没写 l 的整数只取低 32 位，和真的变参调用一样 */
function narrow(spec: string, c: string, v: number): number {
  if (!'diouxX'.includes(c) || /[lzjt]/.test(spec)) return v
  const bits = /hh/.test(spec) ? 8 : /h/.test(spec) ? 16 : 32
  if (Number.isSafeInteger(v) && v >= 0 && v < 2 ** (bits - 1)) return v
  const n = BigInt(Math.trunc(v) || 0)
  return Number('di'.includes(c) ? BigInt.asIntN(bits, n) : BigInt.asUintN(bits, n))
}
function format(m: Machine, fmt: string, a: number[]): string {
  const v: (string | number)[] = []
  let i = 0
  for (const [spec, , w, p, c] of fmt.matchAll(SPEC)) {
    if (c === '%') continue
    if (w === '*') v.push(a[i++])
    if (p === '*') v.push(a[i++])
    v.push(c === 's' ? (a[i] === 0 ? '(null)' : m.str(a[i])) : c === 'c' ? String.fromCharCode(a[i] & 255) : narrow(spec, c, a[i] ?? 0))
    i++
  }
  return sprintf(fmt, v)
}

/** 读入一侧的一个字符，没有了返回 -1 */
function getc(m: Machine, fd: number): number {
  const f = m.files.get(fd)
  if (!f) return segv()
  if (f.pos < f.data.length) return f.data.charCodeAt(f.pos++)
  if (fd === 1 && m.more) throw new NeedInput()
  f.eof = true
  return -1
}

function scan(m: Machine, next: () => number, back: () => void, fmt: string, a: number[]): number {
  let got = 0
  let i = 0
  let read = 0
  const take = () => (read++, next())
  const undo = () => (read--, back())
  const blank = (c: number) => c === 32 || (c > 8 && c < 14)
  for (let p = 0; p < fmt.length; p++) {
    if (blank(fmt.charCodeAt(p))) {
      let c = take()
      while (blank(c)) c = take()
      if (c < 0) read--
      else undo()
      continue
    }
    const s = /^%(\*?)(\d*)(hh|h|ll|l|z)?([diuxXcsfegn%]|\[\^?\]?[^\]]*\])/.exec(fmt.slice(p))
    if (!s || s[4] === '%') {
      const c = take()
      if (c !== fmt.charCodeAt(p)) {
        if (c >= 0) undo()
        return c < 0 && !got ? -1 : got
      }
      if (s) p++
      continue
    }
    p += s[0].length - 1
    const kind = s[4][0]
    if (kind === 'n') {
      storer(m, INT)(a[i++], read)
      continue
    }
    let c = take()
    if (kind !== 'c' && kind !== '[') while (blank(c)) c = take()
    const max = Number(s[2] || (kind === 'c' ? 1 : Infinity))
    let w = ''
    const neg = s[4][1] === '^'
    const set = kind === '[' ? new Set([...s[4].slice(neg ? 2 : 1, -1).replace(/(.)-(.)/g, (_, x: string, y: string) => Array.from({ length: y.charCodeAt(0) - x.charCodeAt(0) + 1 }, (_n, k) => String.fromCharCode(x.charCodeAt(0) + k)).join(''))]) : null
    const ok = (x: string) => {
      if (kind === 'c') return true
      if (kind === 's') return !blank(x.charCodeAt(0))
      if (set) return set.has(x) !== neg
      if ('feg'.includes(kind)) return /^[-+]?\d*\.?\d*(e[-+]?\d*)?$/i.test(w + x)
      return (kind === 'x' || kind === 'X' ? /^[-+]?(0[xX]?)?[0-9a-fA-F]*$/ : /^[-+]?\d*$/).test(w + x)
    }
    while (c >= 0 && w.length < max && ok(String.fromCharCode(c))) {
      w += String.fromCharCode(c)
      c = w.length < max ? take() : -2
    }
    if (c >= 0) undo()
    if (!w || (/[diuxXfeg]/.test(kind) && !/\d|[a-f]/i.test(w))) return c === -1 && !w && !got ? -1 : got
    if (s[1]) continue
    const at = a[i++]
    if (kind === 's' || kind === '[') m.put(at, w)
    else if (kind === 'c') for (let k = 0; k < w.length; k++) m.u8[at + k] = w.charCodeAt(k)
    else if ('feg'.includes(kind)) storer(m, s[3] ? DOUBLE : FLOAT)(at, Number(w))
    else storer(m, s[3] === 'hh' ? CHAR : s[3] === 'h' ? int(2, false, '') : s[3] ? LONG : INT)(at, parseInt(w, /x/i.test(kind) ? 16 : 10))
    got++
  }
  return got
}

const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0)
const cc = (re: RegExp) => ['ctype.h', 'i', (_, a) => (a[0] >= 0 && re.test(String.fromCharCode(a[0])) ? 1 : 0)] as Native
const mathFn = (f: (...x: number[]) => number) => ['math.h', 'd', (_, a) => f(...a)] as Native
let rng: number[] = []
/** glibc 的 rand，同一个种子得到同样的数 */
const seed = (s: number) => {
  const r = [s | 0 || 1]
  for (let i = 1; i < 31; i++) r[i] = Number((16807n * BigInt(r[i - 1])) % 2147483647n) + (r[i - 1] < 0 ? 2147483647 : 0)
  for (let i = 31; i < 344; i++) r[i] = i < 34 ? r[i - 31] : (r[i - 31] + r[i - 3]) | 0
  rng = r.slice(-31)
}
const strtol = (m: Machine, a: number[]) => {
  const s = m.str(a[0])
  const base = a[2]
  const re = base === 16 || (base === 0 && /^\s*[-+]?0x/i.test(s)) ? /^\s*([-+]?)(?:0x(?=[0-9a-f]))?([0-9a-f]+)/i : base === 8 || (base === 0 && /^\s*[-+]?0/.test(s)) ? /^\s*([-+]?)([0-7]+)/ : base === 2 ? /^\s*([-+]?)([01]+)/ : /^\s*([-+]?)(\d+)/
  const x = re.exec(s)
  if (a[1]) storer(m, RET.p)(a[1], a[0] + (x ? x[0].length : 0))
  return x ? (x[1] === '-' ? -1 : 1) * parseInt(x[2], base || (/0x/i.test(x[0]) ? 16 : /^\s*[-+]?0/.test(s) ? 8 : 10)) : 0
}

const LIB: Record<string, Native> = {
  printf: ['stdio.h', 'i', (m, [f, ...a]) => { const s = format(m, m.str(f), a); m.out(2, s); return s.length }],
  fprintf: ['stdio.h', 'i', (m, [fd, f, ...a]) => { const s = format(m, m.str(f), a); m.out(fd, s); return s.length }],
  sprintf: ['stdio.h', 'i', (m, [to, f, ...a]) => { const s = format(m, m.str(f), a); m.put(to, s); return s.length }],
  snprintf: ['stdio.h', 'i', (m, [to, n, f, ...a]) => { const s = format(m, m.str(f), a); if (n > 0) m.put(to, s.slice(0, n - 1)); return s.length }],
  puts: ['stdio.h', 'i', (m, [s]) => (m.out(2, m.str(s) + '\n'), 1)],
  putchar: ['stdio.h', 'i', (m, [c]) => (m.out(2, String.fromCharCode(c & 255)), c & 255)],
  fputs: ['stdio.h', 'i', (m, [s, fd]) => (m.out(fd, m.str(s)), 1)],
  fputc: ['stdio.h', 'i', (m, [c, fd]) => (m.out(fd, String.fromCharCode(c & 255)), c & 255)],
  putc: ['stdio.h', 'i', (m, [c, fd]) => (m.out(fd, String.fromCharCode(c & 255)), c & 255)],
  getchar: ['stdio.h', 'i', (m) => getc(m, 1)],
  fgetc: ['stdio.h', 'i', (m, [fd]) => getc(m, fd)],
  getc: ['stdio.h', 'i', (m, [fd]) => getc(m, fd)],
  ungetc: ['stdio.h', 'i', (m, [c, fd]) => { const f = m.files.get(fd); if (f && f.pos) f.pos--; return c }],
  fgets: ['stdio.h', 's', (m, [to, n, fd]) => { let s = ''; while (s.length < n - 1) { const c = getc(m, fd); if (c < 0) break; s += String.fromCharCode(c); if (c === 10) break } if (!s) return 0; m.put(to, s); return to }],
  scanf: ['stdio.h', 'i', (m, [f, ...a]) => scan(m, () => getc(m, 1), () => m.files.get(1)!.pos--, m.str(f), a)],
  fscanf: ['stdio.h', 'i', (m, [fd, f, ...a]) => scan(m, () => getc(m, fd), () => m.files.get(fd)!.pos--, m.str(f), a)],
  sscanf: ['stdio.h', 'i', (m, [s, f, ...a]) => { const t = m.str(s); let p = 0; return scan(m, () => (p < t.length ? t.charCodeAt(p++) : -1), () => p--, m.str(f), a) }],
  fopen: ['stdio.h', 'F', (m, [n, md]) => { const path = txt(m.str(n)); const mode = m.str(md)[0]; const old = m.host?.read(path) ?? null; if (mode === 'r' ? old === null : !m.host?.write(path, mode === 'a' ? (old ?? '') : '')) return 0; const id = 8 + m.files.size * 8; m.files.set(id, { path, data: mode === 'w' ? '' : bin(old ?? ''), pos: 0, mode, eof: false }); return id }],
  fclose: ['stdio.h', 'i', (m, [fd]) => { const f = m.files.get(fd); if (!f) return segv(); if (f.mode !== 'r') m.host?.write(f.path, txt(f.data)); m.files.delete(fd); return 0 }],
  fflush: ['stdio.h', 'i', () => 0],
  feof: ['stdio.h', 'i', (m, [fd]) => (m.files.get(fd)?.eof ? 1 : 0)],
  rewind: ['stdio.h', 'v', (m, [fd]) => { const f = m.files.get(fd) ?? segv(); f.pos = 0; f.eof = false; return 0 }],
  setbuf: ['stdio.h', 'v', () => 0],
  perror: ['stdio.h', 'v', (m, [s]) => (m.out(3, (s && m.str(s) ? m.str(s) + ': ' : '') + 'No such file or directory\n'), 0)],
  malloc: ['stdlib.h', 'p', (m, [n]) => { const a = m.alloc(Math.max(16, n)); if (a) m.sizes.set(a, n); return a }],
  calloc: ['stdlib.h', 'p', (m, [n, s]) => { const a = m.alloc(Math.max(16, n * s)); if (a) m.sizes.set(a, n * s); return a }],
  realloc: ['stdlib.h', 'p', (m, [p, n]) => { const a = m.alloc(Math.max(16, n)); if (a && p) m.u8.copyWithin(a, p, p + Math.min(n, m.sizes.get(p) ?? 0)); if (a) m.sizes.set(a, n); return a }],
  free: ['stdlib.h', 'v', (m, [p]) => { if (p && !m.sizes.delete(p)) { m.out(3, 'free(): invalid pointer\n'); throw new Exit(134, 'Aborted (core dumped)') } return 0 }],
  exit: ['stdlib.h', 'v', (_, [c]) => { throw new Exit(c & 255) }],
  abort: ['stdlib.h', 'v', () => { throw new Exit(134, 'Aborted (core dumped)') }],
  atexit: ['stdlib.h', 'i', (m, [f]) => (m.exits.push(m.fnAt(f)), 0)],
  atoi: ['stdlib.h', 'i', (m, [s]) => strtol(m, [s, 0, 10]) | 0],
  atol: ['stdlib.h', 'l', (m, [s]) => strtol(m, [s, 0, 10])],
  atof: ['stdlib.h', 'd', (m, [s]) => parseFloat(m.str(s)) || 0],
  strtol: ['stdlib.h', 'l', strtol],
  strtoul: ['stdlib.h', 'z', strtol],
  abs: ['stdlib.h', 'i', (_, [x]) => Math.abs(x) | 0],
  labs: ['stdlib.h', 'l', (_, [x]) => Math.abs(x)],
  rand: ['stdlib.h', 'i', () => { if (!rng.length) seed(1); const v = (rng[rng.length - 31] + rng[rng.length - 3]) | 0; rng.push(v); rng.shift(); return v >>> 1 }],
  srand: ['stdlib.h', 'v', (_, [s]) => (seed(s), 0)],
  qsort: ['stdlib.h', 'v', (m, [at, n, w, f]) => {
    const fn = m.fnAt(f)
    const tmp = m.alloc(2 * w)
    const items = Array.from({ length: n }, (_, i) => m.u8.slice(at + i * w, at + (i + 1) * w))
    items.sort((x, y) => (m.u8.set(x, tmp), m.u8.set(y, tmp + w), m.call(fn, [tmp, tmp + w], [])))
    items.forEach((x, i) => m.u8.set(x, at + i * w))
    return 0
  }],
  strlen: ['string.h', 'z', (m, [s]) => m.str(s).length],
  strcmp: ['string.h', 'i', (m, [a, b]) => cmp(m.str(a), m.str(b))],
  strncmp: ['string.h', 'i', (m, [a, b, n]) => cmp(m.str(a).slice(0, n), m.str(b).slice(0, n))],
  strcasecmp: ['strings.h', 'i', (m, [a, b]) => cmp(m.str(a).toLowerCase(), m.str(b).toLowerCase())],
  strcpy: ['string.h', 's', (m, [a, b]) => (m.put(a, m.str(b)), a)],
  strncpy: ['string.h', 's', (m, [a, b, n]) => { const s = m.str(b); for (let i = 0; i < n; i++) m.u8[a + i] = i < s.length ? s.charCodeAt(i) : 0; return a }],
  strcat: ['string.h', 's', (m, [a, b]) => (m.put(a + m.str(a).length, m.str(b)), a)],
  strncat: ['string.h', 's', (m, [a, b, n]) => (m.put(a + m.str(a).length, m.str(b).slice(0, n)), a)],
  strchr: ['string.h', 's', (m, [s, c]) => { const t = m.str(s); const i = c & 255 ? t.indexOf(String.fromCharCode(c & 255)) : t.length; return i < 0 ? 0 : s + i }],
  strrchr: ['string.h', 's', (m, [s, c]) => { const i = m.str(s).lastIndexOf(String.fromCharCode(c & 255)); return i < 0 ? 0 : s + i }],
  strstr: ['string.h', 's', (m, [s, t]) => { const i = m.str(s).indexOf(m.str(t)); return i < 0 ? 0 : s + i }],
  strcspn: ['string.h', 'z', (m, [s, t]) => { const [x, set] = [m.str(s), m.str(t)]; const i = [...x].findIndex((c) => set.includes(c)); return i < 0 ? x.length : i }],
  strspn: ['string.h', 'z', (m, [s, t]) => { const [x, set] = [m.str(s), m.str(t)]; const i = [...x].findIndex((c) => !set.includes(c)); return i < 0 ? x.length : i }],
  strtok: ['string.h', 's', (m, [s, t]) => { const set = m.str(t); let p = s || m.tok; if (!p) return 0; while (m.u8[p] && set.includes(String.fromCharCode(m.u8[p]))) p++; if (!m.u8[p]) return (m.tok = 0); const from = p; while (m.u8[p] && !set.includes(String.fromCharCode(m.u8[p]))) p++; m.tok = m.u8[p] ? p + 1 : 0; m.u8[p] = 0; return from }],
  strdup: ['string.h', 's', (m, [s]) => { const t = m.str(s); const a = m.alloc(t.length + 1); m.sizes.set(a, t.length + 1); m.put(a, t); return a }],
  memcpy: ['string.h', 'p', (m, [a, b, n]) => (a < 4096 || b < 4096 ? segv() : m.u8.copyWithin(a, b, b + n), a)],
  memmove: ['string.h', 'p', (m, [a, b, n]) => (a < 4096 || b < 4096 ? segv() : m.u8.copyWithin(a, b, b + n), a)],
  memset: ['string.h', 'p', (m, [a, v, n]) => (a < 4096 ? segv() : m.u8.fill(v & 255, a, a + n), a)],
  memcmp: ['string.h', 'i', (m, [a, b, n]) => { for (let i = 0; i < n; i++) if (m.u8[a + i] !== m.u8[b + i]) return m.u8[a + i] - m.u8[b + i]; return 0 }],
  isdigit: cc(/\d/), isalpha: cc(/[A-Za-z]/), isalnum: cc(/[A-Za-z0-9]/), isupper: cc(/[A-Z]/), islower: cc(/[a-z]/), isspace: cc(/[ \t-\r]/), isxdigit: cc(/[0-9a-fA-F]/), ispunct: cc(/[!-/:-@[-`{-~]/), isprint: cc(/[ -~]/),
  toupper: ['ctype.h', 'i', (_, [c]) => (c > 96 && c < 123 ? c - 32 : c)],
  tolower: ['ctype.h', 'i', (_, [c]) => (c > 64 && c < 91 ? c + 32 : c)],
  sqrt: mathFn(Math.sqrt), pow: mathFn(Math.pow), fabs: mathFn(Math.abs), sin: mathFn(Math.sin), cos: mathFn(Math.cos), tan: mathFn(Math.tan), atan: mathFn(Math.atan), atan2: mathFn(Math.atan2), exp: mathFn(Math.exp), log: mathFn(Math.log), log2: mathFn(Math.log2), log10: mathFn(Math.log10),
  floor: mathFn(Math.floor), ceil: mathFn(Math.ceil), fmod: mathFn((a, b) => a % b), round: mathFn((x) => Math.sign(x) * Math.round(Math.abs(x))),
  time: ['time.h', 'l', (m, [p]) => { const t = Math.floor((m.host?.now() ?? new Date()).getTime() / 1000); if (p) storer(m, LONG)(p, t); return t }],
  sleep: ['unistd.h', 'u', () => 0],
  __assert_fail: ['', 'v', (m, [e, f, l]) => { m.out(3, `a.out: ${m.str(f)}:${l}: Assertion \`${m.str(e)}' failed.\n`); throw new Exit(134, 'Aborted (core dumped)') }],
}
interface Machine {
  tok: number
}

// ---- 语法分析，边读边生成可执行的闭包 ----

export interface Options {
  wall: boolean
  /** gnu89 / c89 不把隐式声明当回事 */
  std: string
}
type Stmt = { run: Ev; ends: boolean }
const TYPES = new Set('void char short int long float double signed unsigned const volatile register auto inline static extern typedef struct union enum _Bool __inline restrict'.split(' '))
const WORDS = new Set([...TYPES, ...'if else while do for switch case default break continue return goto sizeof'.split(' ')])

/** 分析各个源文件并连接。返回警告、未定义的符号，以及启动函数 */
function build(units: Unit[], m: Machine, opt: Options, diags: Diag[] = []) {
  const late: Diag[] = []
  const globals = new Map<string, Glob>()
  const fns = new Map<string, Fn>()
  const inits: (() => void)[] = []
  const undef: { name: string; fn: string | null; file: string }[] = []
  const places: Glob[] = []
  const dup: { name: string; file: string }[] = []

  const newFn = (name: string, t: Fn['t']): Fn => {
    const f: Fn = { name, t, frame: 0, params: [], body: null, addr: FN + m.fns.length * 16, used: null, at: null }
    m.fns.push(f)
    return f
  }
  for (const [name, [, ret, f]] of Object.entries(LIB)) {
    const fn = newFn(name, { k: 'func', ret: RET[ret], params: null, va: true })
    fn.native = (a, ts) => f(m, a, ts)
  }
  const lib = new Map(m.fns.map((f) => [f.name, f]))

  for (const unit of units) {
    const toks = [...unit.toks, { ...(unit.toks[unit.toks.length - 1] ?? { f: unit.file, l: 1, c: 1 }), k: 'eof', v: '', sp: false, bol: true } as Tok]
    const statics = new Map<string, Fn>()
    const scopes: Map<string, Sym>[] = [new Map()]
    const tags: Map<string, T>[] = [new Map()]
    const file = scopes[0]
    for (const [n, t] of Object.entries({ size_t: ULONG, ssize_t: LONG, FILE, time_t: LONG, ptrdiff_t: LONG, int8_t: int(1, false, 'signed char'), uint8_t: int(1, true, 'unsigned char'), int16_t: int(2, false, 'short int'), uint16_t: int(2, true, 'short unsigned int'), int32_t: INT, uint32_t: UINT, int64_t: LONG, uint64_t: ULONG })) file.set(n, { k: 'type', t })
    ;['stdin', 'stdout', 'stderr'].forEach((n, i) => file.set(n, { k: 'const', v: i + 1 }))
    let p = 0
    let cur: { f: Fn; size: number } | null = null
    let loops = 0

    const fail = (t: Tok, msg: string, kind: Diag['kind'] = 'error') => stop(t, msg, kind, cur?.f.name ?? null)
    const warn = (t: Tok, msg: string, flag: string, to = diags) => to.push({ file: t.f, line: t.l, col: t.c, len: Math.max(1, t.v.length), kind: 'warning', msg, flag, fn: cur?.f.name ?? null })
    const is = (...v: string[]) => (toks[p].k === 'p' || toks[p].k === 'id') && v.includes(toks[p].v)
    const eat = (v: string) => (is(v) ? (p++, true) : false)
    const what = (t: Tok) => (t.k === 'eof' ? 'end of input' : t.k === 'num' ? 'numeric constant' : t.k === 'str' ? 'string constant' : t.k === 'chr' ? 'character constant' : t.k === 'id' && !WORDS.has(t.v) ? `‘${t.v}’` : `‘${t.v}’ token`)
    const need = (v: string) => {
      if (eat(v)) return
      const prev = toks[Math.max(0, p - 1)]
      const t = toks[p]
      if (t.k === 'eof') fail(prev, v === '}' ? 'expected declaration or statement at end of input' : `expected ‘${v}’ at end of input`)
      // 与 gcc 一样，缺东西时指在上一个词的后面
      fail(prev.l === t.l || v === ';' ? { ...prev, c: prev.c + prev.v.length, v: ' ' } : t, `expected ‘${v}’ before ${what(t)}`)
    }
    const find = (n: string): Sym | undefined => {
      for (let i = scopes.length - 1; i >= 0; i--) {
        const s = scopes[i].get(n)
        if (s) return s
      }
    }
    const isType = (t = toks[p]) => t.k === 'id' && (TYPES.has(t.v) || find(t.v)?.k === 'type')
    const alloc = (t: T) => {
      cur!.size = up(cur!.size, Math.max(1, alignOf(t))) + sizeOf(t)
      return cur!.size - sizeOf(t)
    }

    // -- 声明 --

    const structType = (union: boolean): T => {
      const tag = toks[p].k === 'id' && !is('{') ? toks[p++].v : ''
      const scope = tags[tags.length - 1]
      if (!is('{')) {
        for (let i = tags.length - 1; i >= 0; i--) if (tags[i].has(tag)) return tags[i].get(tag)!
        const t: T = { k: 'struct', tag, union, size: 0, align: 1, fields: null }
        scope.set(tag, t)
        return t
      }
      const known = scope.get(tag)
      const t = (known?.k === 'struct' && !known.fields ? known : { k: 'struct', tag, union, size: 0, align: 1, fields: null }) as Extract<T, { k: 'struct' }>
      if (tag) scope.set(tag, t)
      const fields = new Map<string, { t: T; off: number }>()
      need('{')
      while (!is('}')) {
        const base = specs()
        if (!base.seen) fail(toks[p], `expected specifier-qualifier-list before ${what(toks[p])}`)
        do {
          const d = declarator(base.t)
          if (is(':')) fail(toks[p], 'bit-field', 'sorry, unimplemented')
          if (!d.name) break
          if (sizeOf(d.t) === 0 || (d.t.k === 'struct' && !d.t.fields)) fail(d.name, `field ‘${d.name.v}’ has incomplete type`)
          const a = alignOf(d.t)
          const off = union ? 0 : up(t.size, a)
          fields.set(d.name.v, { t: d.t, off })
          t.size = union ? Math.max(t.size, sizeOf(d.t)) : off + sizeOf(d.t)
          t.align = Math.max(t.align, a)
        } while (eat(','))
        need(';')
      }
      need('}')
      t.size = up(t.size, t.align)
      t.fields = fields
      return t
    }
    const enumType = (): T => {
      if (toks[p].k === 'id') p++
      if (eat('{')) {
        let v = 0
        while (!is('}')) {
          const n = toks[p++]
          if (n.k !== 'id') fail(n, `expected identifier before ${what(n)}`)
          if (eat('=')) v = constant()
          scopes[scopes.length - 1].set(n.v, { k: 'const', v: v++ })
          if (!eat(',')) break
        }
        need('}')
      }
      return UINT
    }
    const specs = (): { t: T; store: string; seen: boolean; bare: boolean } => {
      let store = ''
      let t: T | null = null
      let seen = false
      const n: Record<string, number> = {}
      for (; isType(); ) {
        const w = toks[p].v
        if (!TYPES.has(w)) {
          if (t || Object.keys(n).length) break
          p++
          t = (find(w) as { t: T }).t
        } else {
          p++
          if (/^(static|extern|typedef)$/.test(w)) store = w
          else if (w === 'struct' || w === 'union') t = structType(w === 'union')
          else if (w === 'enum') t = enumType()
          else if (!/^(const|volatile|register|auto|inline|__inline|restrict)$/.test(w)) n[w] = (n[w] ?? 0) + 1
        }
        seen = true
      }
      const bare = !t && !Object.keys(n).length
      if (!t) {
        const u = !!n.unsigned
        if (n.void) t = VOID
        else if (n._Bool) t = int(1, true, '_Bool')
        else if (n.char) t = u ? int(1, true, 'unsigned char') : n.signed ? int(1, false, 'signed char') : CHAR
        else if (n.float) t = FLOAT
        else if (n.double) t = DOUBLE
        else if (n.short) t = int(2, u, u ? 'short unsigned int' : 'short int')
        else if (n.long) t = n.long > 1 ? (u ? ULLONG : LLONG) : u ? ULONG : LONG
        else t = u ? UINT : INT
      }
      return { t, store, seen, bare }
    }
    interface Decl {
      t: T
      name?: Tok
      /** 老式写法的参数名 */
      ids?: Tok[]
      names?: (Tok | undefined)[]
    }
    const declarator = (base: T): Decl => {
      while (is('*', 'const', 'volatile', 'restrict')) if (toks[p++].v === '*') base = ptr(base)
      if (is('(') && (same(toks[p + 1], '*') || same(toks[p + 1], '(') || (toks[p + 1].k === 'id' && !isType(toks[p + 1])))) {
        const from = ++p
        for (let d = 1; d; p++) {
          if (toks[p].k === 'eof') fail(toks[from - 1], "expected ‘)’ at end of input")
          if (is('(')) d++
          else if (is(')')) d--
        }
        const outer = suffix(base)
        const end = p
        p = from
        const inner = declarator(outer.t)
        need(')')
        p = end
        return { ids: outer.ids, names: outer.names, ...inner }
      }
      const name = toks[p].k === 'id' && !WORDS.has(toks[p].v) ? toks[p++] : undefined
      return { ...suffix(base), name }
    }
    const suffix = (base: T): Decl => {
      if (eat('[')) {
        const n = is(']') ? -1 : constant()
        need(']')
        const inner = suffix(base).t
        return { t: { k: 'arr', of: inner, n } }
      }
      if (!eat('(')) return { t: base }
      if (eat(')')) return { t: { k: 'func', ret: base, params: null, va: false }, ids: [] }
      if (toks[p].k === 'id' && !isType()) {
        const ids: Tok[] = []
        do ids.push(toks[p++])
        while (eat(','))
        need(')')
        return { t: { k: 'func', ret: base, params: null, va: false }, ids }
      }
      const params: T[] = []
      const names: (Tok | undefined)[] = []
      let va = false
      do {
        if (eat('...')) {
          va = true
          break
        }
        const s = specs()
        if (!s.seen) fail(toks[p], `expected declaration specifiers or ‘...’ before ${what(toks[p])}`)
        const d = declarator(s.t)
        if (d.t.k === 'void' && !d.name && !params.length && is(')')) break
        params.push(d.t.k === 'arr' ? ptr(d.t.of) : d.t.k === 'func' ? ptr(d.t) : d.t)
        names.push(d.name)
      } while (eat(','))
      need(')')
      return { t: { k: 'func', ret: base, params, va }, names }
    }
    const typeName = (): T => declarator(specs().t).t

    // -- 初始化 --

    /** 逐项求值写入，at 在执行时给出起始地址。数组没写长度时返回推出来的类型 */
    const initializer = (t: T, sink: ((base: number) => void)[], off = 0, inner = false): T => {
      const put = (e: E, to: T, o: number) => {
        if (to.k === 'struct') {
          sink.push((b) => m.u8.copyWithin(b + o, e.ev(), e.ev() + to.size))
          return
        }
        const v = cast(e, to, true).ev
        const st = storer(m, to)
        sink.push((b) => st(b + o, v()))
      }
      if (t.k === 'arr') {
        const braceStr = is('{') && toks[p + 1].k === 'str'
        if (t.of.k === 'int' && t.of.size === 1 && (toks[p].k === 'str' || braceStr)) {
          if (braceStr) p++
          const s = primary().str!
          if (braceStr) {
            eat(',')
            need('}')
          }
          const n = t.n < 0 ? s.length + 1 : t.n
          sink.push((b) => {
            for (let i = 0; i < n; i++) m.u8[b + off + i] = i < s.length ? s.charCodeAt(i) : 0
          })
          return { ...t, n }
        }
        const brace = eat('{')
        if (!brace && !inner) fail(toks[p], 'invalid initializer')
        let [i, max] = [0, 0]
        while (!is('}') && (brace || i < t.n)) {
          if (eat('[')) {
            i = constant()
            need(']')
            need('=')
          }
          if (t.n >= 0 && i >= t.n) {
            warn(toks[p], 'excess elements in array initializer', '')
            const lost: typeof sink = []
            initializer(t.of, lost, 0, true)
          } else initializer(t.of, sink, off + i * sizeOf(t.of), true)
          max = Math.max(max, ++i)
          if (!brace && i >= t.n) break
          if (!eat(',')) break
        }
        if (brace) need('}')
        return t.n < 0 ? { ...t, n: max } : t
      }
      if (t.k === 'struct') {
        if (!is('{')) {
          const back = p
          const e = assignment()
          if (e.t === t) {
            put(e, t, off)
            return t
          }
          p = back
          if (!inner) fail(toks[p], 'invalid initializer')
        }
        const brace = eat('{')
        const list = [...(t.fields ?? [])]
        for (let i = 0; !is('}') && i < list.length; i++) {
          if (eat('.')) {
            const n = toks[p++].v
            i = list.findIndex(([k]) => k === n)
            need('=')
          }
          initializer(list[i][1].t, sink, off + list[i][1].off, true)
          if (t.union || (!brace && i === list.length - 1) || !eat(',')) break
        }
        if (brace) need('}')
        return t
      }
      const brace = eat('{')
      put(assignment(), t, off)
      if (brace) {
        eat(',')
        need('}')
      }
      return t
    }

    // -- 表达式 --

    const val = (e: E): E => {
      if (e.t.k === 'arr') return { t: ptr(e.t.of), ev: e.lv!, tok: e.tok, str: e.str }
      if (e.t.k === 'func') return { t: ptr(e.t), ev: e.ev, tok: e.tok }
      return e
    }
    const cast = (e: E, t: T, implicit = false): E => {
      e = val(e)
      if (e.t === t || t.k === 'void') return { ...e, t, lv: undefined }
      if (e.t.k === 'struct' || t.k === 'struct') fail(e.tok, `incompatible types when ${implicit ? 'initializing' : 'converting to'} type ‘${show(t)}’ using type ‘${show(e.t)}’`)
      if (e.t.k === 'void') fail(e.tok, 'void value not ignored as it ought to be')
      if (implicit && !(e.k && e.ev() === 0) && opt.wall !== undefined) {
        if (t.k === 'ptr' && e.t.k === 'int') warn(e.tok, `initialization of ‘${show(t)}’ from ‘${show(e.t)}’ makes pointer from integer without a cast`, '-Wint-conversion')
        else if (t.k === 'int' && e.t.k === 'ptr') warn(e.tok, `initialization of ‘${show(t)}’ from ‘${show(e.t)}’ makes integer from pointer without a cast`, '-Wint-conversion')
      }
      const f = conv(t)
      const { ev } = e
      const wide = e.t.k === 'flt' && t.k === 'int' ? (v: number) => f(Math.trunc(v)) : f
      if (e.k) {
        const v = wide(ev())
        return { t, ev: () => v, k: true, tok: e.tok }
      }
      return { t, ev: () => wide(ev()), tok: e.tok }
    }
    const promote = (t: T): T => (t.k === 'int' && t.size < 4 ? INT : t)
    const common = (a: T, b: T): T => {
      if (a.k === 'flt' || b.k === 'flt') return (a.k === 'flt' && a.size === 8) || (b.k === 'flt' && b.size === 8) ? DOUBLE : FLOAT
      const [x, y] = [promote(a), promote(b)] as Extract<T, { k: 'int' }>[]
      if (x.size !== y.size) return x.size > y.size ? x : y
      if (x.u !== y.u) return x.u ? x : y
      return x.name.startsWith('long long') ? x : y
    }
    const fold = (e: E, ...parts: E[]): E => {
      if (!parts.every((x) => x.k)) return e
      const v = e.ev()
      return { ...e, k: true, ev: () => v }
    }
    const big = (f: (a: bigint, b: bigint) => bigint, u: boolean) => (a: number, b: number) => {
      const r = f(BigInt.asIntN(64, BigInt(a)), BigInt.asIntN(64, BigInt(b)))
      return Number(u ? BigInt.asUintN(64, r) : BigInt.asIntN(64, r))
    }
    const binary = (op: string, l: E, r: E, tok: Tok): E => {
      const [a, b] = [val(l), val(r)]
      const bad = (): never => fail(tok, `invalid operands to binary ${op} (have ‘${show(a.t)}’ and ‘${show(b.t)}’)`)
      if (!scalar(a.t) || !scalar(b.t)) bad()
      const [x, y] = [a.ev, b.ev]
      if (op === '&&') return fold({ t: INT, ev: () => (x() && y() ? 1 : 0), tok }, a, b)
      if (op === '||') return fold({ t: INT, ev: () => (x() || y() ? 1 : 0), tok }, a, b)
      const rel: Record<string, Ev> = { '==': () => +(x() === y()), '!=': () => +(x() !== y()), '<': () => +(x() < y()), '>': () => +(x() > y()), '<=': () => +(x() <= y()), '>=': () => +(x() >= y()) }
      if (a.t.k === 'ptr' || b.t.k === 'ptr') {
        if (rel[op]) {
          const [q, i] = a.t.k === 'ptr' ? [a, b] : [b, a]
          if (i.t.k === 'int' && !(i.k && i.ev() === 0)) warn(tok, 'comparison between pointer and integer', '')
          else if (i.t.k === 'flt') bad()
          void q
          return { t: INT, ev: rel[op], tok }
        }
        if (a.t.k === 'ptr' && b.t.k === 'ptr') {
          if (op !== '-') bad()
          const s = sizeOf(a.t.to) || 1
          return { t: LONG, ev: () => Math.trunc((x() - y()) / s), tok }
        }
        const [q, i] = a.t.k === 'ptr' ? [a, b] : [b, a]
        if ((op !== '+' && op !== '-') || i.t.k !== 'int' || (op === '-' && q === b)) bad()
        const s = sizeOf((q.t as { to: T }).to) || 1
        const [u, v] = [q.ev, i.ev]
        return { t: q.t, ev: op === '+' ? () => u() + v() * s : () => u() - v() * s, tok }
      }
      if (op === '<<' || op === '>>') {
        const t = promote(a.t)
        if (t.k !== 'int' || b.t.k !== 'int') return bad()
        if (b.k && (b.ev() < 0 || b.ev() >= t.size * 8)) warn(tok, `${op === '<<' ? 'left' : 'right'} shift count ${b.ev() < 0 ? 'is negative' : '>= width of type'}`, b.ev() < 0 ? '-Wshift-count-negative' : '-Wshift-count-overflow')
        const f = t.size === 8 ? big(op === '<<' ? (m1, n) => m1 << (n & 63n) : (m1, n) => (t.u ? BigInt.asUintN(64, m1) : m1) >> (n & 63n), t.u) : op === '<<' ? (t.u ? (m1: number, n: number) => (m1 << n) >>> 0 : (m1: number, n: number) => m1 << n) : t.u ? (m1: number, n: number) => m1 >>> n : (m1: number, n: number) => m1 >> n
        return fold({ t, ev: () => f(x(), y()), tok }, a, b)
      }
      const t = common(a.t, b.t)
      const [u, v] = [cast(a, t).ev, cast(b, t).ev]
      if (rel[op]) {
        const g: Record<string, Ev> = { '==': () => +(u() === v()), '!=': () => +(u() !== v()), '<': () => +(u() < v()), '>': () => +(u() > v()), '<=': () => +(u() <= v()), '>=': () => +(u() >= v()) }
        return fold({ t: INT, ev: g[op], tok }, a, b)
      }
      if (t.k === 'flt') {
        const w = conv(t)
        const g: Record<string, Ev> = { '+': () => w(u() + v()), '-': () => w(u() - v()), '*': () => w(u() * v()), '/': () => w(u() / v()) }
        if (!g[op]) return bad()
        return fold({ t, ev: g[op], tok }, a, b)
      }
      if (t.k !== 'int') return bad()
      const w = conv(t)
      const wide = t.size === 8
      const by0 = (n: number) => {
        if (n === 0) throw new Exit(136, 'Floating point exception (core dumped)')
        return n
      }
      const g: Record<string, Ev> = {
        '+': () => w(u() + v()), '-': () => w(u() - v()), '*': wide ? () => big((q, r1) => q * r1, t.u)(u(), v()) : () => w(Math.imul(u(), v())),
        '/': () => { const q = u(); return w(Math.trunc(q / by0(v()))) }, '%': () => { const q = u(); return w(q % by0(v())) },
        '&': wide ? () => big((q, r1) => q & r1, t.u)(u(), v()) : () => w(u() & v()), '|': wide ? () => big((q, r1) => q | r1, t.u)(u(), v()) : () => w(u() | v()), '^': wide ? () => big((q, r1) => q ^ r1, t.u)(u(), v()) : () => w(u() ^ v()),
      }
      if ((op === '/' || op === '%') && b.k && b.ev() === 0) {
        warn(tok, 'division by zero', '-Wdiv-by-zero')
        return { t, ev: g[op], tok }
      }
      return fold({ t, ev: g[op], tok }, a, b)
    }
    const place = (t: T, lv: Ev, tok: Tok): E => {
      const ld = loader(m, t)
      return { t, lv, ev: t.k === 'arr' || t.k === 'struct' ? lv : t.k === 'func' ? lv : () => ld(lv()), tok }
    }
    const store = (l: E, r: E, tok: Tok): E => {
      if (!l.lv || l.t.k === 'func') fail(tok, 'lvalue required as left operand of assignment')
      if (l.t.k === 'arr') fail(tok, 'assignment to expression with array type')
      const lv = l.lv!
      if (l.t.k === 'struct') {
        if (r.t !== l.t) fail(tok, `incompatible types when assigning to type ‘${show(l.t)}’ from type ‘${show(r.t)}’`)
        const n = l.t.size
        return { t: l.t, ev: () => { const [to, from] = [lv(), r.ev()]; m.u8.copyWithin(to, from, from + n); return to }, tok, set: true }
      }
      const x = val(r)
      if (l.t.k === 'ptr' && x.t.k === 'int' && !(x.k && x.ev() === 0)) warn(tok, `assignment to ‘${show(l.t)}’ from ‘${show(x.t)}’ makes pointer from integer without a cast`, '-Wint-conversion')
      if (l.t.k === 'int' && x.t.k === 'ptr') warn(tok, `assignment to ‘${show(l.t)}’ from ‘${show(x.t)}’ makes integer from pointer without a cast`, '-Wint-conversion')
      const v = cast(r, l.t).ev
      const st = storer(m, l.t)
      return { t: l.t, ev: () => { const n = v(); st(lv(), n); return n }, tok, set: true }
    }

    const chars = (raw: string) => bin(raw.slice(1, -1)).replace(/\\(x[0-9a-fA-F]+|[0-7]{1,3}|.)/gs, (_, c: string) => ({ n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b', '\n': '' })[c] ?? (/^x./.test(c) ? String.fromCharCode(parseInt(c.slice(1), 16) & 255) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8) & 255) : c))

    const callTo = (callee: E, tok: Tok, direct?: Fn): E => {
      const args: E[] = []
      while (!is(')')) {
        args.push(assignment())
        if (!eat(',')) break
      }
      need(')')
      const ft = callee.t.k === 'ptr' ? callee.t.to : callee.t
      if (ft.k !== 'func') return fail(tok, `called object${tok.k === 'id' ? ` ‘${tok.v}’` : ''} is not a function or function pointer`)
      if (ft.params && !ft.va && args.length !== ft.params.length) fail(tok, `too ${args.length < ft.params.length ? 'few' : 'many'} arguments to function ‘${tok.v}’`)
      const ev = args.map((a, i) => {
        const want = ft.params?.[i]
        if (want) return cast(a, want).ev
        const v = val(a)
        if (v.t.k === 'void') fail(v.tok, 'invalid use of void expression')
        return v.ev
      })
      const ts = args.map((a) => val(a).t)
      if (direct?.native && opt.wall && /^(printf|fprintf|sprintf)$/.test(tok.v)) checkFormat(tok.v, args, ts)
      const f = callee.ev
      const n = ev.length
      const run = direct
        ? () => {
            const a = new Array<number>(n)
            for (let i = 0; i < n; i++) a[i] = ev[i]()
            return m.call(direct, a, ts)
          }
        : () => m.call(m.fnAt(f()), ev.map((x) => x()), ts)
      return { t: ft.ret, ev: run, tok }
    }
    const checkFormat = (name: string, args: E[], ts: T[]) => {
      const at = name === 'printf' ? 0 : 1
      const f = args[at]
      if (f?.str === undefined) return
      let i = at + 1
      for (const [spec, , w, pr, c] of f.str.matchAll(SPEC)) {
        if (c === '%') continue
        i += Number(w === '*') + Number(pr === '*')
        const want = c === 's' ? 'char *' : 'eEfFgG'.includes(c) ? 'double' : c === 'p' ? 'void *' : /ll/.test(spec) ? (/[uxXo]/.test(c) ? 'long long unsigned int' : 'long long int') : /[lzjt]/.test(spec) ? (/[uxXo]/.test(c) ? 'long unsigned int' : 'long int') : /[uxXo]/.test(c) ? 'unsigned int' : 'int'
        const t = ts[i]
        if (!t) {
          warn(f.tok, `format ‘${spec}’ expects a matching ‘${want}’ argument`, '-Wformat=')
          return
        }
        const ok = c === 's' ? t.k === 'ptr' && t.to.k === 'int' && t.to.size === 1 : c === 'p' ? t.k === 'ptr' : 'eEfFgG'.includes(c) ? t.k === 'flt' : t.k === 'int' && (t.size === 8) === /[lzjt]/.test(spec) && (t.size < 8 || /ll/.test(spec) === t.name.startsWith('long long'))
        if (!ok) warn(f.tok, `format ‘${spec}’ expects argument of type ‘${want}’, but argument ${i + 1} has type ‘${show(t.k === 'flt' ? DOUBLE : promote(t))}’`, '-Wformat=')
        i++
      }
      if (i < args.length) warn(f.tok, 'too many arguments for format', '-Wformat-extra-args')
    }

    const strings = new Map<string, number>()
    const primary = (): E => {
      const tok = toks[p]
      if (tok.k === 'num') {
        p++
        const s = tok.v.toLowerCase()
        if (/^0x|^\d+[ul]*$/.test(s)) {
          const body = s.replace(/[ul]+$/, '')
          const v = /^0\d/.test(body) ? parseInt(body, 8) : Number(body)
          const u = /u/.test(s)
          const hex = /^0/.test(body)
          const t = /ll/.test(s) ? (u ? ULLONG : LLONG) : /l/.test(s) || v > 0xffffffff ? (u ? ULONG : LONG) : v > 0x7fffffff ? (u || hex ? UINT : LONG) : u ? UINT : INT
          return { t, ev: () => v, k: true, tok }
        }
        const v = parseFloat(s)
        return s.endsWith('f') ? { t: FLOAT, ev: () => Math.fround(v), k: true, tok } : { t: DOUBLE, ev: () => v, k: true, tok }
      }
      if (tok.k === 'chr') {
        p++
        const s = chars(tok.v)
        if (s.length > 1) warn(tok, 'multi-character character constant', '-Wmultichar')
        const v = [...s].reduce((n, c) => (n << 8) | c.charCodeAt(0), 0)
        const w = s.length === 1 ? (v << 24) >> 24 : v
        return { t: INT, ev: () => w, k: true, tok }
      }
      if (tok.k === 'str') {
        let s = ''
        while (toks[p].k === 'str') s += chars(toks[p++].v)
        if (!strings.has(s)) {
          const a = m.alloc(s.length + 1, 1)
          m.put(a, s)
          strings.set(s, a)
        }
        const a = strings.get(s)!
        return { t: { k: 'arr', of: CHAR, n: s.length + 1 }, lv: () => a, ev: () => a, str: s, tok }
      }
      if (eat('(')) {
        if (is('{')) fail(tok, 'statement expression', 'sorry, unimplemented')
        const e = expression()
        need(')')
        return { ...e, set: false }
      }
      if (tok.k !== 'id' || WORDS.has(tok.v)) return fail(tok, `expected expression before ${what(tok)}`)
      p++
      const s = find(tok.v)
      if (s?.k === 'loc') {
        s.used = true
        const { off } = s
        return place(s.t, () => m.fp + off, tok)
      }
      if (s?.k === 'glob') {
        const { g } = s
        g.used ??= tok
        return place(g.t, () => g.addr, tok)
      }
      if (s?.k === 'const') {
        const { v } = s
        return { t: /^std(in|out|err)$/.test(tok.v) ? ptr(FILE) : INT, ev: () => v, k: true, tok }
      }
      let f = s?.k === 'fn' ? s.f : undefined
      if (!f && lib.has(tok.v)) {
        f = lib.get(tok.v)!
        const head = LIB[tok.v][0]
        if (head && !unit.headers.includes(head) && !(head === 'strings.h' && unit.headers.includes('string.h')) && (opt.wall || !/89|90|ansi/.test(opt.std)) && !file.has(tok.v)) {
          warn(tok, `implicit declaration of function ‘${tok.v}’`, '-Wimplicit-function-declaration')
          file.set(tok.v, { k: 'fn', f })
        }
      }
      if (!f) {
        if (!is('(')) return fail(tok, `‘${tok.v}’ undeclared${cur ? ' (first use in this function)' : ' here (not in a function)'}`)
        if (opt.wall || !/89|90|ansi/.test(opt.std)) warn(tok, `implicit declaration of function ‘${tok.v}’`, '-Wimplicit-function-declaration')
        f = fns.get(tok.v) ?? newFn(tok.v, { k: 'func', ret: INT, params: null, va: false })
        fns.set(tok.v, f)
        file.set(tok.v, { k: 'fn', f })
      }
      f.used ??= tok
      if (!f.native) undef.push({ name: f.name, fn: cur?.f.name ?? null, file: unit.file })
      if (eat('(')) return callTo({ t: f.t, ev: () => 0, tok }, tok, f)
      const { addr } = f
      return { t: f.t, ev: () => addr, tok }
    }
    const postfix = (): E => {
      let e = primary()
      for (;;) {
        const tok = toks[p]
        if (eat('[')) {
          const i = expression()
          need(']')
          const s = binary('+', e, i, tok)
          if (s.t.k !== 'ptr') return fail(tok, 'subscripted value is neither array nor pointer nor vector')
          e = place(s.t.to, s.ev, e.tok)
        } else if (eat('(')) {
          const f = val(e)
          e = callTo(f, e.tok)
        } else if (is('.', '->')) {
          p++
          const n = toks[p++]
          const base = tok.v === '->' ? val(e) : e
          const st = tok.v === '->' ? (base.t.k === 'ptr' ? base.t.to : VOID) : base.t
          if (st.k !== 'struct') return fail(tok, tok.v === '->' ? `invalid type argument of ‘->’ (have ‘${show(base.t)}’)` : `request for member ‘${n.v}’ in something not a structure or union`)
          const fd = st.fields?.get(n.v)
          if (!fd) return fail(n, st.fields ? `‘${show(st)}’ has no member named ‘${n.v}’` : `invalid use of undefined type ‘${show(st)}’`)
          const at = tok.v === '->' ? base.ev : (base.lv ?? base.ev)
          const { off } = fd
          e = place(fd.t, () => at() + off, e.tok)
        } else if (is('++', '--')) {
          p++
          e = step(e, tok, false)
        } else return e
      }
    }
    const step = (e: E, tok: Tok, pre: boolean): E => {
      if (!e.lv || !scalar(e.t)) return fail(tok, `lvalue required as ${tok.v === '++' ? 'increment' : 'decrement'} operand`)
      const by = (tok.v === '++' ? 1 : -1) * (e.t.k === 'ptr' ? sizeOf(e.t.to) || 1 : 1)
      const [ld, st, f, lv] = [loader(m, e.t), storer(m, e.t), conv(e.t), e.lv]
      return { t: e.t, tok, ev: () => { const a = lv(); const v = ld(a); const n = f(v + by); st(a, n); return pre ? n : v } }
    }
    const unary = (): E => {
      const tok = toks[p]
      if (is('++', '--')) {
        p++
        return step(unary(), tok, true)
      }
      if (is('sizeof')) {
        p++
        let t: T
        if (is('(') && isType(toks[p + 1])) {
          p++
          t = typeName()
          need(')')
        } else t = unary().t
        if (t.k === 'struct' && !t.fields) fail(tok, `invalid application of ‘sizeof’ to incomplete type ‘${show(t)}’`)
        const n = sizeOf(t)
        return { t: ULONG, ev: () => n, k: true, tok }
      }
      if (is('(') && isType(toks[p + 1])) {
        p++
        const t = typeName()
        need(')')
        if (is('{')) fail(tok, 'compound literal', 'sorry, unimplemented')
        return { ...cast(unary(), t), tok }
      }
      if (!is('-', '+', '!', '~', '*', '&')) return postfix()
      p++
      const e = unary()
      if (tok.v === '&') {
        if (e.t.k === 'func') return val(e)
        if (!e.lv) return fail(tok, 'lvalue required as unary ‘&’ operand')
        return { t: ptr(e.t), ev: e.lv, tok }
      }
      const v = val(e)
      if (tok.v === '*') {
        if (v.t.k !== 'ptr') return fail(tok, `invalid type argument of unary ‘*’ (have ‘${show(v.t)}’)`)
        if (v.t.to.k === 'func') return v
        if (v.t.to.k === 'void') fail(tok, 'void value not ignored as it ought to be')
        return place(v.t.to, v.ev, tok)
      }
      if (tok.v === '!') return fold({ t: INT, ev: () => (v.ev() ? 0 : 1), tok }, v)
      if (!arithT(v.t) || (tok.v === '~' && v.t.k === 'flt')) return fail(tok, `wrong type argument to ${tok.v === '-' ? 'unary minus' : tok.v === '~' ? 'bit-complement' : 'unary plus'}`)
      const t = promote(v.t)
      const f = conv(t)
      const long = t.k === 'int' && t.size === 8
      return fold({ t, ev: tok.v === '-' ? () => f(-v.ev()) : tok.v === '~' ? (long ? () => f(-v.ev() - 1) : () => f(~v.ev())) : v.ev, tok }, v)
    }
    const PREC: Record<string, number> = { '*': 10, '/': 10, '%': 10, '+': 9, '-': 9, '<<': 8, '>>': 8, '<': 7, '>': 7, '<=': 7, '>=': 7, '==': 6, '!=': 6, '&': 5, '^': 4, '|': 3, '&&': 2, '||': 1 }
    const level = (min: number): E => {
      let l = unary()
      for (let t = toks[p]; t.k === 'p' && PREC[t.v] >= min; t = toks[p]) {
        p++
        l = binary(t.v, l, level(PREC[t.v] + 1), t)
      }
      return l
    }
    const ternary = (): E => {
      const c = level(1)
      const tok = toks[p]
      if (!eat('?')) return c
      const a = val(expression())
      need(':')
      const b = val(ternary())
      const t = arithT(a.t) && arithT(b.t) ? common(a.t, b.t) : a.t.k === 'ptr' ? a.t : b.t.k === 'ptr' ? b.t : a.t
      const [x, y, z] = [val(c).ev, arithT(t) ? cast(a, t).ev : a.ev, arithT(t) ? cast(b, t).ev : b.ev]
      return fold({ t, ev: () => (x() ? y() : z()), tok }, c, a, b)
    }
    const assignment = (): E => {
      const l = ternary()
      const tok = toks[p]
      if (tok.k !== 'p' || !/^(=|[-+*/%&|^]=|<<=|>>=)$/.test(tok.v)) return l
      p++
      const r = assignment()
      if (tok.v === '=') return store(l, r, tok)
      if (!l.lv) return fail(tok, 'lvalue required as left operand of assignment')
      // 复合赋值的地址只求一次
      let at = 0
      const once = place(l.t, () => at, l.tok)
      const go = store(once, binary(tok.v.slice(0, -1), once, r, tok), tok).ev
      const lv = l.lv
      return { t: l.t, tok, ev: () => { const keep = at; at = lv(); const v = go(); at = keep; return v } }
    }
    const expression = (): E => {
      let e = assignment()
      for (let t = toks[p]; eat(','); t = toks[p]) {
        const [a, b] = [e.ev, assignment()]
        const x = val(b)
        e = { t: x.t, ev: () => (a(), x.ev()), tok: t }
      }
      return e
    }
    const constant = (): number => {
      const e = ternary()
      if (!e.k) fail(e.tok, 'expression is not constant')
      return e.ev()
    }

    // -- 语句 --

    const cond = (): Ev => {
      need('(')
      const e = expression()
      if (e.set && opt.wall) warn(e.tok, 'suggest parentheses around assignment used as truth value', '-Wparentheses')
      const v = val(e)
      if (!scalar(v.t)) fail(e.tok, 'used struct type value where scalar is required')
      need(')')
      return v.ev
    }
    const constCond = (from: number) => toks[from].v === '(' && toks[from + 1].k === 'num' && Number(toks[from + 1].v) !== 0 && toks[from + 2].v === ')'
    const push = () => {
      scopes.push(new Map())
      tags.push(new Map())
    }
    const pop = () => {
      tags.pop()
      for (const [n, s] of scopes.pop()!) if (opt.wall && s.k === 'loc' && !s.used) warn(s.at, `unused variable ‘${n}’`, '-Wunused-variable')
    }
    let breaks = 0
    const loopBody = (): Stmt & { broke: boolean } => {
      loops++
      const keep = breaks
      breaks = 0
      const s = statement()
      const broke = breaks > 0
      breaks = keep
      loops--
      return { ...s, broke }
    }
    let inSwitch = 0
    const statement = (): Stmt => {
      const tok = toks[p]
      if (is('{')) return block()
      if (eat(';')) return { run: () => 0, ends: false }
      if (eat('if')) {
        const c = cond()
        const a = statement()
        if (!eat('else')) return { run: () => (c() ? a.run() : 0), ends: false }
        const b = statement()
        return { run: () => (c() ? a.run() : b.run()), ends: a.ends && b.ends }
      }
      if (eat('while')) {
        const forever = constCond(p)
        const c = cond()
        const b = loopBody()
        return { ends: forever && !b.broke, run: () => { while (c()) { m.tick(); const r = b.run(); if (r === 1) break; if (r === 3) return 3 } return 0 } }
      }
      if (eat('do')) {
        const b = loopBody()
        need('while')
        const c = cond()
        need(';')
        return { ends: false, run: () => { do { m.tick(); const r = b.run(); if (r === 1) break; if (r === 3) return 3 } while (c()); return 0 } }
      }
      if (eat('for')) {
        need('(')
        push()
        const a = is(';') ? (p++, null) : isType() ? declaration() : exprStmt()
        const c = is(';') ? null : val(expression()).ev
        need(';')
        const s = is(')') ? null : expression().ev
        need(')')
        const b = loopBody()
        pop()
        return { ends: !c && !b.broke, run: () => { a?.(); while (!c || c()) { m.tick(); const r = b.run(); if (r === 1) break; if (r === 3) return 3; s?.() } return 0 } }
      }
      if (eat('switch')) {
        need('(')
        const v = cast(expression(), INT).ev
        need(')')
        if (!is('{')) fail(toks[p], 'switch without a block', 'sorry, unimplemented')
        p++
        push()
        inSwitch++
        const keep = breaks
        breaks = 0
        const list: Stmt[] = []
        const cases = new Map<number, number>()
        let dflt = -1
        while (!is('}')) {
          if (eat('case')) {
            const n = constant()
            if (cases.has(n)) fail(toks[p - 1], 'duplicate case value')
            cases.set(n, list.length)
            need(':')
          } else if (is('default') && same(toks[p + 1], ':')) {
            p += 2
            dflt = list.length
          } else if (toks[p].k === 'eof') need('}')
          else list.push(isType() ? { run: declaration(), ends: false } : statement())
        }
        p++
        const ends = dflt >= 0 && !breaks && !!list[list.length - 1]?.ends
        breaks = keep
        inSwitch--
        pop()
        return { ends, run: () => { const at = cases.get(v()) ?? dflt; if (at >= 0) for (let i = at; i < list.length; i++) { const r = list[i].run(); if (r === 1) return 0; if (r) return r } return 0 } }
      }
      if (is('case', 'default')) return fail(tok, inSwitch ? 'case label inside a nested statement' : `‘${tok.v}’ label not within a switch statement`, inSwitch ? 'sorry, unimplemented' : 'error')
      if (eat('break')) {
        if (!loops && !inSwitch) fail(tok, 'break statement not within loop or switch')
        breaks++
        need(';')
        return { run: () => 1, ends: true }
      }
      if (eat('continue')) {
        if (!loops) fail(tok, 'continue statement not within a loop')
        need(';')
        return { run: () => 2, ends: true }
      }
      if (is('goto')) fail(tok, 'goto', 'sorry, unimplemented')
      if (eat('return')) {
        const rt = cur!.f.t.ret
        if (eat(';')) {
          if (rt.k !== 'void' && opt.wall) warn(tok, '‘return’ with no value, in function returning non-void', '-Wreturn-type')
          return { run: () => 3, ends: true }
        }
        const e = expression()
        need(';')
        if (rt.k === 'void') {
          if (e.t.k !== 'void') warn(e.tok, '‘return’ with a value, in function returning void', '')
          return { run: () => (e.ev(), 3), ends: true }
        }
        const v = rt.k === 'struct' ? e.ev : cast(e, rt).ev
        return { run: () => { const r = v(); m.ret = r; return 3 }, ends: true }
      }
      if (tok.k === 'id' && same(toks[p + 1], ':') && !WORDS.has(tok.v)) fail(tok, 'label', 'sorry, unimplemented')
      if (is('else')) fail(tok, "‘else’ without a previous ‘if’")
      const run = exprStmt()
      return { run, ends: /^(exit|abort)$/.test(tok.v) && same(toks[p - 1], ';') }
    }
    const exprStmt = (): Ev => {
      const { ev } = expression()
      need(';')
      return () => (ev(), 0)
    }
    const block = (): Stmt => {
      need('{')
      push()
      const list: Ev[] = []
      let ends = false
      while (!is('}')) {
        if (toks[p].k === 'eof') need('}')
        if (isType() && !same(toks[p + 1], ':')) list.push(declaration())
        else {
          const s = statement()
          list.push(s.run)
          ends = s.ends
        }
      }
      p++
      pop()
      return { ends, run: () => { for (const s of list) { const r = s(); if (r) return r } return 0 } }
    }
    const declaration = (): Ev => {
      const base = specs()
      const run: Ev[] = []
      if (eat(';')) return () => 0
      do {
        const d = declarator(base.t)
        const n = d.name
        if (!n) return fail(toks[p], `expected identifier or ‘(’ before ${what(toks[p])}`)
        const scope = scopes[scopes.length - 1]
        const old = scope.get(n.v)
        if (old?.k === 'loc') fail(n, `redeclaration of ‘${n.v}’`)
        if (base.store === 'typedef') scope.set(n.v, { k: 'type', t: d.t })
        else if (d.t.k === 'func') scope.set(n.v, { k: 'fn', f: fnFor(n, d.t, false) })
        else if (base.store === 'extern') scope.set(n.v, { k: 'glob', g: globFor(n.v, d.t) })
        else if (base.store === 'static') {
          const g: Glob = { addr: 0, t: d.t, defined: true, used: null }
          places.push(g)
          scope.set(n.v, { k: 'glob', g })
          if (eat('=')) initGlob(g)
        } else {
          if (d.t.k === 'void') fail(n, `variable or field ‘${n.v}’ declared void`)
          if (d.t.k === 'struct' && !d.t.fields) fail(n, `storage size of ‘${n.v}’ isn’t known`)
          const s: Extract<Sym, { k: 'loc' }> = { k: 'loc', t: d.t, off: 0, used: false, at: n }
          if (is('=')) {
            // 数组长度可能要看完初始值才知道，先占住名字
            const back = p++
            const sink: ((b: number) => void)[] = []
            if (d.t.k === 'arr' && d.t.n < 0) {
              s.t = initializer(d.t, [])
              p = back + 1
            }
            s.off = alloc(s.t)
            scope.set(n.v, s)
            const used = s.used
            initializer(s.t, sink)
            s.used = used
            const { off } = s
            const zero = s.t.k === 'arr' || s.t.k === 'struct' ? sizeOf(s.t) : 0
            run.push(() => {
              const b = m.fp + off
              if (zero) m.u8.fill(0, b, b + zero)
              for (const f of sink) f(b)
              return 0
            })
          } else {
            if (d.t.k === 'arr' && d.t.n < 0) fail(n, `array size missing in ‘${n.v}’`)
            s.off = alloc(s.t)
            scope.set(n.v, s)
          }
        }
      } while (eat(','))
      need(';')
      return run.length === 1 ? run[0] : () => { for (const r of run) r(); return 0 }
    }
    const initGlob = (g: Glob) => {
      const sink: ((b: number) => void)[] = []
      g.t = initializer(g.t, sink)
      inits.push(() => sink.forEach((f) => f(g.addr)))
    }
    const globFor = (n: string, t: T): Glob => {
      let g = globals.get(n)
      if (!g) {
        globals.set(n, (g = { addr: 0, t, defined: false, used: null }))
        places.push(g)
      } else if (g.t.k === 'arr' && g.t.n < 0) g.t = t
      return g
    }
    const fnFor = (n: Tok, t: Fn['t'], isStatic: boolean): Fn => {
      const old = file.get(n.v)
      const table = isStatic || statics.has(n.v) ? statics : fns
      const f = old?.k === 'fn' && !old.f.native ? old.f : (table.get(n.v) ?? newFn(n.v, t))
      if (t.params || !f.t.params) f.t = t
      table.set(n.v, f)
      file.set(n.v, { k: 'fn', f })
      return f
    }

    const external = () => {
      const first = toks[p]
      const base = specs()
      if (eat(';')) return
      let fresh = true
      do {
        const d = declarator(base.t)
        const n = d.name
        if (!n) {
          if (!base.seen) fail(toks[p], `expected identifier or ‘(’ before ${what(toks[p])}`)
          return fail(toks[p], `expected identifier or ‘(’ before ${what(toks[p])}`)
        }
        const isDef = d.t.k === 'func' && (is('{') || (!!d.ids?.length && isType()))
        if (base.bare && !base.store && !isDef && !base.seen && !is('(', ';', ',', '=')) fail(first, `unknown type name ‘${first.v}’`)
        if (base.bare && (opt.wall || !/89|90|ansi/.test(opt.std))) warn(n, isDef ? 'return type defaults to ‘int’' : `type defaults to ‘int’ in declaration of ‘${n.v}’`, '-Wimplicit-int')
        if (d.t.k === 'func' && fresh && isDef) {
          define(n, d, base.store === 'static')
          return
        }
        fresh = false
        if (base.store === 'typedef') file.set(n.v, { k: 'type', t: d.t })
        else if (d.t.k === 'func') fnFor(n, d.t, base.store === 'static')
        else {
          let g: Glob
          const old = file.get(n.v)
          if (base.store === 'static') {
            g = old?.k === 'glob' ? old.g : { addr: 0, t: d.t, defined: true, used: null }
            if (old?.k !== 'glob') places.push(g)
          } else g = globFor(n.v, d.t)
          if (d.t.k === 'arr' && d.t.n >= 0) g.t = d.t
          file.set(n.v, { k: 'glob', g })
          if (base.store !== 'extern') g.defined = true
          if (eat('=')) {
            g.defined = true
            initGlob(g)
          }
        }
      } while (eat(','))
      need(';')
    }
    const define = (n: Tok, d: Decl, isStatic: boolean) => {
      const t = d.t as Fn['t']
      let types = t.params ?? []
      let names = d.names ?? []
      if (d.ids) {
        const given = new Map<string, T>()
        while (!is('{')) {
          const s = specs()
          if (!s.seen) fail(toks[p], `expected declaration specifiers before ${what(toks[p])}`)
          do {
            const x = declarator(s.t)
            if (x.name) given.set(x.name.v, x.t.k === 'arr' ? ptr(x.t.of) : x.t)
          } while (eat(','))
          need(';')
        }
        names = d.ids
        types = d.ids.map((x) => given.get(x.v) ?? INT)
      }
      const f = fnFor(n, t, isStatic)
      if (f.body) {
        if (isStatic || f.at?.f === n.f) fail(n, `redefinition of ‘${n.v}’`)
        dup.push({ name: n.v, file: unit.file })
      }
      f.at = n
      cur = { f, size: 0 }
      push()
      f.params = types.map((pt, i) => {
        const off = alloc(pt)
        const x = names[i]
        if (!x) fail(n, 'parameter name omitted')
        scopes[scopes.length - 1].set(x!.v, { k: 'loc', t: pt, off, used: true, at: x! })
        return { off, t: pt }
      })
      const b = block()
      f.body = b.run
      f.frame = up(cur.size, 16)
      if (!b.ends && t.ret.k !== 'void' && opt.wall && !(n.v === 'main' && !/89|90|ansi/.test(opt.std))) warn(toks[p - 1], 'control reaches end of non-void function', '-Wreturn-type', late)
      pop()
      cur = null
    }

    while (toks[p].k !== 'eof') if (!eat(';')) external()
    if (opt.wall) for (const f of statics.values()) if (!f.used && f.at) warn(f.at, `‘${f.name}’ defined but not used`, '-Wunused-function', late)
  }

  for (const g of places) if (g.defined) g.addr = m.alloc(sizeOf(g.t), Math.max(1, alignOf(g.t)))
  const missing = undef.filter((u) => !m.fns.some((f) => f.name === u.name && f.body))
  for (const [name, g] of globals) if (!g.defined && g.used) missing.push({ name, fn: null, file: g.used.f })
  return { diags: [...diags, ...late], missing, dup, inits, main: fns.get('main') }
}

/** 只检查，不执行。遇到错误时 diags 以那条错误结尾，其余字段为空 */
export function check(units: Unit[], opt: Options) {
  const diags: Diag[] = []
  try {
    const r = build(units, new Machine(null, '', false), opt, diags)
    return { diags: r.diags, missing: r.missing, dup: r.dup, main: !!r.main?.body }
  } catch (e) {
    if (!(e instanceof CError)) throw e
    return { diags: [...diags, e.d], missing: [], dup: [], main: false }
  }
}

/** 占位文件里存的内容：预处理后的词，换个编码免得 cat 出来是源码 */
export const pack = (units: Unit[]) => btoa(bin(JSON.stringify(units.map((u) => [u.file, u.headers, u.toks.map((t) => t.v).join(' ')]))))
export const unpack = (s: string): Unit[] => (JSON.parse(txt(atob(s))) as [string, string[], string][]).map(([file, headers, src]) => ({ file, headers, toks: lex(file, src) }))

export interface Result {
  code: number
  /** 按顺序的输出：文件描述符（2 为标准输出，3 为标准错误）与文字 */
  log: [number, string][]
  /** 需要更多输入才能继续 */
  wait: boolean
}
/** 从头执行。输入不够时 wait 为真，调用者补上输入再从头来一遍 */
export function execute(units: Unit[], argv: string[], stdin: string, more: boolean, host: Host): Result {
  const m = new Machine(host, bin(stdin), more)
  rng = []
  const done = (code: number, note = ''): Result => {
    for (const f of m.files.values()) if (f.mode !== 'r') host.write(f.path, txt(f.data))
    if (note) m.log.push([3, note + '\n'])
    return { code, log: m.log.map(([fd, s]) => [fd, fd ? txtOr(s) : s]), wait: false }
  }
  const txtOr = (s: string) => txt(s)
  try {
    const r = build(units, m, { wall: false, std: 'gnu89' })
    if (!r.main?.body) return done(139, 'Segmentation fault (core dumped)')
    m.deadline = Date.now() + 2500
    r.inits.forEach((f) => f())
    const at = m.alloc((argv.length + 1) * 8)
    argv.forEach((a, i) => {
      const s = bin(a)
      const to = m.alloc(s.length + 1)
      m.put(to, s)
      storer(m, RET.p)(at + i * 8, to)
    })
    let code = 0
    let note = ''
    try {
      code = m.call(r.main, [argv.length, at].slice(0, r.main.params.length), []) & 255
    } catch (e) {
      if (!(e instanceof Exit)) throw e
      code = e.code
      note = e.note && bin(e.note)
    }
    if (!note) for (const f of m.exits.reverse()) m.call(f, [], [])
    return done(code, note)
  } catch (e) {
    if (e instanceof NeedInput) return { code: 0, log: m.log.map(([fd, s]) => [fd, txt(s)]), wait: true }
    if (e instanceof RangeError) return done(139, 'Segmentation fault (core dumped)')
    if (e instanceof Exit) return done(e.code, bin(e.note))
    throw e
  }
}
