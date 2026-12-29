import { diffArrays } from 'diff'
import { CST, pad, sprintf, strftime, unescape, width } from './fmt'
import type { Ctx } from './shell'
import { CmdError, defs, getopt, inputs, isDir, lines, msg, need, posixRegex } from './util'
import { VfsError } from './vfs'

const utf8 = new TextEncoder()
const plural = (n: string, what: string) => {
  if (!/^[+-]?\d+$/.test(n)) throw new CmdError(`invalid number of ${what}: '${n}'`)
  return n
}

function grep(c: Ctx, name = 'grep', mode = 'G') {
  // -5 等于 -C 5
  c.args = c.args.map((a) => (/^-\d+$/.test(a) ? '-C' + a.slice(1) : a))
  const { o, rest } = getopt(
    c,
    'inrRvcEFGPowlLqshHxe:m:A:B:C:',
    { 'ignore-case': 'i', 'line-number': 'n', recursive: 'r', 'invert-match': 'v', count: 'c', 'extended-regexp': 'E', 'fixed-strings': 'F', 'only-matching': 'o', 'word-regexp': 'w', 'files-with-matches': 'l', quiet: 'q', color: 'K', colour: 'K', regexp: 'e', 'max-count': 'm' },
    2,
  )
  const pattern = o.e ?? rest.shift()
  if (pattern === undefined) {
    c.err(`Usage: ${name} [OPTION]... PATTERNS [FILE]...\nTry '${name} --help' for more information.`)
    return 2
  }
  const kind = o.F ? 'F' : o.E ? 'E' : o.P ? 'P' : mode
  const one = (p: string) => {
    let src = kind === 'F' ? p.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&') : kind === 'P' ? p : posixRegex(p, kind === 'E').source
    if (p === '') src = ''
    if (o.w) src = `(?<!\\w)(?:${src})(?!\\w)`
    return o.x ? `^(?:${src})$` : src
  }
  let re: RegExp
  try {
    re = new RegExp(pattern.split('\n').map(one).join('|'), o.i ? 'gi' : 'g')
  } catch (e) {
    throw e instanceof CmdError ? e : new CmdError('Invalid regular expression', 2)
  }
  const deep = !!(o.r || o.R)
  const files: string[] = []
  let code = 0
  const walk = (n: string) => {
    if (isDir(c, n)) {
      if (!deep) return void c.err(`${name}: ${n}: Is a directory`)
      try {
        for (const k of c.sh.vfs.list(c.sh.path(n))) walk(n === '.' && !rest.length ? k : n.replace(/\/$/, '') + '/' + k)
      } catch (e) {
        c.err(`${name}: ${n}: ${msg(e)}`)
        code = 2
      }
    } else files.push(n)
  }
  rest.length ? rest.forEach((n) => (n === '-' ? files.push(n) : walk(n))) : deep ? walk('.') : files.push('-')
  const named = !o.h && (o.H || deep || rest.length > 1)
  const paint = (hue: string, s: string) => (c.tty && o.K !== 'never' ? `\x1b[${hue}m${s}\x1b[0m` : s)
  const [after, before] = [Number(o.A ?? o.C ?? 0), Number(o.B ?? o.C ?? 0)]
  let any = false
  let printed = false
  for (const f of files) {
    let text: string
    try {
      text = f === '-' ? c.stdin : (need(c, f), c.sh.vfs.read(c.sh.path(f)))
    } catch (e) {
      if (!o.s) c.err(`${name}: ${f}: ${msg(e)}`)
      code = 2
      continue
    }
    const shown = f === '-' ? '(standard input)' : f
    const ls = lines(text)
    const hits: number[] = []
    for (let i = 0; i < ls.length && hits.length < Number(o.m ?? Infinity); i++) {
      re.lastIndex = 0
      if (re.test(ls[i]) !== !!o.v) hits.push(i)
    }
    if (hits.length) any = true
    if (o.q) continue
    if (o.l || o.L) {
      if (!!hits.length === !!o.l) c.out(paint('33', shown))
      continue
    }
    const lead = (sep: string, i: number) => (named ? paint('33', shown) + paint('36', sep) : '') + (o.n ? paint('32', String(i + 1)) + paint('36', sep) : '')
    if (o.c) {
      c.out((named ? paint('33', shown) + paint('36', ':') : '') + hits.length)
      continue
    }
    if (text.includes('\0') && hits.length) {
      c.out(`${name}: ${shown}: binary file matches`)
      continue
    }
    const set = new Set(hits)
    let prev = -1
    const out: string[] = []
    for (const h of hits) {
      for (let i = Math.max(prev + 1, h - before); i <= Math.min(ls.length - 1, h + after); i++) {
        if ((after || before) && (prev >= 0 ? i > prev + 1 : printed && !out.length)) out.push(paint('36', '--'))
        prev = i
        if (!set.has(i)) out.push(lead('-', i) + ls[i])
        else if (o.o) {
          re.lastIndex = 0
          if (!o.v) for (const m of ls[i].matchAll(re)) if (m[0]) out.push(lead(':', i) + paint('1;31', m[0]))
        } else out.push(lead(':', i) + (o.v ? ls[i] : ls[i].replace(re, (m) => (m ? paint('1;31', m) : ''))))
      }
    }
    if (out.length) {
      c.out(out.join('\n'))
      printed = true
    }
  }
  return any && (o.q || !code) ? 0 : code || 1
}

