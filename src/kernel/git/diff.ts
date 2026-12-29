// 行级 diff。先用 jsdiff 求最长公共子序列，再照 xdiff 的规则滑动改动块，结果与 git 默认输出一致。
import { diffArrays } from 'diff'

export interface Line {
  op: ' ' | '+' | '-'
  text: string
  /** 文件最后一行且没有换行符 */
  noeol?: boolean
}
export interface Hunk {
  oldStart: number
  oldLines: number
  newStart: number
  newLines: number
  /** @@ 后面跟着的那行上下文 */
  section: string
  lines: Line[]
}

/** 每行保留自己的换行符，这样“末尾少一个换行”也算改动 */
const split = (s: string) => s.match(/[^\n]*\n|[^\n]+$/g) ?? []

interface Side {
  rows: string[]
  changed: boolean[]
}

/** 哪些旧行被删、哪些新行是加的 */
export function changes(oldText: string, newText: string): [Side, Side] {
  const a: Side = { rows: split(oldText), changed: [] }
  const b: Side = { rows: split(newText), changed: [] }
  for (const part of diffArrays(a.rows, b.rows)) {
    for (let i = 0; i < part.value.length; i++) {
      if (!part.added) a.changed.push(!!part.removed)
      if (!part.removed) b.changed.push(!!part.added)
    }
  }
  compact(a, b)
  compact(b, a)
  return [a, b]
}

interface Group {
  start: number
  end: number
}
const groupAt = (s: Side, start: number): Group => {
  let end = start
  while (s.changed[end]) end++
  return { start, end }
}
const next = (s: Side, g: Group) => {
  if (g.end === s.rows.length) return false
  Object.assign(g, groupAt(s, g.end + 1))
  return true
}
const prev = (s: Side, g: Group) => {
  if (g.start === 0) return false
  g.end = g.start - 1
  g.start = g.end
  while (s.changed[g.start - 1]) g.start--
  return true
}
const up = (s: Side, g: Group) => {
  if (g.start === 0 || s.rows[g.start - 1] !== s.rows[g.end - 1]) return false
  s.changed[--g.start] = true
  s.changed[--g.end] = false
  while (s.changed[g.start - 1]) g.start--
  return true
}
const down = (s: Side, g: Group) => {
  if (g.end === s.rows.length || s.rows[g.start] !== s.rows[g.end]) return false
  s.changed[g.start++] = false
  s.changed[g.end++] = true
  while (s.changed[g.end]) g.end++
  return true
}

function compact(s: Side, other: Side) {
  const g = groupAt(s, 0)
  const o = groupAt(other, 0)
  for (;;) {
    if (g.end !== g.start) {
      let size: number
      let earliest: number
      let match: number
      do {
        size = g.end - g.start
        match = -1
        while (up(s, g)) prev(other, o)
        earliest = g.end
        if (o.end > o.start) match = g.end
        while (down(s, g)) {
          next(other, o)
          if (o.end > o.start) match = g.end
        }
      } while (size !== g.end - g.start)
      if (g.end !== earliest) {
        if (match !== -1) {
          while (o.end === o.start) {
            up(s, g)
            prev(other, o)
          }
        } else {
          let best = -1
          let bestScore: Score = { indent: 0, penalty: 0 }
          for (let shift = Math.max(earliest, g.end - size - 1, g.end - 100); shift <= g.end; shift++) {
            const score = { indent: 0, penalty: 0 }
            measure(s, shift, score)
            measure(s, shift - size, score)
            if (best === -1 || 60 * Math.sign(score.indent - bestScore.indent) + score.penalty - bestScore.penalty <= 0) {
              best = shift
              bestScore = score
            }
          }
          while (g.end > best) {
            up(s, g)
            prev(other, o)
          }
        }
      }
    }
    if (!next(s, g)) break
    next(other, o)
  }
}

