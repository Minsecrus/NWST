// 两个编辑器共用的部分：文本、光标、折行、撤销
import { width } from './fmt'
import type { Ctx } from './shell'
import { VfsError } from './vfs'

export interface Pos {
  y: number
  x: number
}
interface Row {
  /** 从这一行的第几个字符开始 */
  from: number
  text: string
  /** 每个字符画在第几格（按字数，不按宽度） */
  at: number[]
}
/** 一行文字按屏幕宽度折成几排，Tab 展开成空格 */
export function layout(line: string, cols: number): Row[] {
  const out: Row[] = [{ from: 0, text: '', at: [] }]
  let x = 0
  for (let i = 0; i < line.length; i++) {
    const code = line.codePointAt(i)!
    let ch = String.fromCodePoint(code)
    if (ch === '\t') ch = ' '.repeat(8 - (x % 8))
    else if (code < 32) ch = '^' + String.fromCharCode(code + 64)
    const w = width(ch)
    let r = out[out.length - 1]
    if (x + w > cols && x) {
      out.push((r = { from: i, text: '', at: [] }))
      x = 0
    }
    const n = [...r.text].length
    r.at.push(n)
    if (code > 0xffff) (r.at.push(n), i++)
    r.text += ch
    x += w
  }
  return out
}

export class Text {
  lines: string[]
  y = 0
  x = 0
  /** 上下移动时想待在的那一列 */
  want = 0
  top = 0
  saved: string
  /** 文件末尾有没有换行 */
  eol = true
  private past: { lines: string[]; y: number; x: number }[] = []
  private next: { lines: string[]; y: number; x: number }[] = []

  constructor(text: string) {
    this.eol = text === '' || text.endsWith('\n')
    this.lines = text.replace(/\n$/, '').split('\n')
    this.saved = this.text
  }
  get text() {
    return this.lines.length === 1 && !this.lines[0] ? '' : this.lines.join('\n') + (this.eol ? '\n' : '')
  }
  get dirty() {
    return this.text !== this.saved
  }
  get line() {
    return this.lines[this.y]
  }
  move(y: number, x: number, keep = false) {
    this.y = Math.max(0, Math.min(this.lines.length - 1, y))
    this.x = Math.max(0, Math.min(this.line.length, x))
    if (!keep) this.want = this.x
  }
  /** 改动之前记一笔，撤销用 */
  mark() {
    this.past.push({ lines: [...this.lines], y: this.y, x: this.x })
    if (this.past.length > 300) this.past.shift()
    this.next = []
  }
  undo(redo = false): boolean {
    const [from, to] = redo ? [this.next, this.past] : [this.past, this.next]
    const s = from.pop()
    if (!s) return false
    to.push({ lines: this.lines, y: this.y, x: this.x })
    this.lines = s.lines
    this.move(s.y, s.x)
    return true
  }
  insert(s: string) {
    const [a, b] = [this.line.slice(0, this.x), this.line.slice(this.x)]
    const rows = (a + s + b).split('\n')
    this.lines.splice(this.y, 1, ...rows)
    const n = s.split('\n')
    this.move(this.y + n.length - 1, n.length > 1 ? n[n.length - 1].length : this.x + s.length)
  }
  /** 删掉 a 到 b（不含 b），返回删掉的字 */
  cut(a: Pos, b: Pos): string {
    if (a.y > b.y || (a.y === b.y && a.x > b.x)) [a, b] = [b, a]
    const s = this.slice(a, b)
    this.lines.splice(a.y, b.y - a.y + 1, this.lines[a.y].slice(0, a.x) + this.lines[b.y].slice(b.x))
    this.move(a.y, a.x)
    return s
  }
  slice(a: Pos, b: Pos): string {
    if (a.y === b.y) return this.lines[a.y].slice(a.x, b.x)
    return [this.lines[a.y].slice(a.x), ...this.lines.slice(a.y + 1, b.y), this.lines[b.y].slice(0, b.x)].join('\n')
  }
  /** 下一处匹配。从光标后面开始，到头了绕回来 */
  search(re: RegExp, back = false, from: Pos = { y: this.y, x: this.x }): (Pos & { len: number; wrapped: boolean }) | null {
    const g = new RegExp(re.source, re.flags.replace('g', '') + 'g')
    const n = this.lines.length
    for (let i = 0; i <= n; i++) {
      const y = (((from.y + (back ? -i : i)) % n) + n) % n
      const hits = [...this.lines[y].matchAll(g)].filter((m) => m[0] && (i === 0 ? (back ? m.index < from.x : m.index > from.x) : i === n ? (back ? m.index >= from.x : m.index <= from.x) : true))
      const m = back ? hits[hits.length - 1] : hits[0]
      if (m) return { y, x: m.index, len: m[0].length, wrapped: back ? y > from.y || (y === from.y && i > 0) : y < from.y || (y === from.y && i > 0) }
    }
    return null
  }
  /**
   * 画出能看见的部分，顺带把光标留在屏幕里。gutter 是每行左边的东西（行号）。
   * 返回正好 rows 行，以及光标位置。
   */
  view(rows: number, cols: number, gutter: (y: number) => string = () => '', blank = '', paint: (s: string, y: number, from: number) => string = (s) => s): { rows: string[]; cursor: [number, number] } {
    const wide = [...gutter(0)].length
    const lay = (y: number) => layout(this.lines[y], cols - wide)
    if (this.y < this.top) this.top = this.y
    for (;;) {
      let used = 0
      for (let y = this.top; y < this.y; y++) used += lay(y).length
      const own = lay(this.y)
      used += Math.max(1, own.findLastIndex((r) => r.from <= this.x) + 1)
      if (used <= rows || this.top >= this.y) break
      this.top++
    }
    const out: string[] = []
    let cursor: [number, number] = [0, 0]
    for (let y = this.top; y < this.lines.length && out.length < rows; y++) {
      const part = lay(y)
      const mine = y === this.y ? Math.max(0, part.findLastIndex((r) => r.from <= this.x)) : -1
      part.forEach((r, i) => {
        if (out.length >= rows) return
        const g = i ? ' '.repeat(wide) : gutter(y)
        if (i === mine) cursor = [out.length, wide + (r.at[this.x - r.from] ?? [...r.text].length)]
        out.push(g + paint(r.text, y, r.from))
      })
    }
    while (out.length < rows) out.push(blank)
    return { rows: out, cursor }
  }
}

/** 打开文件。读不了时给出原因 */
export function load(c: Ctx, name: string | undefined): { text: string; fresh: boolean; why: string | null } {
  if (!name) return { text: '', fresh: true, why: null }
  const path = c.sh.path(name)
  const st = c.sh.vfs.stat(path)
  if (st?.type === 'dir') return { text: '', fresh: true, why: 'Is a directory' }
  try {
    return { text: c.sh.vfs.read(path), fresh: false, why: null }
  } catch (e) {
    const why = (e as Error).message
    return { text: '', fresh: true, why: why === 'No such file or directory' ? null : why }
  }
}
/** 存盘，返回报错 */
export function store(c: Ctx, name: string, text: string): string | null {
  try {
    c.sh.vfs.write(c.sh.path(name), text)
    return null
  } catch (e) {
    if (!(e instanceof VfsError)) throw e
    return e.message
  }
}
export const writable = (c: Ctx, name: string) => {
  const st = c.sh.vfs.stat(c.sh.path(name))
  return !st || c.sh.opts.user === 'root' || !!((st.owner === c.sh.opts.user ? st.mode >> 6 : st.mode) & 2)
}
