import { diffTrees, log, subject, type FileDiff, type Repo } from '@/kernel/git'
import { hashObject } from '@/kernel/git/object'
import { clockOf, stamp } from '@/world/time'

/** 正文下面的一条：说了话，或者动了状态 */
export interface Item {
  id: string
  by: string
  at: number
  t: 'say' | 'close' | 'open' | 'merge' | 'label' | 'who' | 'title' | 'push'
  text: string
}
export interface Thread {
  repo: string
  n: number
  pull: boolean
  title: string
  by: string
  at: number
  body: string
  labels: string[]
  who: string[]
  items: Item[]
  state: 'open' | 'closed' | 'merged'
  /** 合并请求：从哪个仓库的哪个分支来 */
  from?: string
  ref?: string
  /** 合到哪个分支 */
  base?: string
  /** 我提的请求：分出去的地方，和此刻的最新提交 */
  root?: string
  tip?: string
  /** 合进去之后的提交：哈希，或者（旧请求）提交的标题 */
  landed?: string
  /** 没有合进去的旧请求改了什么，照着当时的文件写 */
  patch?: string
}

export const start = (t: Omit<Thread, 'items' | 'state' | 'labels' | 'who'> & Partial<Thread>): Thread => ({ labels: [], who: [], items: [], state: 'open', ...t })

/** 时间线上多一条，状态跟着变 */
export function add(t: Thread, i: Item) {
  t.items.push(i)
  if (i.t === 'close') t.state = 'closed'
  if (i.t === 'open') t.state = 'open'
  if (i.t === 'merge') {
    t.state = 'merged'
    t.landed = i.text
  }
  if (i.t === 'label') t.labels = i.text.split(' ').filter(Boolean)
  if (i.t === 'who') t.who = i.text.split(' ').filter(Boolean)
  if (i.t === 'title') t.title = i.text
}

/**
 * 旧议题写成一段文字，省得每条都套一层对象：
 *   === 所有者/仓库
 *   # 4 issue 谁 2015-10-20 21:14 [标签 标签] 标题        编号写 - 的按时间排号
 *   # 5 pull 谁:分支 2015-10-21 20:00 标题
 *   正文……
 *   ~ lab2/README.md                                      没合进去的请求改了什么，后面跟 - + 开头的行
 *   @ 谁 2015-10-20 23:01
 *   回复……
 *   ! close 谁 时间        ! merge 谁 时间 提交标题        ! label 谁 时间 标签 标签        ! who 谁 时间 谁
 */
export function parse(text: string): Thread[] {
  const out: Thread[] = []
  let repo = ''
  let t: Thread | null = null
  let into: 'body' | 'say' | 'patch' = 'body'
  for (const line of text.split('\n')) {
    let m: RegExpExecArray | null
    if ((m = /^=== (\S+)$/.exec(line))) repo = m[1]
    else if ((m = /^# (\d+|-) (issue|pull) (\S+) (\d{4}-\d\d-\d\d \d\d:\d\d) (?:\[([^\]]+)\] )?(.+)$/.exec(line))) {
      const [by, ref] = m[3].split(':')
      const pull = m[2] === 'pull'
      t = start({ repo, n: Number(m[1]) || 0, pull, title: m[6], by, at: clockOf(m[4]), body: '', labels: m[5]?.split(' ') ?? [], ...(pull ? { from: `${by}/${repo.split('/')[1]}`, ref: ref ?? 'patch-1', base: 'main' } : {}) })
      out.push(t)
      into = 'body'
    } else if (t && (m = /^@ (\S+) (\d{4}-\d\d-\d\d \d\d:\d\d)$/.exec(line))) {
      add(t, { id: `${repo}#${t.n || t.at}.${t.items.length}`, by: m[1], at: clockOf(m[2]), t: 'say', text: '' })
      into = 'say'
    } else if (t && (m = /^! (close|open|merge|label|who|title) (\S+) (\d{4}-\d\d-\d\d \d\d:\d\d)(?: (.+))?$/.exec(line))) {
      add(t, { id: `${repo}#${t.n || t.at}.${t.items.length}`, by: m[2], at: clockOf(m[3]), t: m[1] as Item['t'], text: m[4] ?? '' })
      into = 'body'
    } else if (t && /^~ \S+$/.test(line)) {
      t.patch = (t.patch ?? '') + line + '\n'
      into = 'patch'
    } else if (t && into === 'patch' && /^[-+ ]/.test(line)) t.patch += line + '\n'
    else if (t && into === 'say') t.items.at(-1)!.text += line + '\n'
    else if (t && into === 'body' && !t.items.length) t.body += line + '\n'
    else if (t && into === 'patch' && line.trim()) {
      // 补丁后面接着写正文
      t.body += line + '\n'
      into = 'body'
    }
  }
  for (const x of out) {
    x.body = x.body.trim()
    for (const i of x.items) i.text = i.text.trim()
  }
  return out
}

/** 旧请求改了什么。合进去的看那次提交，没合的照着补丁算 */
export function oldDiff(r: Repo, t: Thread): FileDiff[] {
  if (t.landed) {
    const c = r.commits[t.landed] ?? Object.values(r.commits).find((x) => subject(x) === t.landed)
    return c ? diffTrees(r, r.commits[c.parents[0]]?.tree ?? {}, c.tree) : []
  }
  const then = log(r, r.branches[r.head]).find((c) => Date.parse(c.date) <= Date.parse(stamp(t.at).replace(' ', 'T') + ':00+08:00'))
  if (!t.patch || !then) return []
  const blobs = { ...r.blobs }
  const tree = { ...then.tree }
  for (const part of t.patch.split(/^~ /m).filter(Boolean)) {
    const [path, ...rows] = part.replace(/\n$/, '').split('\n')
    const pick = (ops: string) => rows.filter((l) => ops.includes(l[0])).map((l) => l.slice(1) + '\n').join('')
    const old = tree[path] ? blobs[tree[path]] : ''
    const next = old ? old.replace(pick('- '), () => pick('+ ')) : pick('+ ')
    const h = hashObject('blob', next)
    blobs[h] = next
    tree[path] = h
  }
  return diffTrees({ ...r, blobs }, then.tree, tree)
}
