import type { Doc, Mark } from './world'

// 批作业：看写到了哪几个要点，有没有犯典型的错，单位写没写。规则在 rubric.ts。

export interface Rule {
  full: number
  /** 要点：命中得分，没命中说一句 */
  need: [re: RegExp, pts: number, miss: string][]
  /** 典型错误：命中后至多得 max 分，并说这一句。not 命中时不算 */
  bad?: { re: RegExp; max: number; say: string; not?: RegExp }[]
  /** 另一条路也走得通 */
  alt?: { re: RegExp; max: number; say: string }
  /** 有数没有单位、单位写错 */
  unit?: { when: RegExp; has: RegExp; minus: number; say: string }[]
  /** 正则说不清的检查 */
  look?: (t: string, raw: string) => { max: number; say: string } | undefined
  /** 少于这么多字，算没有过程 */
  min?: number
  good?: string
}

const SUP: Record<string, string> = { '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', '⁻': '-', '⁺': '+', ⁿ: 'n', ⁱ: 'i' }
const SUB: Record<string, string> = { '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', ₙ: 'n', ₘ: 'm', ₖ: 'k', ₚ: 'p', ₜ: 't', '₊': '+' }
const GREEK: [RegExp, string][] = [[/\\?var(epsilon|phi|theta)/g, '\\$1'], [/\\?epsilon|\\eps/g, 'ε'], [/\\?theta/g, 'θ'], [/\\?omega/g, 'ω'], [/\\?alpha/g, 'α'], [/\\phi|\bphi\b/g, 'φ'], [/\\mu|\bmu\b/g, 'μ'], [/\\pi|\bpi\b/g, 'π'], [/\\infty/g, '∞']]

