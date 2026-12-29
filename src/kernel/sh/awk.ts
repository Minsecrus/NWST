// awk 的常用子集：模式与动作、字段、变量与数组、控制流、printf 与字符串函数
import { sprintf } from './fmt'
import type { Ctx } from './shell'
import { CmdError, defs, inputs, lines, posixRegex } from './util'

type Val = string | number
type Expr =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 're'; v: RegExp }
  | { t: 'var'; name: string }
  | { t: 'idx'; name: string; key: Expr[] }
  | { t: 'field'; e: Expr }
  | { t: 'un'; op: string; e: Expr }
  | { t: 'inc'; op: string; pre: boolean; e: Expr }
  | { t: 'bin'; op: string; a: Expr; b: Expr }
  | { t: 'set'; op: string; a: Expr; b: Expr }
  | { t: 'if'; c: Expr; a: Expr; b: Expr }
  | { t: 'in'; key: Expr; name: string }
  | { t: 'call'; name: string; args: Expr[] }
type Stmt =
  | { t: 'expr'; e: Expr }
  | { t: 'print'; fmt: boolean; args: Expr[]; to?: { append: boolean; file: Expr } }
  | { t: 'if'; c: Expr; a: Stmt; b?: Stmt }
  | { t: 'while'; c: Expr; body: Stmt; first: boolean }
  | { t: 'for'; init?: Stmt; c?: Expr; step?: Stmt; body: Stmt }
  | { t: 'each'; name: string; arr: string; body: Stmt }
  | { t: 'block'; list: Stmt[] }
  | { t: 'delete'; name: string; key?: Expr[] }
  | { t: 'jump'; how: 'next' | 'exit' | 'break' | 'continue'; e?: Expr }
interface Rule {
  when: 'BEGIN' | 'END' | Expr[] | null
  body: Stmt | null
  on: boolean
}
type Tok = { t: 'num' | 'str' | 're' | 'id' | 'func' | 'op' | 'nl' | 'end'; v: string }

const KEY = new Set(['BEGIN', 'END', 'if', 'else', 'while', 'do', 'for', 'in', 'print', 'printf', 'next', 'exit', 'break', 'continue', 'delete'])
const FUNCS = new Set(['length', 'substr', 'index', 'split', 'tolower', 'toupper', 'int', 'sqrt', 'log', 'exp', 'sin', 'cos', 'atan2', 'rand', 'srand', 'sprintf', 'gsub', 'sub', 'match'])

function lex(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const s = src.slice(i)
    let m: RegExpExecArray | null
    if ((m = /^(?:[ \t\r]+|\\\n|#[^\n]*)/.exec(s))) i += m[0].length
    else if (s[0] === '\n') out.push({ t: 'nl', v: (i++, '\n') })
    else if ((m = /^(?:\d+\.?\d*(?:[eE][-+]?\d+)?|\.\d+)/.exec(s))) {
      out.push({ t: 'num', v: m[0] })
      i += m[0].length
    } else if ((m = /^"((?:\\.|[^"\\])*)"/s.exec(s))) {
      out.push({ t: 'str', v: m[1].replace(/\\(.)/g, (all, c: string) => ({ n: '\n', t: '\t', '\\': '\\', '"': '"', '/': '/', r: '\r' })[c] ?? all) })
      i += m[0].length
    } else if (s[0] === '/' && !(out.length && (['num', 'str', 'id'].includes(out[out.length - 1].t) || [')', ']', '$'].includes(out[out.length - 1].v))) && (m = /^\/((?:\\.|\[[^\]]*\]|[^/\\\n])*)\//.exec(s))) {
      out.push({ t: 're', v: m[1] })
      i += m[0].length
    } else if ((m = /^[A-Za-z_]\w*/.exec(s))) {
      out.push({ t: FUNCS.has(m[0]) ? 'func' : KEY.has(m[0]) ? 'op' : 'id', v: m[0] })
      i += m[0].length
    } else if ((m = /^(?:&&|\|\||\+\+|--|[-+*/%^=!<>]=|>>|!~|[-+*/%^=!<>~?:,;{}()[\]$|])/.exec(s))) {
      out.push({ t: 'op', v: m[0] })
      i += m[0].length
    } else throw new CmdError(`syntax error at source line 1\n context is\n\t >>> ${s.slice(0, 20)} <<<`, 2)
  }
  out.push({ t: 'end', v: '' })
  return out
}