interface Score {
  indent: number
  penalty: number
}
/** 缩进；空行为 -1 */
function indentOf(row: string | undefined) {
  let n = 0
  for (const ch of row ?? '') {
    if (ch === ' ') n++
    else if (ch === '\t') n += 8 - (n % 8)
    else if (!/\s/.test(ch)) return Math.min(n, 200)
  }
  return -1
}
function measure(s: Side, at: number, score: Score) {
  const eof = at >= s.rows.length
  const own = eof ? -1 : indentOf(s.rows[at])
  const scan = (step: 1 | -1) => {
    let blank = 0
    for (let i = at + step; i >= 0 && i < s.rows.length; i += step) {
      const n = indentOf(s.rows[i])
      if (n !== -1) return [blank, n]
      if (++blank === 20) return [blank, 0]
    }
    return [blank, -1]
  }
  const [preBlank, pre] = scan(-1)
  const [after, post] = scan(1)
  if (pre === -1 && preBlank === 0) score.penalty += 1
  if (eof) score.penalty += 21
  const postBlank = own === -1 ? 1 + after : 0
  const blanks = preBlank + postBlank
  score.penalty += -30 * blanks + 6 * postBlank
  const indent = own !== -1 ? own : post
  score.indent += indent
  if (indent === -1 || pre === -1 || indent === pre) return
  if (indent > pre) score.penalty += blanks ? 10 : -4
  else if (post !== -1 && post > indent) score.penalty += blanks ? 17 : 24
  else score.penalty += blanks ? 17 : 23
}

const enc = new TextEncoder()
/** 按字节截断，不切开汉字 */
function clip(s: string, bytes: number) {
  let n = 0
  let out = ''
  for (const ch of s) {
    n += enc.encode(ch).length
    if (n > bytes) break
    out += ch
  }
  return out
}

export function diffText(oldText: string, newText: string, context = 3): Hunk[] {
  const [a, b] = changes(oldText, newText)
  // 先走一遍，排成一条带新旧行号的序列
  const seq: (Line & { i: number; j: number })[] = []
  let i = 0
  let j = 0
  const line = (op: Line['op'], row: string): Line => (row.endsWith('\n') ? { op, text: row.slice(0, -1) } : { op, text: row, noeol: true })
  while (i < a.rows.length || j < b.rows.length) {
    if (a.changed[i]) seq.push({ ...line('-', a.rows[i]), i: i++, j })
    else if (b.changed[j]) seq.push({ ...line('+', b.rows[j]), i, j: j++ })
    else seq.push({ ...line(' ', a.rows[i]), i: i++, j: j++ })
  }
  const hunks: Hunk[] = []
  let at = 0
  for (;;) {
    const first = seq.findIndex((l, k) => k >= at && l.op !== ' ')
    if (first < 0) break
    let last = first
    for (let k = first; k < seq.length && k - last <= context * 2 + 1; k++) if (seq[k].op !== ' ') last = k
    const from = Math.max(at, first - context)
    const to = Math.min(seq.length, last + context + 1)
    const part = seq.slice(from, to)
    const oldLines = part.filter((l) => l.op !== '+').length
    const newLines = part.filter((l) => l.op !== '-').length
    let section = ''
    for (let k = part[0].i - 1; k >= 0; k--)
      if (/^[A-Za-z_$]/.test(a.rows[k])) {
        section = clip(a.rows[k].trimEnd(), 80).trimEnd()
        break
      }
    hunks.push({
      oldStart: part[0].i + (oldLines ? 1 : 0),
      oldLines,
      newStart: part[0].j + (newLines ? 1 : 0),
      newLines,
      section,
      lines: part.map(({ op, text, noeol }) => (noeol ? { op, text, noeol } : { op, text })),
    })
    at = to
  }
  return hunks
}

/** 新文件每一行对应旧文件的哪一行，新增的为 -1 */
export function lineMap(oldText: string, newText: string): number[] {
  const [a, b] = changes(oldText, newText)
  const map: number[] = []
  let i = 0
  for (let j = 0; j < b.rows.length; j++) {
    if (b.changed[j]) map.push(-1)
    else {
      while (a.changed[i]) i++
      map.push(i++)
    }
  }
  return map
}
