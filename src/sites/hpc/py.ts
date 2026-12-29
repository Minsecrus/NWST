// 一个小的 Python：够跑大一会写的脚本。整数用 bigint，浮点用 number，正好把 1 和 1.0 分开。
// 带类的继承、异常、推导式、f-string、常用标准库；生成器、装饰器、异步没有做，遇到时报 SyntaxError。

export interface PyHost {
  read(path: string): string | null
  write(path: string, text: string): boolean
  exists(path: string): boolean
  out(text: string): void
  err(text: string): void
  /** 虚拟时间走过这么多秒 */
  sleep(sec: number): void
  /** Unix 秒 */
  time(): number
  env: Record<string, string>
  argv: string[]
  stdin: { text: string }
  /** import 自己写的模块 */
  load(name: string): string | null
}

type V = null | boolean | bigint | number | string | List | Tuple | Dict | PySet | Fn | Native | Cls | Obj | Mod
class List { constructor(public v: V[]) {} }
class Tuple { constructor(public v: V[]) {} }
class Dict { m = new Map<string, [V, V]>(); fallback?: () => V; counter = false }
class PySet { m = new Map<string, V>() }
class Fn { constructor(public name: string, public params: Param[], public body: Stmt[] | Expr, public env: Env, public self?: V, public home?: Cls) {} }
class Native { constructor(public name: string, public f: (a: V[], k: Record<string, V>) => V) {} }
class Cls { constructor(public name: string, public base: Cls | null, public d: Map<string, V>) {} }
class Obj { d = new Map<string, V>(); native?: unknown; constructor(public cls: Cls) {} }
class Mod { constructor(public name: string, public d: Record<string, V>) {} }
interface Param { name: string; def?: Expr; star?: 1 | 2; val?: V }
interface Env { vars: Map<string, V>; up: Env | null; globals: Set<string>; nonlocal: Set<string>; top: Env; fn: string }

class PyErr extends Error {
  trace: [number, string][] = []
  constructor(public obj: Obj) { super() }
}
class Stop { constructor(public k: 'break' | 'continue' | 'return', public v: V = null) {} }
export class PyExit { constructor(public code: number) {} }

const ERR: Record<string, Cls> = {}
const E = (name: string, base: string | null = 'Exception') => (ERR[name] = new Cls(name, base ? ERR[base] : null, new Map()))
E('BaseException', null); E('Exception', 'BaseException'); E('KeyboardInterrupt', 'BaseException')
for (const n of ['ValueError', 'TypeError', 'NameError', 'AttributeError', 'LookupError', 'ArithmeticError', 'RuntimeError', 'AssertionError', 'ImportError', 'OSError', 'StopIteration', 'EOFError', 'SyntaxError', 'MemoryError']) E(n)
E('IndexError', 'LookupError'); E('KeyError', 'LookupError'); E('ZeroDivisionError', 'ArithmeticError'); E('OverflowError', 'ArithmeticError'); E('RecursionError', 'RuntimeError'); E('NotImplementedError', 'RuntimeError')
E('ModuleNotFoundError', 'ImportError'); E('FileNotFoundError', 'OSError'); E('PermissionError', 'OSError'); E('UnboundLocalError', 'NameError'); E('IndentationError', 'SyntaxError')
const mkErr = (cls: Cls, args: V[]) => { const o = new Obj(cls); o.d.set('args', new Tuple(args)); return o }
const raise = (kind: string, msg: string): never => { throw new PyErr(mkErr(ERR[kind], [msg])) }

// ————— 词法

