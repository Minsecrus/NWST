// 算术、进制、求导、极限。符号部分只认初等函数，认不出就老实说不会。

type E =
  | { k: 'n'; v: number }
  | { k: 'x' }
  | { k: 'c'; name: 'pi' | 'e' }
  | { k: 'op'; op: '+' | '-' | '*' | '/' | '^'; a: E; b: E }
  | { k: 'fn'; f: string; a: E }

const FN = ['arcsin', 'arccos', 'arctan', 'asin', 'acos', 'atan', 'sinh', 'cosh', 'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'ln', 'log', 'exp', 'sqrt', 'abs']
const n = (v: number): E => ({ k: 'n', v })
const X: E = { k: 'x' }
const op = (o: '+' | '-' | '*' | '/' | '^', a: E, b: E): E => ({ k: 'op', op: o, a, b })
const fn = (f: string, a: E): E => ({ k: 'fn', f, a })

/** 把手打的各种写法收拾成一种 */
const tidy = (s: string) =>
  s.normalize('NFKC').toLowerCase().replace(/[·×]/g, '*').replace(/÷/g, '/').replace(/−|–/g, '-').replace(/√/g, 'sqrt').replace(/π/g, 'pi').replace(/∞|无穷大?|infinity|infty/g, 'inf').replace(/²/g, '^2').replace(/³/g, '^3').replace(/\*\*/g, '^').replace(/\blg\b/g, 'log').replace(/[[{]/g, '(').replace(/[\]}]/g, ')').replace(/\s+/g, ' ')

export function parse(src: string, v = 'x'): E {
  const s = tidy(src)
  const toks = s.match(new RegExp(`\\d+(?:\\.\\d+)?|\\.\\d+|${FN.join('|')}|pi|[a-z]|[-+*/^()!]`, 'g')) ?? []
  if (toks.join('') !== s.replace(/ /g, '')) throw new Error('看不懂')
  let i = 0
  const eat = (t: string) => (toks[i] === t ? (i++, true) : false)
  const sum = (): E => { let a = eat('-') ? op('*', n(-1), prod()) : (eat('+'), prod()); while (toks[i] === '+' || toks[i] === '-') a = op(toks[i++] as '+', a, prod()); return a }
  const prod = (): E => {
    let a = pow()
    for (;;) {
      if (toks[i] === '*' || toks[i] === '/') a = op(toks[i++] as '*', a, pow())
      else if (toks[i] && /^[\d.a-z(]/.test(toks[i])) a = op('*', a, pow())
      else return a
    }
  }
  const pow = (): E => { const a = atom(); return eat('^') ? op('^', a, eat('-') ? op('*', n(-1), pow()) : pow()) : a }
  const atom = (): E => {
    const t = toks[i++]
    if (t === undefined) throw new Error('没写完')
    if (/^[\d.]/.test(t)) return n(Number(t))
    if (t === '(') { const e = sum(); if (!eat(')')) throw new Error('括号'); return e }
    if (t === '-') return op('*', n(-1), atom())
    if (t === v) return X
    if (t === 'pi' || t === 'e') return { k: 'c', name: t }
    if (FN.includes(t)) {
      const f = ({ asin: 'arcsin', acos: 'arccos', atan: 'arctan' } as Record<string, string>)[t] ?? t
      if (eat('^')) { const p = atom(); return op('^', fn(f, arg()), p) }
      return fn(f, arg())
    }
    throw new Error('看不懂')
  }
  /** sin 3x 里的 3x；带括号的只取括号 */
  const arg = (): E => {
    if (toks[i] === '(') { i++; const e = sum(); if (!eat(')')) throw new Error('括号'); return e }
    let a = pow()
    while (toks[i] && /^[\dx]/.test(toks[i] === v ? 'x' : toks[i])) a = op('*', a, pow())
    return a
  }
  const e = sum()
  if (i < toks.length) throw new Error('看不懂')
  return simp(e)
}

export function evaluate(e: E, x: number): number {
  switch (e.k) {
    case 'n': return e.v
    case 'x': return x
    case 'c': return e.name === 'pi' ? Math.PI : Math.E
    case 'op': { const [a, b] = [evaluate(e.a, x), evaluate(e.b, x)]; return e.op === '+' ? a + b : e.op === '-' ? a - b : e.op === '*' ? a * b : e.op === '/' ? a / b : a < 0 && !Number.isInteger(b) && Math.abs(1 / b - Math.round(1 / b)) < 1e-9 && Math.round(1 / b) % 2 ? -((-a) ** b) : a ** b }
    case 'fn': {
      const a = evaluate(e.a, x)
      return ({ sin: Math.sin, cos: Math.cos, tan: Math.tan, cot: (t) => 1 / Math.tan(t), sec: (t) => 1 / Math.cos(t), csc: (t) => 1 / Math.sin(t), ln: Math.log, log: Math.log10, exp: Math.exp, sqrt: Math.sqrt, abs: Math.abs, arcsin: Math.asin, arccos: Math.acos, arctan: Math.atan, sinh: Math.sinh, cosh: Math.cosh } as Record<string, (t: number) => number>)[e.f](a)
    }
  }
}
const has = (e: E): boolean => e.k === 'x' || (e.k === 'op' && (has(e.a) || has(e.b))) || (e.k === 'fn' && has(e.a))
const is = (e: E, v: number) => e.k === 'n' && e.v === v

export function simp(e: E): E {
  if (e.k === 'fn') {
    const a = simp(e.a)
    if (e.f === 'ln' && a.k === 'c' && a.name === 'e') return n(1)
    if (a.k === 'n' && a.v === 0 && ['sin', 'tan', 'arctan', 'arcsin', 'sinh'].includes(e.f)) return n(0)
    if (a.k === 'n' && a.v === 0 && ['cos', 'exp', 'cosh', 'sec'].includes(e.f)) return n(1)
    return fn(e.f, a)
  }
  if (e.k !== 'op') return e
  const [a, b] = [simp(e.a), simp(e.b)]
  if (a.k === 'n' && b.k === 'n') { const v = evaluate(op(e.op, a, b), 0); if (Number.isInteger(v) || (e.op !== '/' && e.op !== '^' && Number.isFinite(v))) return n(v) }
  switch (e.op) {
    case '+': if (is(a, 0)) return b; if (is(b, 0)) return a; if (b.k === 'n' && b.v < 0) return op('-', a, n(-b.v)); if (b.k === 'op' && b.op === '*' && b.a.k === 'n' && b.a.v < 0) return op('-', a, simp(op('*', n(-b.a.v), b.b))); break
    case '-': if (is(b, 0)) return a; if (is(a, 0)) return simp(op('*', n(-1), b)); if (show(a) === show(b)) return n(0); if (b.k === 'op' && b.op === '*' && b.a.k === 'n' && b.a.v < 0) return op('+', a, simp(op('*', n(-b.a.v), b.b))); break
    case '*':
      if (is(a, 0) || is(b, 0)) return n(0)
      if (is(a, 1)) return b
      if (is(b, 1)) return a
      if (b.k === 'n' && a.k !== 'n') return simp(op('*', b, a))
      if (a.k === 'n' && b.k === 'op' && b.op === '*' && b.a.k === 'n') return simp(op('*', n(a.v * b.a.v), b.b))
      if (a.k !== 'n' && b.k === 'op' && b.op === '*' && b.a.k === 'n') return simp(op('*', b.a, op('*', a, b.b)))
      if (b.k === 'op' && b.op === '/' && (is(b.a, 1) || a.k === 'n')) return simp(op('/', op('*', a, b.a), b.b))
      if (a.k === 'op' && a.op === '/' && is(a.a, 1)) return simp(op('/', b, a.b))
      break
    case '/': if (is(a, 0)) return n(0); if (is(b, 1)) return a; if (show(a) === show(b)) return n(1); if (a.k === 'n' && b.k === 'n') { const g = gcd(Math.abs(a.v), Math.abs(b.v)); if (g > 1 && Number.isInteger(a.v) && Number.isInteger(b.v)) return op('/', n(a.v / g), n(b.v / g)) } break
    case '^': if (is(b, 1)) return a; if (is(b, 0)) return n(1); if (is(a, 1)) return n(1); if (a.k === 'op' && a.op === '^' && a.b.k === 'n' && b.k === 'n') return simp(op('^', a.a, n(a.b.v * b.v))); break
  }
  return op(e.op, a, b)
}
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a)

/** 写回人看的样子 */
export function show(e: E): string {
  const lv = (x: E) => (x.k === 'op' ? { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 }[x.op] : x.k === 'n' && x.v < 0 ? 1 : x.k === 'n' && !Number.isInteger(x.v) ? 5 : 5)
  const w = (x: E, min: number) => (lv(x) < min ? `(${show(x)})` : show(x))
  switch (e.k) {
    case 'n': return String(+e.v.toPrecision(10)).replace('-', '−')
    case 'x': return 'x'
    case 'c': return e.name === 'pi' ? 'π' : 'e'
    case 'fn': return e.f === 'sqrt' ? `√${e.a.k === 'n' || e.a.k === 'x' ? show(e.a) : `(${show(e.a)})`}` : e.f === 'exp' ? `e^${w(e.a, 5)}` : `${e.f}${e.a.k === 'x' || (e.a.k === 'op' && e.a.op === '*' && e.a.a.k === 'n' && e.a.b.k === 'x') ? ' ' + show(e.a) : `(${show(e.a)})`}`
    case 'op':
      if (e.op === '*') return is(e.a, -1) ? '−' + w(e.b, 2) : e.a.k === 'n' && (e.b.k !== 'n' && !(e.b.k === 'op' && e.b.op === '/')) ? w(e.a, 0) + (e.b.k === 'op' && e.b.op === '*' && e.b.a.k === 'n' ? '·' : e.b.k === 'fn' ? ' ' : '') + w(e.b, 2) : `${w(e.a, 2)}·${w(e.b, 3)}`
      if (e.op === '/') return `${w(e.a, 2)} / ${w(e.b, 3)}`
      if (e.op === '^') return `${w(e.a, 5)}^${e.b.k === 'x' || (e.b.k === 'n' && e.b.v >= 0 && Number.isInteger(e.b.v)) ? show(e.b) : `(${show(e.b)})`}`
      return `${show(e.a)} ${e.op === '-' ? '−' : '+'} ${e.op === '-' ? w(e.b, 2) : show(e.b)}`
  }
}

export function diff(e: E): E {
  const d = (x: E): E => {
    if (!has(x)) return n(0)
    if (x.k === 'x') return n(1)
    if (x.k === 'op') {
      const { a, b } = x
      switch (x.op) {
        case '+': case '-': return op(x.op, d(a), d(b))
        case '*': return op('+', op('*', d(a), b), op('*', a, d(b)))
        case '/': return op('/', op('-', op('*', d(a), b), op('*', a, d(b))), op('^', b, n(2)))
        case '^':
          if (!has(b)) return op('*', op('*', b, op('^', a, simp(op('-', b, n(1))))), d(a))
          if (!has(a)) return op('*', op('*', x, fn('ln', a)), d(b))
          return op('*', x, op('+', op('*', d(b), fn('ln', a)), op('/', op('*', b, d(a)), a)))
      }
    }
    if (x.k !== 'fn') return n(0)
    const u = x.a
    const outer: Record<string, E> = {
      sin: fn('cos', u), cos: op('*', n(-1), fn('sin', u)), tan: op('/', n(1), op('^', fn('cos', u), n(2))), cot: op('/', n(-1), op('^', fn('sin', u), n(2))), sec: op('/', fn('sin', u), op('^', fn('cos', u), n(2))), csc: op('/', op('*', n(-1), fn('cos', u)), op('^', fn('sin', u), n(2))),
      ln: op('/', n(1), u), log: op('/', n(1), op('*', u, fn('ln', n(10)))), exp: x, sqrt: op('/', n(1), op('*', n(2), x)), abs: op('/', u, x), arcsin: op('/', n(1), fn('sqrt', op('-', n(1), op('^', u, n(2))))), arccos: op('/', n(-1), fn('sqrt', op('-', n(1), op('^', u, n(2))))), arctan: op('/', n(1), op('+', n(1), op('^', u, n(2)))), sinh: fn('cosh', u), cosh: fn('sinh', u),
    }
    return op('*', outer[x.f], d(u))
  }
  let r = d(e)
  for (let i = 0; i < 4; i++) r = simp(r)
  return r
}

/** 小数认回常见的写法 */
export function nice(v: number): string {
  if (Math.abs(v) < 1e-7) return '0'
  for (const [c, t] of [[1, ''], [Math.PI, 'π'], [Math.E, 'e'], [Math.SQRT2, '√2'], [Math.sqrt(3), '√3'], [Math.LN2, 'ln 2'], [1 / Math.E, '1/e'], [Math.E ** 2, 'e²'], [Math.E ** 3, 'e³'], [Math.LN10, 'ln 10'], [Math.log(3), 'ln 3'], [Math.sqrt(Math.E), '√e']] as const)
    for (let q = 1; q <= 12; q++) {
      const p = Math.round((v / c) * q)
      if (p && Math.abs(p) < 1000 && Math.abs((p * c) / q - v) < Math.max(1, Math.abs(v)) * 2e-6) {
        const s = p < 0 ? '−' : ''
        const a = Math.abs(p)
        return !t ? s + (q === 1 ? a : `${a}/${q}`) : s + (a === 1 ? '' : a) + t + (q === 1 ? '' : `/${q}`)
      }
    }
  return String(+v.toPrecision(7)).replace('-', '−')
}

/** 从一侧逼近，返回数值极限；发散返回 ±Infinity，振荡返回 NaN */
function approach(e: E, at: number, side: 1 | -1): number {
  const seq = Array.from({ length: 9 }, (_, i) => (Number.isFinite(at) ? at + side * 10 ** -(i * 0.5 + 0.7) : Math.sign(at) * 10 ** (i * 0.6 + 0.8))).map((x) => evaluate(e, x))
  const tail = seq.filter((v) => !Number.isNaN(v)).slice(-6)
  if (tail.length < 4) return NaN
  if (tail.every((v, i) => !i || Math.abs(v) >= Math.abs(tail[i - 1]) * 1.15) && Math.abs(tail.at(-1)!) > 30) return Math.sign(tail.at(-1)!) * Infinity
  // 对数这种发散得慢：每一步都往同一头走，而且步子不变小
  const step = tail.slice(1).map((v, i) => v - tail[i])
  if (step.every((v) => v * step[0] > 0 && Math.abs(v) > 0.3) && Math.abs(step.at(-1)!) > 0.9 * Math.abs(step[0])) return Math.sign(step[0]) * Infinity
  // 离得太近会被舍入误差带偏，取变化最小的那一段再外推一次
  let best = NaN
  let gap = Infinity
  for (let i = 1; i < seq.length; i++) {
    const g = Math.abs(seq[i] - seq[i - 1])
    if (g < gap) [gap, best] = [g, seq[i] + (seq[i] - seq[i - 1]) * (g > 1e-9 ? 0.46 : 0)]
  }
  return gap < Math.max(1e-3, Math.abs(best) * 0.02) ? best : NaN
}
const POINT = (at: number) => (at === Infinity ? '+∞' : at === -Infinity ? '−∞' : nice(at))
const spot = (v: number) => (v === Infinity ? '∞' : v === -Infinity ? '−∞' : nice(v))

/** 认出一道极限题 */
export function limitOf(q: string): { e: E; at: number; side: 0 | 1 | -1; text: string } | null {
  const s = tidy(q.replace(/[，。？?！!]/g, ' ').replace(/趋(近|向)?于?|逼近|→|->|\\to/g, '→').replace(/\\lim|_/g, (m) => (m === '_' ? '' : 'lim')).replace(/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '(($1)/($2))').replace(/\\/g, ''))
  const m = /([a-z])\s*→\s*([-+]?\s*(?:inf|[\d./]+|pi(?:\/\d+)?|e))\s*([+-])?(?=[^\d]|$)/.exec(s)
  if (!m || !/lim|极限/.test(s)) return null
  const at = m[2].includes('inf') ? (m[2].includes('-') ? -Infinity : Infinity) : evaluate(parse(m[2].replace(/\s/g, '')), 0)
  const rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/lim|求|计算|算|的?极限|是多少|是什么|等于多少|等于|为|时|当|推一步|一步|怎么|下一步|帮我|一下|=|,|:/g, ' ').replace(/^\s*\(\s*\)|\(\s*\)/g, ' ').trim()
  if (!rest) return null
  try {
    return { e: parse(rest, m[1]), at, side: m[3] === '+' ? 1 : m[3] === '-' ? -1 : 0, text: rest }
  } catch {
    return null
  }
}