/** 同一个式子有很多种打法，先拉平：小写、半角、希腊字母、上下标，去掉空白、乘号和 TeX 的记号 */
export function norm(s: string): string {
  let t = s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).toLowerCase()
  t = t.replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁻⁺ⁿⁱ]+/g, (m) => '^' + [...m].map((c) => SUP[c]).join('')).replace(/[₀-₉ₙₘₖₚₜ₊]/g, (c) => SUB[c] ?? c)
  for (const [re, to] of GREEK) t = t.replace(re, to)
  t = t.replace(/\\sqrt\s*\{([^{}]*)\}/g, '√($1)').replace(/\bsqrt\b/g, '√').replace(/根号/g, '√')
  // 分式可以套两层
  for (let i = 0; i < 3; i++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)')
  t = t.replace(/\(([\w.]+)\)\/\(([\w.]+)\)/g, '$1/$2').replace(/\/\(([\w.]+)\)/g, '/$1')
  t = t.replace(/\\(le|leq|leqslant)\b|≤|⩽|≦|<=|不大于|不超过/g, '<=').replace(/\\(ge|geq|geqslant)\b|≥|⩾|≧|>=|不小于/g, '>=').replace(/\\(ne|neq)\b|≠|!=/g, '≠').replace(/\\to\b|\\rightarrow|→|⟶|->/g, '→')
  t = t.replace(/\\(cdot|times|quad|left|right|text|mathrm|displaystyle|,|;|!)/g, '').replace(/[−–—]/g, '-').replace(/÷/g, '/')
  return t.replace(/[\s$\\{}*·×⋅_，。、；：“”‘’`~]/g, '')
}
const chars = (s: string) => [...s.replace(/\s/g, '')].length
export const half = (n: number) => Math.round(n * 2) / 2

export function mark(raw: string, rule: Rule, n: string, question = ''): Mark {
  const { full } = rule
  const out = (got: number, say: string): Mark => ({ n, got: Math.max(0, Math.min(full, Math.round(got * 10) / 10)), full, say })
  const text = raw.trim()
  if (!text) return out(0, '没有写。')
  if (/^(不会|不懂|不知道|没做|略|无|空|同上|\?+|？+|\.+|。+|待补|todo)[。.!！?？]*$/i.test(text)) return out(0, '写到哪一步卡住了，把那一步写上，也能给分。')
  const t = norm(text)
  const q = norm(question)
  if (t.length > 12 && q && (q.includes(t) || (t.includes(q) && t.length < q.length + 15))) return out(0, '这是把题目抄了一遍。')
  let got = 0
  const miss: string[] = []
  for (const [re, pts, say] of rule.need) {
    if (re.test(t)) got += pts
    else miss.push(say)
  }
  const bad = rule.bad?.find((b) => b.re.test(t) && !b.not?.test(t))
  if (bad) return out(Math.min(got, bad.max), bad.say)
  const seen = rule.look?.(t, text)
  if (seen) return out(Math.min(got, seen.max), seen.say)
  if (rule.alt?.re.test(t)) return out(Math.max(got, rule.alt.max), rule.alt.say)
  if (!got) return out(0, chars(text) < 12 ? `只写了“${text.replace(/\s+/g, ' ').slice(0, 14)}”，看不出是怎么来的。` : `没有写到点子上。${miss[0]}`)
  const u = rule.unit?.find((x) => x.when.test(t) && !x.has.test(t))
  if (u) return out(got - u.minus, u.say + (miss.length ? miss[0] : ''))
  if (rule.min && chars(text) < rule.min) return out(Math.min(got, full / 2), miss.length ? miss[0] : '结论对，过程没有写，只能给一半。')
  return out(got, miss.length ? miss.slice(0, 2).join('') : (rule.good ?? ''))
}

/** 附件里的答案：按题号写的分到各题；没有题号的整份留着，给还空着的题用 */
export function fromFiles(files: Doc[], n: number): { parts: string[]; whole: string } {
  const parts = Array<string>(n).fill('')
  const whole: string[] = []
  for (const f of files) {
    const text = f.text.trim()
    if (!text || isCode(f)) continue
    const cut = text.split(/^\s*(?:#+\s*)?(?:第\s*)?([1-9]|[一二三四五六七八九])\s*(?:题|[.、．:：)）])\s*/m)
    if (cut.length < 3) whole.push(text)
    for (let i = 1; i < cut.length; i += 2) {
      const k = (/\d/.test(cut[i]) ? +cut[i] : '一二三四五六七八九'.indexOf(cut[i]) + 1) - 1
      if (k >= 0 && k < n) parts[k] = [parts[k], cut[i + 1]].filter((x) => x.trim()).join('\n')
    }
  }
  return { parts, whole: whole.join('\n') }
}
const isCode = (f: Doc) => /\.(c|h|py|js|sh)$/i.test(f.name) || /^\s*#include\s*</m.test(f.text)

export interface Paperwork {
  text: string[]
  files: Doc[]
  rules: Rule[]
  questions: string[]
  labels?: string[]
  /** 这门课收不收代码 */
  code?: boolean
}
export interface Judged {
  marks: Mark[]
  score: number
  full: number
  /** 附件和格式上的问题，写进总评 */
  notes: string[]
}
export function judgeWork({ text, files, rules, questions, labels, code }: Paperwork): Judged {
  const extra = fromFiles(files, rules.length)
  const marks = rules.map((r, i) => mark([text[i], extra.parts[i]].filter((x) => x?.trim()).join('\n') || extra.whole, r, labels?.[i] ?? `第 ${i + 1} 题`, questions[i]))
  const notes: string[] = []
  for (const f of files) {
    if (!f.text.trim()) notes.push(`附件 ${f.name} 打开是空的。`)
    else if (isCode(f) && !code) notes.push(`附件 ${f.name} 是一份代码，是不是交错课了？`)
  }
  const all = [...text, ...files.map((f) => f.text)].join('\n')
  if (/作为(一个|一名)?\s*(ai|人工智能|大?语言模型|大模型)/i.test(all)) notes.push('“作为一个 AI”这句是谁说的？自己写。')
  else if (/(希望|愿)(这|以上|本)?.{0,10}(对你|对您).{0,4}有(所)?帮助/.test(all)) notes.push('最后那句“希望对你有帮助”，是写给我的吗？')
  const long = text.map((x) => norm(x)).filter((x) => x.length > 15)
  if (long.length > 1 && new Set(long).size === 1) notes.push('几道题写的是同一段话。')
  return { marks, score: half(marks.reduce((s, m) => s + m.got, 0)), full: rules.reduce((s, r) => s + r.full, 0), notes }
}

/** 几个助教的口气 */
const VOICE: Record<string, { all: string; none: string; lead: (names: string) => string }> = {
  江悦: { all: '全对，每一步都有交代。顾老师看了大概会说“还行”。', none: '这一份等于没有交。先挑一题写，写错了我给你标出来。', lead: (n) => `${n}没有写。` },
  程一诺: { all: '满分。估算那题的数据也交代得清楚。', none: '白卷。至少把受力图画了，图也有分。', lead: (n) => `${n}空着。` },
  应书瑶: { all: '全对，写得很清楚，安老师让我在这里画个笑脸，我画了。', none: '这份是空的，是不是交错文件了？可以重交。', lead: (n) => `${n}没写，补上可以重交。` },
  沙一鸣: { all: '可以。', none: '书面题也算分，写三句话就行。', lead: (n) => `${n}没写。` },
}
const FALL = { all: '写得很好。', none: '没有看到内容。', lead: (n: string) => `${n}没有写。` }

/** 不属于哪一题的话：附件、口气、迟交 */
export const aside = (j: Judged, late = 0, rate = 1) =>
  j.notes.join('') + (late <= 0 ? '' : rate > 0 ? `迟交，${j.score} 分按${rate === 0.8 ? '八折' : ` ${Math.round(rate * 10)} 成`}计。` : '已经过了收作业的时间，批给你看，不记分。')

/** 总评，写进批改通知：先说空着的，再说丢分最多的两处 */
export function remark(by: string, j: Judged, late = 0, rate = 1): string {
  const v = VOICE[by] ?? FALL
  const out: string[] = []
  const blank = j.marks.filter((m) => m.say === '没有写。')
  if (blank.length === j.marks.length) out.push(v.none)
  else {
    if (blank.length) out.push(v.lead(blank.map((m) => m.n).join('、')))
    const lost = j.marks.filter((m) => m.got < m.full && !blank.includes(m) && m.say).sort((a, b) => a.got - a.full - (b.got - b.full)).slice(0, 2)
    out.push(...lost.map((m) => `${m.n}：${m.say}`))
    if (!blank.length && !lost.length && j.score >= j.full) out.push(v.all)
  }
  return aside(j, late, rate) + out.join('')
}