interface Tok { k: 'num' | 'str' | 'f' | 'id' | 'op' | 'nl' | 'in' | 'de' | 'eof'; v: string; l: number; raw?: boolean }
class Bad extends Error { constructor(public line: number, public msg: string, public kind = 'SyntaxError') { super(msg) } }
const KEY = new Set('and as assert break class continue def del elif else except False finally for from global if import in is lambda None nonlocal not or pass raise return True try while with yield async await match'.split(' '))
KEY.delete('match')
const TOK = /([ \t\f]+|\\\n|#[^\n]*)|(0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)|([fFrRbBuU]{0,2}(?:"""(?:\\[\s\S]|(?!""")[\s\S])*"""|'''(?:\\[\s\S]|(?!''')[\s\S])*'''|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*'))|([\p{L}_][\p{L}\p{N}_]*)|(\*\*=|\/\/=|<<=|>>=|\.\.\.|[-+*/%@&|^=!<>]=|:=|->|\*\*|\/\/|<<|>>|[-+*/%@&|^~<>()[\]{},:.;=])/uy
function lex(src: string): Tok[] {
  const out: Tok[] = []
  const ind = [0]
  let [i, l, depth, fresh] = [0, 1, 0, true]
  src = src.replace(/\r\n/g, '\n')
  while (i < src.length) {
    if (fresh && !depth) {
      const m = /^[ \t]*/.exec(src.slice(i, i + 200))![0]
      const next = src[i + m.length]
      if (next === '\n' || next === '#' || next === undefined) {
        const e = src.indexOf('\n', i)
        if (e < 0) break
        i = e + 1; l++
        continue
      }
      const w = m.replace(/\t/g, '        ').length
      if (w > ind.at(-1)!) { ind.push(w); out.push({ k: 'in', v: '', l }) }
      while (w < ind.at(-1)!) { ind.pop(); out.push({ k: 'de', v: '', l }) }
      if (w !== ind.at(-1)) throw new Bad(l, 'unindent does not match any outer indentation level', 'IndentationError')
      i += m.length
      fresh = false
    }
    if (src[i] === '\n') {
      if (!depth) { out.push({ k: 'nl', v: '\n', l }); fresh = true }
      i++; l++
      continue
    }
    TOK.lastIndex = i
    const m = TOK.exec(src)
    if (!m) throw new Bad(l, /['"]/.test(src[i]) ? `unterminated string literal (detected at line ${l})` : `invalid character '${src[i]}' (U+${src.codePointAt(i)!.toString(16).toUpperCase().padStart(4, '0')})`)
    const s = m[0]
    if (m[2]) out.push({ k: 'num', v: s.replace(/_/g, ''), l })
    else if (m[3]) {
      const p = /^[a-zA-Z]*/.exec(s)![0].toLowerCase()
      const q = /^("""|'''|"|')/.exec(s.slice(p.length))![0].length
      const body = s.slice(p.length + q, -q)
      out.push({ k: p.includes('f') ? 'f' : 'str', v: p.includes('r') ? body : p.includes('f') ? body : unesc(body), l, raw: p.includes('r') })
    } else if (m[4]) out.push({ k: 'id', v: s, l })
    else if (m[5]) {
      if ('([{'.includes(s)) depth++
      if (')]}'.includes(s) && depth-- <= 0) throw new Bad(l, `unmatched '${s}'`)
      out.push({ k: 'op', v: s, l })
    }
    l += s.split('\n').length - 1
    i += s.length
  }
  if (!fresh) out.push({ k: 'nl', v: '\n', l })
  while (ind.pop()! > 0) out.push({ k: 'de', v: '', l })
  if (depth > 0) throw new Bad(l, "'(' was never closed")
  out.push({ k: 'eof', v: '', l })
  return out
}
const unesc = (s: string) => s.replace(/\\(?:\n|x([\da-fA-F]{2})|u([\da-fA-F]{4})|([\s\S]))/g, (a, x, u, c) => (x || u ? String.fromCharCode(parseInt(x ?? u, 16)) : c === undefined ? '' : (({ n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', "'": "'", '"': '"', a: '\x07', b: '\b' }) as Record<string, string>)[c] ?? a))

// ————— 语法

type Expr =
  | { k: 'lit'; v: V } | { k: 'name'; v: string; l: number } | { k: 'f'; parts: (string | { e: Expr; conv: string; spec: Expr | null })[] }
  | { k: 'list' | 'tuple' | 'set'; v: Expr[] } | { k: 'dict'; v: [Expr | null, Expr][] } | { k: 'star'; v: Expr }
  | { k: 'comp'; kind: 'list' | 'set' | 'dict' | 'gen'; key?: Expr; e: Expr; fors: { t: Expr; it: Expr; ifs: Expr[] }[] }
  | { k: 'un'; op: string; a: Expr } | { k: 'bin'; op: string; a: Expr; b: Expr } | { k: 'bool'; op: string; a: Expr; b: Expr }
  | { k: 'cmp'; a: Expr; rest: [string, Expr][] } | { k: 'if'; c: Expr; a: Expr; b: Expr }
  | { k: 'attr'; a: Expr; n: string } | { k: 'idx'; a: Expr; i: Expr } | { k: 'slice'; a: Expr | null; b: Expr | null; c: Expr | null }
  | { k: 'call'; f: Expr; a: Expr[]; kw: [string | null, Expr][]; l: number } | { k: 'lam'; p: Param[]; e: Expr } | { k: 'walrus'; n: string; e: Expr }
type Stmt = { l: number } & (
  | { k: 'expr'; e: Expr } | { k: 'set'; t: Expr[]; e: Expr } | { k: 'aug'; op: string; t: Expr; e: Expr } | { k: 'del'; t: Expr[] }
  | { k: 'if'; arms: [Expr, Stmt[]][]; other: Stmt[] } | { k: 'while'; c: Expr; b: Stmt[]; other: Stmt[] } | { k: 'for'; t: Expr; it: Expr; b: Stmt[]; other: Stmt[] }
  | { k: 'def'; n: string; p: Param[]; b: Stmt[] } | { k: 'class'; n: string; base: Expr | null; b: Stmt[] } | { k: 'ret'; e: Expr | null } | { k: 'raise'; e: Expr | null }
  | { k: 'jump'; to: 'break' | 'continue' } | { k: 'pass' } | { k: 'scope'; w: 'global' | 'nonlocal'; n: string[] } | { k: 'assert'; e: Expr; m: Expr | null }
  | { k: 'try'; b: Stmt[]; h: { t: Expr | null; n: string; b: Stmt[] }[]; other: Stmt[]; fin: Stmt[] } | { k: 'with'; e: Expr; t: Expr | null; b: Stmt[] }
  | { k: 'import'; n: [string, string][] } | { k: 'from'; m: string; n: [string, string][] })

const LEVEL: Record<string, number> = { '|': 1, '^': 2, '&': 3, '<<': 4, '>>': 4, '+': 5, '-': 5, '*': 6, '/': 6, '//': 6, '%': 6, '@': 6 }
class Parser {
  p = 0
  constructor(public t: Tok[]) {}
  get c() { return this.t[this.p] }
  is = (v: string) => (this.c.k === 'op' || (this.c.k === 'id' && KEY.has(v))) && this.c.v === v
  eat(v: string) { return this.is(v) ? (this.p++, true) : false }
  bad(msg = 'invalid syntax'): never { throw new Bad(this.c.l, msg) }
  need(v: string) { if (!this.eat(v)) this.bad(v === ':' ? "expected ':'" : 'invalid syntax') }
  id() { const t = this.c; if (t.k !== 'id' || KEY.has(t.v)) this.bad(); this.p++; return t.v }

  program() { const out: Stmt[] = []; while (this.c.k !== 'eof') { if (this.c.k === 'in') throw new Bad(this.c.l, 'unexpected indent', 'IndentationError'); out.push(...this.stmt()) } return out }
  block(): Stmt[] {
    this.need(':')
    if (this.c.k !== 'nl') return this.simple()
    const l = this.c.l
    this.p++
    if ((this.c.k as Tok['k']) !== 'in') throw new Bad(this.c.l, `expected an indented block after line ${l}`, 'IndentationError')
    this.p++
    const out: Stmt[] = []
    while ((this.c.k as Tok['k']) !== 'de') out.push(...this.stmt())
    this.p++
    return out
  }
  simple(): Stmt[] {
    const out = [this.small()]
    while (this.eat(';')) if ((this.c.k as string) !== 'nl') out.push(this.small())
    if (this.c.k !== 'nl') this.bad()
    this.p++
    return out
  }
  small(): Stmt {
    const l = this.c.l
    if (this.eat('pass')) return { k: 'pass', l }
    if (this.is('break') || this.is('continue')) return { k: 'jump', to: this.t[this.p++].v as 'break', l }
    if (this.eat('return')) return { k: 'ret', e: this.c.k === 'nl' ? null : this.exprs(), l }
    if (this.eat('raise')) { const e = this.c.k === 'nl' ? null : this.expr(); if (this.eat('from')) this.expr(); return { k: 'raise', e, l } }
    if (this.eat('del')) { const t = [this.expr()]; while (this.eat(',')) t.push(this.expr()); return { k: 'del', t, l } }
    if (this.eat('assert')) { const e = this.expr(); return { k: 'assert', e, m: this.eat(',') ? this.expr() : null, l } }
    if (this.is('global') || this.is('nonlocal')) { const w = this.t[this.p++].v as 'global'; const n = [this.id()]; while (this.eat(',')) n.push(this.id()); return { k: 'scope', w, n, l } }
    if (this.eat('import')) { const n: [string, string][] = []; do { let m = this.id(); while (this.eat('.')) m += '.' + this.id(); n.push([m, this.eat('as') ? this.id() : m]) } while (this.eat(',')); return { k: 'import', n, l } }
    if (this.eat('from')) {
      let m = this.id(); while (this.eat('.')) m += '.' + this.id()
      this.need('import')
      if (this.eat('*')) return { k: 'from', m, n: [['*', '*']], l }
      const paren = this.eat('('); const n: [string, string][] = []
      do { if (paren && this.is(')')) break; const x = this.id(); n.push([x, this.eat('as') ? this.id() : x]) } while (this.eat(','))
      if (paren) this.need(')')
      return { k: 'from', m, n, l }
    }
    if (this.is('yield') || this.is('async') || this.is('await')) this.bad(`'${this.c.v}' is not supported here`)
    const e = this.exprs()
    if (this.c.k === 'op' && /^(\+|-|\*|\/|%|&|\||\^|\/\/|\*\*|<<|>>)=$/.test(this.c.v)) { const op = this.t[this.p++].v.slice(0, -1); return { k: 'aug', op, t: e, e: this.exprs(), l } }
    if (this.eat(':')) { this.expr(); if (!this.is('=')) return { k: 'pass', l } }
    if (this.is('=')) {
      const all = [e]
      while (this.eat('=')) all.push(this.exprs())
      const val = all.pop()!
      for (const t of all) this.target(t)
      return { k: 'set', t: all, e: val, l }
    }
    return { k: 'expr', e, l }
  }
  target(t: Expr) {
    if (t.k === 'tuple' || t.k === 'list') t.v.forEach((x) => this.target(x))
    else if (t.k === 'star') this.target(t.v)
    else if (!['name', 'attr', 'idx'].includes(t.k)) this.bad(t.k === 'lit' ? "cannot assign to literal here. Maybe you meant '==' instead of '='?" : t.k === 'call' ? "cannot assign to function call here. Maybe you meant '==' instead of '='?" : "cannot assign to expression here. Maybe you meant '==' instead of '='?")
  }
  stmt(): Stmt[] {
    const l = this.c.l
    if (this.eat('if')) {
      const arms: [Expr, Stmt[]][] = [[this.named(), this.block()]]
      let other: Stmt[] = []
      for (;;) { if (this.eat('elif')) arms.push([this.named(), this.block()]); else { if (this.eat('else')) other = this.block(); break } }
      return [{ k: 'if', arms, other, l }]
    }
    if (this.eat('while')) { const c = this.named(); const b = this.block(); return [{ k: 'while', c, b, other: this.eat('else') ? this.block() : [], l }] }
    if (this.eat('for')) { const t = this.targets(); this.need('in'); const it = this.exprs(); const b = this.block(); return [{ k: 'for', t, it, b, other: this.eat('else') ? this.block() : [], l }] }
    if (this.is('@')) this.bad('decorators are not supported here')
    if (this.eat('def')) {
      const n = this.id(); this.need('('); const p = this.params(')'); this.need(')')
      if (this.eat('->')) this.expr()
      return [{ k: 'def', n, p, b: this.block(), l }]
    }
    if (this.eat('class')) { const n = this.id(); let base: Expr | null = null; if (this.eat('(')) { if (!this.is(')')) base = this.expr(); this.need(')') } return [{ k: 'class', n, base, b: this.block(), l }] }
    if (this.eat('with')) {
      const e = this.expr(); const t = this.eat('as') ? this.atom() : null
      return [{ k: 'with', e, t, b: this.block(), l }]
    }
    if (this.eat('try')) {
      const b = this.block(); const h: { t: Expr | null; n: string; b: Stmt[] }[] = []
      while (this.eat('except')) { const t = this.is(':') ? null : this.expr(); const n = this.eat('as') ? this.id() : ''; h.push({ t, n, b: this.block() }) }
      const other = this.eat('else') ? this.block() : []; const fin = this.eat('finally') ? this.block() : []
      if (!h.length && !fin.length) this.bad("expected 'except' or 'finally' block")
      return [{ k: 'try', b, h, other, fin, l }]
    }
    return this.simple()
  }
  params(end: string): Param[] {
    const out: Param[] = []
    while (!this.is(end)) {
      const star = this.eat('**') ? 2 : this.eat('*') ? 1 : undefined
      if (star === 1 && this.is(',')) { this.p++; continue }
      const name = this.id()
      if (end === ')' && this.eat(':')) this.expr()
      out.push({ name, star, def: this.eat('=') ? this.expr() : undefined })
      if (!this.eat(',')) break
    }
    return out
  }
  targets(): Expr { const v = [this.postfix()]; let many = false; while (this.eat(',')) { many = true; if (this.is('in')) break; v.push(this.postfix()) } return many ? { k: 'tuple', v } : v[0] }
  exprs(): Expr {
    const v = [this.item()]
    if (!this.is(',')) return v[0]
    while (this.eat(',')) { if (this.c.k === 'nl' || this.is('=') || this.is(')') || this.is(']') || this.is(':')) break; v.push(this.item()) }
    return { k: 'tuple', v }
  }
  item(): Expr { return this.eat('*') ? { k: 'star', v: this.bits(1) } : this.named() }
  named(): Expr { const n = this.t[this.p + 1]; if (this.c.k === 'id' && !KEY.has(this.c.v) && n.k === 'op' && n.v === ':=') { const name = this.id(); this.p++; return { k: 'walrus', n: name, e: this.expr() } } return this.expr() }
  expr(): Expr {
    if (this.eat('lambda')) { const p = this.params(':'); this.need(':'); return { k: 'lam', p, e: this.expr() } }
    const a = this.or()
    if (!this.eat('if')) return a
    const c = this.or(); this.need('else')
    return { k: 'if', c, a, b: this.expr() }
  }
  or(): Expr { let a = this.and(); while (this.eat('or')) a = { k: 'bool', op: 'or', a, b: this.and() }; return a }
  and(): Expr { let a = this.not(); while (this.eat('and')) a = { k: 'bool', op: 'and', a, b: this.not() }; return a }
  not(): Expr { return this.eat('not') ? { k: 'un', op: 'not', a: this.not() } : this.cmp() }
  cmp(): Expr {
    const a = this.bits(1); const rest: [string, Expr][] = []
    for (;;) {
      let op = ''
      if (this.c.k === 'op' && ['<', '>', '<=', '>=', '==', '!='].includes(this.c.v)) op = this.t[this.p++].v
      else if (this.eat('in')) op = 'in'
      else if (this.is('not') && this.t[this.p + 1].v === 'in') { this.p += 2; op = 'not in' }
      else if (this.eat('is')) op = this.eat('not') ? 'is not' : 'is'
      else break
      rest.push([op, this.bits(1)])
    }
    return rest.length ? { k: 'cmp', a, rest } : a
  }
  bits(min: number): Expr {
    let a = this.unary()
    while (this.c.k === 'op' && LEVEL[this.c.v] >= min) { const op = this.t[this.p++].v; a = { k: 'bin', op, a, b: this.bits(LEVEL[op] + 1) } }
    return a
  }
  unary(): Expr {
    if (this.c.k === 'op' && ['-', '+', '~'].includes(this.c.v)) { const op = this.t[this.p++].v; return { k: 'un', op, a: this.unary() } }
    const a = this.postfix()
    return this.eat('**') ? { k: 'bin', op: '**', a, b: this.unary() } : a
  }
  postfix(): Expr {
    let e = this.atom()
    for (;;) {
      const l = this.c.l
      if (this.eat('.')) e = { k: 'attr', a: e, n: this.id() }
      else if (this.eat('(')) {
        const a: Expr[] = []; const kw: [string | null, Expr][] = []
        while (!this.is(')')) {
          if (this.eat('**')) kw.push([null, this.expr()])
          else if (this.c.k === 'id' && !KEY.has(this.c.v) && this.t[this.p + 1].v === '=' && this.t[this.p + 1].k === 'op') { const n = this.id(); this.p++; kw.push([n, this.expr()]) }
          else { const x = this.item(); a.push(this.is('for') ? this.comp('gen', x) : x) }
          if (!this.eat(',')) break
        }
        if (!this.eat(')')) this.bad('invalid syntax. Perhaps you forgot a comma?')
        e = { k: 'call', f: e, a, kw, l }
      } else if (this.eat('[')) {
        const part = (): Expr => {
          const a = this.is(':') ? null : this.named()
          if (!this.eat(':')) return a!
          const b = this.is(':') || this.is(']') || this.is(',') ? null : this.expr()
          return { k: 'slice', a, b, c: this.eat(':') && !this.is(']') && !this.is(',') ? this.expr() : null }
        }
        const v = [part()]; let many = false
        while (this.eat(',')) { many = true; if (this.is(']')) break; v.push(part()) }
        this.need(']')
        e = { k: 'idx', a: e, i: many ? { k: 'tuple', v } : v[0] }
      } else return e
    }
  }
  comp(kind: 'list' | 'set' | 'dict' | 'gen', e: Expr, key?: Expr): Expr {
    const fors: { t: Expr; it: Expr; ifs: Expr[] }[] = []
    while (this.eat('for')) { const t = this.targets(); this.need('in'); const it = this.or(); const ifs: Expr[] = []; while (this.eat('if')) ifs.push(this.or()); fors.push({ t, it, ifs }) }
    return { k: 'comp', kind, e, key, fors }
  }
  atom(): Expr {
    const t = this.c
    this.p++
    if (t.k === 'num') {
      if (/^0[xXbBoO]/.test(t.v) || /^\d+$/.test(t.v)) { if (/^0\d*[1-9]/.test(t.v)) throw new Bad(t.l, 'leading zeros in decimal integer literals are not permitted; use an 0o prefix for octal integers'); return { k: 'lit', v: BigInt(t.v) } }
      return { k: 'lit', v: Number(t.v) }
    }
    if (t.k === 'str' || t.k === 'f') {
      const parts: (string | { e: Expr; conv: string; spec: Expr | null })[] = t.k === 'str' ? [t.v] : fparts(t.v, t.l, !!t.raw)
      while (this.c.k === 'str' || this.c.k === 'f') { const n = this.t[this.p++]; parts.push(...(n.k === 'str' ? [n.v] : fparts(n.v, n.l, !!n.raw))) }
      return parts.every((x) => typeof x === 'string') ? { k: 'lit', v: parts.join('') } : { k: 'f', parts }
    }
    if (t.k === 'id') {
      if (t.v === 'None') return { k: 'lit', v: null }
      if (t.v === 'True' || t.v === 'False') return { k: 'lit', v: t.v === 'True' }
      if (!KEY.has(t.v)) return { k: 'name', v: t.v, l: t.l }
    }
    if (t.v === '...') return { k: 'lit', v: null }
    if (t.v === '(') {
      if (this.eat(')')) return { k: 'tuple', v: [] }
      const e = this.item()
      if (this.is('for')) { const c = this.comp('gen', e); this.need(')'); return c }
      if (this.eat(')')) return e
      const v = [e]
      while (this.eat(',')) { if (this.is(')')) break; v.push(this.item()) }
      if (!this.eat(')')) this.bad('invalid syntax. Perhaps you forgot a comma?')
      return { k: 'tuple', v }
    }
    if (t.v === '[') {
      if (this.eat(']')) return { k: 'list', v: [] }
      const e = this.item()
      if (this.is('for')) { const c = this.comp('list', e); this.need(']'); return c }
      const v = [e]
      while (this.eat(',')) { if (this.is(']')) break; v.push(this.item()) }
      if (!this.eat(']')) this.bad('invalid syntax. Perhaps you forgot a comma?')
      return { k: 'list', v }
    }
    if (t.v === '{') {
      if (this.eat('}')) return { k: 'dict', v: [] }
      const pair = (): [Expr | null, Expr] => { if (this.eat('**')) return [null, this.expr()]; const k = this.expr(); this.need(':'); return [k, this.expr()] }
      if (!this.is('**')) {
        const at = this.p
        const e = this.item()
        if (!this.is(':')) {
          if (this.is('for')) { const c = this.comp('set', e); this.need('}'); return c }
          const v = [e]; while (this.eat(',')) { if (this.is('}')) break; v.push(this.item()) }
          this.need('}'); return { k: 'set', v }
        }
        this.p = at
      }
      const first = pair()
      if (this.is('for')) { const c = this.comp('dict', first[1], first[0]!); this.need('}'); return c }
      const v = [first]; while (this.eat(',')) { if (this.is('}')) break; v.push(pair()) }
      this.need('}'); return { k: 'dict', v }
    }
    this.p--
    return this.bad(t.k === 'eof' ? 'unexpected EOF while parsing' : 'invalid syntax')
  }
}
function fparts(s: string, l: number, raw: boolean) {
  const out: (string | { e: Expr; conv: string; spec: Expr | null })[] = []
  let text = ''
  for (let i = 0; i < s.length; i++) {
    if ((s[i] === '{' || s[i] === '}') && s[i + 1] === s[i]) { text += s[i++]; continue }
    if (s[i] === '}') throw new Bad(l, "f-string: single '}' is not allowed")
    if (s[i] !== '{') { text += s[i]; continue }
    let [d, j, q] = [0, i + 1, '']
    for (; j < s.length; j++) {
      const c = s[j]
      if (q) { if (c === q) q = '' } else if (c === "'" || c === '"') q = c
      else if ('([{'.includes(c)) d++
      else if (d && ')]}'.includes(c)) d--
      else if (!d && (c === '}' || c === ':' || (c === '!' && s[j + 1] !== '='))) break
    }
    if (j >= s.length) throw new Bad(l, "f-string: expecting '}'")
    let code = s.slice(i + 1, j)
    let conv = ''
    if (s[j] === '!') { conv = s[j + 1]; j += 2 }
    let spec: Expr | null = null
    if (s[j] === ':') { let e = j + 1; let n = 0; for (; e < s.length && !(s[e] === '}' && !n); e++) n += s[e] === '{' ? 1 : s[e] === '}' ? -1 : 0; spec = { k: 'f', parts: fparts(s.slice(j + 1, e), l, true) }; j = e }
    if (text) out.push(raw ? text : unesc(text)), (text = '')
    if (/=\s*$/.test(code) && !/[=!<>]=\s*$/.test(code)) { out.push(code); code = code.replace(/=\s*$/, ''); conv ||= spec ? '' : 'r' }
    const p = new Parser(lex(code.trim() ? `(${code})` : ''))
    out.push({ e: p.expr(), conv, spec })
    i = j
  }
  if (text) out.push(raw ? text : unesc(text))
  return out
}

// ————— 值

const isNum = (v: V): v is bigint | number | boolean => typeof v === 'bigint' || typeof v === 'number' || typeof v === 'boolean'
const num = (v: V): bigint | number => (typeof v === 'boolean' ? BigInt(v) : (v as bigint | number))
export const typeName = (v: V): string =>
  v === null ? 'NoneType' : typeof v === 'boolean' ? 'bool' : typeof v === 'bigint' ? 'int' : typeof v === 'number' ? 'float' : typeof v === 'string' ? 'str'
  : v instanceof List ? 'list' : v instanceof Tuple ? 'tuple' : v instanceof Dict ? (v.counter ? 'Counter' : v.fallback ? 'defaultdict' : 'dict') : v instanceof PySet ? 'set' : v instanceof Fn ? 'function' : v instanceof Native ? 'builtin_function_or_method' : v instanceof Cls ? 'type' : v instanceof Mod ? 'module' : v.cls.name
const truth = (v: V): boolean => v !== null && v !== false && v !== 0n && v !== 0 && v !== '' && !((v instanceof List || v instanceof Tuple) && !v.v.length) && !((v instanceof Dict || v instanceof PySet) && !v.m.size)
export function floatText(x: number): string {
  if (Number.isNaN(x)) return 'nan'
  if (!Number.isFinite(x)) return x > 0 ? 'inf' : '-inf'
  if (Object.is(x, -0)) return '-0.0'
  const a = Math.abs(x)
  if (a !== 0 && (a >= 1e16 || a < 1e-4)) return x.toExponential().replace(/e([+-])(\d)$/, 'e$10$2')
  const s = String(x)
  return /[.e]/.test(s) ? s : s + '.0'
}
const quote = (s: string) => { const q = s.includes("'") && !s.includes('"') ? '"' : "'"; return q + s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/\r/g, '\\r').replaceAll(q, '\\' + q) + q }
const key = (v: V): string => {
  if (isNum(v)) { const n = num(v); return 'n' + (typeof n === 'number' && Number.isInteger(n) ? BigInt(n) : n) }
  if (typeof v === 'string') return 's' + v
  if (v === null) return 'N'
  if (v instanceof Tuple) return 't' + v.v.map(key).join('\u0001') + '\u0002'
  if (v instanceof List || v instanceof Dict || v instanceof PySet) return raise('TypeError', `unhashable type: '${typeName(v)}'`)
  return 'o' + ident(v)
}
const ids = new WeakMap<object, number>()
let nextId = 1
const ident = (v: object) => { if (!ids.has(v)) ids.set(v, nextId++); return ids.get(v)! }
const eq = (a: V, b: V): boolean => {
  if (isNum(a) && isNum(b)) return num(a) == num(b)
  if ((a instanceof List && b instanceof List) || (a instanceof Tuple && b instanceof Tuple)) return a.v.length === b.v.length && a.v.every((x, i) => eq(x, b.v[i]))
  if (a instanceof Dict && b instanceof Dict) return a.m.size === b.m.size && [...a.m].every(([k, [, v]]) => b.m.has(k) && eq(v, b.m.get(k)![1]))
  if (a instanceof PySet && b instanceof PySet) return a.m.size === b.m.size && [...a.m.keys()].every((k) => b.m.has(k))
  return a === b
}
const subclass = (c: Cls | null, of: Cls): boolean => !!c && (c === of || subclass(c.base, of))
const findAttr = (c: Cls | null, n: string): [V, Cls] | undefined => (c ? (c.d.has(n) ? [c.d.get(n)!, c] : findAttr(c.base, n)) : undefined)

function format(v: V, spec: string, str: (v: V) => string): string {
  const m = /^(?:(.)?([<>=^]))?([+\- ])?(#)?(0)?(\d+)?([,_])?(?:\.(\d+))?([a-zA-Z%])?$/u.exec(spec)
  if (!m) return raise('ValueError', `Invalid format specifier '${spec}' for object of type '${typeName(v)}'`)
  let [, fill = ' ', align, sign, alt, zero, width, sep, prec, type] = m
  let s: string
  if (isNum(v) && !(typeof v === 'boolean' && !type) && type !== 's') {
    const n = num(v)
    const neg = n < 0 || Object.is(n, -0)
    const a = neg ? -n : n
    type ??= typeof n === 'bigint' ? 'd' : prec !== undefined ? 'g' : ''
    if ('bcdoxXn'.includes(type) && type) {
      if (typeof n !== 'bigint') return raise('ValueError', `Unknown format code '${type}' for object of type 'float'`)
      s = type === 'c' ? String.fromCodePoint(Number(n)) : (a as bigint).toString(({ b: 2, o: 8, x: 16, X: 16 } as Record<string, number>)[type] ?? 10)
      if (type === 'X') s = s.toUpperCase()
      if (alt && 'box'.includes(type)) s = '0' + type + s
    } else {
      const x = Number(a)
      const p = Number(prec ?? 6)
      if (type === '') s = floatText(x)
      else if (/f/i.test(type)) s = x.toFixed(Math.min(p, 100))
      else if (type === '%') s = (x * 100).toFixed(p) + '%'
      else if (/e/i.test(type)) s = x.toExponential(p).replace(/e([+-])(\d)$/, 'e$10$2')
      else {
        const g = p || 1
        const exp = x === 0 ? 0 : Math.floor(Math.log10(Number(x.toPrecision(g))))
        s = exp < -4 || exp >= g ? x.toExponential(g - 1).replace(/\.?0+e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2') : x.toFixed(Math.max(0, g - 1 - exp))
        if (s.includes('.') && !s.includes('e')) s = s.replace(/\.?0+$/, '')
      }
      if (!Number.isFinite(x)) s = floatText(x)
    }
    if (sep) { const [i, f] = s.split('.'); s = i.replace(/\B(?=(\d{3})+(?!\d))/g, sep) + (f === undefined ? '' : '.' + f) }
    const pre = neg ? '-' : sign === '+' ? '+' : sign === ' ' ? ' ' : ''
    if (zero && !align) { align = '='; fill = '0' }
    if (align === '=') return pre + s.padStart(Number(width ?? 0) - pre.length, fill)
    s = pre + s
    align ??= '>'
  } else {
    if (type && type !== 's') return raise('ValueError', `Unknown format code '${type}' for object of type '${typeName(v)}'`)
    s = str(v)
    if (prec !== undefined) s = [...s].slice(0, Number(prec)).join('')
    align ??= '<'
  }
  const w = Number(width ?? 0) - [...s].length
  if (w <= 0) return s
  return align === '<' ? s + fill.repeat(w) : align === '>' ? fill.repeat(w) + s : fill.repeat(Math.floor(w / 2)) + s + fill.repeat(Math.ceil(w / 2))
}

/** 与 CPython 同一个算法，random.seed(1) 之后的数列一样 */
class MT {
  mt = new Uint32Array(624)
  i = 624
  gauss: number | null = null
  constructor(seed: bigint) {
    const keys: number[] = []
    let s = seed < 0n ? -seed : seed
    do { keys.push(Number(s & 0xffffffffn)); s >>= 32n } while (s)
    const mt = this.mt
    mt[0] = 19650218
    for (let j = 1; j < 624; j++) mt[j] = Math.imul(1812433253, mt[j - 1] ^ (mt[j - 1] >>> 30)) + j
    let [i, j] = [1, 0]
    for (let k = Math.max(624, keys.length); k; k--) {
      mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1664525)) + keys[j] + j
      if (++i >= 624) { mt[0] = mt[623]; i = 1 }
      if (++j >= keys.length) j = 0
    }
    for (let k = 623; k; k--) { mt[i] = (mt[i] ^ Math.imul(mt[i - 1] ^ (mt[i - 1] >>> 30), 1566083941)) - i; if (++i >= 624) { mt[0] = mt[623]; i = 1 } }
    mt[0] = 0x80000000
  }
  u32() {
    const mt = this.mt
    if (this.i >= 624) {
      for (let k = 0; k < 624; k++) { const y = (mt[k] & 0x80000000) | (mt[(k + 1) % 624] & 0x7fffffff); mt[k] = mt[(k + 397) % 624] ^ (y >>> 1) ^ (y & 1 ? 0x9908b0df : 0) }
      this.i = 0
    }
    let y = mt[this.i++]
    y ^= y >>> 11; y ^= (y << 7) & 0x9d2c5680; y ^= (y << 15) & 0xefc60000; y ^= y >>> 18
    return y >>> 0
  }
  random() { const a = this.u32() >>> 5; const b = this.u32() >>> 6; return (a * 67108864 + b) / 9007199254740992 }
  below(n: bigint) {
    if (n <= 0n) return 0n
    const k = n.toString(2).length
    for (;;) {
      let r = 0n
      for (let left = k, sh = 0n; left > 0; left -= 32, sh += 32n) r |= BigInt(left >= 32 ? this.u32() : this.u32() >>> (32 - left)) << sh
      if (r < n) return r
    }
  }
}

// ————— 执行

const STEPS = 4_000_000
export function python(src: string, file: string, host: PyHost): number {
  const lines = src.split('\n')
  let steps = 0
  let depth = 0
  const deadline = Date.now() + 2500
  const env = (up: Env | null, fn: string): Env => { const e = { vars: new Map(), up, globals: new Set<string>(), nonlocal: new Set<string>(), fn } as unknown as Env; e.top = up ? up.top : e; return e }
  const top = env(null, '<module>')
  let rng = new MT(BigInt(Math.floor(host.time())) * 7919n)
  const mods = new Map<string, Mod>()
  const buffers: { path: string; text: string }[] = []

  const n = (name: string, f: (a: V[], k: Record<string, V>) => V) => new Native(name, f)
  const int = (v: V, what = 'integer'): number => (typeof v === 'bigint' || typeof v === 'boolean' ? Number(v) : raise('TypeError', `'${typeName(v)}' object cannot be interpreted as an ${what}`))
  const flo = (v: V): number => (isNum(v) ? Number(num(v)) : raise('TypeError', `must be real number, not ${typeName(v)}`))

  const repr = (v: V): string => {
    if (v === null) return 'None'
    if (typeof v === 'boolean') return v ? 'True' : 'False'
    if (typeof v === 'bigint') return String(v)
    if (typeof v === 'number') return floatText(v)
    if (typeof v === 'string') return quote(v)
    if (v instanceof List) return `[${v.v.map(repr).join(', ')}]`
    if (v instanceof Tuple) return v.v.length === 1 ? `(${repr(v.v[0])},)` : `(${v.v.map(repr).join(', ')})`
    if (v instanceof Dict) { const s = `{${[...v.m.values()].map(([k, x]) => `${repr(k)}: ${repr(x)}`).join(', ')}}`; return v.counter ? `Counter(${s})` : s }
    if (v instanceof PySet) return v.m.size ? `{${[...v.m.values()].map(repr).join(', ')}}` : 'set()'
    if (v instanceof Fn) return `<function ${v.name} at 0x7f3a${(ident(v) * 0x90 + 0x1c2040).toString(16).padStart(8, '0')}>`
    if (v instanceof Native) return `<built-in function ${v.name}>`
    if (v instanceof Cls) return `<class '${ERR[v.name] === v ? '' : '__main__.'}${v.name}'>`
    if (v instanceof Mod) return `<module '${v.name}'>`
    const m = findAttr(v.cls, '__repr__')
    if (m) return call(bind(m[0], v, m[1]), []) as string
    if (subclass(v.cls, ERR.BaseException)) return `${v.cls.name}(${(v.d.get('args') as Tuple).v.map(repr).join(', ')})`
    return `<__main__.${v.cls.name} object at 0x7f3a${(ident(v) * 0x90 + 0x1c2040).toString(16).padStart(8, '0')}>`
  }
  const str = (v: V): string => {
    if (typeof v === 'string') return v
    if (v instanceof Obj) {
      const m = findAttr(v.cls, '__str__')
      if (m) return call(bind(m[0], v, m[1]), []) as string
      if (subclass(v.cls, ERR.BaseException)) { const a = (v.d.get('args') as Tuple).v; return a.length === 1 ? (subclass(v.cls, ERR.KeyError) ? repr(a[0]) : str(a[0])) : a.length ? repr(new Tuple(a)) : '' }
    }
    return repr(v)
  }
  const bind = (f: V, self: V, home?: Cls): V => (f instanceof Fn ? new Fn(f.name, f.params, f.body, f.env, self, home) : f)

  const iter = (v: V): Iterable<V> => {
    if (v instanceof List || v instanceof Tuple) return v.v
    if (typeof v === 'string') return v
    if (v instanceof Dict) return [...v.m.values()].map(([k]) => k)
    if (v instanceof PySet) return [...v.m.values()]
    if (v instanceof Obj && v.native && typeof (v.native as Iterable<V>)[Symbol.iterator] === 'function') return v.native as Iterable<V>
    if (v instanceof Obj && findAttr(v.cls, '__iter__')) {
      const it = method(v, '__iter__')
      return (function* () { for (;;) { try { yield method(it as Obj, '__next__') } catch (e) { if (e instanceof PyErr && subclass(e.obj.cls, ERR.StopIteration)) return; throw e } } })()
    }
    return raise('TypeError', `'${typeName(v)}' object is not iterable`)
  }
  const method = (o: Obj, name: string, a: V[] = []): V => { const m = findAttr(o.cls, name); return m ? call(bind(m[0], o, m[1]), a) : raise('AttributeError', `'${o.cls.name}' object has no attribute '${name}'`) }
  const lazy = (name: string, it: Iterable<V>): V => { const o = new Obj(new Cls(name, null, new Map())); o.native = it; return o }
  const range = (a: V[]): V => {
    const [x, y, z] = a.map((v) => int(v))
    const [from, to, by] = a.length === 1 ? [0, x, 1] : [x, y, z ?? 1]
    if (by === 0) return raise('ValueError', 'range() arg 3 must not be zero')
    const o = new Obj(RANGE)
    const len = Math.max(0, Math.ceil((to - from) / by))
    o.native = { from, by, len, *[Symbol.iterator]() { for (let i = 0; i < len; i++) yield BigInt(from + i * by) } }
    o.d.set('__text', a.length === 3 ? `range(${from}, ${to}, ${by})` : `range(${from}, ${to})`)
    return o
  }
  const RANGE = new Cls('range', null, new Map([['__repr__', n('__repr__', () => 'range')]]))
  const len = (v: V): number => {
    if (typeof v === 'string') return [...v].length
    if (v instanceof List || v instanceof Tuple) return v.v.length
    if (v instanceof Dict || v instanceof PySet) return v.m.size
    if (v instanceof Obj && v.cls === RANGE) return (v.native as { len: number }).len
    if (v instanceof Obj && findAttr(v.cls, '__len__')) return int(method(v, '__len__'))
    return raise('TypeError', `object of type '${typeName(v)}' has no len()`)
  }
  const less = (a: V, b: V, op = '<'): boolean => {
    if (isNum(a) && isNum(b)) return num(a) < num(b)
    if (typeof a === 'string' && typeof b === 'string') return a < b
    if ((a instanceof List && b instanceof List) || (a instanceof Tuple && b instanceof Tuple)) { for (let i = 0; i < a.v.length && i < b.v.length; i++) if (!eq(a.v[i], b.v[i])) return less(a.v[i], b.v[i], op); return a.v.length < b.v.length }
    if (a instanceof PySet && b instanceof PySet) return a.m.size < b.m.size && [...a.m.keys()].every((k) => b.m.has(k))
    if (a instanceof Obj && findAttr(a.cls, '__lt__')) return truth(method(a, '__lt__', [b]))
    return raise('TypeError', `'${op}' not supported between instances of '${typeName(a)}' and '${typeName(b)}'`)
  }
  const same = (a: V, b: V): boolean => (a instanceof Obj && findAttr(a.cls, '__eq__') ? truth(method(a, '__eq__', [b])) : eq(a, b))
  const sorted = (v: V[], k: Record<string, V>) => {
    const f = k.key ?? null
    const w = v.map((x) => [f === null ? x : call(f, [x]), x] as [V, V])
    w.sort((a, b) => (less(a[0], b[0]) ? -1 : less(b[0], a[0]) ? 1 : 0))
    if (k.reverse && truth(k.reverse)) { w.reverse(); const out: [V, V][] = []; for (let i = 0; i < w.length; ) { let j = i; while (j < w.length && !less(w[j][0], w[i][0]) && !less(w[i][0], w[j][0])) j++; out.push(...w.slice(i, j).reverse()); i = j } return out.map(([, x]) => x) }
    return w.map(([, x]) => x)
  }
  const dict = (pairs: Iterable<[V, V]>) => { const d = new Dict(); for (const [k, v] of pairs) d.m.set(key(k), [k, v]); return d }
  const set = (v: Iterable<V>) => { const s = new PySet(); for (const x of v) if (!s.m.has(key(x))) s.m.set(key(x), x); return s }

  const DUNDER: Record<string, string> = { '+': '__add__', '-': '__sub__', '*': '__mul__', '/': '__truediv__', '//': '__floordiv__', '%': '__mod__', '**': '__pow__', '@': '__matmul__' }
  const bin = (op: string, a: V, b: V): V => {
    if (isNum(a) && isNum(b)) {
      const [x, y] = [num(a), num(b)]
      if (typeof x === 'bigint' && typeof y === 'bigint') {
        switch (op) {
          case '+': return x + y
          case '-': return x - y
          case '*': return x * y
          case '/': return y ? Number(x) / Number(y) : raise('ZeroDivisionError', 'division by zero')
          case '//': case '%': { if (!y) return raise('ZeroDivisionError', op === '%' ? 'integer modulo by zero' : 'integer division or modulo by zero'); const r = x % y; const fix = r !== 0n && r < 0n !== y < 0n; return op === '%' ? (fix ? r + y : r) : fix ? x / y - 1n : x / y }
          case '**': if (y < 0n) return Number(x) ** Number(y); if (y > 100000n) return raise('OverflowError', 'exponent too large'); return x ** y
          case '&': return x & y
          case '|': return typeof a === 'boolean' && typeof b === 'boolean' ? a || b : x | y
          case '^': return x ^ y
          case '<<': return x << y
          case '>>': return x >> y
        }
      }
      const [p, q] = [Number(x), Number(y)]
      switch (op) {
        case '+': return p + q
        case '-': return p - q
        case '*': return p * q
        case '/': return q ? p / q : raise('ZeroDivisionError', 'float division by zero')
        case '//': return q ? Math.floor(p / q) : raise('ZeroDivisionError', 'float floor division by zero')
        case '%': { if (!q) return raise('ZeroDivisionError', 'float modulo'); const r = p % q; return r && r < 0 !== q < 0 ? r + q : r }
        case '**': return p ** q
      }
    }
    if (op === '+') {
      if (typeof a === 'string' && typeof b === 'string') return a + b
      if (a instanceof List && b instanceof List) return new List([...a.v, ...b.v])
      if (a instanceof Tuple && b instanceof Tuple) return new Tuple([...a.v, ...b.v])
      if (typeof a === 'string') return raise('TypeError', `can only concatenate str (not "${typeName(b)}") to str`)
      if (a instanceof List) return raise('TypeError', `can only concatenate list (not "${typeName(b)}") to list`)
    }
    if (op === '*') {
      const [s, c] = isNum(a) ? [b, a] : [a, b]
      if (typeof c === 'bigint' || typeof c === 'boolean') {
        const k = Math.max(0, Number(c))
        if (typeof s === 'string') return s.repeat(k)
        if (s instanceof List) return new List(Array.from({ length: k }, () => s.v).flat())
        if (s instanceof Tuple) return new Tuple(Array.from({ length: k }, () => s.v).flat())
      }
    }
    if (op === '%' && typeof a === 'string') {
      const args = b instanceof Tuple ? [...b.v] : [b]
      const out = a.replace(/%(?:\((\w+)\))?([-+0 #]*)(\d+|\*)?(?:\.(\d+))?([sdifgexXr%])/g, (_, name, flags: string, w, p, t) => {
        if (t === '%') return '%'
        if (w === '*') w = String(int(args.shift()!))
        if (!name && !args.length) return raise('TypeError', 'not enough arguments for format string')
        let v = name ? (b as Dict).m.get('s' + name)![1] : args.shift()!
        if (t === 'r') v = repr(v)
        if ('di'.includes(t) && typeof v === 'number') v = BigInt(Math.trunc(v))
        if (!'sr'.includes(t) && !isNum(v)) return raise('TypeError', `%${t} format: a real number is required, not ${typeName(v)}`)
        const type = 'sr'.includes(t) ? 's' : t === 'i' ? 'd' : t
        return format(type === 's' ? str(v) : 'fge'.includes(type) ? Number(num(v)) : v, `${flags.includes('-') ? '<' : type === 's' ? '>' : ''}${flags.includes('+') ? '+' : ''}${flags.includes('0') && !flags.includes('-') ? '0' : ''}${w ?? ''}${p ? '.' + p : ''}${type}`, str)
      })
      if (args.length && !(b instanceof Dict)) return raise('TypeError', 'not all arguments converted during string formatting')
      return out
    }
    if (a instanceof PySet && b instanceof PySet) {
      const [x, y] = [[...a.m], [...b.m]]
      const pick = op === '&' ? x.filter(([k]) => b.m.has(k)) : op === '-' ? x.filter(([k]) => !b.m.has(k)) : op === '|' ? [...x, ...y] : op === '^' ? [...x.filter(([k]) => !b.m.has(k)), ...y.filter(([k]) => !a.m.has(k))] : null
      if (pick) return set(pick.map(([, v]) => v))
    }
    if (a instanceof Dict && b instanceof Dict && op === '|') return dict([...a.m.values(), ...b.m.values()])
    if (a instanceof Obj && DUNDER[op] && findAttr(a.cls, DUNDER[op])) return method(a, DUNDER[op], [b])
    if (b instanceof Obj && DUNDER[op] && findAttr(b.cls, DUNDER[op].replace('__', '__r'))) return method(b, DUNDER[op].replace('__', '__r'), [a])
    return raise('TypeError', `unsupported operand type(s) for ${op}${op === '**' ? ' or pow()' : ''}: '${typeName(a)}' and '${typeName(b)}'`)
  }

  const at = (v: V[], i: V, what: string): number => {
    if (typeof i !== 'bigint' && typeof i !== 'boolean') return raise('TypeError', `${what} indices must be integers or slices, not ${typeName(i)}`)
    const k = Number(i) < 0 ? v.length + Number(i) : Number(i)
    return k < 0 || k >= v.length ? raise('IndexError', `${what} index out of range`) : k
  }
  const cut = <T,>(v: T[], s: Extract<Expr, { k: 'slice' }>, e: Env): number[] => {
    const get = (x: Expr | null) => { const r = x && ev(x, e); return r === null ? null : int(r) }
    const by = get(s.c) ?? 1
    if (!by) return raise('ValueError', 'slice step cannot be zero')
    const fix = (x: number | null, d: number) => (x === null ? d : x < 0 ? Math.max(by < 0 ? -1 : 0, v.length + x) : Math.min(by < 0 ? v.length - 1 : v.length, x))
    const [a, b] = by > 0 ? [fix(get(s.a), 0), fix(get(s.b), v.length)] : [fix(get(s.a), v.length - 1), fix(get(s.b), -1)]
    const out: number[] = []
    for (let i = a; by > 0 ? i < b : i > b; i += by) out.push(i)
    return out
  }
  const index = (o: V, i: Expr, e: Env): V => {
    if (i.k === 'slice') {
      if (typeof o === 'string') { const c = [...o]; return cut(c, i, e).map((k) => c[k]).join('') }
      if (o instanceof List) return new List(cut(o.v, i, e).map((k) => o.v[k]))
      if (o instanceof Tuple) return new Tuple(cut(o.v, i, e).map((k) => o.v[k]))
      if (o instanceof Obj && o.cls === RANGE) { const all = [...iter(o)]; return new List(cut(all, i, e).map((k) => all[k])) }
      return raise('TypeError', `'${typeName(o)}' object is not subscriptable`)
    }
    const k = ev(i, e)
    if (typeof o === 'string') { const c = [...o]; return c[at(c, k, 'string')] }
    if (o instanceof List) return o.v[at(o.v, k, 'list')]
    if (o instanceof Tuple) return o.v[at(o.v, k, 'tuple')]
    if (o instanceof Dict) {
      const hit = o.m.get(key(k))
      if (hit) return hit[1]
      if (o.counter) return 0n
      if (o.fallback) { const v = o.fallback(); o.m.set(key(k), [k, v]); return v }
      throw new PyErr(mkErr(ERR.KeyError, [k]))
    }
    if (o instanceof Obj && o.cls === RANGE) { const all = [...iter(o)]; return all[at(all, k, 'range object')] }
    if (o instanceof Obj && findAttr(o.cls, '__getitem__')) return method(o, '__getitem__', [k])
    return raise('TypeError', `'${typeName(o)}' object is not subscriptable`)
  }
  const assign = (t: Expr, v: V, e: Env): void => {
    if (t.k === 'name') {
      const s = e.globals.has(t.v) ? e.top : e
      if (e.nonlocal.has(t.v)) { for (let u = e.up; u; u = u.up) if (u.vars.has(t.v)) return void u.vars.set(t.v, v) }
      s.vars.set(t.v, v)
    } else if (t.k === 'tuple' || t.k === 'list') {
      const all = [...iter(v)]
      const star = t.v.findIndex((x) => x.k === 'star')
      if (star >= 0) {
        const tail = t.v.length - star - 1
        if (all.length < t.v.length - 1) raise('ValueError', `not enough values to unpack (expected at least ${t.v.length - 1}, got ${all.length})`)
        t.v.forEach((x, i) => assign(x.k === 'star' ? x.v : x, i < star ? all[i] : i === star ? new List(all.slice(star, all.length - tail)) : all[all.length - (t.v.length - i)], e))
        return
      }
      if (all.length < t.v.length) raise('ValueError', `not enough values to unpack (expected ${t.v.length}, got ${all.length})`)
      if (all.length > t.v.length) raise('ValueError', `too many values to unpack (expected ${t.v.length})`)
      t.v.forEach((x, i) => assign(x, all[i], e))
    } else if (t.k === 'attr') {
      const o = ev(t.a, e)
      if (o instanceof Obj || o instanceof Cls) o.d.set(t.n, v)
      else raise('AttributeError', `'${typeName(o)}' object has no attribute '${t.n}'`)
    } else if (t.k === 'idx') {
      const o = ev(t.a, e)
      if (o instanceof List) {
        if (t.i.k === 'slice') { const ix = cut(o.v, t.i, e); o.v.splice(ix[0] ?? (t.i.a ? int(ev(t.i.a, e)) : 0), ix.length, ...iter(v)) } else { const k = ev(t.i, e); const i = typeof k === 'bigint' && (k >= BigInt(o.v.length) || k < -BigInt(o.v.length)) ? raise('IndexError', 'list assignment index out of range') : at(o.v, k, 'list'); o.v[i] = v }
      } else if (o instanceof Dict) { const k = ev(t.i, e); o.m.set(key(k), [o.m.get(key(k))?.[0] ?? k, v]) }
      else if (o instanceof Obj && findAttr(o.cls, '__setitem__')) method(o, '__setitem__', [ev(t.i, e), v])
      else raise('TypeError', `'${typeName(o)}' object does not support item assignment`)
    }
  }

  const look = (name: string, e: Env): V => {
    for (let s: Env | null = e.globals.has(name) ? e.top : e; s; s = s.up) if (s.vars.has(name)) return s.vars.get(name)!
    if (Object.hasOwn(BUILTIN, name)) return BUILTIN[name]
    if (ERR[name]) return ERR[name]
    const near = [...e.top.vars.keys(), ...Object.keys(BUILTIN)].find((k) => k.length > 2 && dist(k, name) === 1)
    return raise('NameError', `name '${name}' is not defined${near ? `. Did you mean: '${near}'?` : MODS[name] ? `. Did you forget to import '${name}'?` : ''}`)
  }

  const ev = (x: Expr, e: Env): V => {
    if (++steps > STEPS || ((steps & 1023) === 0 && Date.now() > deadline)) throw new PyExit(137)
    switch (x.k) {
      case 'lit': return x.v
      case 'name': return look(x.v, e)
      case 'f': return x.parts.map((p) => { if (typeof p === 'string') return p; const v = ev(p.e, e); const c = p.conv === 'r' ? repr(v) : p.conv === 's' ? str(v) : v; const spec = p.spec ? (ev(p.spec, e) as string) : ''; return spec ? format(c, spec, str) : str(c) }).join('')
      case 'list': return new List(spread(x.v, e))
      case 'tuple': return new Tuple(spread(x.v, e))
      case 'set': return set(spread(x.v, e))
      case 'dict': return dict(x.v.flatMap(([k, v]): [V, V][] => { const val = ev(v, e); return k ? [[ev(k, e), val]] : [...(val as Dict).m.values()] }))
      case 'star': return raise('SyntaxError', "can't use starred expression here")
      case 'walrus': { const v = ev(x.e, e); assign({ k: 'name', v: x.n, l: 0 }, v, e); return v }
      case 'comp': {
        const s = env(e, e.fn); s.top = e.top
        const out: V[] = []; const pairs: [V, V][] = []
        const go = (i: number) => { if (i === x.fors.length) { if (x.key) pairs.push([ev(x.key, s), ev(x.e, s)]); else out.push(ev(x.e, s)); return } const f = x.fors[i]; for (const v of iter(ev(f.it, s))) { assign(f.t, v, s); if (f.ifs.every((c) => truth(ev(c, s)))) go(i + 1) } }
        go(0)
        return x.kind === 'dict' ? dict(pairs) : x.kind === 'set' ? set(out) : x.kind === 'gen' ? lazy('generator', out) : new List(out)
      }
      case 'un': { const v = ev(x.a, e); if (x.op === 'not') return !truth(v); if (v instanceof Obj && x.op === '-' && findAttr(v.cls, '__neg__')) return method(v, '__neg__'); if (!isNum(v)) return raise('TypeError', `bad operand type for unary ${x.op}: '${typeName(v)}'`); const k = num(v); return x.op === '-' ? -k : x.op === '+' ? k : ~(k as bigint) }
      case 'bin': return bin(x.op, ev(x.a, e), ev(x.b, e))
      case 'bool': { const a = ev(x.a, e); return truth(a) === (x.op === 'or') ? a : ev(x.b, e) }
      case 'if': return truth(ev(x.c, e)) ? ev(x.a, e) : ev(x.b, e)
      case 'cmp': {
        let a = ev(x.a, e)
        for (const [op, r] of x.rest) {
          const b = ev(r, e)
          const ok = op === '==' ? same(a, b) : op === '!=' ? !same(a, b) : op === '<' ? less(a, b) : op === '>' ? less(b, a, '>') : op === '<=' ? !less(b, a, '<=') : op === '>=' ? !less(a, b, '>=')
            : op === 'is' ? a === b || (isNum(a) && isNum(b) && typeof a === typeof b && a === b) : op === 'is not' ? a !== b : has(b, a) === (op === 'in')
          if (!ok) return false
          a = b
        }
        return true
      }
      case 'attr': return attr(ev(x.a, e), x.n)
      case 'idx': return index(ev(x.a, e), x.i, e)
      case 'slice': return null
      case 'lam': return new Fn('<lambda>', defaults(x.p, e), x.e, e)
      case 'call': {
        if (x.f.k === 'name' && x.f.v === 'super' && !x.a.length) {
          let s: Env | null = e
          while (s && !(s as Env & { home?: Cls }).home) s = s.up
          const h = s as (Env & { home?: Cls; self?: V }) | null
          const o = new Obj(new Cls('super', h!.home!.base, new Map())); o.native = h!.self
          return o
        }
        const f = ev(x.f, e)
        const a = spread(x.a, e)
        const kw: Record<string, V> = {}
        for (const [k, v] of x.kw) { const val = ev(v, e); if (k) kw[k] = val; else for (const [kk, vv] of (val as Dict).m.values()) kw[kk as string] = vv }
        return call(f, a, kw)
      }
    }
  }
  const spread = (v: Expr[], e: Env): V[] => v.flatMap((x) => (x.k === 'star' ? [...iter(ev(x.v, e))] : [ev(x, e)]))
  const has = (b: V, a: V): boolean => {
    if (typeof b === 'string') return typeof a === 'string' ? b.includes(a) : raise('TypeError', `'in <string>' requires string as left operand, not ${typeName(a)}`)
    if (b instanceof Dict || b instanceof PySet) return b.m.has(key(a))
    if (b instanceof Obj && findAttr(b.cls, '__contains__')) return truth(method(b, '__contains__', [a]))
    for (const v of iter(b)) if (same(v, a)) return true
    return false
  }
  const defaults = (p: Param[], e: Env): Param[] => p.map((x) => (x.def ? { ...x, val: ev(x.def, e) } : x))

  const call = (f: V, a: V[], kw: Record<string, V> = {}): V => {
    if (f instanceof Native) return f.f(a, kw)
    if (f instanceof Cls) {
      if (subclass(f, ERR.BaseException) && !findAttr(f, '__init__')) return mkErr(f, a)
      const o = new Obj(f)
      if (subclass(f, ERR.BaseException)) o.d.set('args', new Tuple(a))
      const init = findAttr(f, '__init__')
      if (init) call(bind(init[0], o, init[1]), a, kw)
      else if (a.length) raise('TypeError', `${f.name}() takes no arguments`)
      return o
    }
    if (f instanceof Obj && findAttr(f.cls, '__call__')) return method(f, '__call__', a)
    if (!(f instanceof Fn)) return raise('TypeError', `'${typeName(f)}' object is not callable`)
    if (++depth > 900) { depth = 0; raise('RecursionError', 'maximum recursion depth exceeded') }
    const s = env(f.env, f.name) as Env & { home?: Cls; self?: V }
    if (f.home) { s.home = f.home; s.self = f.self }
    const args = f.self !== undefined ? [f.self, ...a] : [...a]
    const total = args.length
    const left = { ...kw }
    const miss: string[] = []
    const plain = f.params.filter((p) => !p.star)
    for (const p of f.params) {
      if (p.star === 1) s.vars.set(p.name, new Tuple(args.splice(0)))
      else if (p.star === 2) { s.vars.set(p.name, dict(Object.entries(left).filter(([k]) => !plain.some((q) => q.name === k)))); for (const k of Object.keys(left)) if (!plain.some((q) => q.name === k)) delete left[k] }
      else if (args.length) { if (p.name in left) raise('TypeError', `${f.name}() got multiple values for argument '${p.name}'`); s.vars.set(p.name, args.shift()!) }
      else if (p.name in left) { s.vars.set(p.name, left[p.name]); delete left[p.name] }
      else if (p.def) s.vars.set(p.name, p.val!)
      else miss.push(p.name)
    }
    const [extra] = Object.keys(left)
    if (extra) raise('TypeError', `${f.name}() got an unexpected keyword argument '${extra}'`)
    if (miss.length) raise('TypeError', `${f.name}() missing ${miss.length} required positional argument${miss.length > 1 ? 's' : ''}: ${miss.map((x) => `'${x}'`).join(' and ')}`)
    if (args.length) raise('TypeError', `${f.name}() takes ${plain.length} positional argument${plain.length === 1 ? '' : 's'} but ${total} were given`)
    try {
      if (!Array.isArray(f.body)) return ev(f.body, s)
      run(f.body, s)
      return null
    } catch (err) {
      if (err instanceof Stop && err.k === 'return') return err.v
      if (err instanceof RangeError) return raise('RecursionError', 'maximum recursion depth exceeded')
      throw err
    } finally {
      depth--
    }
  }

  const attr = (o: V, name: string): V => {
    if (o instanceof Mod) return name in o.d ? o.d[name] : raise('AttributeError', `module '${o.name}' has no attribute '${name}'`)
    if (o instanceof Cls) { const m = name === '__name__' ? ([o.name] as [V]) : findAttr(o, name); return m ? m[0] : raise('AttributeError', `type object '${o.name}' has no attribute '${name}'`) }
    if (o instanceof Fn && name === '__name__') return o.name
    if (o instanceof Obj) {
      if (o.d.has(name)) return o.d.get(name)!
      if (o.cls.name === 'super') { const m = findAttr(o.cls.base, name); if (m) return bind(m[0], o.native as V, m[1]); if (name === '__init__') return n('__init__', (a) => { if (o.native instanceof Obj && subclass(o.native.cls, ERR.BaseException)) o.native.d.set('args', new Tuple(a)); return null }) }
      const m = findAttr(o.cls, name)
      if (m) return bind(m[0], o, m[1])
      if (name === '__class__') return o.cls
      return raise('AttributeError', `'${o.cls.name}' object has no attribute '${name}'`)
    }
    const f = typeof o === 'string' ? STR[name] : o instanceof List ? LIST[name] : o instanceof Dict ? DICT[name] : o instanceof PySet ? SET[name] : o instanceof Tuple ? TUPLE[name] : typeof o === 'number' ? FLOAT[name] : typeof o === 'bigint' ? INT[name] : undefined
    return f ? n(name, (a, k) => (f as (o: V, a: V[], k: Record<string, V>) => V)(o, a, k)) : raise('AttributeError', `'${typeName(o)}' object has no attribute '${name}'`)
  }

  type M<T> = Record<string, (o: T, a: V[], k: Record<string, V>) => V>
  const FLOAT: M<number> = { is_integer: (o) => Number.isInteger(o) }
  const INT: M<bigint> = { bit_length: (o) => BigInt(o ? (o < 0n ? -o : o).toString(2).length : 0) }
  const TUPLE: M<Tuple> = { count: (o, [x]) => BigInt(o.v.filter((v) => same(v, x)).length), index: (o, [x]) => { const i = o.v.findIndex((v) => same(v, x)); return i < 0 ? raise('ValueError', 'tuple.index(x): x not in tuple') : BigInt(i) } }
  const strip = (s: string, c: V | undefined, l: boolean, r: boolean) => { const set = c == null ? null : new Set(c as string); const cs = [...s]; const bad = (x: string) => (set ? set.has(x) : /\s/.test(x)); let [i, j] = [0, cs.length]; if (l) while (i < j && bad(cs[i])) i++; if (r) while (j > i && bad(cs[j - 1])) j--; return cs.slice(i, j).join('') }
  const pad = (s: string, a: V[], how: string) => format(s, `${how}${int(a[0])}`, String).replace(/^ +| +$/g, (m) => ((a[1] as string) ?? ' ').repeat(m.length))
  const STR: M<string> = {
    upper: (o) => o.toUpperCase(), lower: (o) => o.toLowerCase(), title: (o) => o.toLowerCase().replace(/[a-z]+/g, (w) => w[0].toUpperCase() + w.slice(1)), capitalize: (o) => o.slice(0, 1).toUpperCase() + o.slice(1).toLowerCase(), swapcase: (o) => [...o].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join(''),
    strip: (o, [c]) => strip(o, c, true, true), lstrip: (o, [c]) => strip(o, c, true, false), rstrip: (o, [c]) => strip(o, c, false, true),
    split: (o, [s, m], k) => { s ??= k.sep; const max = m ?? k.maxsplit; const lim = max === undefined ? Infinity : int(max); if (s == null) { const w = o.trim().split(/\s+/).filter(Boolean); return new List(w.length > lim + 1 ? [...w.slice(0, lim), o.trim().split(/\s+/).slice(lim).join(' ')] : w) } if (s === '') return raise('ValueError', 'empty separator'); const p = o.split(s as string); return new List(p.length > lim + 1 ? [...p.slice(0, lim), p.slice(lim).join(s as string)] : p) },
    rsplit: (o, [s, m]) => { const p = s == null ? o.trim().split(/\s+/) : o.split(s as string); const k = m === undefined ? p.length : int(m); const j = s == null ? ' ' : (s as string); return new List(p.length > k + 1 ? [p.slice(0, p.length - k).join(j), ...p.slice(p.length - k)] : p) },
    splitlines: (o) => new List(o === '' ? [] : o.replace(/\n$/, '').split('\n')),
    join: (o, [v]) => [...iter(v)].map((x, i) => (typeof x === 'string' ? x : raise('TypeError', `sequence item ${i}: expected str instance, ${typeName(x)} found`))).join(o),
    replace: (o, [a, b, c]) => { if (c === undefined) return o.replaceAll(a as string, () => b as string); let s = o; let from = 0; for (let i = int(c); i > 0; i--) { const p = s.indexOf(a as string, from); if (p < 0) break; s = s.slice(0, p) + b + s.slice(p + (a as string).length); from = p + (b as string).length } return s },
    startswith: (o, [s]) => (s instanceof Tuple ? s.v.some((x) => o.startsWith(x as string)) : o.startsWith(s as string)), endswith: (o, [s]) => (s instanceof Tuple ? s.v.some((x) => o.endsWith(x as string)) : o.endsWith(s as string)),
    find: (o, [s, i]) => BigInt(o.indexOf(s as string, i === undefined ? 0 : int(i))), rfind: (o, [s]) => BigInt(o.lastIndexOf(s as string)), index: (o, [s]) => { const i = o.indexOf(s as string); return i < 0 ? raise('ValueError', 'substring not found') : BigInt(i) },
    count: (o, [s]) => BigInt(s === '' ? o.length + 1 : o.split(s as string).length - 1),
    isdigit: (o) => /^\p{Nd}+$/u.test(o), isdecimal: (o) => /^\p{Nd}+$/u.test(o), isnumeric: (o) => /^\p{N}+$/u.test(o), isalpha: (o) => /^\p{L}+$/u.test(o), isalnum: (o) => /^[\p{L}\p{N}]+$/u.test(o), isspace: (o) => /^\s+$/.test(o), isupper: (o) => o !== o.toLowerCase() && o === o.toUpperCase(), islower: (o) => o !== o.toUpperCase() && o === o.toLowerCase(),
    ljust: (o, a) => pad(o, a, '<'), rjust: (o, a) => pad(o, a, '>'), center: (o, a) => pad(o, a, '^'), zfill: (o, [w]) => { const s = /^[+-]/.exec(o)?.[0] ?? ''; return s + o.slice(s.length).padStart(int(w) - s.length, '0') },
    format: (o, a, k) => { let i = 0; return o.replace(/\{\{|\}\}|\{([^{}:!]*)(?:!([rs]))?(?::([^{}]*))?\}/g, (m, name?: string, conv?: string, spec?: string) => { if (m === '{{') return '{'; if (m === '}}') return '}'; const [head, ...path] = name!.split('.'); let v = head === '' ? a[i++] : /^\d+$/.test(head) ? a[+head] : k[head]; if (v === undefined) return head && !/^\d+$/.test(head) ? raise('KeyError', head) : raise('IndexError', `Replacement index ${head || i - 1} out of range for positional args tuple`); for (const p of path) v = attr(v, p); if (conv === 'r') v = repr(v); return spec ? format(v, spec, str) : str(v) }) },
    encode: (o) => o, partition: (o, [s]) => { const i = o.indexOf(s as string); return new Tuple(i < 0 ? [o, '', ''] : [o.slice(0, i), s, o.slice(i + (s as string).length)]) },
  }
  const LIST: M<List> = {
    append: (o, [x]) => (o.v.push(x), null), extend: (o, [x]) => (o.v.push(...iter(x)), null), insert: (o, [i, x]) => (o.v.splice(int(i), 0, x), null),
    pop: (o, [i]) => { if (!o.v.length) return raise('IndexError', 'pop from empty list'); const k = i === undefined ? o.v.length - 1 : int(i) < 0 ? o.v.length + int(i) : int(i); return k < 0 || k >= o.v.length ? raise('IndexError', 'pop index out of range') : o.v.splice(k, 1)[0] },
    remove: (o, [x]) => { const i = o.v.findIndex((v) => same(v, x)); if (i < 0) return raise('ValueError', 'list.remove(x): x not in list'); o.v.splice(i, 1); return null },
    index: (o, [x]) => { const i = o.v.findIndex((v) => same(v, x)); return i < 0 ? raise('ValueError', `${repr(x)} is not in list`) : BigInt(i) },
    count: (o, [x]) => BigInt(o.v.filter((v) => same(v, x)).length), reverse: (o) => (o.v.reverse(), null), clear: (o) => ((o.v.length = 0), null), copy: (o) => new List([...o.v]),
    sort: (o, _, k) => { const s = sorted(o.v, k); o.v.splice(0, o.v.length, ...s); return null },
    popleft: (o) => (o.v.length ? o.v.shift()! : raise('IndexError', 'pop from an empty deque')), appendleft: (o, [x]) => (o.v.unshift(x), null),
  }
  const DICT: M<Dict> = {
    keys: (o) => new List([...o.m.values()].map(([k]) => k)), values: (o) => new List([...o.m.values()].map(([, v]) => v)), items: (o) => new List([...o.m.values()].map((p) => new Tuple([...p]))),
    get: (o, [k, d]) => o.m.get(key(k))?.[1] ?? d ?? null, pop: (o, [k, d]) => { const h = o.m.get(key(k)); if (!h) { if (d !== undefined) return d; throw new PyErr(mkErr(ERR.KeyError, [k])) } o.m.delete(key(k)); return h[1] },
    setdefault: (o, [k, d]) => { const h = o.m.get(key(k)); if (h) return h[1]; o.m.set(key(k), [k, d ?? null]); return d ?? null }, copy: (o) => dict(o.m.values()), clear: (o) => (o.m.clear(), null),
    update: (o, [x], k) => { if (x instanceof Dict) { for (const [kk, p] of x.m) o.counter ? o.m.set(kk, [p[0], bin('+', o.m.get(kk)?.[1] ?? 0n, p[1])]) : o.m.set(kk, p) } else if (x !== undefined) for (const p of iter(x)) { if (o.counter) o.m.set(key(p), [p, bin('+', o.m.get(key(p))?.[1] ?? 0n, 1n)]); else { const [a, b] = [...iter(p)]; o.m.set(key(a), [a, b]) } } for (const [kk, v] of Object.entries(k)) o.m.set('s' + kk, [kk, v]); return null },
    most_common: (o, [c]) => new List([...o.m.values()].sort((a, b) => Number(num(b[1]) as bigint) - Number(num(a[1]) as bigint)).slice(0, c === undefined ? undefined : int(c)).map((p) => new Tuple([...p]))),
  }
  const SET: M<PySet> = { add: (o, [x]) => (o.m.has(key(x)) || o.m.set(key(x), x), null), remove: (o, [x]) => { if (!o.m.delete(key(x))) throw new PyErr(mkErr(ERR.KeyError, [x])); return null }, discard: (o, [x]) => (o.m.delete(key(x)), null), union: (o, [x]) => bin('|', o, set(iter(x))), intersection: (o, [x]) => bin('&', o, set(iter(x))), difference: (o, [x]) => bin('-', o, set(iter(x))), issubset: (o, [x]) => [...o.m.keys()].every((k) => set(iter(x)).m.has(k)), update: (o, [x]) => { for (const v of iter(x)) if (!o.m.has(key(v))) o.m.set(key(v), v); return null }, copy: (o) => set(o.m.values()), clear: (o) => (o.m.clear(), null) }

  const print = (a: V[], k: Record<string, V>): V => {
    const text = a.map(str).join(k.sep === undefined || k.sep === null ? ' ' : (k.sep as string)) + (k.end === undefined || k.end === null ? '\n' : (k.end as string))
    const f = k.file
    if (f instanceof Obj && f.native === 'stderr') host.err(text)
    else if (f instanceof Obj && f.d.has('write')) call(f.d.get('write')!, [text])
    else host.out(text)
    return null
  }
  const FILE = new Cls('TextIOWrapper', null, new Map())
  const open = (a: V[], k: Record<string, V>): V => {
    const path = a[0] as string
    const mode = ((a[1] ?? k.mode ?? 'r') as string).replace(/[tb]/g, '')
    const o = new Obj(FILE)
    if (mode.startsWith('r')) {
      const text = host.read(path)
      if (text === null) return raise('FileNotFoundError', `[Errno 2] No such file or directory: ${quote(path)}`)
      let rest = text
      const line = () => { const m = /^[^\n]*\n?/.exec(rest)![0]; rest = rest.slice(m.length); return m }
      o.d.set('read', n('read', () => { const r = rest; rest = ''; return r })); o.d.set('readline', n('readline', line)); o.d.set('readlines', n('readlines', () => { const v: V[] = []; while (rest) v.push(line()); return new List(v) }))
      o.native = { *[Symbol.iterator]() { while (rest) yield line() } }
    } else {
      const buf = { path, text: mode.startsWith('a') ? (host.read(path) ?? '') : '' }
      if (!host.write(path, buf.text)) return raise('PermissionError', `[Errno 13] Permission denied: ${quote(path)}`)
      buffers.push(buf)
      o.d.set('write', n('write', ([s]) => { if (typeof s !== 'string') return raise('TypeError', `write() argument must be str, not ${typeName(s)}`); buf.text += s; return BigInt(s.length) }))
      o.d.set('writelines', n('writelines', ([v]) => { for (const s of iter(v)) buf.text += s; return null }))
      o.d.set('flush', n('flush', () => null))
    }
    o.d.set('close', n('close', () => (flush(), null)))
    return o
  }
  const flush = () => buffers.forEach((b) => host.write(b.path, b.text))

  const toInt = (a: V[]): V => {
    const [v, base] = a
    if (v === undefined) return 0n
    if (typeof v === 'number') return Number.isFinite(v) ? BigInt(Math.trunc(v)) : raise(Number.isNaN(v) ? 'ValueError' : 'OverflowError', Number.isNaN(v) ? 'cannot convert float NaN to integer' : 'cannot convert float infinity to integer')
    if (isNum(v)) return num(v)
    if (typeof v === 'string') {
      const s = v.trim().replace(/_/g, '')
      const b = base === undefined ? 10 : int(base)
      const m = /^([+-]?)(?:0[xX]|0[bB]|0[oO])?([0-9a-zA-Z]+)$/.exec(s)
      if (!m || (b === 10 && !/^[+-]?\d+$/.test(s)) || [...m[2]].some((c) => !(parseInt(c, 36) < (b || 16)))) return raise('ValueError', `invalid literal for int() with base ${b}: ${quote(v)}`)
      const x = [...m[2]].reduce((r, c) => r * BigInt(b) + BigInt(parseInt(c, 36)), 0n)
      return m[1] === '-' ? -x : x
    }
    return raise('TypeError', `int() argument must be a string, a bytes-like object or a real number, not '${typeName(v)}'`)
  }
  const round = (a: V[]): V => {
    const v = a[0]
    if (typeof v === 'bigint') return v
    const x = flo(v)
    const d = a[1] == null ? 0 : int(a[1])
    // 十进制展开正好在中间时取偶，否则按真实值的远近
    const exact = x.toFixed(Math.min(100, Math.max(0, d) + 25))
    const p = 10 ** d
    const lo = Math.floor(Math.abs(x) * p) / p
    const tie = /\.\d*5(0*)$/.test(exact) && new RegExp(`^-?\\d+\\.\\d{${Math.max(0, d)}}50*$`).test(exact)
    const r = tie ? (Math.round(lo * p) % 2 === 0 ? lo : Math.round(lo * p + 1) / p) * Math.sign(x) : Number(x.toFixed(Math.max(0, d)))
    return a[1] == null ? BigInt(r) : r
  }
  const pick = (name: string, sign: number) => (a: V[], k: Record<string, V>): V => {
    const all = a.length === 1 ? [...iter(a[0])] : a
    if (!all.length) return k.default !== undefined ? k.default : raise('ValueError', `${name}() iterable argument is empty`)
    const f = (x: V) => (k.key ? call(k.key, [x]) : x)
    let [best, bk] = [all[0], f(all[0])]
    for (const x of all.slice(1)) { const y = f(x); if (sign < 0 ? less(y, bk) : less(bk, y)) [best, bk] = [x, y] }
    return best
  }
  const TYPES: Record<string, (v: V) => boolean> = { int: (v) => typeof v === 'bigint' || typeof v === 'boolean', float: (v) => typeof v === 'number', str: (v) => typeof v === 'string', bool: (v) => typeof v === 'boolean', list: (v) => v instanceof List, tuple: (v) => v instanceof Tuple, dict: (v) => v instanceof Dict, set: (v) => v instanceof PySet }
  const isa = (v: V, t: V): boolean => (t instanceof Tuple ? t.v.some((x) => isa(v, x)) : t instanceof Native ? !!TYPES[t.name]?.(v) : t instanceof Cls && v instanceof Obj && subclass(v.cls, t))
  const BUILTIN: Record<string, V> = {
    print: n('print', print), range: n('range', range), len: n('len', ([v]) => BigInt(len(v))), str: n('str', ([v]) => (v === undefined ? '' : str(v))), repr: n('repr', ([v]) => repr(v)), int: n('int', (a) => toInt(a)),
    float: n('float', ([v]) => { if (v === undefined) return 0; if (typeof v === 'string') { const s = v.trim().toLowerCase(); const x = /^[+-]?inf(inity)?$/.test(s) ? (s[0] === '-' ? -Infinity : Infinity) : s === 'nan' ? NaN : /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s) ? Number(s) : null; return x === null ? raise('ValueError', `could not convert string to float: ${quote(v)}`) : x } return flo(v) }),
    bool: n('bool', ([v]) => truth(v ?? null)), list: n('list', ([v]) => new List(v === undefined ? [] : [...iter(v)])), tuple: n('tuple', ([v]) => new Tuple(v === undefined ? [] : [...iter(v)])), set: n('set', ([v]) => set(v === undefined ? [] : iter(v))),
    dict: n('dict', ([v], k) => { const d = v instanceof Dict ? dict(v.m.values()) : dict(v === undefined ? [] : [...iter(v)].map((p) => [...iter(p)] as [V, V])); for (const [a, b] of Object.entries(k)) d.m.set('s' + a, [a, b]); return d }),
    abs: n('abs', ([v]) => { const x = num(v); return x < 0 ? -x : x }), round: n('round', round), sum: n('sum', ([v, s]) => { let t: V = s ?? 0n; for (const x of iter(v)) t = bin('+', t, x); return t }), min: n('min', pick('min', -1)), max: n('max', pick('max', 1)),
    sorted: n('sorted', ([v], k) => new List(sorted([...iter(v)], k))), reversed: n('reversed', ([v]) => lazy('list_reverseiterator', [...iter(v)].reverse())), enumerate: n('enumerate', ([v, s], k) => { let i = BigInt(int(s ?? k.start ?? 0n)); return lazy('enumerate', [...iter(v)].map((x) => new Tuple([i++, x]))) }),
    zip: n('zip', (a) => { const all = a.map((v) => [...iter(v)]); return lazy('zip', Array.from({ length: Math.min(...all.map((x) => x.length)) }, (_, i) => new Tuple(all.map((x) => x[i])))) }), map: n('map', ([f, ...v]) => { const all = v.map((x) => [...iter(x)]); return lazy('map', Array.from({ length: Math.min(...all.map((x) => x.length)) }, (_, i) => call(f, all.map((x) => x[i])))) }), filter: n('filter', ([f, v]) => lazy('filter', [...iter(v)].filter((x) => truth(f === null ? x : call(f, [x]))))),
    any: n('any', ([v]) => { for (const x of iter(v)) if (truth(x)) return true; return false }), all: n('all', ([v]) => { for (const x of iter(v)) if (!truth(x)) return false; return true }),
    input: n('input', ([p]) => { if (p !== undefined) host.out(str(p)); if (!host.stdin.text) return raise('EOFError', 'EOF when reading a line'); const m = /^([^\n]*)\n?/.exec(host.stdin.text)!; host.stdin.text = host.stdin.text.slice(m[0].length); return m[1] }), open: n('open', open),
    ord: n('ord', ([c]) => BigInt((c as string).codePointAt(0)!)), chr: n('chr', ([c]) => String.fromCodePoint(int(c))), hex: n('hex', ([v]) => format(v, '#x', str)), bin: n('bin', ([v]) => format(v, '#b', str)), oct: n('oct', ([v]) => format(v, '#o', str)), pow: n('pow', ([a, b, m]) => { if (m === undefined) return bin('**', a, b); let [x, y, r] = [num(a) as bigint, num(b) as bigint, 1n]; const mod = num(m) as bigint; x %= mod; while (y > 0n) { if (y & 1n) r = (r * x) % mod; x = (x * x) % mod; y >>= 1n } return r }), divmod: n('divmod', ([a, b]) => new Tuple([bin('//', a, b), bin('%', a, b)])),
    isinstance: n('isinstance', ([v, t]) => isa(v, t)), type: n('type', ([v]) => (v instanceof Obj ? v.cls : new Cls(typeName(v), null, new Map()))), id: n('id', ([v]) => BigInt(typeof v === 'object' && v ? 0x7f3a00000000 + ident(v) * 144 : 11754152)), hash: n('hash', ([v]) => BigInt([...key(v)].reduce((h, c) => (h * 1000003 + c.charCodeAt(0)) >>> 0, 7))),
    format: n('format', ([v, s]) => format(v, (s as string) ?? '', str)), iter: n('iter', ([v]) => lazy('iterator', (function* () { yield* iter(v) })())), next: n('next', ([v, d]) => { const o = v as Obj; const it = (o.native as Iterator<V> & Iterable<V>); const g = typeof it.next === 'function' ? it : ((o.native = it[Symbol.iterator]() as unknown), o.native as Iterator<V>); const r = g.next(); return r.done ? (d !== undefined ? d : raise('StopIteration', '')) : r.value }), hasattr: n('hasattr', ([o, a]) => { try { attr(o, a as string); return true } catch { return false } }), getattr: n('getattr', ([o, a, d]) => { try { return attr(o, a as string) } catch (e) { if (d !== undefined) return d; throw e } }), exit: n('exit', ([c]) => { throw new PyExit(c === undefined ? 0 : int(c)) }), quit: n('quit', () => { throw new PyExit(0) }),
    __name__: '__main__', object: new Cls('object', null, new Map()),
  }
  const fl = (name: string, f: (...x: number[]) => number) => n(name, (a) => { const r = f(...a.map(flo)); return Number.isNaN(r) && !a.some((x) => Number.isNaN(Number(x))) ? raise('ValueError', 'math domain error') : r })
  const whole = (name: string, f: (x: number) => number) => n(name, ([v]) => (typeof v === 'bigint' ? v : BigInt(f(flo(v)))))
  const big = (x: V) => num(x) as bigint
  const gcd = (a: bigint, b: bigint): bigint => (b ? gcd(b, a % b) : a < 0n ? -a : a)
  const comb = (a: bigint, k: bigint) => { if (k < 0n || k > a) return 0n; let r = 1n; for (let i = 0n; i < k; i++) r = (r * (a - i)) / (i + 1n); return r }
  const perms = (v: V[], r: number): V[][] => (r ? v.flatMap((x, i) => perms([...v.slice(0, i), ...v.slice(i + 1)], r - 1).map((p) => [x, ...p])) : [[]])
  const combs = (v: V[], r: number): V[][] => (r ? v.flatMap((x, i) => combs(v.slice(i + 1), r - 1).map((p) => [x, ...p])) : [[]])
  const local = (t: number) => new Date(t * 1000 + 8 * 3600000).toISOString()
  const mean = (v: V) => { const a = [...iter(v)].map(flo); return a.length ? a.reduce((x, y) => x + y, 0) / a.length : raise('ValueError', 'mean requires at least one data point') }
  const MODS: Record<string, () => Record<string, V>> = {
    math: () => ({ pi: Math.PI, e: Math.E, tau: Math.PI * 2, inf: Infinity, nan: NaN, sqrt: fl('sqrt', Math.sqrt), sin: fl('sin', Math.sin), cos: fl('cos', Math.cos), tan: fl('tan', Math.tan), asin: fl('asin', Math.asin), acos: fl('acos', Math.acos), atan: fl('atan', Math.atan), atan2: fl('atan2', Math.atan2), exp: fl('exp', Math.exp), log: n('log', ([x, b]) => { const v = flo(x); if (v <= 0) return raise('ValueError', 'math domain error'); return b === undefined ? Math.log(v) : Math.log(v) / Math.log(flo(b)) }), log2: fl('log2', Math.log2), log10: fl('log10', Math.log10), pow: fl('pow', Math.pow), hypot: fl('hypot', Math.hypot), fabs: fl('fabs', Math.abs), degrees: fl('degrees', (x) => (x * 180) / Math.PI), radians: fl('radians', (x) => (x * Math.PI) / 180), floor: whole('floor', Math.floor), ceil: whole('ceil', Math.ceil), trunc: whole('trunc', Math.trunc), gcd: n('gcd', (a) => a.map(big).reduce(gcd, 0n)), lcm: n('lcm', (a) => a.map(big).reduce((x, y) => (x / gcd(x, y)) * y, 1n)), factorial: n('factorial', ([v]) => { if (big(v) < 0n) return raise('ValueError', 'factorial() not defined for negative values'); let r = 1n; for (let i = 2n; i <= big(v); i++) r *= i; return r }), comb: n('comb', ([a, b]) => comb(big(a), big(b))), isqrt: n('isqrt', ([v]) => { let x = BigInt(Math.floor(Math.sqrt(Number(big(v))))); while (x * x > big(v)) x--; while ((x + 1n) * (x + 1n) <= big(v)) x++; return x }), isclose: n('isclose', ([a, b], k) => Math.abs(flo(a) - flo(b)) <= Math.max((k.rel_tol === undefined ? 1e-9 : flo(k.rel_tol)) * Math.max(Math.abs(flo(a)), Math.abs(flo(b))), k.abs_tol === undefined ? 0 : flo(k.abs_tol))), fsum: n('fsum', ([v]) => [...iter(v)].map(flo).reduce((a, b) => a + b, 0)), isnan: n('isnan', ([v]) => Number.isNaN(flo(v))), isinf: n('isinf', ([v]) => Math.abs(flo(v)) === Infinity) }),
    random: () => ({ seed: n('seed', ([s]) => { rng = new MT(s == null ? BigInt(Math.floor(host.time())) : typeof s === 'bigint' ? s : BigInt([...str(s)].reduce((h, c) => (h * 131 + c.charCodeAt(0)) >>> 0, 7))); return null }), random: n('random', () => rng.random()), randint: n('randint', ([a, b]) => big(a) + rng.below(big(b) - big(a) + 1n)), randrange: n('randrange', ([a, b, c]) => (b === undefined ? rng.below(big(a)) : big(a) + rng.below((big(b) - big(a) + (c === undefined ? 0n : big(c) - 1n)) / (c === undefined ? 1n : big(c))) * (c === undefined ? 1n : big(c)))), uniform: n('uniform', ([a, b]) => flo(a) + (flo(b) - flo(a)) * rng.random()), choice: n('choice', ([v]) => { const a = [...iter(v)]; return a.length ? a[Number(rng.below(BigInt(a.length)))] : raise('IndexError', 'Cannot choose from an empty sequence') }), shuffle: n('shuffle', ([v]) => { const a = (v as List).v; for (let i = a.length - 1; i > 0; i--) { const j = Number(rng.below(BigInt(i + 1))); [a[i], a[j]] = [a[j], a[i]] } return null }), sample: n('sample', ([v, k]) => { const a = [...iter(v)]; const out: V[] = []; for (let i = 0; i < int(k); i++) { const j = Number(rng.below(BigInt(a.length - i))); out.push(a[j]); a[j] = a[a.length - i - 1] } return new List(out) }), gauss: n('gauss', ([m, s]) => { let z = rng.gauss; rng.gauss = null; if (z === null) { const x = rng.random() * 2 * Math.PI; const g = Math.sqrt(-2 * Math.log(1 - rng.random())); z = Math.cos(x) * g; rng.gauss = Math.sin(x) * g } return flo(m ?? 0) + z * flo(s ?? 1) }) }),
    time: () => ({ time: n('time', () => host.time()), perf_counter: n('perf_counter', () => host.time() % 100000), sleep: n('sleep', ([s]) => (host.sleep(flo(s)), null)), strftime: n('strftime', ([f]) => { const d = local(host.time()); return (f as string).replace(/%([YmdHMS])/g, (_, c) => ({ Y: d.slice(0, 4), m: d.slice(5, 7), d: d.slice(8, 10), H: d.slice(11, 13), M: d.slice(14, 16), S: d.slice(17, 19) })[c as 'Y']) }) }),
    sys: () => ({ argv: new List(host.argv), exit: n('exit', ([c]) => { if (typeof c === 'string') { host.err(c + '\n'); throw new PyExit(1) } throw new PyExit(c == null ? 0 : int(c)) }), version: '3.12.4 (main, Jun 28 2026, 10:12:07) [GCC 13.2.0]', platform: 'linux', stderr: Object.assign(new Obj(FILE), { native: 'stderr', d: new Map([['write', n('write', ([s]) => (host.err(s as string), null))]]) }), stdout: Object.assign(new Obj(FILE), { d: new Map([['write', n('write', ([s]) => (host.out(s as string), null))], ['flush', n('flush', () => null)]]) }), stdin: Object.assign(new Obj(FILE), { native: { *[Symbol.iterator]() { while (host.stdin.text) { const m = /^[^\n]*\n?/.exec(host.stdin.text)![0]; host.stdin.text = host.stdin.text.slice(m.length); yield m } } }, d: new Map([['read', n('read', () => { const t = host.stdin.text; host.stdin.text = ''; return t })]]) }), maxsize: 9223372036854775807n, setrecursionlimit: n('setrecursionlimit', () => null) }),
    os: () => ({ environ: dict(Object.entries(host.env)), getenv: n('getenv', ([k, d]) => host.env[k as string] ?? d ?? null), getcwd: n('getcwd', () => host.env.PWD), cpu_count: n('cpu_count', () => BigInt(host.env.SLURM_CPUS_ON_NODE ?? 2)), path: new Mod('os.path', { exists: n('exists', ([p]) => host.exists(p as string)), join: n('join', (a) => a.join('/')), basename: n('basename', ([p]) => (p as string).split('/').pop()!) }) }),
    collections: () => ({ Counter: n('Counter', ([v]) => { const d = new Dict(); d.counter = true; if (v !== undefined) DICT.update(d, [v], {}); d.m = new Map([...d.m].sort((a, b) => Number(b[1][1] as bigint) - Number(a[1][1] as bigint))); return d }), defaultdict: n('defaultdict', ([f]) => { const d = new Dict(); d.fallback = () => call(f, []); return d }), deque: n('deque', ([v]) => new List(v === undefined ? [] : [...iter(v)])) }),
    itertools: () => ({ permutations: n('permutations', ([v, r]) => { const a = [...iter(v)]; return lazy('permutations', perms(a, r === undefined ? a.length : int(r)).map((x) => new Tuple(x))) }), combinations: n('combinations', ([v, r]) => lazy('combinations', combs([...iter(v)], int(r)).map((x) => new Tuple(x)))), product: n('product', (a, k) => { const all = Array.from({ length: k.repeat === undefined ? 1 : int(k.repeat) }, () => a.map((v) => [...iter(v)])).flat(); return lazy('product', all.reduce<V[][]>((r, v) => r.flatMap((p) => v.map((x) => [...p, x])), [[]]).map((x) => new Tuple(x))) }), chain: n('chain', (a) => lazy('chain', a.flatMap((v) => [...iter(v)]))), accumulate: n('accumulate', ([v]) => { let t: V = null; return lazy('accumulate', [...iter(v)].map((x, i) => (t = i ? bin('+', t, x) : x))) }), count: n('count', ([s, d]) => lazy('count', (function* () { for (let i: V = s ?? 0n; ; i = bin('+', i, d ?? 1n)) yield i })())) }),
    statistics: () => ({ mean: n('mean', ([v]) => mean(v)), median: n('median', ([v]) => { const a = [...iter(v)].map(flo).sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }), stdev: n('stdev', ([v]) => { const a = [...iter(v)].map(flo); const m = mean(v) as number; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)) }), pstdev: n('pstdev', ([v]) => { const a = [...iter(v)].map(flo); const m = mean(v) as number; return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / a.length) }) }),
    functools: () => ({ reduce: n('reduce', ([f, v, s]) => { const a = [...iter(v)]; let t: V = s ?? a.shift() ?? null; for (const x of a) t = call(f, [t, x]); return t }) }),
    string: () => ({ ascii_lowercase: 'abcdefghijklmnopqrstuvwxyz', ascii_uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', ascii_letters: 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ', punctuation: '!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~' }),
    typing: () => Object.fromEntries(['List', 'Dict', 'Tuple', 'Optional', 'Any', 'Set'].map((x) => [x, dict([])])),
    json: () => ({ dumps: n('dumps', ([v], k) => { const go = (x: V): unknown => (x instanceof List || x instanceof Tuple ? x.v.map(go) : x instanceof Dict ? Object.fromEntries([...x.m.values()].map(([a, b]) => [str(a), go(b)])) : typeof x === 'bigint' ? Number(x) : x); const s = JSON.stringify(go(v), null, k.indent === undefined ? undefined : int(k.indent)); return k.indent === undefined ? s.replace(/("(?:\\.|[^"\\])*")|([:,])/g, (_, q, c) => q ?? c + ' ') : s }), loads: n('loads', ([s]) => { const go = (x: unknown): V => (Array.isArray(x) ? new List(x.map(go)) : x && typeof x === 'object' ? dict(Object.entries(x).map(([k, v]) => [k, go(v)])) : typeof x === 'number' && Number.isInteger(x) ? BigInt(x) : (x as V)); try { return go(JSON.parse(s as string)) } catch { return raise('ValueError', 'Expecting value: line 1 column 1 (char 0)') } }) }),
  }
  const load = (name: string): Mod => {
    const got = mods.get(name)
    if (got) return got
    if (MODS[name]) { const m = new Mod(name, MODS[name]()); mods.set(name, m); return m }
    const text = host.load(name)
    if (text === null) return raise('ModuleNotFoundError', `No module named '${name.split('.')[0]}'`)
    const s = env(null, '<module>'); s.vars.set('__name__', name)
    run(new Parser(lex(text)).program(), s)
    const m = new Mod(name, Object.fromEntries(s.vars)); mods.set(name, m)
    return m
  }

  const run = (b: Stmt[], e: Env): void => { for (const s of b) step(s, e) }
  const step = (s: Stmt, e: Env): void => {
    try {
      exec(s, e)
    } catch (err) {
      const last = (err as PyErr).trace?.at(-1)
      if (err instanceof PyErr && (!last || last[1] !== e.fn || err.trace.length === 0)) err.trace.push([s.l, e.fn])
      throw err
    }
  }
  const loop = (b: Stmt[], e: Env): boolean => { try { run(b, e) } catch (x) { if (x instanceof Stop && x.k === 'break') return true; if (!(x instanceof Stop && x.k === 'continue')) throw x } return false }
  const exec = (s: Stmt, e: Env): void => {
    if (++steps > STEPS || ((steps & 1023) === 0 && Date.now() > deadline)) throw new PyExit(137)
    switch (s.k) {
      case 'expr': ev(s.e, e); return
      case 'set': { const v = ev(s.e, e); for (const t of s.t) assign(t, v, e); return }
      case 'aug': { const a = ev(s.t, e); const b = ev(s.e, e); if (s.op === '+' && a instanceof List) { a.v.push(...iter(b)); return } if (a instanceof PySet && s.op === '|') { SET.update(a, [b], {}); return } assign(s.t, bin(s.op, a, b), e); return }
      case 'if': for (const [c, b] of s.arms) if (truth(ev(c, e))) return run(b, e); return run(s.other, e)
      case 'while': while (truth(ev(s.c, e))) if (loop(s.b, e)) return; return run(s.other, e)
      case 'for': for (const v of iter(ev(s.it, e))) { assign(s.t, v, e); if (loop(s.b, e)) return } return run(s.other, e)
      case 'def': { const f = new Fn(s.n, defaults(s.p, e), s.b, e); e.vars.set(s.n, f); return }
      case 'class': { const base = s.base ? ev(s.base, e) : null; const c = env(e, s.n); run(s.b, c); e.vars.set(s.n, new Cls(s.n, base instanceof Cls && base.name !== 'object' ? base : null, c.vars)); return }
      case 'ret': throw new Stop('return', s.e ? ev(s.e, e) : null)
      case 'jump': throw new Stop(s.to)
      case 'pass': return
      case 'scope': s.n.forEach((x) => (s.w === 'global' ? e.globals : e.nonlocal).add(x)); return
      case 'del': for (const t of s.t) { if (t.k === 'name') { if (!e.vars.delete(t.v)) raise('NameError', `name '${t.v}' is not defined`) } else if (t.k === 'idx') { const o = ev(t.a, e); if (o instanceof Dict) DICT.pop(o, [ev(t.i, e)], {}); else if (o instanceof List && t.i.k === 'slice') { const ix = new Set(cut(o.v, t.i, e)); o.v = o.v.filter((_, i) => !ix.has(i)) } else if (o instanceof List) o.v.splice(at(o.v, ev(t.i, e), 'list'), 1) } } return
      case 'assert': if (!truth(ev(s.e, e))) throw new PyErr(mkErr(ERR.AssertionError, s.m ? [ev(s.m, e)] : [])); return
      case 'raise': { if (!s.e) { const cur = e.vars.get('__exc') ?? top.vars.get('__exc'); if (cur instanceof Obj) throw new PyErr(cur); return raise('RuntimeError', 'No active exception to reraise') } const v = ev(s.e, e); const o = v instanceof Cls ? call(v, []) : v; if (!(o instanceof Obj) || !subclass(o.cls, ERR.BaseException)) return raise('TypeError', 'exceptions must derive from BaseException'); throw new PyErr(o) }
      case 'try':
        try {
          try { run(s.b, e) } catch (x) {
            if (!(x instanceof PyErr)) throw x
            const h = s.h.find((c) => !c.t || isa(x.obj, ev(c.t, e)))
            if (!h) throw x
            if (h.n) e.vars.set(h.n, x.obj)
            top.vars.set('__exc', x.obj)
            run(h.b, e)
            return
          }
          run(s.other, e)
        } finally { run(s.fin, e) }
        return
      case 'with': { const o = ev(s.e, e); const v = o instanceof Obj && findAttr(o.cls, '__enter__') ? method(o, '__enter__') : o; if (s.t) assign(s.t, v, e); try { run(s.b, e) } finally { if (o instanceof Obj && o.d.has('close')) call(o.d.get('close')!, []); else if (o instanceof Obj && findAttr(o.cls, '__exit__')) method(o, '__exit__', [null, null, null]) } return }
      case 'import': for (const [m, as] of s.n) { const mod = load(m); e.vars.set(as === m ? m.split('.')[0] : as, as === m && m.includes('.') ? load(m.split('.')[0]) : mod) } return
      case 'from': { const m = load(s.m); for (const [x, as] of s.n) { if (x === '*') { for (const [k, v] of Object.entries(m.d)) if (!k.startsWith('_')) e.vars.set(k, v) } else e.vars.set(as, x in m.d ? m.d[x] : raise('ImportError', `cannot import name '${x}' from '${s.m}'`)) } return }
    }
  }

  RANGE.d.set('__repr__', new Fn('__repr__', [{ name: 'self' }], { k: 'attr', a: { k: 'name', v: 'self', l: 0 }, n: '__text' }, top))
  try {
    run(new Parser(lex(src)).program(), top)
    flush()
    return 0
  } catch (e) {
    flush()
    if (e instanceof PyExit) { if (e.code === 137) host.err('Killed\n'); return e.code }
    if (e instanceof Bad) {
      const l = lines[e.line - 1] ?? ''
      host.err(`  File "${file}", line ${e.line}\n    ${l.trim()}\n${e.kind}: ${e.msg}\n`)
      return 1
    }
    if (e instanceof Stop) { host.err(`  File "${file}"\nSyntaxError: '${e.k}' outside ${e.k === 'return' ? 'function' : 'loop'}\n`); return 1 }
    if (!(e instanceof PyErr)) { if (e instanceof RangeError) { host.err('RecursionError: maximum recursion depth exceeded\n'); return 1 } throw e }
    const text = str(e.obj)
    host.err(`Traceback (most recent call last):\n${[...e.trace].reverse().map(([l, f]) => `  File "${file}", line ${l}, in ${f}\n    ${(lines[l - 1] ?? '').trim()}\n`).join('')}${e.obj.cls.name}${text ? ': ' + text : ''}\n`)
    return 1
  }
}
/** 两个名字只差一个字母，或者两个字母敲反了，用来猜打错的变量名 */
function dist(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 9
  let i = 0
  while (a[i] && a[i] === b[i]) i++
  const [x, y] = [a.slice(i), b.slice(i)]
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2)) ? 1 : 9
}