const quotient = (e: E): [E, E] | null => (e.k === 'op' && e.op === '/' ? [e.a, e.b] : e.k === 'op' && e.op === '*' && e.b.k === 'op' && e.b.op === '/' ? [simp(op('*', e.a, e.b.a)), e.b.b] : null)

export function limit(q: string): string | null {
  const p = limitOf(q)
  if (!p) return null
  const { e, at } = p
  const l = p.side === 1 ? NaN : approach(e, at, -1)
  const r = p.side === -1 ? NaN : Number.isFinite(at) ? approach(e, at, 1) : approach(e, at, 1)
  const inf = !Number.isFinite(at)
  const value = inf ? r : p.side ? (p.side > 0 ? r : l) : Number.isNaN(l) && !Number.isNaN(r) ? r : l === r || Math.abs(l - r) < Math.max(1e-4, Math.abs(l) * 1e-4) ? (l + r) / 2 : NaN
  const head = `x → ${POINT(at)}${p.side === 1 ? '⁺' : p.side === -1 ? '⁻' : ''}，f(x) = ${show(e)}。`
  if (!inf && !p.side && !Number.isNaN(l) && !Number.isNaN(r) && Number.isNaN(value)) return `${head}\n\n左边逼近是 ${spot(l)}，右边逼近是 ${spot(r)}，两边不一样，极限不存在。`
  if (Number.isNaN(value)) return `${head}\n\n我取了一串越来越近的点代进去，数值定不下来，要么极限不存在，要么我的办法不管用。先试试找两个子列趋于不同的值。`

  const out = [head]
  const direct = Number.isFinite(at) ? evaluate(e, at) : NaN
  if (Number.isFinite(direct) && Math.abs(direct - value) < 1e-6 * Math.max(1, Math.abs(value))) return `${head}\n\n分母不为零，函数在这一点连续，直接代进去就行：${nice(direct)}。`
  let f = e
  let uv = quotient(f)
  if (!uv && e.k === 'op' && e.op === '^' && has(e.a) && has(e.b)) {
    out.push(`底和指数都在变，先取对数：ln f = (${show(e.b)})·ln(${show(e.a)})。求出它的极限 k，原式就是 e^k。`)
    const k = Math.log(value)
    if (Number.isFinite(k)) out.push(`k = ${nice(k)}，所以极限是 ${nice(value)}。`)
    return out.join('\n\n')
  }
  for (let i = 0; uv && i < 3; i++) {
    const [u, v] = uv
    const [a, b] = [inf ? approach(u, at, 1) : evaluate(u, at), inf ? approach(v, at, 1) : evaluate(v, at)]
    const kind = Math.abs(a) < 1e-9 && Math.abs(b) < 1e-9 ? '0/0' : !Number.isFinite(a) && !Number.isFinite(b) ? '∞/∞' : ''
    if (!kind) {
      if (Number.isFinite(value)) out.push(`现在可以代了：${show(f)} → ${spot(value)}。`)
      else out.push(`分母趋于零而分子不趋于零，所以是${value > 0 ? '正' : '负'}无穷。`)
      return out.join('\n\n')
    }
    const [du, dv] = [diff(u), diff(v)]
    f = simp(op('/', du, dv))
    out.push(`${i ? '还是' : '直接代进去是'} ${kind}。分子分母各求导：分子变成 ${show(du)}，分母变成 ${show(dv)}。`)
    uv = quotient(f)
    if (!uv) break
  }
  out.push(`极限是 ${spot(value)}。`)
  if (uv || out.length === 2) {
    const near = inf ? 1000 * Math.sign(at) : at + 0.001 * (p.side || 1)
    out.push(`代一个很近的点核对：x = ${+near.toPrecision(6)} 时，f(x) ≈ ${+evaluate(e, near).toPrecision(6)}。`)
  }
  return out.join('\n\n')
}