function headTail(c: Ctx, cmd: 'head' | 'tail') {
  c.args = c.args.map((a, i, all) => (/^-[nc]$/.test(all[i - 1] ?? '') ? a : /^-\d+$/.test(a) ? '-n' + a.slice(1) : cmd === 'tail' && /^\+\d+$/.test(a) ? '-n' + a : a))
  const { o, rest } = getopt(c, 'n:c:qvfF', { lines: 'n', bytes: 'c', quiet: 'q', verbose: 'v', follow: 'f' })
  const { list, code } = inputs(c, rest, cmd)
  const n = plural(o.c ?? o.n ?? '10', o.c ? 'bytes' : 'lines')
  const k = Math.abs(Number(n))
  list.forEach((f, i) => {
    if ((list.length > 1 && !o.q) || o.v) c.out(`${i ? '\n' : ''}==> ${f.name && f.name !== '-' ? f.name : 'standard input'} <==`)
    const units = o.c ? [...f.text] : f.text.match(/[^\n]*\n|[^\n]+$/g) ?? []
    const part = cmd === 'head' ? (n[0] === '-' ? units.slice(0, Math.max(0, units.length - k)) : units.slice(0, k)) : n[0] === '+' ? units.slice(Math.max(0, k - 1)) : k ? units.slice(-k) : []
    c.io.write(part.join(''))
  })
  if ((o.f || o.F) && rest.length) c.err(`tail: 这个终端里没有别的进程会写 ${rest.join(' ')}，不等了`)
  return code
}

function sort(c: Ctx) {
  const keys: string[] = []
  c.args = c.args.flatMap((a, i, all) => (all[i - 1] === '-k' ? [] : a === '-k' ? (keys.push(all[i + 1] ?? ''), []) : /^-k./.test(a) ? (keys.push(a.slice(2)), []) : [a]))
  const { o, rest } = getopt(c, 'nrufhbsVMt:o:c', { 'numeric-sort': 'n', reverse: 'r', unique: 'u', 'ignore-case': 'f', 'human-numeric-sort': 'h', 'version-sort': 'V', 'field-separator': 't', output: 'o' }, 2)
  const { list, code } = inputs(c, rest, 'sort')
  const ls = list.flatMap((f) => lines(f.text))
  const num = (s: string) => Number(/^\s*(-?\d*\.?\d+)/.exec(s)?.[1] ?? 0)
  const hum = (s: string) => num(s) * 1024 ** ' KMGTP'.indexOf(/^\s*-?[\d.]+([KMGTP])/i.exec(s)?.[1].toUpperCase() ?? ' ')
  const ver = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })
  const by = (flags: string) => (a: string, b: string) => {
    const has = (f: string) => flags.includes(f)
    if (has('n')) return num(a) - num(b)
    if (has('h')) return hum(a) - hum(b)
    if (has('V')) return ver(a, b)
    if (has('f')) [a, b] = [a.toUpperCase(), b.toUpperCase()]
    return a < b ? -1 : a > b ? 1 : 0
  }
  const global = ['n', 'h', 'V', 'f'].filter((f) => o[f]).join('')
  const specs = keys.map((k) => {
    const m = /^(\d+)(?:\.\d+)?([a-zA-Z]*)(?:,(\d+)(?:\.\d+)?([a-zA-Z]*))?$/.exec(k)
    if (!m || m[1] === '0') throw new CmdError(`invalid number at field start: invalid count at start of '${k}'`, 2)
    const flags = m[2] + (m[4] ?? '')
    const from = Number(m[1]) - 1
    return { from, to: m[3] ? Number(m[3]) : Infinity, cmp: by(flags.replace(/[rb]/g, '') || global), rev: flags ? flags.includes('r') : !!o.r }
  })
  const split = (l: string) => (o.t ? l.split(unescape(o.t)) : (l.match(/\s*\S+/g) ?? []))
  const pick = (l: string, s: { from: number; to: number }) => {
    const part = split(l).slice(s.from, s.to).join(o.t ? unescape(o.t) : '')
    return o.t ? part : part.trimStart()
  }
  const cmp = (a: string, b: string) => {
    for (const s of specs) {
      const d = s.cmp(pick(a, s), pick(b, s))
      if (d) return s.rev ? -d : d
    }
    if (specs.length && (o.u || o.s)) return 0
    const d = specs.length ? 0 : by(global)(a, b)
    if (d || o.u) return o.r ? -d : d
    return (a < b ? -1 : a > b ? 1 : 0) * (o.r ? -1 : 1)
  }
  if (o.c) {
    const bad = ls.findIndex((l, i) => i && cmp(ls[i - 1], l) > 0)
    if (bad < 0) return 0
    c.err(`sort: ${rest[0] ?? '-'}:${bad + 1}: disorder: ${ls[bad]}`)
    return 1
  }
  let out = [...ls].sort(cmp)
  if (o.u) out = out.filter((l, i) => !i || cmp(out[i - 1], l) !== 0)
  const text = out.map((l) => l + '\n').join('')
  if (o.o) c.sh.vfs.write(c.sh.path(o.o), text)
  else c.io.write(text)
  return code
}

/** tr 的字符集 */
function charset(spec: string): string[] {
  const cls: Record<string, [number, number][]> = { upper: [[65, 90]], lower: [[97, 122]], digit: [[48, 57]], alpha: [[65, 90], [97, 122]], alnum: [[48, 57], [65, 90], [97, 122]], space: [[9, 13], [32, 32]], blank: [[9, 9], [32, 32]], punct: [[33, 47], [58, 64], [91, 96], [123, 126]] }
  const s = unescape(spec.replace(/\\\\/g, '\\x5c')).replace(/\[:(\w+):\]/g, (all, n: string) => (cls[n] ? cls[n].flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => String.fromCharCode(a + i))).join('') : all))
  const ch = [...s]
  const out: string[] = []
  for (let i = 0; i < ch.length; i++) {
    if (ch[i + 1] === '-' && ch[i + 2] !== undefined && !/\[:/.test(spec)) {
      const [a, b] = [ch[i].codePointAt(0)!, ch[i + 2].codePointAt(0)!]
      if (a > b) throw new CmdError(`range-endpoints of '${ch[i]}-${ch[i + 2]}' are in reverse collating sequence order`)
      for (let k = a; k <= b; k++) out.push(String.fromCodePoint(k))
      i += 2
    } else out.push(ch[i])
  }
  return out
}

