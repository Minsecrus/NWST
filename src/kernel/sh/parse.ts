// Shell 语法：字符串 → 语法树。词只切开、不展开，展开在执行时做。

export class SyntaxErr extends Error {}
/** 引号、括号或 heredoc 还没结束，交互时应继续要下一行 */
export class Incomplete extends Error {}

export interface Redir {
  fd: number
  op: '>' | '>>' | '<' | '>&' | '&>' | '&>>' | '<<<' | '<<'
  /** 目标词；heredoc 时为正文 */
  target: string
  /** heredoc 定界符没加引号时要展开正文 */
  expand?: boolean
}
export type Node =
  | { k: 'simple'; assigns: [string, string][]; words: string[]; redirs: Redir[] }
  | { k: 'sub' | 'group'; body: List; redirs: Redir[] }
  | { k: 'if'; arms: [List, List][]; other?: List; redirs: Redir[] }
  | { k: 'for'; name: string; words: string[] | null; body: List; redirs: Redir[] }
  | { k: 'while'; until: boolean; cond: List; body: List; redirs: Redir[] }
  | { k: 'case'; word: string; arms: { pats: string[]; body: List }[]; redirs: Redir[] }
  | { k: 'func'; name: string; body: Node; redirs: Redir[] }
export interface Pipeline {
  neg: boolean
  cmds: Node[]
}
export type List = { op: ';' | '&&' | '||'; pipe: Pipeline; bg?: boolean }[]

type Tok = { t: 'word'; v: string } | { t: 'op'; v: string } | { t: 'redir'; r: Redir } | { t: 'nl' }

const eof = (what: string) => new Incomplete(`unexpected EOF while looking for matching \`${what}'`)

/** 从 s[i] 的左定界处开始，返回配对的右定界之后的位置 */
export function skipQuoted(s: string, i: number): number {
  const c = s[i]
  if (c === '\\') {
    if (i + 1 >= s.length) throw eof('\\')
    return i + 2
  }
  if (c === "'") {
    const e = s.indexOf("'", i + 1)
    if (e < 0) throw eof("'")
    return e + 1
  }
  if (c === '"') {
    for (i++; i < s.length; ) {
      if (s[i] === '"') return i + 1
      i = s[i] === '\\' ? i + 2 : s[i] === '$' || s[i] === '`' ? skipQuoted(s, i) : i + 1
    }
    throw eof('"')
  }
  if (c === '`') {
    for (i++; i < s.length; i++) {
      if (s[i] === '\\') i++
      else if (s[i] === '`') return i + 1
    }
    throw eof('`')
  }
  if (c === '$') {
    if (s[i + 1] === "'") {
      for (i += 2; i < s.length; i++) {
        if (s[i] === '\\') i++
        else if (s[i] === "'") return i + 1
      }
      throw eof("'")
    }
    if (s[i + 1] === '(' || s[i + 1] === '{') {
      const [open, close] = s[i + 1] === '(' ? ['(', ')'] : ['{', '}']
      let depth = 1
      for (i += 2; i < s.length; ) {
        if (s[i] === close && --depth === 0) return i + 1
        if (s[i] === open) depth++
        i = /['"`\\]/.test(s[i]) || (s[i] === '$' && /[({]/.test(s[i + 1] ?? '')) ? skipQuoted(s, i) : i + 1
      }
      throw eof(close)
    }
  }
  return i + 1
}

export const unquote = (raw: string) => raw.replace(/\\(.)|'([^']*)'|"((?:\\.|[^"\\])*)"/gs, (_, a, b, c) => a ?? b ?? String(c).replace(/\\(["\\$`])/g, '$1'))

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', '{', '}', '!'])