export function derivative(q: string): string | null {
  const m = /(?:求导?|导数|求导)[:：]?\s*(?:y\s*=|f\s*\(x\)\s*=)?\s*(.+)$/i.exec(q) ?? /^(?:y\s*=|f\s*\(x\)\s*=)?\s*(.+?)\s*的导数/i.exec(q) ?? /^(?:y\s*=|f\s*\(x\)\s*=)?\s*(.+?)\s*(?:怎么)?求导/i.exec(q)
  const src = m?.[1].replace(/^(?:求|对|帮我|一下)\s*/, '').replace(/(?:的导数|求导|怎么求|是多少|是什么|[?？。])+$/g, '').replace(/^\s*(?:y|f\(x\))\s*=/, '').trim()
  if (!src || !/x/i.test(src) || /[\u4e00-\u9fff]/.test(src)) return null
  try {
    const e = parse(src)
    const d = diff(e)
    // 拿一点核对，免得化简出错
    const h = 1e-5
    const at = [0.7, 1.3, 0.31].find((x) => Number.isFinite(evaluate(e, x + h)) && Number.isFinite(evaluate(d, x)))
    if (at === undefined || Math.abs((evaluate(e, at + h) - evaluate(e, at - h)) / (2 * h) - evaluate(d, at)) > 1e-3 * Math.max(1, Math.abs(evaluate(d, at)))) return null
    return `(${show(e)})′ = ${show(d)}\n\n${rule(e)}`
  } catch {
    return null
  }
}
const rule = (e: E): string =>
  e.k === 'op' && e.op === '*' && has(e.a) && has(e.b) ? '两个因子都含 x，用乘法法则：前导后不导，加上前不导后导。'
  : e.k === 'op' && e.op === '/' && has(e.b) ? '用除法法则：上导下不导，减去上不导下导，除以分母的平方。'
  : e.k === 'fn' && e.a.k !== 'x' ? '是复合函数，外层求导以后还要乘上里面那一层的导数。'
  : e.k === 'op' && e.op === '^' && has(e.a) && has(e.b) ? '底和指数都含 x，先取对数再求导。'
  : '逐项求导就行。'