function tr(c: Ctx) {
  const { o, rest } = getopt(c, 'dscC', { delete: 'd', 'squeeze-repeats': 's', complement: 'c' })
  if (!rest.length) throw new CmdError("missing operand\nTry 'tr --help' for more information.")
  if (rest.length === 1 && !o.d && !o.s) throw new CmdError(`missing operand after '${rest[0]}'\nTwo strings must be given when translating.\nTry 'tr --help' for more information.`)
  const a = charset(rest[0])
  const b = rest[1] === undefined ? null : charset(rest[1])
  const not = !!(o.c || o.C)
  const inA = new Set(a)
  const hit = (x: string) => inA.has(x) !== not
  let s = [...c.stdin]
  if (o.d) s = s.filter((x) => !hit(x))
  else if (b?.length) {
    const map = new Map<string, string>()
    a.forEach((x, i) => map.has(x) || map.set(x, b[Math.min(i, b.length - 1)]))
    s = s.map((x) => (not ? (hit(x) ? b[b.length - 1] : x) : (map.get(x) ?? x)))
  }
  if (o.s) {
    const last = new Set(o.d ? (b ?? []) : (b ?? a))
    const sq = !b && not ? hit : (x: string) => last.has(x)
    s = s.filter((x, i) => !(i && s[i - 1] === x && sq(x)))
  }
  c.io.write(s.join(''))
}

interface SedCmd {
  from?: Addr
  to?: Addr
  neg: boolean
  op: string
  re?: RegExp
  text?: string
  print?: boolean
  nth?: number
  block?: SedCmd[]
  on?: boolean
}
type Addr = { n: number } | { last: true } | { re: RegExp } | { plus: number }

