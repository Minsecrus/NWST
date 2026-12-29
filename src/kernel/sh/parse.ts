// Shell 语法：字符串 → 语法树。词只切开、不展开，展开在执行时做。

export class SyntaxErr extends Error {
  constructor(
    message: string,
    /** 出错在第几行，脚本报错时用 */
    public line = 0,
  ) {
    super(message)
  }
}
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
/** 名=值、名[下标]=值、名+=值、名=(一 二 三) */
export interface Assign {
  name: string
  sub?: string
  add: boolean
  raw: string
  list?: string[]
}
export type Node =
  | { k: 'simple'; assigns: Assign[]; words: string[]; redirs: Redir[]; line: number }
  | { k: 'sub' | 'group'; body: List; redirs: Redir[] }
  | { k: 'if'; arms: [List, List][]; other?: List; redirs: Redir[] }
  | { k: 'for'; name: string; words: string[] | null; body: List; redirs: Redir[]; pick?: boolean }
  | { k: 'cfor'; init: string; cond: string; step: string; body: List; redirs: Redir[] }
  | { k: 'cond'; items: string[]; redirs: Redir[]; line: number }
  | { k: 'while'; until: boolean; cond: List; body: List; redirs: Redir[] }
  | { k: 'case'; word: string; arms: { pats: string[]; body: List }[]; redirs: Redir[] }
  | { k: 'func'; name: string; body: Node; redirs: Redir[] }
export interface Pipeline {
  neg: boolean
  cmds: Node[]
}
export type List = { op: ';' | '&&' | '||'; pipe: Pipeline; bg?: boolean }[]

type Tok = ({ t: 'word'; v: string } | { t: 'op'; v: string } | { t: 'redir'; r: Redir } | { t: 'nl' } | { t: 'cond'; items: string[] }) & { line: number }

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

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'while', 'until', 'do', 'done', 'case', 'esac', '{', '}', '!', 'function', 'select'])
const ASSIGN = /^([A-Za-z_]\w*)(?:\[([^\]]*)\])?(\+?)=([\s\S]*)$/