/** 只含数字和四则运算的式子 */
export function arithmetic(q: string): string | null {
  const zh: Record<string, string> = { 零: '0', 一: '1', 二: '2', 两: '2', 三: '3', 四: '4', 五: '5', 六: '6', 七: '7', 八: '8', 九: '9', 十: '10', 加: '+', 减: '-', 乘: '*', 乘以: '*', 除以: '/' }
  const src = tidy(q).replace(/(帮我|请|计算|算一下|算)/g, '').replace(/(等于(多少|几)|是多少|得(多少|几)|=|\?|\s)+$/g, '').replace(/乘以|除以|[零一二两三四五六七八九十加减乘]/g, (c) => zh[c] ?? c).replace(/\s/g, '')
  if (/^\d{4}-\d{1,2}(-\d{1,2})?$/.test(src)) return null
  const root = /^(?:sqrt\(?(\d+(?:\.\d+)?)\)?|(\d+(?:\.\d+)?)的平方根|(?:根号)(\d+(?:\.\d+)?))$/.exec(src)
  if (root) return nice(Math.sqrt(Number(root[1] ?? root[2] ?? root[3]))).replace(/^√(\d+)$/, (_, d) => `√${d}，约 ${+Math.sqrt(Number(d)).toPrecision(8)}`)
  if (!/^[-\d.+*/()^%e]+$|^[-\d.+*/()^%a-z]*(sqrt|sin|cos|ln|log|exp)[-\d.+*/()^%a-z]*$/.test(src) || (!/\d[)]*[+\-*/^%]\(?-?[\d(]/.test(src) && !/(sqrt|sin|cos|ln|log|exp)/.test(src))) return null
  try {
    if (src.includes('%')) { const [a, b, ...more] = src.split('%').map(Number); return more.length || Number.isNaN(a + b) ? null : b ? String(a % b) : '除数是零，没有结果。' }
    const v = evaluate(parse(src), 0)
    return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : /\/\(?0/.test(src) ? '除数是零，没有结果。' : null
  } catch {
    return null
  }
}

/** 进制换算、补码 */
export function bases(q: string): string | null {
  const s = q.normalize('NFKC').toLowerCase().replace(/−/g, '-').replace(/\s+/g, ' ')
  const comp = /(-?\d+)\s*(?:的|用|写成)?\s*(?:(4|8|16|32|八|十六|三十二)\s*位)?\s*(?:二进制)?补码/.exec(s)
  if (comp) {
    const v = Number(comp[1])
    const bits = { 八: 8, 十六: 16, 三十二: 32 }[comp[2] ?? ''] ?? Number(comp[2] ?? (v >= -128 && v <= 127 ? 8 : 16))
    if (v < -(2 ** (bits - 1)) || v >= 2 ** (bits - 1)) return `${bits} 位补码只能表示 −${2 ** (bits - 1)} 到 ${2 ** (bits - 1) - 1}，${v} 放不下。`
    const b = (((v % 2 ** bits) + 2 ** bits) % 2 ** bits).toString(2).padStart(bits, '0').replace(/(....)(?=.)/g, '$1 ')
    if (v >= 0) return `${b}。\n\n非负数的补码就是它的二进制，前面补零。`
    const p = (-v).toString(2).padStart(bits, '0').replace(/(....)(?=.)/g, '$1 ')
    return `${b}。\n\n${-v} 是 ${p}，各位取反再加 1。也可以直接验算：最高位的权是 −${2 ** (bits - 1)}，其余照旧。`
  }
  const to = /(二|八|十六|十)进制(?:[是=为怎么写多少表示]|$|的|数)*[?？]*$/.exec(s)?.[1]
  const m = /(0x[\da-f]+|0b[01]+|0o[0-7]+|\d+)(?=[^\da-z]|$)/.exec(s)
  if (!m || !/进制|0x|0b/.test(s)) return null
  const v = Number(m[1])
  const from = /(二|八|十六)进制\s*(?:数|的)?\s*([\da-f]+)/.exec(s)
  const val = from && !(to && from.index + from[0].length >= s.length) ? parseInt(from[2], { 二: 2, 八: 8, 十六: 16 }[from[1]]!) : v
  if (!Number.isSafeInteger(val)) return null
  const all = { 十: String(val), 二: '0b' + val.toString(2), 八: '0o' + val.toString(8), 十六: '0x' + val.toString(16).toUpperCase() }
  return to && String(m[1]) !== all[to as '十'] ? `${all[to as '十']}。` : `十进制 ${all.十}，二进制 ${all.二}，十六进制 ${all.十六}。`
}
