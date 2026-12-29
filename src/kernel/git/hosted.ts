// CourseGit 服务器此刻有什么：自带的仓库 + 新建和派生的 + 推上去的。网站和终端共用这一份推导。
import type { RawAct } from '../types'
import { buildTrees, commitText, hashObject, isExec } from './object'
import type { Author, Commit, Pack, Repo, TagObject } from './types'

/** 流水账 git.push 的内容 */
export interface Push extends Pack {
  repo: string
  /** refs/heads/main、refs/tags/v1 */
  ref: string
  /** 这个引用推送后指向的提交；空串是删掉这个引用 */
  to: string
  /** 附注标签的对象，轻量标签没有 */
  tag?: TagObject
}
/** 流水账 git.repo 的内容，由网站声明。from 是派生自哪个仓库 */
interface Create {
  path: string
  desc: string
  from?: string
}
/** 一次推送里文件内容的上限，字符数。流水账要存进浏览器，不能太大 */
export const PUSH_MAX = 200_000

const blank = (path: string, desc = ''): Repo => ({ path, desc, head: 'main', branches: {}, tags: {}, annotated: {}, commits: {}, blobs: {} })

let last: { base: Repo[]; acts: RawAct[]; out: Repo[] } | null = null
/**
 * 自己名下还没有的仓库，第一次推送时自动建好。空仓库的 branches 是空的，页面要能处理。
 * 没被动过的仓库原样返回同一个对象。
 */
export function hosted(base: Repo[], acts: RawAct[]): Repo[] {
  if (last?.base === base && last.acts === acts) return last.out
  const all = new Map(base.map((r) => [r.path, r]))
  for (const a of acts) {
    if (a.k === 'git.repo') {
      const c = a as unknown as Create
      const from = c.from ? all.get(c.from) : undefined
      if (!all.has(c.path)) all.set(c.path, from ? { ...from, path: c.path, desc: c.desc || from.desc } : blank(c.path, c.desc))
    } else if (a.k === 'git.push') {
      const p = a as unknown as Push
      all.set(p.repo, receive(all.get(p.repo) ?? blank(p.repo), p))
    }
  }
  const out = [...all.values()]
  last = { base, acts, out }
  return out
}

function receive(r: Repo, p: Push): Repo {
  const out = {
    ...r,
    branches: { ...r.branches },
    tags: { ...r.tags },
    annotated: { ...r.annotated },
    commits: { ...r.commits, ...Object.fromEntries(p.commits.map((c) => [c.hash, c])) },
    blobs: { ...r.blobs, ...p.blobs },
  }
  const [, kind, name] = /^refs\/(heads|tags)\/(.+)$/.exec(p.ref) ?? []
  if (!name) return r
  const refs = kind === 'tags' ? out.tags : out.branches
  if (kind === 'tags') delete out.annotated[name]
  if (!p.to) delete refs[name]
  else {
    refs[name] = p.to
    if (p.tag) out.annotated[name] = p.tag
    if (kind === 'heads' && !out.branches[out.head]) out.head = name
  }
  return out
}

/** 在某个提交上改几个文件，做出一个新提交。网页上直接编辑文件时用；内容为 null 是删除 */
export function makeCommit(
  repo: Repo,
  parent: string | null,
  by: { author: Author; date: string; message: string },
  changes: Record<string, string | null>,
): { commit: Commit; pack: Pack } {
  const base = parent ? repo.commits[parent] : null
  const tree = { ...base?.tree }
  const exec = new Set(Object.keys(tree).filter((p) => isExec(base!, p)))
  const blobs: Record<string, string> = {}
  for (const [p, text] of Object.entries(changes)) {
    if (text === null) {
      delete tree[p]
      exec.delete(p)
    } else {
      const h = hashObject('blob', text)
      blobs[h] = text
      tree[p] = h
    }
  }
  const commit = seal({ parents: parent ? [parent] : [], ...by, tree, exec: [...exec].sort() })
  return { commit, pack: { commits: [commit], blobs } }
}

/** 算出提交的哈希 */
export const seal = (c: Omit<Commit, 'hash'>): Commit => ({ hash: hashObject('commit', commitText(c, buildTrees(c.tree, c.exec).root)), ...c })
