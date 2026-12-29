// git log --graph 的画线规则，照 graph.c 的状态机写。仓库里最多两个父提交，章鱼合并没有实现。
import type { Commit } from './types'

const COLORS = [31, 32, 33, 34, 35, 36]
interface Col {
  hash: string
  color: number
}
type State = 'padding' | 'commit' | 'post' | 'collapsing'

/** 逐个提交喂进来，返回它左侧该画的线。parents 必须已经是要显示的那些 */
export class Graph {
  private cols: Col[] = []
  private next: Col[] = []
  private mapping: number[] = []
  private oldMapping: number[] = []
  width = 0
  private state: State = 'padding'
  private prevState: State = 'padding'
  private at = 0
  private prevAt = 0
  private layout = -1
  private edges = 0
  private prevEdges = 0
  private color = COLORS.length - 1
  private commit = ''
  private parents: string[] = []

  constructor(private paint: boolean) {}

  /** 换到下一个提交 */
  update(c: Pick<Commit, 'hash' | 'parents'>) {
    this.commit = c.hash
    this.parents = c.parents
    this.prevAt = this.at
    ;[this.cols, this.next] = [this.next, []]
    this.mapping = []
    this.width = 0
    this.prevEdges = this.edges
    this.edges = 0
    let seen = false
    let inCols = true
    for (let i = 0; i <= this.cols.length; i++) {
      let hash = this.cols[i]?.hash
      if (i === this.cols.length) {
        if (seen) break
        inCols = false
        hash = this.commit
      }
      if (hash !== this.commit) {
        this.insert(hash, -1)
        continue
      }
      seen = true
      this.at = i
      this.layout = -1
      for (const p of this.parents) {
        if (this.parents.length > 1 || !inCols) this.color = (this.color + 1) % COLORS.length
        this.insert(p, i)
      }
      if (!this.parents.length) this.width += 2
    }
    this.state = 'commit'
  }
  private insert(hash: string, idx: number) {
    let i = this.next.findIndex((c) => c.hash === hash)
    if (i < 0) {
      i = this.next.length
      this.next.push({ hash, color: this.cols.find((c) => c.hash === hash)?.color ?? this.color })
    }
    let to: number
    if (this.parents.length > 1 && idx > -1 && this.layout === -1) {
      const dist = idx - i
      const shift = dist > 1 ? 2 * dist - 3 : 1
      this.layout = dist > 0 ? 0 : 1
      this.edges = this.parents.length + this.layout - 2
      to = this.width + (this.layout - 1) * shift
      this.width += 2 * this.layout
    } else if (this.edges > 0 && i === this.mapping[this.width - 2]) {
      to = this.width - 2
      this.edges = -1
    } else {
      to = this.width
      this.width += 2
    }
    this.mapping[to] = i
  }

  private bar(c: Col, ch: string) {
    return this.paint ? `\x1b[${COLORS[c.color]}m${ch}\x1b[m` : ch
  }
  private target = (i: number) => this.mapping[i] ?? -1
  private settled() {
    return this.mapping.every((t, i) => t === undefined || t < 0 || t === Math.floor(i / 2))
  }
  private to(s: State) {
    this.prevState = this.state
    this.state = s
  }
  private pad(chars: string[]) {
    while (chars.length < this.width) chars.push(' ')
    return chars.join('')
  }
  get done() {
    return this.state === 'padding'
  }

  /** 带 * 的那一行 */
  commitLine(): string {
    const out: string[] = []
    let seen = false
    for (let i = 0; i <= this.cols.length; i++) {
      const col = this.cols[i]
      if (i === this.cols.length && seen) break
      if (!col || col.hash === this.commit) {
        seen = true
        out.push('*')
      } else if (seen && this.edges > 1) out.push(this.bar(col, '\\'))
      else if (seen && this.edges === 1) out.push(this.bar(col, this.prevState === 'post' && this.prevEdges > 0 && this.prevAt < i ? '\\' : '|'))
      else if (this.prevState === 'collapsing' && this.oldMapping[2 * i + 1] === i && this.target(2 * i) < i) out.push(this.bar(col, '/'))
      else out.push(this.bar(col, '|'))
      out.push(' ')
    }
    this.to(this.parents.length > 1 ? 'post' : this.settled() ? 'padding' : 'collapsing')
    return this.pad(out)
  }

