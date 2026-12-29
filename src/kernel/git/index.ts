import { lineMap, diffText, type Hunk } from './diff'
import type { Commit, Repo } from './types'

export type { Hunk, Line } from './diff'
export type { Author, Commit, Pack, Repo, TagObject } from './types'

export const HOST = 'git.lug.nwst.edu.cn'

let cache: Promise<Repo[]> | undefined
export const loadRepos = () => (cache ??= import('@/data/repos.json').then((m) => (m.default as unknown as { repos: Repo[] }).repos))
export const findRepo = (repos: Repo[], path: string) => repos.find((r) => r.path === path)

export const short = (hash: string) => hash.slice(0, 7)
export const subject = (c: Pick<Commit, 'message'>) => c.message.split('\n')[0]
export const bodyOf = (c: Pick<Commit, 'message'>) => c.message.split('\n').slice(1).join('\n').trim()
const time = (c: Commit) => Date.parse(c.committed ?? c.date)

/** 分支、标签、HEAD 或哈希前缀 → 提交哈希。带 ~ ^ 的完整写法见 cmd.ts */
export function resolveRef(repo: Repo, ref: string): string | null {
  const named = ref === 'HEAD' ? repo.branches[repo.head] : (repo.branches[ref] ?? repo.tags[ref])
  if (named) return named
  if (!/^[0-9a-f]{4,40}$/.test(ref)) return null
  const hits = Object.keys(repo.commits).filter((h) => h.startsWith(ref))
  return hits.length === 1 ? hits[0] : null
}

export function ancestors(repo: Repo, from: string | string[]): Set<string> {
  const seen = new Set<string>()
  const todo = [from].flat()
  while (todo.length) {
    const h = todo.pop()!
    if (seen.has(h)) continue
    seen.add(h)
    todo.push(...repo.commits[h].parents)
  }
  return seen
}

export const under = (file: string, path: string) => path === '' || file === path || file.startsWith(path + '/')
const sameUnder = (a: Commit['tree'], b: Commit['tree'], paths: string[]) => {
  const keep = (t: Commit['tree']) => Object.keys(t).filter((f) => paths.some((p) => under(f, p)))
  const ka = keep(a)
  return ka.length === keep(b).length && ka.every((f) => a[f] === b[f])
}

/**
 * 从若干起点往回走，每次取手上最新的一个，所以子提交总在父提交前面。
 * 给了 paths 时只留动过它们的提交，规则与 git log -- <path> 相同。
 */
export function log(repo: Repo, from: string | string[], opts: { paths?: string[]; not?: string[] } = {}): Commit[] {
  const hidden = ancestors(repo, opts.not ?? [])
  const { paths } = opts
  const out: Commit[] = []
  const seen = new Set<string>()
  const todo = [from].flat()
  while (todo.length) {
    let at = 0
    for (let i = 1; i < todo.length; i++) if (time(repo.commits[todo[i]]) > time(repo.commits[todo[at]])) at = i
    const [h] = todo.splice(at, 1)
    if (seen.has(h) || hidden.has(h)) continue
    seen.add(h)
    const c = repo.commits[h]
    if (!paths?.length) {
      out.push(c)
      todo.push(...c.parents)
      continue
    }
    const same = c.parents.find((p) => sameUnder(repo.commits[p].tree, c.tree, paths))
    if (same) todo.push(same)
    else {
      if (c.parents.length || !sameUnder({}, c.tree, paths)) out.push(c)
      todo.push(...c.parents)
    }
  }
  return out
}

export interface FileDiff {
  path: string
  /** R 只有终端里会出现 */
  status: 'A' | 'D' | 'M' | 'R'
  /** 改名之前叫什么 */
  was?: string
  /** 前后有没有执行权限 */
  exec?: [boolean, boolean]
  /** blob 哈希，不存在的一侧为空串 */
  from: string
  to: string
  hunks: Hunk[]
  add: number
  del: number
}
type Tree = Record<string, string>

/** 两棵树之间改了哪些文件。text 用来读 blob，工作区比较时可以换成别的来源 */
export function diffTrees(repo: Repo, a: Tree, b: Tree, paths: string[] = [], text: (hash: string) => string = (h) => repo.blobs[h]): FileDiff[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((f) => a[f] !== b[f] && (!paths.length || paths.some((p) => under(f, p))))
    .sort((x, y) => (x < y ? -1 : 1))
    .map((path) => {
      const [from, to] = [a[path] ?? '', b[path] ?? '']
      const hunks = diffText(from && text(from), to && text(to))
      const count = (op: string) => hunks.reduce((n, h) => n + h.lines.filter((l) => l.op === op).length, 0)
      return { path, status: !from ? 'A' : !to ? 'D' : 'M', from, to, hunks, add: count('+'), del: count('-') }
    })
}
/** 一次提交相对第一个父提交的改动 */
export const changesOf = (repo: Repo, c: Commit, paths?: string[]) => diffTrees(repo, repo.commits[c.parents[0]]?.tree ?? {}, c.tree, paths)

export interface BlameLine {
  commit: Commit
  text: string
  /** 仓库最早的提交，git blame 会在前面加 ^ */
  boundary: boolean
}
export function blame(repo: Repo, at: string, path: string): BlameLine[] {
  const text = repo.blobs[repo.commits[at].tree[path]]
  const rows = text === '' ? [] : text.replace(/\n$/, '').split('\n')
  const owner: Commit[] = []
  // 每个提交名下还没着落的行：[最终行号, 在该提交里的行号]
  const open = new Map<string, [number, number][]>([[at, rows.map((_, i) => [i, i])]])
  for (;;) {
    const c = [...open.keys()].map((h) => repo.commits[h]).sort((x, y) => time(y) - time(x))[0]
    if (!c) break
    let left = open.get(c.hash)!
    open.delete(c.hash)
    for (const p of c.parents) {
      const old = repo.commits[p].tree[path]
      if (!old || !left.length) continue
      const map = lineMap(repo.blobs[old], repo.blobs[c.tree[path]])
      const pass = left.filter(([, n]) => map[n] >= 0).map(([i, n]): [number, number] => [i, map[n]])
      left = left.filter(([, n]) => map[n] < 0)
      if (pass.length) open.set(p, [...(open.get(p) ?? []), ...pass])
    }
    for (const [i] of left) owner[i] = c
  }
  return rows.map((t, i) => ({ commit: owner[i], text: t, boundary: owner[i].parents.length === 0 }))
}

/** git describe：最近的标签，加上隔了几次提交。lightweight 为真时也看轻量标签 */
export function describe(repo: Repo, at: string, lightweight = false): string | null {
  const names = Object.keys(repo.tags).filter((t) => lightweight || repo.annotated?.[t])
  const exact = names.find((t) => repo.tags[t] === at)
  if (exact) return exact
  const seen = ancestors(repo, at)
  const near = names
    .filter((t) => seen.has(repo.tags[t]))
    .map((t) => ({ t, n: seen.size - ancestors(repo, repo.tags[t]).size }))
    .sort((a, b) => a.n - b.n)[0]
  return near ? `${near.t}-${near.n}-g${short(at)}` : null
}

/** 目录里每一项最后一次是哪个提交动的，文件列表用 */
export function lastTouched(repo: Repo, at: string, paths: string[]): Record<string, Commit> {
  const out: Record<string, Commit> = {}
  for (const p of paths) out[p] = log(repo, at, { paths: [p] })[0]
  return out
}