function parse(src: string): Rule[] {
  const toks = lex(src)
  let p = 0
  const is = (...v: string[]) => toks[p].t === 'op' && v.includes(toks[p].v)
  const eat = (v: string) => (is(v) ? (p++, true) : false)
  const fail = (): never => {
    throw new CmdError(`syntax error at source line 1\n context is\n\t${toks.slice(Math.max(0, p - 4), p).map((t) => t.v).join(' ')} >>> ${toks[p].v || '<end of program>'} <<<`, 2)
  }
  const need = (v: string) => eat(v) || fail()
  const skip = () => {
    while (toks[p].t === 'nl' || is(';')) p++
  }
  const nls = () => {
    while (toks[p].t === 'nl') p++
  }
  const lvalue = (e: Expr) => e.t === 'var' || e.t === 'idx' || e.t === 'field'

  const primary = (): Expr => {
    const t = toks[p]
    if (t.t === 'num') return p++, { t: 'num', v: Number(t.v) }
    if (t.t === 'str') return p++, { t: 'str', v: t.v }
    if (t.t === 're') return p++, { t: 're', v: posixRegex(t.v.replace(/\\\//g, '/'), true) }
    if (t.t === 'func') {
      p++
      const args: Expr[] = []
      if (eat('(')) {
        while (!is(')')) {
          args.push(expr())
          if (!eat(',')) break
          nls()
        }
        need(')')
      }
      return { t: 'call', name: t.v, args }
    }
    if (t.t === 'id') {
      p++
      if (eat('[')) {
        const key = [expr()]
        while (eat(',')) key.push(expr())
        need(']')
        return { t: 'idx', name: t.v, key }
      }
      return { t: 'var', name: t.v }
    }
    if (eat('(')) {
      const e = expr()
      need(')')
      return e
    }
    if (eat('$')) return { t: 'field', e: is('++', '--') ? unary() : primary() }
    return fail()
  }
  const postfix = (): Expr => {
    const e = primary()
    if (lvalue(e) && is('++', '--')) return { t: 'inc', op: toks[p++].v, pre: false, e }
    return e
  }
  const power = (): Expr => {
    const a = postfix()
    return eat('^') ? { t: 'bin', op: '^', a, b: unary() } : a
  }
  const unary = (): Expr => {
    if (is('!', '-', '+')) return { t: 'un', op: toks[p++].v, e: unary() }
    if (is('++', '--')) return { t: 'inc', op: toks[p++].v, pre: true, e: primary() }
    return power()
  }
  const left = (next: () => Expr, ...ops: string[]) => (): Expr => {
    let a = next()
    while (is(...ops)) a = { t: 'bin', op: toks[p++].v, a, b: (nls(), next()) }
    return a
  }
  const mul = left(unary, '*', '/', '%')
  const add = left(mul, '+', '-')
  const concat = (): Expr => {
    let a = add()
    while (['num', 'str', 'id', 'func'].includes(toks[p].t) || is('$', '(', '!', '-', '+', '++', '--')) a = { t: 'bin', op: ' ', a, b: add() }
    return a
  }
  let noGt = false
  const compare = (): Expr => {
    const a = concat()
    if (is('<', '<=', '==', '!=', '>=') || (!noGt && is('>'))) return { t: 'bin', op: toks[p++].v, a, b: concat() }
    return a
  }
  const match = left(compare, '~', '!~')
  const member = (): Expr => {
    let a = match()
    while (eat('in')) a = { t: 'in', key: a, name: toks[p++].v }
    return a
  }
  const and = left(member, '&&')
  const or = left(and, '||')
  const expr = (): Expr => {
    const a = or()
    if (eat('?')) {
      const x = expr()
      need(':')
      return { t: 'if', c: a, a: x, b: expr() }
    }
    if (is('=', '+=', '-=', '*=', '/=', '%=', '^=')) {
      if (!lvalue(a)) fail()
      return { t: 'set', op: toks[p++].v, a, b: expr() }
    }
    return a
  }

  const simple = (): Stmt => {
    if (is('print', 'printf')) {
      const fmt = toks[p++].v === 'printf'
      const args: Expr[] = []
      const keep = noGt
      noGt = true
      // print (a, b) 的括号包住整个参数表时单独处理
      let depth = 0
      let close = p
      if (is('(')) for (; toks[close].t !== 'end'; close++) if (toks[close].t === 'op' && (toks[close].v === '(' ? ++depth : toks[close].v === ')' ? !--depth : false) && !depth) break
      const after = toks[close + 1]
      const wrapped = is('(') && (!after || after.t === 'nl' || after.t === 'end' || (after.t === 'op' && [';', '}', '>', '>>'].includes(after.v)))
      if (wrapped) p++
      if (wrapped) noGt = false
      while (toks[p].t !== 'nl' && toks[p].t !== 'end' && !is(';', '}', '>', '>>', '|', ')')) {
        args.push(expr())
        if (!eat(',')) break
        nls()
      }
      if (wrapped) need(')')
      noGt = keep
      if (is('>', '>>')) {
        const append = toks[p++].v === '>>'
        return { t: 'print', fmt, args, to: { append, file: concat() } }
      }
      return { t: 'print', fmt, args }
    }
    if (eat('delete')) {
      const name = toks[p++].v
      if (!eat('[')) return { t: 'delete', name }
      const key = [expr()]
      while (eat(',')) key.push(expr())
      need(']')
      return { t: 'delete', name, key }
    }
    return { t: 'expr', e: expr() }
  }
  const stmt = (): Stmt => {
    skip()
    if (is('{')) return block()
    if (eat('if')) {
      need('(')
      const c = expr()
      need(')')
      const a = stmt()
      const back = p
      skip()
      if (eat('else')) return { t: 'if', c, a, b: stmt() }
      p = back
      return { t: 'if', c, a }
    }
    if (eat('while')) {
      need('(')
      const c = expr()
      need(')')
      return { t: 'while', c, body: stmt(), first: false }
    }
    if (eat('do')) {
      const body = stmt()
      skip()
      need('while')
      need('(')
      const c = expr()
      need(')')
      return { t: 'while', c, body, first: true }
    }
    if (eat('for')) {
      need('(')
      if (toks[p].t === 'id' && toks[p + 1].v === 'in' && toks[p + 3]?.v === ')') {
        const [name, arr] = [toks[p].v, toks[p + 2].v]
        p += 4
        return { t: 'each', name, arr, body: stmt() }
      }
      const init = is(';') ? undefined : simple()
      need(';')
      const c = is(';') ? undefined : expr()
      need(';')
      const step = is(')') ? undefined : simple()
      need(')')
      return { t: 'for', init, c, step, body: stmt() }
    }
    for (const how of ['next', 'exit', 'break', 'continue'] as const)
      if (eat(how)) return { t: 'jump', how, e: how === 'exit' && !is(';', '}') && toks[p].t !== 'nl' && toks[p].t !== 'end' ? expr() : undefined }
    return simple()
  }
  const block = (): Stmt => {
    need('{')
    const list: Stmt[] = []
    for (;;) {
      skip()
      if (eat('}')) return { t: 'block', list }
      if (toks[p].t === 'end') fail()
      list.push(stmt())
      if (!is(';', '}') && toks[p].t !== 'nl') fail()
    }
  }

  const rules: Rule[] = []
  for (;;) {
    skip()
    if (toks[p].t === 'end') break
    let when: Rule['when'] = null
    if (is('BEGIN', 'END')) when = toks[p++].v as 'BEGIN' | 'END'
    else if (!is('{')) {
      when = [expr()]
      if (eat(',')) when.push((nls(), expr()))
    }
    rules.push({ when, body: is('{') ? block() : null, on: false })
    if (typeof when === 'string' && !rules[rules.length - 1].body) fail()
  }
  return rules
}

class Jump {
  constructor(public how: 'next' | 'exit' | 'break' | 'continue') {}
}

function awk(c: Ctx) {
  const args = [...c.args]
  const vars: Record<string, Val> = { FS: ' ', OFS: ' ', ORS: '\n', RS: '\n', NR: 0, FNR: 0, NF: 0, SUBSEP: '\x1c', FILENAME: '', OFMT: '%.6g', RSTART: 0, RLENGTH: -1 }
  const esc = (s: string) => s.replace(/\\t/g, '\t').replace(/\\n/g, '\n')
  let program: string | undefined
  while (args.length && /^-./.test(args[0])) {
    const a = args.shift()!
    const val = (what: string) => {
      const v = a.length > 2 ? a.slice(2) : args.shift()
      if (v === undefined) throw new CmdError(`no ${what} given`, 2)
      return v
    }
    if (a === '--') break
    else if (a.startsWith('-F')) vars.FS = esc(val('field separator')).replace(/^t$/, '\t')
    else if (a.startsWith('-v')) {
      const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(val('variable'))
      if (!m) throw new CmdError('invalid -v argument', 2)
      vars[m[1]] = esc(m[2])
    } else if (a.startsWith('-f')) program = (program ?? '') + c.sh.vfs.read(c.sh.path(val('program file')))
    else throw new CmdError(`unknown option ${a} ignored`, 2)
  }
  program ??= args.shift()
  if (program === undefined) {
    c.err("usage: awk [-F fs][-v var=value][prog | -f progfile][file ...]")
    return 2
  }
  const rules = parse(program)
  const arrays: Record<string, Map<string, Val>> = {}
  let rec = ''
  let fields: string[] = []
  let code = 0
  let steps = 0
  const files = new Map<string, string>()

  const looks = (s: string) => /^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?\s*$/.test(s)
  const num = (v: Val) => (typeof v === 'number' ? v : Number(/^\s*[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/.exec(v)?.[0] ?? 0))
  const str = (v: Val) => (typeof v === 'string' ? v : Number.isInteger(v) ? String(v) : Number.isFinite(v) ? sprintf('%.6g', [v]) : Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf')
  const splitBy = (s: string, fs: string) => {
    if (s === '') return []
    if (fs === ' ') return s.trim().split(/\s+/).filter(Boolean)
    if (fs === '') return [...s]
    return s.split(fs.length === 1 && fs !== '\\' ? fs : posixRegex(fs, true))
  }
  const setRec = (s: string) => {
    rec = s
    fields = splitBy(s, str(vars.FS))
    vars.NF = fields.length
  }
  const rebuild = () => {
    vars.NF = fields.length
    rec = fields.join(str(vars.OFS))
  }
  const arr = (n: string) => (arrays[n] ??= new Map())
  const keyOf = (k: Expr[]) => k.map((e) => str(ev(e))).join(str(vars.SUBSEP))
  // 从输入来的、看起来像数字的字符串，比较时按数字算
  const fromInput = (e: Expr) => e.t === 'field' || e.t === 'var' || e.t === 'idx'
  const truth = (e: Expr): boolean => {
    if (e.t === 're') return e.v.test(rec)
    const v = ev(e)
    return typeof v === 'number' ? v !== 0 : fromInput(e) && looks(v) ? Number(v) !== 0 : v !== ''
  }
  const assign = (l: Expr, v: Val): Val => {
    if (l.t === 'var') {
      vars[l.name] = v
      if (l.name === 'NF') {
        fields.length = Math.max(0, num(v))
        fields = Array.from(fields, (x) => x ?? '')
        rebuild()
      }
    } else if (l.t === 'idx') arr(l.name).set(keyOf(l.key), v)
    else if (l.t === 'field') {
      const i = num(ev(l.e))
      if (i === 0) setRec(str(v))
      else {
        while (fields.length < i) fields.push('')
        fields[i - 1] = str(v)
        rebuild()
      }
    }
    return v
  }
  const math = (op: string, a: number, b: number): number => {
    if ((op === '/' || op === '%') && b === 0) throw new CmdError(op === '/' ? 'division by zero' : 'division by zero in %', 2)
    return op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : op === '%' ? a % b : a ** b
  }
  const regex = (e: Expr) => (e.t === 're' ? e.v : posixRegex(str(ev(e)), true))
  const ev = (e: Expr): Val => {
    switch (e.t) {
      case 'num':
      case 'str':
        return e.v
      case 're':
        return e.v.test(rec) ? 1 : 0
      case 'var':
        return vars[e.name] ?? ''
      case 'idx': {
        const [a, k] = [arr(e.name), keyOf(e.key)]
        if (!a.has(k)) a.set(k, '')
        return a.get(k)!
      }
      case 'field': {
        const i = num(ev(e.e))
        if (i < 0) throw new CmdError(`trying to access out of range field ${i}`, 2)
        return i === 0 ? rec : (fields[i - 1] ?? '')
      }
      case 'un':
        return e.op === '!' ? (truth(e.e) ? 0 : 1) : e.op === '-' ? -num(ev(e.e)) : num(ev(e.e))
      case 'inc': {
        const old = num(ev(e.e))
        const now = old + (e.op === '++' ? 1 : -1)
        assign(e.e, now)
        return e.pre ? now : old
      }
      case 'set':
        return assign(e.a, e.op === '=' ? ev(e.b) : math(e.op[0], num(ev(e.a)), num(ev(e.b))))
      case 'if':
        return truth(e.c) ? ev(e.a) : ev(e.b)
      case 'in':
        return arr(e.name).has(str(ev(e.key))) ? 1 : 0
      case 'bin': {
        const { op } = e
        if (op === '&&') return truth(e.a) && truth(e.b) ? 1 : 0
        if (op === '||') return truth(e.a) || truth(e.b) ? 1 : 0
        if (op === '~' || op === '!~') return regex(e.b).test(str(ev(e.a))) === (op === '~') ? 1 : 0
        const [a, b] = [ev(e.a), ev(e.b)]
        if (op === ' ') return str(a) + str(b)
        if (/^([<>]=?|[!=]=)$/.test(op)) {
          const n = (v: Val, x: Expr) => typeof v === 'number' || (fromInput(x) && (looks(v) || (v === '' && x.t !== 'field')))
          const [x, y] = n(a, e.a) && n(b, e.b) ? [num(a), num(b)] : [str(a), str(b)]
          return (op === '<' ? x < y : op === '<=' ? x <= y : op === '>' ? x > y : op === '>=' ? x >= y : op === '==' ? x === y : x !== y) ? 1 : 0
        }
        return math(op, num(a), num(b))
      }
      case 'call':
        return call(e.name, e.args)
    }
  }
  const call = (name: string, a: Expr[]): Val => {
    const S = (i: number) => str(ev(a[i]))
    const N = (i: number) => num(ev(a[i]))
    switch (name) {
      case 'length': {
        const x = a[0]
        if (x?.t === 'var' && x.name in arrays) return arrays[x.name].size
        return [...(x ? S(0) : rec)].length
      }
      case 'substr': {
        const s = [...S(0)]
        const from = Math.round(N(1))
        const to = a[2] ? from + Math.round(N(2)) : Infinity
        return s.filter((_, i) => i + 1 >= from && i + 1 < to).join('')
      }
      case 'index':
        return S(0).indexOf(S(1)) + 1
      case 'split': {
        const x = a[1] as { name: string }
        const s = S(0)
        const parts = a[2] ? (a[2].t === 're' ? s.split(a[2].v) : splitBy(s, S(2))) : splitBy(s, str(vars.FS))
        arrays[x.name] = new Map(parts.map((v, i) => [String(i + 1), v]))
        return parts.length
      }
      case 'tolower':
        return S(0).toLowerCase()
      case 'toupper':
        return S(0).toUpperCase()
      case 'int':
        return Math.trunc(N(0))
      case 'sqrt':
      case 'log':
      case 'exp':
      case 'sin':
      case 'cos':
        return Math[name](N(0))
      case 'atan2':
        return Math.atan2(N(0), N(1))
      case 'rand':
        return Math.random()
      case 'srand':
        return 0
      case 'sprintf':
        return sprintf(S(0), a.slice(1).map(ev))
      case 'match': {
        const m = regex(a[1]).exec(S(0))
        vars.RSTART = m ? m.index + 1 : 0
        vars.RLENGTH = m ? m[0].length : -1
        return vars.RSTART
      }
      default: {
        // sub / gsub
        const target: Expr = a[2] ?? { t: 'field', e: { t: 'num', v: 0 } }
        const to = S(1)
        let n = 0
        const re = new RegExp(regex(a[0]).source, name === 'gsub' ? 'g' : '')
        const next = str(ev(target)).replace(re, (m) => (n++, to.replace(/\\?&/g, (x) => (x === '&' ? m : '&'))))
        if (n) assign(target, next)
        return n
      }
    }
  }
  const run = (s: Stmt): void => {
    if (++steps > 500000) throw new CmdError('运行时间过长，已停止', 2)
    switch (s.t) {
      case 'expr':
        ev(s.e)
        break
      case 'print': {
        const v = s.args.map(ev)
        const text = s.fmt ? sprintf(str(v[0] ?? ''), v.slice(1)) : (v.length ? v.map(str).join(str(vars.OFS)) : rec) + str(vars.ORS)
        if (s.to) {
          const file = str(ev(s.to.file))
          if (!files.has(file)) files.set(file, s.to.append && c.sh.vfs.stat(c.sh.path(file)) ? c.sh.vfs.read(c.sh.path(file)) : '')
          files.set(file, files.get(file) + text)
        } else c.io.write(text)
        break
      }
      case 'if':
        if (truth(s.c)) run(s.a)
        else if (s.b) run(s.b)
        break
      case 'while':
        if (s.first && loop(s.body)) break
        while (truth(s.c)) if (loop(s.body)) break
        break
      case 'for':
        if (s.init) run(s.init)
        while (!s.c || truth(s.c)) {
          if (loop(s.body)) break
          if (s.step) run(s.step)
        }
        break
      case 'each':
        for (const k of [...arr(s.arr).keys()]) {
          vars[s.name] = k
          if (loop(s.body)) break
        }
        break
      case 'block':
        s.list.forEach(run)
        break
      case 'delete':
        if (s.key) arr(s.name).delete(keyOf(s.key))
        else arr(s.name).clear()
        break
      case 'jump':
        if (s.e) code = num(ev(s.e))
        throw new Jump(s.how)
    }
  }
  const loop = (body: Stmt): boolean => {
    try {
      run(body)
    } catch (e) {
      if (!(e instanceof Jump) || e.how === 'next' || e.how === 'exit') throw e
      return e.how === 'break'
    }
    return false
  }
  const apply = (r: Rule) => (r.body ? run(r.body) : c.io.write(rec + str(vars.ORS)))
  /** 返回 true 表示遇到 exit */
  const guard = (f: () => void) => {
    try {
      f()
    } catch (e) {
      if (!(e instanceof Jump)) throw e
      return e.how === 'exit'
    }
    return false
  }

  let stop = guard(() => rules.filter((r) => r.when === 'BEGIN').forEach(apply))
  const main = rules.filter((r) => typeof r.when !== 'string')
  if (!stop && (main.length || rules.some((r) => r.when === 'END'))) {
    const { list, code: bad } = inputs(c, args.filter((a) => {
      const m = /^([A-Za-z_]\w*)=(.*)$/s.exec(a)
      if (m) vars[m[1]] = esc(m[2])
      return !m
    }), 'awk')
    code = bad ? 2 : 0
    for (const f of list) {
      vars.FILENAME = f.name
      vars.FNR = 0
      const rs = str(vars.RS)
      for (const l of rs === '\n' ? lines(f.text) : f.text.trim().split(rs || /\n\n+/)) {
        vars.NR = num(vars.NR) + 1
        vars.FNR = num(vars.FNR) + 1
        setRec(l)
        stop = guard(() => {
          for (const r of main) {
            const w = r.when as Expr[] | null
            if (w?.length === 2) {
              if (!r.on && !truth(w[0])) continue
              r.on = !truth(w[1])
            } else if (w && !truth(w[0])) continue
            apply(r)
          }
        })
        if (stop) break
      }
      if (stop) break
    }
  }
  guard(() => rules.filter((r) => r.when === 'END').forEach(apply))
  for (const [f, text] of files) c.sh.vfs.write(c.sh.path(f), text)
  return code
}

export const awkCmds = defs({ awk, gawk: awk, mawk: awk })