  /** 后面每一行左侧的线 */
  line(): string {
    if (this.state === 'post') return this.postLine()
    if (this.state === 'collapsing') return this.collapseLine()
    this.prevState = 'padding'
    return this.pad(this.next.flatMap((c) => [this.bar(c, '|'), ' ']))
  }
  private postLine() {
    const CH = ['/', '|', '\\']
    const out: string[] = []
    let seen = false
    let parentCol: Col | null = null
    for (let i = 0; i <= this.cols.length; i++) {
      const col = this.cols[i]
      if (i === this.cols.length && seen) break
      const hash = col?.hash ?? this.commit
      if (hash === this.commit) {
        seen = true
        let k = this.layout
        this.parents.forEach((p, j) => {
          out.push(this.bar(this.next.find((c) => c.hash === p)!, CH[k]))
          if (k < 2) k++
          else if (this.edges > 0 || j < this.parents.length - 1) out.push(' ')
        })
        if (this.edges === 0) out.push(' ')
      } else if (seen) out.push(this.bar(col, this.edges > 0 ? '\\' : '|'), ' ')
      else {
        out.push(this.bar(col, '|'))
        if (this.layout !== 0 || i !== this.at - 1) out.push(parentCol ? this.bar(parentCol, '_') : ' ')
      }
      if (hash === this.parents[0]) parentCol = col
    }
    this.to(this.settled() ? 'padding' : 'collapsing')
    return this.pad(out)
  }
  private collapseLine() {
    const old = this.mapping
    const size = old.length
    const map: number[] = Array(size).fill(-1)
    let edge = -1
    let edgeTo = -1
    for (let i = 0; i < size; i++) {
      const t = old[i] ?? -1
      if (t < 0) continue
      const mark = (at: number) => {
        if (edge !== -1) return
        edge = at
        edgeTo = t
        for (let j = t * 2 + 3; j < i - 2; j += 2) map[j] = t
      }
      if (t * 2 === i) map[i] = t
      else if (map[i - 1] < 0) {
        map[i - 1] = t
        mark(i)
      } else if (map[i - 1] !== t) {
        map[i - 2] = t
        mark(i - 1)
      }
    }
    this.oldMapping = [...map]
    if (map[size - 1] < 0) map.pop()
    this.mapping = map
    let used = false
    const out = map.map((t, i) => {
      if (t < 0) return ' '
      if (t * 2 === i) return this.bar(this.next[t], '|')
      if (t === edgeTo && i !== edge - 1) {
        if (i !== t * 2 + 3) map[i] = -1
        used = true
        return this.bar(this.next[t], '_')
      }
      if (used && i < edge) map[i] = -1
      return this.bar(this.next[t], '/')
    })
    if (this.settled()) this.to('padding')
    return this.pad(out)
  }
}

/** --graph 的顺序：同一条线上的提交排在一起，父提交总在后面 */
export function topo(commits: Commit[]): Commit[] {
  const by = new Map(commits.map((c) => [c.hash, c]))
  const waiting = new Map(commits.map((c) => [c.hash, 0]))
  for (const c of commits) for (const p of c.parents) if (by.has(p)) waiting.set(p, waiting.get(p)! + 1)
  const stack = commits.filter((c) => !waiting.get(c.hash)).reverse()
  const out: Commit[] = []
  while (stack.length) {
    const c = stack.pop()!
    out.push(c)
    for (const p of c.parents) {
      if (!by.has(p)) continue
      waiting.set(p, waiting.get(p)! - 1)
      if (!waiting.get(p)) stack.push(by.get(p)!)
    }
  }
  return out
}
