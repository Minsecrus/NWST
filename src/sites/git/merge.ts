import { ancestors, diffTrees, type Commit, type FileDiff, type Repo } from '@/kernel/git'
import { changes } from '@/kernel/git/diff'

/** 两个提交最近的共同祖先 */
export function mergeBase(r: Repo, a: string, b: string): string | null {
  const mine = ancestors(r, a)
  let best: Commit | null = null
  for (const h of ancestors(r, b)) if (mine.has(h) && (!best || Date.parse(r.commits[h].date) > Date.parse(best.date))) best = r.commits[h]
  return best?.hash ?? null
}

interface Edit {
  from: number
  to: number
  rows: string[]
}
/** 旧文件的哪几行换成了什么 */
function edits(a: string, b: string): Edit[] {
  const [x, y] = changes(a, b)
  const out: Edit[] = []
  let i = 0
  let j = 0
  while (i < x.rows.length || j < y.rows.length) {
    if (!x.changed[i] && !y.changed[j] && i < x.rows.length && j < y.rows.length) {
      i++
      j++
      continue
    }
    const e: Edit = { from: i, to: i, rows: [] }
    while (x.changed[i]) i++
    while (y.changed[j]) e.rows.push(y.rows[j++])
    e.to = i
    out.push(e)
  }
  return out
}

/** 行级三方合并。两边动了同一处就返回 null */
export function merge3(base: string, ours: string, theirs: string): string | null {
  if (ours === theirs || base === theirs) return ours
  if (base === ours) return theirs
  const rows = base.match(/[^\n]*\n|[^\n]+$/g) ?? []
  const a = edits(base, ours)
  const b = edits(base, theirs)
  const all: Edit[] = [...a]
  for (const e of b) {
    const hit = a.filter((o) => e.from <= o.to && o.from <= e.to)
    if (hit.some((o) => o.from !== e.from || o.to !== e.to || o.rows.join('') !== e.rows.join(''))) return null
    if (!hit.length) all.push(e)
  }
  all.sort((p, q) => p.from - q.from)
  let out = ''
  let at = 0
  for (const e of all) {
    out += rows.slice(at, e.from).join('') + e.rows.join('')
    at = e.to
  }
  return out + rows.slice(at).join('')
}

export interface Merged {
  tree: Record<string, string>
  /** 合并时新产生的内容，不含已有的 blob */
  texts: Record<string, string>
  conflicts: string[]
}
/** 把 theirs 合进 ours，两者的对象都在 r 里 */
export function mergeTrees(r: Repo, ours: string, theirs: string): Merged {
  const from = mergeBase(r, ours, theirs)
  const [o, a, b] = [from ? r.commits[from].tree : {}, r.commits[ours].tree, r.commits[theirs].tree]
  const tree = { ...a }
  const texts: Record<string, string> = {}
  const conflicts: string[] = []
  for (const p of new Set([...Object.keys(o), ...Object.keys(b)])) {
    if (b[p] === o[p] || b[p] === a[p]) continue
    if (a[p] === o[p]) {
      if (b[p]) tree[p] = b[p]
      else delete tree[p]
      continue
    }
    const text = o[p] && a[p] && b[p] ? merge3(r.blobs[o[p]], r.blobs[a[p]], r.blobs[b[p]]) : null
    if (text === null) conflicts.push(p)
    else texts[p] = text
  }
  return { tree, texts, conflicts }
}

/** 从 base 分出去以后，head 上多出来的改动 */
export function between(r: Repo, base: string, head: string): FileDiff[] {
  const from = mergeBase(r, base, head)
  return diffTrees(r, from ? r.commits[from].tree : {}, r.commits[head].tree)
}

/** 两个仓库的对象放在一起看，跨派生比较用 */
export const joined = (a: Repo, b: Repo): Repo => (a === b ? a : { ...a, commits: { ...a.commits, ...b.commits }, blobs: { ...a.blobs, ...b.blobs } })