/** 从左括号开始，返回配对的右括号之后的位置 */
function skipParen(s: string, i: number): number {
  let depth = 0
  while (i < s.length) {
    if (/['"`\\$]/.test(s[i])) {
      i = skipQuoted(s, i)
      continue
    }
    if (s[i] === '(') depth++
    else if (s[i] === ')' && --depth === 0) return i + 1
    i++
  }
  throw eof(')')
}
/** 认出赋值；数组字面量在这里拆成一个个词 */
export function assignment(v: string): Assign | null {
  const m = ASSIGN.exec(v)
  if (!m) return null
  const a: Assign = { name: m[1], add: !!m[3], raw: m[4], ...(m[2] !== undefined && { sub: m[2] }) }
  if (m[4].startsWith('(') && m[4].endsWith(')')) a.list = lex(m[4].slice(1, -1)).flatMap((t) => (t.t === 'word' ? [t.v] : []))
  return a
}

type Bare<T> = T extends unknown ? Omit<T, 'line'> : never
function lex(src: string): Tok[] {
  const toks: Tok[] = []
  const docs: Redir[] = []
  let i = 0
  let [line, counted] = [1, 0]
  const out = {
    get last() {
      return toks[toks.length - 1] as Tok | undefined
    },
    push(...ts: Bare<Tok>[]) {
      for (; counted < i; counted++) if (src[counted] === '\n') line++
      for (const t of ts) toks.push({ ...t, line: t.t === 'nl' ? line - 1 : line } as Tok)
    },
  }
  const word = () => {
    const from = i
    while (i < src.length) {
      // a=(1 2 3) 与 <(命令) 里的括号是词的一部分
      if (src[i] === '(' && /^[A-Za-z_]\w*(\[[^\]]*\])?\+?=$/.test(src.slice(from, i))) i = skipParen(src, i)
      else if (/[<>]/.test(src[i]) && src[i + 1] === '(' && i === from) i = skipParen(src, i + 1)
      else if (/[\s|&;<>()]/.test(src[i])) break
      else i = /['"`\\$]/.test(src[i]) ? skipQuoted(src, i) : i + 1
    }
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
    if (redir && !/^[<>]\(/.test(src.slice(i, i + 2))) {
      i += redir[0].length
      let op = redir[2]
      const fd = redir[1] ? Number(redir[1]) : op.startsWith('<') ? 0 : 1
      blanks()
      const target = word()
      if (!target) throw new SyntaxErr(`syntax error near unexpected token \`${i >= src.length || src[i] === '\n' ? 'newline' : src[i]}'`, line)
      if (op === '>|') op = '>'
      if (op === '<&') op = '>&'
      const r = { fd, op: op.replace('-', ''), target: (op === '<<-' ? '-' : '') + target } as Redir
      if (r.op === '<<') docs.push(r)
      out.push({ t: 'redir', r })
      continue
    }
    const before = out.last
    const start = !before || (before.t === 'word' ? RESERVED.has(before.v) && !/^(for|case|function|select)$/.test(before.v) : before.t === 'nl' || (before.t === 'op' && before.v !== ')'))
    if (start && /^\[\[\s/.test(src.slice(i, i + 3))) {
      // [[ ]] 里的 && || < > ( ) 另有意思，整段拿出来
      const items: string[] = []
      for (i += 2; ; ) {
        while (/\s/.test(src[i] ?? '')) i++
        if (i >= src.length) throw eof(']]')
        const op = /^(&&|\|\||[<>()])/.exec(src.slice(i, i + 2))
        // =~ 右边的正则可以带括号和竖线
        if (items[items.length - 1] === '=~') {
          const from = i
          while (i < src.length && !/\s/.test(src[i])) i = /['"`\\$]/.test(src[i]) ? skipQuoted(src, i) : src[i] === '(' ? skipParen(src, i) : i + 1
          items.push(src.slice(from, i))
        } else if (op) {
          items.push(op[0])
          i += op[0].length
        } else {
          const w = word()
          if (w === ']]') break
          if (!w) throw new SyntaxErr(`syntax error in conditional expression: unexpected token \`${src[i]}'`, line)
          items.push(w)
        }
      }
      out.push({ t: 'cond', items })
      continue
    }
    if (src.startsWith('((', i) && (before?.t !== 'word' || RESERVED.has(before.v))) {
      // (( 算式 )) 就是 let "算式"
      let depth = 0
      let e = i
      for (; e < src.length; e++) if (src[e] === '(') depth++
      else if (src[e] === ')' && --depth === 0) break
      if (e >= src.length) throw eof(')')
      if (src[e - 1] === ')') {
        const inner = src.slice(i + 2, e - 1).trim()
        if (before?.t === 'word' && before.v === 'for') out.push({ t: 'word', v: `((${inner}))` })
        else out.push({ t: 'word', v: 'let' }, { t: 'word', v: `"${inner}"` })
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
  return toks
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
    throw new SyntaxErr(`syntax error near unexpected token \`${t.t === 'nl' ? 'newline' : t.t === 'redir' ? t.r.op : t.t === 'cond' ? '[[' : t.v}'`, t.line)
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
    if (t?.t === 'cond') {
      p++
      return { k: 'cond', items: t.items, redirs: redirs(), line: t.line }
    }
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
        case 'function': {
          p++
          const n = toks[p++]
          if (n?.t !== 'word') return p--, fail()
          if (isOp('(')) {
            p++
            if (!isOp(')')) fail()
            p++
          }
          newlines()
          return { k: 'func', name: n.v, body: command(), redirs: [] }
        }
        case 'select':
        case 'for': {
          p++
          const n = toks[p]
          if (n?.t !== 'word') return fail()
          const c = /^\(\(([^;]*);([^;]*);([\s\S]*)\)\)$/.exec(n.v)
          if (c) {
            p++
            if (isOp(';')) p++
            expect('do')
            const b = body(['done'])
            expect('done')
            return { k: 'cfor', init: c[1], cond: c[2], step: c[3], body: b, redirs: redirs() }
          }
          if (!/^[A-Za-z_]\w*$/.test(n.v)) throw new SyntaxErr(`\`${n.v}': not a valid identifier`, n.line)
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
          return { k: 'for', name: n.v, words, body: b, redirs: redirs(), ...(t.v === 'select' && { pick: true }) }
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
    const node: Node = { k: 'simple', assigns: [], words: [], redirs: [], line: t?.line ?? 0 }
    for (;;) {
      const x = toks[p]
      if (x?.t === 'redir') node.redirs.push(x.r)
      else if (x?.t === 'word') {
        const a = node.words.length ? null : assignment(x.v)
        if (a) node.assigns.push(a)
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
  | { t: 'var'; name: string; /** 数组下标，@ 和 * 是全部 */ sub?: string; op: string; arg: string; q: boolean }
  | { t: 'cmd'; src: string; q: boolean }
  /** <(命令) 与 >(命令) */
  | { t: 'proc'; src: string; into: boolean; q: boolean }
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
    const m = /^([#!]?)([A-Za-z_]\w*|\d+|[?$!#@*-])(?:\[([^\]]*)\])?(?:(:?[-+=?]|##?|%%?|\/\/?|\^\^?|,,?|:)([\s\S]*))?$/.exec(inner)
    if (!m || (m[1] && m[4])) throw new SyntaxErr(`\${${inner}}: bad substitution`)
    return [{ t: 'var', name: m[2], ...(m[3] !== undefined && { sub: m[3] }), op: m[1] === '#' ? 'len' : m[1] ? 'ref' : (m[4] ?? ''), arg: m[5] ?? '', q }, e]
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
  if (/^[<>]\(/.test(raw)) return [{ t: 'proc', src: raw.slice(2, -1), into: raw[0] === '>', q: true }]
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

/** $(( ))、(( ))、let 用的整数算式。set 没给时不许赋值 */
export function arith(src: string, get: (name: string) => string, set?: (name: string, v: string) => void): number {
  const toks = src.match(/0x[0-9a-fA-F]+|\d+#\w+|\d+|[A-Za-z_]\w*(?:\[[^\]]*\])?|\*\*|<<=|>>=|<<|>>|<=|>=|==|!=|&&|\|\||\+\+|--|[-+*/%&|^]=|[-+*/%<>()!~?:&|^=,]/g) ?? []
  const bad = (why: string) => new SyntaxErr(`${src.trim()}: ${why}`)
  if (toks.join('') !== src.replace(/\s+/g, '').replace(/\$/g, '')) throw bad('syntax error: invalid arithmetic operator')
  let p = 0
  const prec: Record<string, number> = { '||': 1, '&&': 2, '|': 3, '^': 4, '&': 5, '==': 6, '!=': 6, '<': 7, '>': 7, '<=': 7, '>=': 7, '<<': 8, '>>': 8, '+': 9, '-': 9, '*': 10, '/': 10, '%': 10, '**': 11 }
  const apply = (op: string, a: number, b: number): number => {
    if ((op === '/' || op === '%') && b === 0) throw bad('division by 0 (error token is "0")')
    const f: Record<string, () => number | boolean> = {
      '||': () => (a || b ? 1 : 0), '&&': () => (a && b ? 1 : 0), '|': () => a | b, '^': () => a ^ b, '&': () => a & b, '==': () => a === b, '!=': () => a !== b,
      '<': () => a < b, '>': () => a > b, '<=': () => a <= b, '>=': () => a >= b, '<<': () => a * 2 ** b, '>>': () => Math.floor(a / 2 ** b),
      '+': () => a + b, '-': () => a - b, '*': () => a * b, '/': () => Math.trunc(a / b), '%': () => a % b, '**': () => a ** b,
    }
    return Number(f[op]())
  }
  const name = (t: string | undefined): t is string => t !== undefined && /^[A-Za-z_]/.test(t)
  const value = (t: string) => {
    const v = get(t).trim()
    return /^-?\d+$/.test(v) ? Number(v) : v && v !== t ? arith(v, get) : 0
  }
  const put = (t: string, v: number) => {
    if (!set) throw bad('attempted assignment to non-variable')
    set(t, String(v))
    return v
  }
  const atom = (): number => {
    const t = toks[p++]
    if (t === '(') {
      const v = comma()
      if (toks[p++] !== ')') throw bad("syntax error: missing `)'")
      return v
    }
    if ((t === '++' || t === '--') && name(toks[p])) return put(toks[p], value(toks[p++]) + (t === '++' ? 1 : -1))
    if (t === '-') return -atom()
    if (t === '+') return atom()
    if (t === '!') return atom() ? 0 : 1
    if (t === '~') return ~atom()
    if (t !== undefined && /^\d/.test(t)) {
      const base = /^(\d+)#(\w+)$/.exec(t)
      return base ? parseInt(base[2], Number(base[1])) : t.startsWith('0x') ? parseInt(t, 16) : /^0\d/.test(t) ? parseInt(t, 8) : Number(t)
    }
    if (name(t)) {
      const v = value(t)
      if (toks[p] === '++' || toks[p] === '--') put(t, v + (toks[p++] === '++' ? 1 : -1))
      return v
    }
    throw bad('syntax error: operand expected')
  }
  const binary = (min: number): number => {
    let a = atom()
    for (let op = toks[p]; op in prec && prec[op] >= min; op = toks[p]) {
      p++
      a = apply(op, a, binary(op === '**' ? prec[op] : prec[op] + 1))
    }
    return a
  }
  const assign = (): number => {
    const [t, op] = [toks[p], toks[p + 1]]
    if (name(t) && op !== undefined && /^(=|[-+*/%&|^]=|<<=|>>=)$/.test(op)) {
      p += 2
      const v = assign()
      return put(t, op === '=' ? v : apply(op.slice(0, -1), value(t), v))
    }
    const c = binary(1)
    if (toks[p] !== '?') return c
    p++
    const a = assign()
    if (toks[p++] !== ':') throw bad("syntax error: `:' expected for conditional expression")
    const b = assign()
    return c ? a : b
  }
  const comma = (): number => {
    let v = assign()
    while (toks[p] === ',') v = (p++, assign())
    return v
  }
  if (!toks.length) return 0
  const v = comma()
  if (p < toks.length) throw bad(`syntax error in expression (error token is "${toks.slice(p).join('')}")`)
  return v
}

/** 语法树写回命令行，jobs 和 type 用 */
export function unparse(n: Node, pad = ''): string {
  const redirs = (r: Redir[]) => r.map((x) => ` ${x.fd === (x.op.startsWith('<') ? 0 : 1) || x.op.startsWith('&') ? '' : x.fd}${x.op}${x.op === '>&' ? '' : ' '}${x.op === '<<' ? 'EOF' : x.target}`).join('')
  const list = (l: List, p: string) => l.map((x, i) => `${i ? (x.op === ';' ? '\n' + p : ` ${x.op} `) : p}${pipe(x.pipe, p)}${x.bg ? ' &' : l[i + 1] && l[i + 1].op !== ';' ? '' : ';'}`).join('')
  const pipe = (x: Pipeline, p: string) => (x.neg ? '! ' : '') + x.cmds.map((c) => unparse(c, p)).join(' | ')
  const inner = pad + '    '
  const flat = (l: List) => list(l, '').replace(/;$/, '')
  switch (n.k) {
    case 'simple':
      return [...n.assigns.map((a) => `${a.name}${a.sub === undefined ? '' : `[${a.sub}]`}${a.add ? '+' : ''}=${a.raw}`), ...n.words].join(' ') + redirs(n.redirs)
    case 'cond':
      return `[[ ${n.items.join(' ')} ]]` + redirs(n.redirs)
    case 'sub':
      return `( ${flat(n.body)} )` + redirs(n.redirs)
    case 'group':
      return `{ \n${list(n.body, inner)}\n${pad}}` + redirs(n.redirs)
    case 'if':
      return n.arms.map(([c, b], i) => `${i ? 'elif' : 'if'} ${flat(c)}; then\n${list(b, inner)}\n${pad}`).join('') + (n.other ? `else\n${list(n.other, inner)}\n${pad}` : '') + 'fi' + redirs(n.redirs)
    case 'for':
      return `${n.pick ? 'select' : 'for'} ${n.name}${n.words ? ' in ' + n.words.join(' ') : ''};\n${pad}do\n${list(n.body, inner)}\n${pad}done` + redirs(n.redirs)
    case 'cfor':
      return `for ((${n.init};${n.cond};${n.step}))\n${pad}do\n${list(n.body, inner)}\n${pad}done` + redirs(n.redirs)
    case 'while':
      return `${n.until ? 'until' : 'while'} ${flat(n.cond)}; do\n${list(n.body, inner)}\n${pad}done` + redirs(n.redirs)
    case 'case':
      return `case ${n.word} in \n${n.arms.map((a) => `${inner}${a.pats.join(' | ')})\n${list(a.body, inner + '    ')}\n${inner};;`).join('\n')}\n${pad}esac` + redirs(n.redirs)
    case 'func':
      return `${n.name} () \n${pad}${unparse(n.body, pad)}`
  }
}
export const unparseList = (l: List): string => l.map((x, i) => (i ? ` ${x.op} ` : '') + (x.pipe.neg ? '! ' : '') + x.pipe.cmds.map((c) => unparse(c)).join(' | ')).join('')
