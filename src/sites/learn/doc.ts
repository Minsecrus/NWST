// 课件排版：一小撮 Markdown 加一小撮 TeX，输入全部是本站自己的讲义。
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

const SYM: Record<string, string> = {
  to: '→', le: '≤', ge: '≥', ne: '≠', infty: '∞', eps: 'ε', delta: 'δ', theta: 'θ', omega: 'ω', mu: 'μ', pi: 'π', phi: 'φ', tau: 'τ',
  rho: 'ρ', alpha: 'α', eta: 'η', beta: 'β', gamma: 'γ', Delta: 'Δ', int: '∫', cdot: '·', times: '×', forall: '∀', exists: '∃', in: '∈', dots: '…',
  approx: '≈', pm: '±', sim: '~', quad: '\u2003', ',': '\u2009', '{': '{', '}': '}', '%': '%',
}
/** 上下限写在正上正下的算子 */
const OPS: Record<string, string> = { sum: '∑', lim: 'lim', sup: 'sup', inf: 'inf', max: 'max', min: 'min' }
const FNS = new Set(['sin', 'cos', 'tan', 'ln', 'log', 'exp', 'arctan'])

const greek = (s: string) => (/^[α-ω]$/.test(s) ? `<i>${s}</i>` : s)
/** 上下标同时出现时叠放 */
const pair = (sub: string, sup: string) =>
  sub && sup ? `<span class="learn-ss"><sup>${sup}</sup><sub>${sub}</sub></span>` : (sub && `<sub>${sub}</sub>`) + (sup && `<sup>${sup}</sup>`)

function tex(src: string, display = false): string {
  let i = 0
  const group = (): string => {
    if (src[i] === '{') {
      const from = ++i
      for (let depth = 1; i < src.length; i++) {
        if (src[i] === '\\') i++
        else if (src[i] === '{') depth++
        else if (src[i] === '}' && !--depth) break
      }
      return src.slice(from, i++)
    }
    if (src[i] === '\\') {
      const m = /^\\([a-zA-Z]+|.)/.exec(src.slice(i))!
      i += m[0].length
      return m[0]
    }
    return src[i++] ?? ''
  }
  const scripts = () => {
    const r = { sub: '', sup: '' }
    while (src[i] === '_' || src[i] === '^') {
      const k = src[i++] === '_' ? 'sub' : 'sup'
      r[k] = tex(group())
    }
    return r
  }
  let out = ''
  while (i < src.length) {
    const c = src[i]
    if (c === '\\') {
      const name = /^\\([a-zA-Z]+|.)/.exec(src.slice(i))![1]
      i += name.length + 1
      if (name in OPS) {
        const { sub, sup } = scripts()
        const cls = name === 'sum' ? 'learn-op big' : 'learn-op'
        out += display && (sub || sup)
          ? `<span class="${cls}"><span>${sup}</span><b>${OPS[name]}</b><span>${sub}</span></span>`
          : OPS[name] + pair(sub, sup)
      } else if (name === 'frac') out += `<span class="learn-fr"><span>${tex(group())}</span><span>${tex(group())}</span></span>`
      else if (name === 'sqrt') out += `<span class="learn-rt">√<span>${tex(group())}</span></span>`
      else if (name === 'text') out += esc(group())
      else if (name === 'vec') out += `<b>${esc(group())}</b>`
      else if (name === 'dot') out += `<i>${tex(group()).replace(/<\/?i>/g, '')}\u0307</i>`
      else if (name === 'ddot') out += `<i>${tex(group()).replace(/<\/?i>/g, '')}\u0308</i>`
      else if (FNS.has(name)) out += name + (/[\s({_^]/.test(src[i] ?? '') ? '' : '\u2009')
      else out += greek(SYM[name] ?? name)
    } else if (c === '_' || c === '^') {
      const { sub, sup } = scripts()
      out += pair(sub, sup)
    } else if (c === '{') out += tex(group())
    else if (/[a-zA-Zα-ω]/.test(c)) {
      const w = /^[a-zA-Zα-ω]+/.exec(src.slice(i))![0]
      i += w.length
      out += `<i>${w}</i>`
    } else {
      out += c === '-' ? '−' : c === "'" ? '′' : esc(c)
      i++
    }
  }
  return out
}

const inline = (s: string) =>
  s
    .split(/(\$[^$]+\$|⟦[^⟧]+⟧)/)
    .map((p) =>
      p.startsWith('$') && p.length > 1 ? `<span class="learn-m">${tex(p.slice(1, -1))}</span>`
        : p.startsWith('⟦') ? `<code>${esc(p.slice(1, -1))}</code>`
          : esc(p).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>'),
    )
    .join('')

/** 空行分段；⟦代码⟧；## 小标题；$$ 独立公式；``` 代码；1. 题目 */
export function render(src: string): string {
  const out: string[] = []
  const blocks = src.trim().split(/(```[\s\S]*?```)/).flatMap((b) => (b.startsWith('```') ? [b] : b.split(/\n\s*\n/)))
  for (const raw of blocks) {
    const b = raw.trim()
    if (!b) continue
    if (b.startsWith('```')) out.push(`<pre>${esc(b.slice(3, -3).replace(/^\n|\n$/g, ''))}</pre>`)
    else if (b.startsWith('## ')) out.push(`<h2>${inline(b.slice(3))}</h2>`)
    else if (b.startsWith('$$')) out.push(`<div class="learn-eq">${tex(b.slice(2, -2).trim(), true)}</div>`)
    else if (/^\d+\. /.test(b))
      out.push(`<ol>${b.split(/\n(?=\d+\. )/).map((l) => `<li>${inline(l.replace(/^\d+\. /, ''))}</li>`).join('')}</ol>`)
    else out.push(`<p>${inline(b.replace(/\n/g, ''))}</p>`)
  }
  return out.join('')
}