function lex(src: string): Tok[] {
  const out: Tok[] = []
  const docs: Redir[] = []
  let i = 0
  const word = () => {
    const from = i
    while (i < src.length && !/[\s|&;<>()]/.test(src[i])) i = /['"`\\$]/.test(src[i]) ? skipQuoted(src, i) : i + 1
    return src.slice(from, i).replace(/\\\n/g, '')
  }
  const blanks = () => {
    while (i < src.length && (/[ \t\r]/.test(src[i]) || src.startsWith('\\\n', i))) i += src[i] === '\\' ? 2 : 1
  }
  for (;;) {
    blanks()
    if (i >= src.length) break
    const c = src[i]
    if (c === '#') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (c === '\n') {
      i++
      out.push({ t: 'nl' })
      for (const r of docs.splice(0)) {
        const strip = r.target.startsWith('-')
        const end = unquote(r.target.slice(strip ? 1 : 0))
        r.expand = end === r.target.slice(strip ? 1 : 0)
        const body: string[] = []
        for (;;) {
          if (i >= src.length) throw new Incomplete(`here-document delimited by end-of-file (wanted \`${end}')`)
          const e = src.indexOf('\n', i)
          let line = src.slice(i, e < 0 ? src.length : e)
          i = e < 0 ? src.length : e + 1
          if (strip) line = line.replace(/^\t+/, '')
          if (line === end) break
          body.push(line + '\n')
        }
        r.target = body.join('')
      }
      continue
    }
    const redir = /^(\d*)(<<<|<<-?|&>>|&>|>>|>\||>&|<&|>|<)/.exec(src.slice(i, i + 8))
    if (redir) {
      i += redir[0].length
      let op = redir[2]
      const fd = redir[1] ? Number(redir[1]) : op.startsWith('<') ? 0 : 1
      blanks()
      const target = word()
      if (!target) throw new SyntaxErr(`syntax error near unexpected token \`${i >= src.length || src[i] === '\n' ? 'newline' : src[i]}'`)
      if (op === '>|') op = '>'
      if (op === '<&') op = '>&'
      const r = { fd, op: op.replace('-', ''), target: (op === '<<-' ? '-' : '') + target } as Redir
      if (r.op === '<<') docs.push(r)
      out.push({ t: 'redir', r })
      continue
    }
    const before = out[out.length - 1]
    if (src.startsWith('((', i) && (before?.t !== 'word' || RESERVED.has(before.v))) {
      // (( 算式 )) 就是 let "算式"
      let depth = 0
      let e = i
      for (; e < src.length; e++) if (src[e] === '(') depth++
      else if (src[e] === ')' && --depth === 0) break
      if (e >= src.length) throw eof(')')
      if (src[e - 1] === ')') {
        out.push({ t: 'word', v: 'let' }, { t: 'word', v: `"${src.slice(i + 2, e - 1).trim()}"` })
        i = e + 1
        continue
      }
    }
    const op = /^(&&|\|\||;;|\|&|[|&;()])/.exec(src.slice(i, i + 2))
    if (op) {
      i += op[0].length
      out.push({ t: 'op', v: op[0] })
      continue
    }
    out.push({ t: 'word', v: word() })
  }
  if (docs.length) throw new Incomplete(`here-document delimited by end-of-file (wanted \`${unquote(docs[0].target.replace(/^-/, ''))}')`)
  return out
}

export function parse(src: string): List {
  const toks = lex(src)
  let p = 0
  const isOp = (...v: string[]) => {
    const t = toks[p]
    return t?.t === 'op' && v.includes(t.v)
  }
  const isWord = (...v: string[]) => {
    const t = toks[p]
    return t?.t === 'word' && v.includes(t.v)
  }
  const fail = (): never => {
    const t = toks[p]
    if (!t) throw new Incomplete('syntax error: unexpected end of file')
    throw new SyntaxErr(`syntax error near unexpected token \`${t.t === 'nl' ? 'newline' : t.t === 'redir' ? t.r.op : t.v}'`)
  }
  const newlines = () => {
    while (toks[p]?.t === 'nl') p++
  }
  const expect = (v: string) => {
    newlines()
    if (!isWord(v)) fail()
    p++
  }
  const redirs = (): Redir[] => {
    const out: Redir[] = []
    for (let t = toks[p]; t?.t === 'redir'; t = toks[++p]) out.push(t.r)
    return out
  }

  /** 读到 stop 里的保留字、')' 或结尾为止 */
  const list = (stop: string[]): List => {
    const out: List = []
    let op: List[number]['op'] = ';'
    for (;;) {
      newlines()
      if (!toks[p] || isWord(...stop) || isOp(')', ';;')) break
      out.push({ op, pipe: pipeline() })
      op = ';'
      if (isOp('&&', '||')) {
        op = (toks[p++] as { v: '&&' | '||' }).v
        newlines()
        if (!toks[p]) throw new Incomplete('syntax error: unexpected end of file')
        if (isWord(...stop) || isOp(')', ';;')) fail()
      } else if (isOp(';', '&')) {
        if (isOp('&')) out[out.length - 1].bg = true
        p++
        if (isOp(';', '&', '&&', '||', '|')) fail()
      } else if (toks[p] && toks[p].t !== 'nl' && !isWord(...stop) && !isOp(')', ';;')) fail()
    }
    return out
  }
  const body = (stop: string[]): List => {
    const l = list(stop)
    if (!l.length) fail()
    return l
  }
  const pipeline = (): Pipeline => {
    let neg = false
    while (isWord('!')) {
      neg = !neg
      p++
    }
    const cmds = [command()]
    while (isOp('|', '|&')) {
      if (isOp('|&')) cmds[cmds.length - 1].redirs.push({ fd: 2, op: '>&', target: '1' })
      p++
      newlines()
      if (!toks[p]) throw new Incomplete('syntax error: unexpected end of file')
      cmds.push(command())
    }
    return { neg, cmds }
  }
  const command = (): Node => {
    const t = toks[p]
    if (isOp('(')) {
      p++
      const b = body([])
      if (!isOp(')')) fail()
      p++
      return { k: 'sub', body: b, redirs: redirs() }
    }
    if (t?.t === 'word' && RESERVED.has(t.v)) {
      switch (t.v) {
        case '{': {
          p++
          const b = body(['}'])
          expect('}')
          return { k: 'group', body: b, redirs: redirs() }
        }
        case 'if': {
          const arms: [List, List][] = []
          let other: List | undefined
          p++
          for (;;) {
            const cond = body(['then'])
            expect('then')
            arms.push([cond, body(['elif', 'else', 'fi'])])
            if (!isWord('elif')) break
            p++
          }
          if (isWord('else')) {
            p++
            other = body(['fi'])
          }
          expect('fi')
          return { k: 'if', arms, other, redirs: redirs() }
        }
        case 'while':
        case 'until': {
          p++
          const cond = body(['do'])
          expect('do')
          const b = body(['done'])
          expect('done')
          return { k: 'while', until: t.v === 'until', cond, body: b, redirs: redirs() }
        }
        case 'for': {
          p++
          const n = toks[p]
          if (n?.t !== 'word') return fail()
          if (!/^[A-Za-z_]\w*$/.test(n.v)) throw new SyntaxErr(`\`${n.v}': not a valid identifier`)
          p++
          newlines()
          let words: string[] | null = null
          if (isWord('in')) {
            p++
            words = []
            for (let w = toks[p]; w?.t === 'word'; w = toks[++p]) words.push(w.v)
          }
          if (isOp(';')) p++
          expect('do')
          const b = body(['done'])
          expect('done')
          return { k: 'for', name: n.v, words, body: b, redirs: redirs() }
        }
        case 'case': {
          p++
          const w = toks[p++]
          if (w?.t !== 'word') return p--, fail()
          newlines()
          if (!isWord('in')) fail()
          p++
          const arms: { pats: string[]; body: List }[] = []
          for (newlines(); !isWord('esac'); newlines()) {
            if (isOp('(')) p++
            const pats: string[] = []
            do {
              const x = toks[p]
              if (x?.t !== 'word') return fail()
              pats.push(x.v)
              p++
            } while (isOp('|') && p++ >= 0)
            if (!isOp(')')) fail()
            p++
            arms.push({ pats, body: list(['esac']) })
            if (isOp(';;')) p++
            else if (!isWord('esac')) fail()
          }
          p++
          return { k: 'case', word: w.v, arms, redirs: redirs() }
        }
        default:
          return fail()
      }
    }
    const node: Node = { k: 'simple', assigns: [], words: [], redirs: [] }
    for (;;) {
      const x = toks[p]
      if (x?.t === 'redir') node.redirs.push(x.r)
      else if (x?.t === 'word') {
        const a = node.words.length ? null : /^([A-Za-z_]\w*)=([\s\S]*)$/.exec(x.v)
        if (a) node.assigns.push([a[1], a[2]])
        else node.words.push(x.v)
      } else break
      p++
    }
    if (node.words.length === 1 && !node.assigns.length && !node.redirs.length && isOp('(') && toks[p + 1]?.t === 'op' && (toks[p + 1] as { v: string }).v === ')') {
      p += 2
      newlines()
      return { k: 'func', name: node.words[0], body: command(), redirs: [] }
    }
    if (!node.words.length && !node.assigns.length && !node.redirs.length) fail()
    return node
  }

  const out = list([])
  if (toks[p]) fail()
  return out
}

export type Seg =
  | { t: 'lit'; v: string; q: boolean }
  | { t: 'var'; name: string; op: string; arg: string; q: boolean }
  | { t: 'cmd'; src: string; q: boolean }
  | { t: 'math'; src: string; q: boolean }

const DOLLAR = /^\$(?:([A-Za-z_]\w*)|([0-9?$!#@*-]))/

function dollar(s: string, i: number, q: boolean): [Seg, number] {
  if (s[i] === '`') {
    const e = skipQuoted(s, i)
    return [{ t: 'cmd', src: s.slice(i + 1, e - 1).replace(/\\([`\\$])/g, '$1'), q }, e]
  }
  if (s[i + 1] === '(') {
    const e = skipQuoted(s, i)
    const inner = s.slice(i + 2, e - 1)
    if (inner.startsWith('(') && inner.endsWith(')')) return [{ t: 'math', src: inner.slice(1, -1), q }, e]
    return [{ t: 'cmd', src: inner, q }, e]
  }
  if (s[i + 1] === '{') {
    const e = skipQuoted(s, i)
    const inner = s.slice(i + 2, e - 1)
    const m = /^(#?)([A-Za-z_]\w*|[0-9?$!#@*-])(?:(:?[-+=?]|##?|%%?|\/\/?|\^\^?|,,?|:)([\s\S]*))?$/.exec(inner)
    if (!m || (m[1] && m[3])) throw new SyntaxErr(`\${${inner}}: bad substitution`)
    return [{ t: 'var', name: m[2], op: m[1] ? 'len' : (m[3] ?? ''), arg: m[4] ?? '', q }, e]
  }
  if (s[i + 1] === "'" && !q) {
    const e = skipQuoted(s, i)
    return [{ t: 'lit', v: s.slice(i + 2, e - 1), q: true }, e]
  }
  const m = DOLLAR.exec(s.slice(i))
  if (m) return [{ t: 'var', name: m[1] ?? m[2], op: '', arg: '', q }, i + m[0].length]
  return [{ t: 'lit', v: '$', q: true }, i + 1]
}

/** 把一个原始词拆成带引号信息的小段。inQuotes 用于 heredoc 正文 */
export function segments(raw: string, inQuotes = false): Seg[] {
  const out: Seg[] = []
  const lit = (v: string, q: boolean) => {
    const last = out[out.length - 1]
    if (last?.t === 'lit' && last.q === q) last.v += v
    else out.push({ t: 'lit', v, q })
  }
  let i = 0
  const dq = (end: number) => {
    lit('', true)
    while (i < end) {
      if (raw[i] === '\\' && /["\\$`\n]/.test(raw[i + 1] ?? '') && !(inQuotes && raw[i + 1] === '"')) {
        if (raw[i + 1] !== '\n') lit(raw[i + 1], true)
        i += 2
      } else if (raw[i] === '$' || raw[i] === '`') {
        const [seg, e] = dollar(raw, i, true)
        if (seg.t === 'lit') lit(seg.v, true)
        else out.push(seg)
        i = e
      } else lit(raw[i++], true)
    }
  }
  if (inQuotes) {
    dq(raw.length)
    return out
  }
  while (i < raw.length) {
    const c = raw[i]
    if (c === '\\') {
      lit(raw[i + 1] ?? '', true)
      i += 2
    } else if (c === "'") {
      const e = skipQuoted(raw, i)
      lit(raw.slice(i + 1, e - 1), true)
      i = e
    } else if (c === '"') {
      const e = skipQuoted(raw, i)
      i++
      dq(e - 1)
      i = e
    } else if (c === '$' || c === '`') {
      const ansi = c === '$' && raw[i + 1] === "'"
      const [seg, e] = dollar(raw, i, false)
      if (seg.t === 'lit') lit(ansi ? ansiC(seg.v) : seg.v, seg.q)
      else out.push(seg)
      i = e
    } else lit(raw[i++], false)
  }
  return out
}
const ansiC = (s: string) =>
  s.replace(/\\(x[0-9a-fA-F]{1,2}|[0-7]{1,3}|.)/gs, (_, c: string) =>
    /^x./.test(c) ? String.fromCharCode(parseInt(c.slice(1), 16)) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : (({ n: '\n', t: '\t', r: '\r', e: '\x1b', a: '\x07', b: '\b' }) as Record<string, string>)[c] ?? c,
  )

/** {a,b} 与 {1..5} */
export function braces(raw: string): string[] {
  for (let i = 0; i < raw.length; ) {
    if (/['"`\\]/.test(raw[i]) || raw[i] === '$') {
      i = skipQuoted(raw, i)
      continue
    }
    if (raw[i] !== '{') {
      i++
      continue
    }
    let depth = 0
    const cuts = [i]
    let j = i
    for (; j < raw.length; ) {
      if (/['"`\\]/.test(raw[j]) || raw[j] === '$') {
        j = skipQuoted(raw, j)
        continue
      }
      if (raw[j] === '{') depth++
      else if (raw[j] === ',' && depth === 1) cuts.push(j)
      else if (raw[j] === '}' && --depth === 0) break
      j++
    }
    if (j >= raw.length) return [raw]
    const pre = raw.slice(0, i)
    const post = raw.slice(j + 1)
    let items: string[] | null = null
    if (cuts.length > 1) items = cuts.map((c, k) => raw.slice(c + 1, cuts[k + 1] ?? j))
    else {
      const m = /^(-?\d+|[a-zA-Z])\.\.(-?\d+|[a-zA-Z])(?:\.\.(-?\d+))?$/.exec(raw.slice(i + 1, j))
      if (m && /\d/.test(m[1]) === /\d/.test(m[2])) {
        const n = /\d/.test(m[1])
        const [a, b] = n ? [Number(m[1]), Number(m[2])] : [m[1].charCodeAt(0), m[2].charCodeAt(0)]
        const step = Math.max(1, Math.abs(Number(m[3] ?? 1)))
        const w = n && /^-?0\d/.test(m[1] + ' ' + m[2]) ? Math.max(m[1].length, m[2].length) : 0
        items = []
        for (let v = a; a <= b ? v <= b : v >= b; v += a <= b ? step : -step) {
          items.push(n ? String(v).padStart(w, '0') : String.fromCharCode(v))
          if (items.length > 2000) break
        }
      }
    }
    if (!items) {
      i = j + 1
      continue
    }
    return items.flatMap((x) => braces(pre + x + post))
  }
  return [raw]
}

/** 通配模式 → 正则。反斜杠转义的字符按字面处理 */
export function globRegex(pat: string, whole = true): RegExp {
  let re = ''
  for (let i = 0; i < pat.length; i++) {
    const c = pat[i]
    if (c === '\\') re += (pat[++i] ?? '\\').replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
    else if (c === '*') re += '[^]*'
    else if (c === '?') re += '[^]'
    else if (c === '[') {
      const m = /^\[([!^]?)(\]?(?:\[:\w+:\]|\\.|[^\]\\])*)\]/.exec(pat.slice(i))
      if (!m || !m[2]) re += '\\['
      else {
        const cls: Record<string, string> = { digit: '0-9', alpha: 'A-Za-z', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', punct: '!-\\/:-@\\[-`{-~' }
        const set = m[2].split(/(\[:\w+:\])/).map((x) => (/^\[:/.test(x) ? (cls[x.slice(2, -2)] ?? '') : x.replace(/\\(.)/g, '$1').replace(/[\\[\]^]/g, '\\$&')))
        re += '[' + (m[1] ? '^' : '') + set.join('') + ']'
        i += m[0].length - 1
      }
    } else re += c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  }
  return new RegExp(whole ? `^${re}$` : re, 'u')
}

/** $(( )) 与 let 用的整数算式 */
export function arith(src: string, get: (name: string) => string): number {
  const toks = src.match(/\d+|0x[0-9a-fA-F]+|[A-Za-z_]\w*|\*\*|<<|>>|<=|>=|==|!=|&&|\|\||[-+*/%<>()!~?:&|^]/g) ?? []
  if (toks.join('') !== src.replace(/\s+/g, '').replace(/\$/g, '')) throw new SyntaxErr(`${src}: syntax error: invalid arithmetic operator`)
  let p = 0
  const prec: Record<string, number> = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10, '**': 11 }
  const atom = (): number => {
    const t = toks[p++]
    if (t === '(') {
      const v = ternary()
      if (toks[p++] !== ')') throw new SyntaxErr(`${src}: syntax error: missing \`)'`)
      return v
    }
    if (t === '-') return -atom()
    if (t === '+') return atom()
    if (t === '!') return atom() ? 0 : 1
    if (t === '~') return ~atom()
    if (t !== undefined && /^\d/.test(t)) return t.startsWith('0x') ? parseInt(t, 16) : /^0\d/.test(t) ? parseInt(t, 8) : Number(t)
    if (t !== undefined && /^[A-Za-z_]/.test(t)) {
      const v = get(t).trim()
      return /^-?\d+$/.test(v) ? Number(v) : v && v !== t ? arith(v, get) : 0
    }
    throw new SyntaxErr(`${src}: syntax error: operand expected`)
  }
  const binary = (min: number): number => {
    let a = atom()
    for (let op = toks[p]; op in prec && prec[op] >= min; op = toks[p]) {
      p++
      const b = binary(op === '**' ? prec[op] : prec[op] + 1)
      if ((op === '/' || op === '%') && b === 0) throw new SyntaxErr(`${src}: division by 0 (error token is "0")`)
      const f: Record<string, () => number | boolean> = {
        '||': () => a || b ? 1 : 0, '&&': () => a && b ? 1 : 0, '|': () => a | b, '^': () => a ^ b, '&': () => a & b, '==': () => a === b, '!=': () => a !== b,
        '<': () => a < b, '>': () => a > b, '<=': () => a <= b, '>=': () => a >= b, '<<': () => a << b, '>>': () => a >> b,
        '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => Math.trunc(a / b), '%': () => a % b, '**': () => a ** b,
      }
      a = Number(f[op]())
    }
    return a
  }
  const ternary = (): number => {
    const c = binary(1)
    if (toks[p] !== '?') return c
    p++
    const a = ternary()
    if (toks[p++] !== ':') throw new SyntaxErr(`${src}: syntax error: \`:' expected for conditional expression`)
    const b = ternary()
    return c ? a : b
  }
  if (!toks.length) return 0
  const v = ternary()
  if (p < toks.length) throw new SyntaxErr(`${src}: syntax error in expression (error token is "${toks.slice(p).join('')}")`)
  return v
}