function sedParse(src: string, ere: boolean): SedCmd[] {
  let i = 0
  const bad = (why: string) => new CmdError(`-e expression #1, char ${Math.min(i + 1, src.length)}: ${why}`)
  const until = (d: string, what: string) => {
    let out = ''
    for (; i < src.length && src[i] !== d; i++) {
      if (src[i] === '\\' && src[i + 1] === d) i++
      else if (src[i] === '\\') out += src[i++]
      out += src[i] ?? ''
    }
    if (src[i] !== d) throw bad(what)
    i++
    return out
  }
  const addr = (): Addr | undefined => {
    const num = /^\d+/.exec(src.slice(i))
    if (num) {
      i += num[0].length
      return { n: Number(num[0]) }
    }
    if (src[i] === '$') {
      i++
      return { last: true }
    }
    if (src[i] === '/') {
      i++
      return { re: posixRegex(until('/', 'unterminated address regex'), ere) }
    }
  }
  const list = (inner: boolean): SedCmd[] => {
    const out: SedCmd[] = []
    for (;;) {
      while (/[\s;]/.test(src[i] ?? '')) i++
      if (i >= src.length) {
        if (inner) throw bad("unmatched `{'")
        return out
      }
      if (src[i] === '}') {
        if (!inner) throw bad("unexpected `}'")
        i++
        return out
      }
      if (src[i] === '#') {
        while (i < src.length && src[i] !== '\n') i++
        continue
      }
      const cmd: SedCmd = { neg: false, op: '' }
      cmd.from = addr()
      if (src[i] === ',') {
        i++
        const plus = /^\+(\d+)/.exec(src.slice(i))
        if (plus) {
          i += plus[0].length
          cmd.to = { plus: Number(plus[1]) }
        } else cmd.to = addr()
        if (!cmd.to) throw bad('unexpected `,\'')
      }
      while (/[\s!]/.test(src[i] ?? '')) if (src[i++] === '!') cmd.neg = true
      cmd.op = src[i++] ?? ''
      if (cmd.op === '{') cmd.block = list(true)
      else if (cmd.op === 's' || cmd.op === 'y') {
        const d = src[i++]
        if (!d) throw bad(`unterminated \`${cmd.op}' command`)
        const a = until(d, `unterminated \`${cmd.op}' command`)
        cmd.text = until(d, `unterminated \`${cmd.op}' command`)
        if (cmd.op === 'y') {
          const [x, y] = [[...unescape(a)], [...unescape(cmd.text)]]
          if (x.length !== y.length) throw bad("strings for `y' command are different lengths")
          cmd.text = JSON.stringify([x, y])
        } else {
          const f = /^[gpiI\d]*/.exec(src.slice(i))![0]
          i += f.length
          cmd.re = posixRegex(a, ere, 'g' + (/i/i.test(f) ? 'i' : ''))
          cmd.print = f.includes('p')
          cmd.nth = f.includes('g') ? 0 : Number(/\d+/.exec(f)?.[0] ?? 1)
        }
      } else if ('aic'.includes(cmd.op) && cmd.op) {
        const m = /^\s*(?:\\\n?)?([^\n]*)/.exec(src.slice(i))!
        i += m[0].length
        if (!m[1]) throw bad("expected \\ after `a', `c' or `i'")
        cmd.text = m[1]
      } else if (!cmd.op) throw bad('missing command')
      else if (!'dpqQ=nGHhgxlD'.includes(cmd.op)) throw bad(`unknown command: \`${cmd.op}'`)
      if (!/^\s*(;|\n|\}|#|$)/.test(src.slice(i)) && !'{aic'.includes(cmd.op)) throw bad(cmd.op === 's' ? "unknown option to `s'" : 'extra characters after command')
      out.push(cmd)
    }
  }
  return list(false)
}

function sedRun(prog: SedCmd[], text: string, quiet: boolean, emit: (s: string) => void) {
  const ls = lines(text)
  const tail = text === '' || text.endsWith('\n') ? '\n' : ''
  let hold = ''
  const reset = (p: SedCmd[]) => p.forEach((x) => ((x.on = false), x.block && reset(x.block)))
  reset(prog)
  const starts = new Map<SedCmd, number>()
  for (let i = 0; i < ls.length; i++) {
    let cur = ls[i]
    let [dead, quit] = [false, false]
    const later: string[] = []
    const end = () => (i === ls.length - 1 ? tail : '\n')
    const at = (a: Addr) => ('n' in a ? a.n === i + 1 : 'last' in a ? i === ls.length - 1 : 're' in a ? a.re.test(cur) : false)
    const picks = (x: SedCmd): boolean => {
      if (!x.from) return true
      if (!x.to) return at(x.from)
      if (!x.on) {
        if (!at(x.from)) return false
        starts.set(x, i)
        x.on = !('n' in x.to && x.to.n <= i + 1) && !('plus' in x.to && !x.to.plus)
        return true
      }
      if ('plus' in x.to ? i - starts.get(x)! >= x.to.plus : at(x.to) || ('n' in x.to && x.to.n <= i + 1)) x.on = false
      return true
    }
    const run = (p: SedCmd[]) => {
      for (const x of p) {
        if (dead || quit) return
        if (picks(x) === x.neg) continue
        switch (x.op) {
          case '{':
            run(x.block!)
            break
          case 's': {
            let n = 0
            let done = false
            const next = cur.replace(x.re!, (...m) => {
              const groups = m.slice(0, m.findIndex((v) => typeof v === 'number')) as string[]
              if (++n !== x.nth && x.nth !== 0) return groups[0]
              done = true
              return x.text!.replace(/\\([\d&nt\\/])|\\(.)|&/gs, (all, e?: string, other?: string) => (other !== undefined ? other : all === '&' ? groups[0] : e === 'n' ? '\n' : e === 't' ? '\t' : /\d/.test(e!) ? (groups[Number(e)] ?? '') : e!))
            })
            cur = next
            if (done && x.print) emit(cur + end())
            break
          }
          case 'y': {
            const [a, b] = JSON.parse(x.text!) as [string[], string[]]
            cur = [...cur].map((ch) => b[a.indexOf(ch)] ?? ch).join('')
            break
          }
          case 'p':
            emit(cur + '\n')
            break
          case 'd':
            dead = true
            break
          case 'q':
          case 'Q':
            quit = true
            dead = x.op === 'Q'
            break
          case '=':
            emit(`${i + 1}\n`)
            break
          case 'a':
            later.push(x.text!)
            break
          case 'i':
            emit(x.text! + '\n')
            break
          case 'c':
            if (!x.on) emit(x.text! + '\n')
            dead = true
            break
          case 'n':
            if (!quiet) emit(cur + end())
            if (i + 1 < ls.length) cur = ls[++i]
            else dead = true
            break
          case 'h':
            hold = cur
            break
          case 'H':
            hold += '\n' + cur
            break
          case 'g':
            cur = hold
            break
          case 'G':
            cur += '\n' + hold
            break
          case 'x':
            ;[cur, hold] = [hold, cur]
            break
        }
      }
    }
    run(prog)
    if (!quiet && !dead) emit(cur + end())
    for (const t of later) emit(t + '\n')
    if (quit) break
  }
}

function sed(c: Ctx) {
  let inPlace: string | null = null
  const scripts: string[] = []
  c.args = c.args.flatMap((a, i, all) => {
    const m = /^(?:-i|--in-place=?)(.*)$/.exec(a)
    if (m && all[i - 1] !== '-e') {
      inPlace = m[1]
      return []
    }
    if (a === '-e' || a === '--expression') return []
    if (all[i - 1] === '-e' || all[i - 1] === '--expression') return scripts.push(a), []
    return [a]
  })
  const { o, rest } = getopt(c, 'nErsf:', { quiet: 'n', silent: 'n', 'regexp-extended': 'E' })
  if (o.f) scripts.push(c.sh.vfs.read(c.sh.path(o.f)))
  if (!scripts.length) {
    if (!rest.length) throw new CmdError('用法: sed [-nEi] 脚本 [文件]...')
    scripts.push(rest.shift()!)
  }
  const prog = sedParse(scripts.join('\n'), !!(o.E || o.r))
  if (inPlace !== null) {
    if (!rest.length) throw new CmdError('no input files')
    let code = 0
    for (const n of rest) {
      const path = c.sh.path(n)
      try {
        if (need(c, n).type === 'dir') {
          c.err(`sed: couldn't edit ${n}: not a regular file`)
          code = 4
          continue
        }
        const text = c.sh.vfs.read(path)
        let out = ''
        sedRun(prog, text, !!o.n, (s) => (out += s))
        if (inPlace) c.sh.vfs.write(path + inPlace, text)
        c.sh.vfs.write(path, out)
      } catch (e) {
        c.err(`sed: ${c.sh.vfs.stat(path) ? `couldn't open file ${n}` : `can't read ${n}`}: ${msg(e)}`)
        code = 2
      }
    }
    return code
  }
  let code = 0
  const text = (rest.length ? rest : ['-'])
    .map((n) => {
      if (n === '-') return c.stdin
      try {
        return c.sh.vfs.read(c.sh.path(n))
      } catch (e) {
        c.err(msg(e) === 'Is a directory' ? `sed: couldn't edit ${n}: not a regular file` : `sed: can't read ${n}: ${msg(e)}`)
        code = 2
        return ''
      }
    })
    .join('')
  let out = ''
  sedRun(prog, text, !!o.n, (s) => (out += s))
  c.io.write(out)
  return code
}

interface Hunk {
  a: number
  b: number
  del: string[]
  add: string[]
}

function diff(c: Ctx) {
  const { o, rest } = getopt(c, 'uqrNibwBsU:y', { unified: 'u', brief: 'q', recursive: 'r', 'ignore-case': 'i', 'ignore-all-space': 'w', color: 'K', 'report-identical-files': 's' }, 2)
  if (rest.length !== 2) throw new CmdError(rest.length > 2 ? `extra operand '${rest[2]}'` : `missing operand after '${rest[0] ?? 'diff'}'\ndiff: Try 'diff --help' for more information.`, 2)
  const { vfs } = c.sh
  const one = (na: string, nb: string): number => {
    const sides = [na, nb].map((n) => {
      try {
        return { text: n === '-' ? c.stdin : vfs.read(c.sh.path(n)), at: n === '-' ? c.sh.now() : need(c, n).mtime }
      } catch (e) {
        c.err(`diff: ${n}: ${msg(e)}`)
        return null
      }
    })
    const [x, y] = sides
    if (!x || !y) return 2
    if (x.text === y.text) {
      if (o.s) c.out(`Files ${na} and ${nb} are identical`)
      return 0
    }
    const cut = (t: string) => t.match(/[^\n]*\n|[^\n]+$/g) ?? []
    const key = (l: string) => {
      if (o.w) l = l.replace(/\s+/g, '')
      else if (o.b) l = l.replace(/[ \t]+/g, ' ').trimEnd()
      return o.i ? l.toLowerCase() : l
    }
    const [A, B] = [cut(x.text), cut(y.text)]
    const hunks: Hunk[] = []
    let [i, j] = [0, 0]
    let open: Hunk | null = null
    for (const ch of diffArrays(A.map(key), B.map(key))) {
      const n = ch.value.length
      if (!ch.added && !ch.removed) {
        i += n
        j += n
        open = null
        continue
      }
      if (!open) hunks.push((open = { a: i, b: j, del: [], add: [] }))
      if (ch.removed) {
        open.del.push(...A.slice(i, i + n))
        i += n
      } else {
        open.add.push(...B.slice(j, j + n))
        j += n
      }
    }
    if (!hunks.length) return 0
    if (o.q) {
      c.out(`Files ${na} and ${nb} differ`)
      return 1
    }
    const paint = (hue: string, s: string) => (c.tty ? `\x1b[${hue}m${s}\x1b[0m` : s)
    const row = (mark: string, l: string, hue = '') => {
      const s = mark + l.replace(/\n$/, '')
      return (hue ? paint(hue, s) : s) + (l.endsWith('\n') ? '' : '\n\\ No newline at end of file')
    }
    const out: string[] = []
    if (o.u || o.U) {
      const ctx = Number(o.U ?? 3)
      const stamp = (d: Date) => strftime('%F %T.%N %z', d, CST)
      out.push(paint('1', `--- ${na}\t${stamp(x.at)}`), paint('1', `+++ ${nb}\t${stamp(y.at)}`))
      for (let k = 0; k < hunks.length; ) {
        let e = k
        while (e + 1 < hunks.length && hunks[e + 1].a - (hunks[e].a + hunks[e].del.length) <= ctx * 2) e++
        const [first, last] = [hunks[k], hunks[e]]
        const from = Math.max(0, first.a - ctx)
        const to = Math.min(A.length, last.a + last.del.length + ctx)
        const lead = first.a - from
        const lenB = last.b + last.add.length + (to - last.a - last.del.length) - (first.b - lead)
        const span = (s: number, n: number) => (n === 1 ? `${s + 1}` : `${n ? s + 1 : s},${n}`)
        out.push(paint('36', `@@ -${span(from, to - from)} +${span(first.b - lead, lenB)} @@`))
        let p = from
        for (; k <= e; k++) {
          const h = hunks[k]
          for (; p < h.a; p++) out.push(row(' ', A[p]))
          out.push(...h.del.map((l) => row('-', l, '31')), ...h.add.map((l) => row('+', l, '32')))
          p += h.del.length
        }
        for (; p < to; p++) out.push(row(' ', A[p]))
      }
    } else {
      for (const h of hunks) {
        const range = (s: number, n: number) => (n > 1 ? `${s + 1},${s + n}` : `${n ? s + 1 : s}`)
        out.push(`${range(h.a, h.del.length)}${h.del.length && h.add.length ? 'c' : h.del.length ? 'd' : 'a'}${range(h.b, h.add.length)}`)
        out.push(...h.del.map((l) => row('< ', l, '31')))
        if (h.del.length && h.add.length) out.push('---')
        out.push(...h.add.map((l) => row('> ', l, '32')))
      }
    }
    c.out(out.join('\n'))
    return 1
  }
  const tree = (a: string, b: string): number => {
    let code = 0
    const [la, lb] = [vfs.list(c.sh.path(a)), vfs.list(c.sh.path(b))]
    for (const n of [...new Set([...la, ...lb])].sort()) {
      const [pa, pb] = [`${a.replace(/\/$/, '')}/${n}`, `${b.replace(/\/$/, '')}/${n}`]
      if (!lb.includes(n) || !la.includes(n)) {
        c.out(`Only in ${la.includes(n) ? a : b}: ${n}`)
        code = Math.max(code, 1)
      } else if (isDir(c, pa) && isDir(c, pb)) {
        if (o.r) code = Math.max(code, tree(pa, pb))
        else c.out(`Common subdirectories: ${pa} and ${pb}`)
      } else {
        const cap = c.fds.out
        let head = !o.q
        const say = c.out
        c.out = (t) => {
          if (head) cap.write(`diff ${o.u ? '-u ' : ''}${o.r ? '-r ' : ''}${pa} ${pb}\n`)
          head = false
          say(t)
        }
        code = Math.max(code, one(pa, pb))
        c.out = say
      }
    }
    return code
  }
  let [a, b] = rest
  const [da, db] = [isDir(c, a), isDir(c, b)]
  if (da && db) return tree(a, b)
  if (da) a = `${a.replace(/\/$/, '')}/${b.split('/').pop()}`
  else if (db) b = `${b.replace(/\/$/, '')}/${a.split('/').pop()}`
  return one(a, b)
}

function wc(c: Ctx) {
  const { o, rest } = getopt(c, 'lwcmL', { lines: 'l', words: 'w', bytes: 'c', chars: 'm', 'max-line-length': 'L' })
  const { list, code } = inputs(c, rest, 'wc')
  const want = (['l', 'w', 'm', 'c', 'L'] as const).filter((k) => (Object.keys(o).length ? o[k] : 'lwc'.includes(k)))
  const rows = list.map((f) => {
    const n = { l: f.text.split('\n').length - 1, w: f.text.split(/\s+/).filter(Boolean).length, m: [...f.text].length, c: utf8.encode(f.text).length, L: Math.max(0, ...lines(f.text).map(width)) }
    return { name: f.name, n: want.map((k) => n[k]), bytes: n.c }
  })
  if (list.length > 1) rows.push({ name: 'total', n: want.map((_, i) => (want[i] === 'L' ? Math.max(...rows.map((r) => r.n[i])) : rows.reduce((s, r) => s + r.n[i], 0))), bytes: rows.reduce((s, r) => s + r.bytes, 0) })
  const w = want.length === 1 && rows.length === 1 ? 1 : rows.some((r) => !r.name || r.name === '-') ? 7 : String(Math.max(...rows.map((r) => r.bytes))).length
  for (const r of rows) c.out(r.n.map((x) => String(x).padStart(w)).join(' ') + (r.name ? ' ' + r.name : ''))
  return code
}

async function xargs(c: Ctx) {
  let i = 0
  let [per, repl, trace, delim] = [Infinity, '', false, '']
  const { args } = c
  for (; i < args.length && args[i].startsWith('-'); i++) {
    const a = args[i]
    const val = (n: number) => a.slice(n) || args[++i]
    if (/^-n/.test(a)) per = Number(val(2))
    else if (/^-L/.test(a)) per = Number(val(2))
    else if (/^-I/.test(a)) repl = val(2)
    else if (/^-d/.test(a)) delim = unescape(val(2))
    else if (/^-P/.test(a)) val(2)
    else if (a === '-t') trace = true
    else if (a === '-0') delim = '\0'
    else if (a === '-i') repl = '{}'
    else if (a !== '-r' && a !== '--no-run-if-empty') throw new CmdError(`invalid option -- '${a.slice(1)}'`)
  }
  const cmd = args.slice(i)
  if (!cmd.length) cmd.push('echo')
  const skipEmpty = args.includes('-r') || args.includes('--no-run-if-empty')
  let items: string[]
  if (repl) items = lines(c.stdin).map((l) => l.trim()).filter(Boolean)
  else if (delim) items = c.stdin.replace(new RegExp(`${delim === '\n' ? '\\n' : delim === '\0' ? '\\0' : '\\n'}$`), '').split(delim)
  else items = (c.stdin.match(/(?:'[^']*'|"[^"]*"|\\.|[^\s'"\\])+/g) ?? []).map((w) => w.replace(/'([^']*)'|"([^"]*)"|\\(.)/g, (_, a, b, e) => a ?? b ?? e))
  const runs: string[][] = []
  if (repl) for (const it of items) runs.push(cmd.map((a) => a.split(repl).join(it)))
  else if (!items.length) runs.push(...(skipEmpty || c.piped === false ? [] : [cmd]))
  else for (let k = 0; k < items.length; k += per) runs.push([...cmd, ...items.slice(k, k + per)])
  let code = 0
  for (const argv of runs) {
    if (trace) c.err(argv.join(' '))
    const r = await c.sh.exec(argv, { ...c.fds, feed: { text: '' }, piped: false })
    if (r === 127) return 127
    if (r) code = 123
  }
  return code
}

function base64(c: Ctx) {
  const { o, rest } = getopt(c, 'diw:', { decode: 'd', 'ignore-garbage': 'i', wrap: 'w' })
  const { list, code } = inputs(c, rest.slice(0, 1), 'base64')
  if (code) return code
  const text = list[0].text
  if (o.d) {
    try {
      c.io.write(new TextDecoder().decode(Uint8Array.from(atob(text.replace(o.i ? /[^A-Za-z0-9+/=]/g : /\n/g, '')), (x) => x.charCodeAt(0))))
    } catch {
      throw new CmdError('invalid input')
    }
    return
  }
  const b = btoa(Array.from(utf8.encode(text), (x) => String.fromCharCode(x)).join(''))
  const w = Number(o.w ?? 76)
  if (!w) c.io.write(b)
  else if (b) c.out(b.replace(new RegExp(`.{${w}}(?=.)`, 'g'), '$&\n'))
}

export const text = defs({
  grep: (c) => grep(c),
  egrep: (c) => grep(c, 'egrep', 'E'),
  fgrep: (c) => grep(c, 'fgrep', 'F'),
  head: (c) => headTail(c, 'head'),
  tail: (c) => headTail(c, 'tail'),
  sort,
  tr,
  sed,
  diff,
  wc,
  xargs,
  base64,
  less: (c) => pager(c, 'less'),
  more: (c) => pager(c, 'more'),
  uniq(c) {
    const { o, rest } = getopt(c, 'cdui', { count: 'c', repeated: 'd', unique: 'u', 'ignore-case': 'i' })
    const { list, code } = inputs(c, rest.slice(0, 1), 'uniq')
    const groups: [string, number][] = []
    const key = (s: string) => (o.i ? s.toLowerCase() : s)
    for (const l of lines(list[0]?.text ?? '')) {
      const last = groups[groups.length - 1]
      if (last && key(last[0]) === key(l)) last[1]++
      else groups.push([l, 1])
    }
    const out = groups.filter(([, n]) => (!o.d || n > 1) && (!o.u || n === 1)).map(([l, n]) => (o.c ? `${String(n).padStart(7)} ${l}` : l))
    if (out.length) c.out(out.join('\n'))
    return code
  },
  cut(c) {
    const { o, rest } = getopt(c, 'd:f:c:b:s', { delimiter: 'd', fields: 'f', characters: 'c', complement: 'v', 'only-delimited': 's', 'output-delimiter': 'O' })
    const spec = o.f ?? o.c ?? o.b
    if (!spec) throw new CmdError("you must specify a list of bytes, characters, or fields\nTry 'cut --help' for more information.")
    const ranges = spec.split(',').map((p) => {
      const m = /^(\d*)(-?)(\d*)$/.exec(p)
      if (!m || (!m[1] && !m[3]) || m[1] === '0') throw new CmdError(`invalid ${o.f ? 'field' : 'byte/character'} ${m?.[1] === '0' ? 'position' : 'range'}\nTry 'cut --help' for more information.`)
      return [Number(m[1] || 1), m[2] ? Number(m[3] || Infinity) : Number(m[1])]
    })
    if (o.d !== undefined && [...o.d].length !== 1) throw new CmdError("the delimiter must be a single character\nTry 'cut --help' for more information.")
    const d = o.d ?? '\t'
    const keep = (i: number) => ranges.some(([a, b]) => i >= a && i <= b) !== !!o.v
    const { list, code } = inputs(c, rest, 'cut')
    for (const l of list.flatMap((f) => lines(f.text))) {
      if (!o.f) c.out([...l].filter((_, i) => keep(i + 1)).join(''))
      else if (l.includes(d)) c.out(l.split(d).filter((_, i) => keep(i + 1)).join(d))
      else if (!o.s) c.out(l)
    }
    return code
  },
  tee(c) {
    const { o, rest } = getopt(c, 'ai', { append: 'a' })
    c.io.write(c.stdin)
    let code = 0
    for (const n of rest) {
      try {
        c.sh.vfs.write(c.sh.path(n), c.stdin, { append: !!o.a })
      } catch (e) {
        c.err(`tee: ${n}: ${msg(e)}`)
        code = 1
      }
    }
    return code
  },
  paste(c) {
    const { o, rest } = getopt(c, 'sd:', { serial: 's', delimiters: 'd' })
    const { list, code } = inputs(c, rest, 'paste')
    const d = [...unescape(o.d ?? '\t')]
    const glue = (xs: string[]) => xs.reduce((a, b, i) => a + (i ? (d[(i - 1) % d.length] ?? '') : '') + b, '')
    const cols = list.map((f) => lines(f.text))
    if (o.s) for (const x of cols) c.out(glue(x))
    else for (let i = 0; i < Math.max(0, ...cols.map((x) => x.length)); i++) c.out(glue(cols.map((x) => x[i] ?? '')))
    return code
  },
  nl(c) {
    const { o, rest } = getopt(c, 'b:w:s:')
    const { list, code } = inputs(c, rest, 'nl')
    let n = 0
    const w = Number(o.w ?? 6)
    for (const l of list.flatMap((f) => lines(f.text))) c.out(l || o.b === 'a' ? String(++n).padStart(w) + (o.s ?? '\t') + l : ' '.repeat(w + 1))
    return code
  },
  shuf(c) {
    const { o, rest } = getopt(c, 'n:e', { 'head-count': 'n' })
    const { list, code } = o.e ? { list: [{ text: rest.join('\n') }], code: 0 } : inputs(c, rest, 'shuf')
    const ls = list.flatMap((f) => lines(f.text))
    for (let i = ls.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1))
      ;[ls[i], ls[j]] = [ls[j], ls[i]]
    }
    const out = ls.slice(0, Number(o.n ?? Infinity))
    if (out.length) c.out(out.join('\n'))
    return code
  },
  tac(c) {
    const { list, code } = inputs(c, c.args, 'tac')
    for (const f of list) if (f.text) c.out(lines(f.text).reverse().join('\n'))
    return code
  },
  rev(c) {
    const { list, code } = inputs(c, c.args, 'rev')
    for (const l of list.flatMap((f) => lines(f.text))) c.out([...l].reverse().join(''))
    return code
  },
  cmp(c) {
    const { list, code } = inputs(c, c.args.slice(0, 2), 'cmp')
    if (code || list.length < 2) return 2
    const [a, b] = list.map((f) => utf8.encode(f.text))
    let line = 1
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      if (i >= a.length || i >= b.length) {
        c.err(`cmp: EOF on ${i >= a.length ? list[0].name : list[1].name} after byte ${i}, line ${line - 1 || 1}`)
        return 1
      }
      if (a[i] !== b[i]) {
        c.out(`${list[0].name} ${list[1].name} differ: byte ${i + 1}, line ${line}`)
        return 1
      }
      if (a[i] === 10) line++
    }
  },
  strings(c) {
    const { list, code } = inputs(c, c.args.filter((a) => !a.startsWith('-')), 'strings')
    for (const f of list) for (const m of f.text.matchAll(/[\x20-\x7e\t]{4,}/g)) c.out(m[0])
    return code
  },
  echo(c) {
    const { args } = c
    let [i, newline, esc] = [0, true, false]
    for (; i < args.length && /^-[neE]+$/.test(args[i]); i++) {
      if (args[i].includes('n')) newline = false
      if (args[i].includes('e')) esc = true
      if (args[i].includes('E')) esc = false
    }
    let s = args.slice(i).join(' ')
    if (esc) {
      const stop = s.search(/(?<!\\)(?:\\\\)*\\c/)
      if (stop >= 0) {
        s = s.slice(0, stop)
        newline = false
      }
      s = unescape(s)
    }
    c.io.write(s + (newline ? '\n' : ''))
  },
  printf(c) {
    const [fmt, ...args] = c.args
    if (fmt === undefined) {
      c.err('printf: usage: printf [-v var] format [arguments]')
      return 2
    }
    const next = { i: 0 }
    const f = unescape(fmt)
    let out = ''
    do {
      const at = next.i
      out += sprintf(f, args, next)
      if (next.i === at) break
    } while (next.i < args.length)
    c.io.write(out)
  },
  seq(c) {
    const args = [...c.args]
    let wide = false
    let sep = '\n'
    while (/^-[ws]/.test(args[0] ?? '')) {
      const a = args.shift()!
      if (a === '-w') wide = true
      else sep = unescape(a.slice(2) || (args.shift() ?? ''))
    }
    const bad = args.find((a) => !/^-?\d*\.?\d+$/.test(a))
    if (bad !== undefined) throw new CmdError(`invalid floating point argument: '${bad}'\nTry 'seq --help' for more information.`)
    if (!args.length || args.length > 3) throw new CmdError(args.length ? `extra operand '${args[3]}'` : 'missing operand')
    const n = args.map(Number)
    const [a, step, b] = n.length === 1 ? [1, 1, n[0]] : n.length === 2 ? [n[0], 1, n[1]] : n
    if (!step) throw new CmdError(`invalid Zero increment value: '${args[1]}'`)
    const dec = Math.max(...args.map((x) => x.split('.')[1]?.length ?? 0))
    const out: string[] = []
    for (let i = 0, v = a; (step > 0 ? v <= b + 1e-9 : v >= b - 1e-9) && i < 20000; v = a + ++i * step) out.push(v.toFixed(dec))
    const w = Math.max(...out.map((x) => x.length))
    if (out.length) c.out(out.map((x) => (wide ? (x[0] === '-' ? '-' + pad(x.slice(1), w - 1) : pad(x, w)) : x)).join(sep))
  },
  yes(c) {
    // 真的 yes 停不下来；接管道时给够后面的命令用，直接敲时刷一屏
    c.out(Array(c.tty ? 200 : 2000).fill(c.args.join(' ') || 'y').join('\n'))
    if (c.tty) c.out('^C')
    return c.tty ? 130 : 0
  },
  xxd(c) {
    const { o, rest } = getopt(c, 'pl:c:s:g:ur')
    const { list, code } = inputs(c, rest.slice(0, 1), 'xxd')
    if (code) return 2
    if (o.r) {
      const hex = lines(list[0].text).map((l) => (o.p ? l : l.replace(/^[0-9a-f]+: /, '').replace(/ {2}.*$/, ''))).join('').replace(/\s/g, '')
      c.io.write(new TextDecoder().decode(Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16))))
      return
    }
    const from = Number(o.s ?? 0)
    const b = [...utf8.encode(list[0].text)].slice(from, o.l ? from + Number(o.l) : undefined)
    const w = Number(o.c ?? (o.p ? 30 : 16))
    const hex = (x: number) => x.toString(16).padStart(2, '0')
    for (let i = 0; i < b.length; i += w) {
      const row = b.slice(i, i + w)
      if (o.p) c.out(row.map(hex).join(''))
      else {
        const pairs = row.map((x, k) => hex(x) + (k % 2 ? ' ' : '')).join('')
        c.out(`${(from + i).toString(16).padStart(8, '0')}: ${pairs.padEnd(w * 2 + Math.floor(w / 2))} ${row.map((x) => (x > 31 && x < 127 ? String.fromCharCode(x) : '.')).join('')}`)
      }
    }
  },
  read(c) {
    const names = c.args.filter((a) => !a.startsWith('-'))
    const [l, ...more] = lines(c.fds.feed.text)
    if (l === undefined) return 1
    c.fds.feed.text = more.map((x) => x + '\n').join('')
    const parts = l.trim().split(/\s+/)
    names.forEach((n, i) => c.sh.set(n, i === names.length - 1 ? parts.slice(i).join(' ') : (parts[i] ?? '')))
  },
})

function pager(c: Ctx, name: string) {
  const names = c.args.filter((a) => !/^[-+]/.test(a))
  if (!names.length && !c.piped) {
    c.err(name === 'less' ? 'Missing filename ("less --help" for help)' : 'more: bad usage\nTry \'more --help\' for more information.')
    return 1
  }
  let code = 0
  const { list } = names.length ? { list: names.flatMap((n) => {
    try {
      if (need(c, n).type === 'dir') throw new VfsError('Is a directory')
      return [{ text: c.sh.vfs.read(c.sh.path(n)) }]
    } catch (e) {
      code = 1
      c.err(msg(e) === 'Is a directory' ? (name === 'less' ? `${n} is a directory` : `\n*** ${n}: directory ***\n`) : `${name === 'less' ? '' : 'more: cannot open '}${n}: ${msg(e)}`)
      return []
    }
  }) } : { list: [{ text: c.stdin }] }
  c.io.write(list.map((f) => f.text).join(''))
  return code
}
