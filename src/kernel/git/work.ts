// 仓库检出到虚拟文件系统之后的那一层：.git 里的引用、工作区状态、切换。
// 没有暂存区，索引始终等于 HEAD；对象都在 repos.json 里，.git/objects 是空的。
import type { Vfs } from '../sh/types'
import { ancestors, findRepo, HOST, loadRepos, short, subject } from './index'
import { buildTrees, commitText, hashObject, tagText, type ObjectType, type TreeEntry } from './object'
import type { Commit, Repo } from './types'

export class GitError extends Error {
  constructor(
    message: string,
    public code = 128,
  ) {
    super(message)
  }
}

type Tree = Record<string, string>
export interface Ident {
  user: string
  host: string
  now: Date
}
export interface Moved {
  /** 本地改过、切换后仍保留的文件 */
  kept: [string, string][]
}

const ZERO = '0'.repeat(40)
const join = (a: string, b: string) => (b ? `${a}/${b}` : a)

export const urlOf = (path: string) => `https://${HOST}/${path}.git`

/** 把一个公开仓库克隆到 dir。返回该仓库；仓库不存在时返回 null */
export async function cloneInto(vfs: Vfs, repoPath: string, dir: string, owner: string, host = 'leaf'): Promise<Repo | null> {
  const repo = findRepo(await loadRepos(), repoPath)
  if (!repo) return null
  const at = repo.branches[repo.head]
  const put = (p: string, text: string) => {
    vfs.mkdir(p.slice(0, p.lastIndexOf('/')), true)
    vfs.write(p, text, { owner })
  }
  for (const [p, h] of Object.entries(repo.commits[at].tree)) put(join(dir, p), repo.blobs[h])
  const g = join(dir, '.git')
  put(`${g}/HEAD`, `ref: refs/heads/${repo.head}\n`)
  put(
    `${g}/config`,
    `[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n\tlogallrefupdates = true\n[remote "origin"]\n\turl = ${urlOf(repoPath)}\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n${track(repo.head)}`,
  )
  put(`${g}/description`, "Unnamed repository; edit this file 'description' to name the repository.\n")
  put(`${g}/info/exclude`, '# git ls-files --others --exclude-from=.git/info/exclude\n')
  put(
    `${g}/packed-refs`,
    [
      '# pack-refs with: peeled fully-peeled sorted ',
      ...Object.keys(repo.branches).sort().map((b) => `${repo.branches[b]} refs/remotes/origin/${b}`),
      ...Object.keys(repo.tags).sort().flatMap((t) => (repo.annotated?.[t] ? [`${repo.annotated[t].hash} refs/tags/${t}`, `^${repo.tags[t]}`] : [`${repo.tags[t]} refs/tags/${t}`])),
      '',
    ].join('\n'),
  )
  put(`${g}/refs/heads/${repo.head}`, at + '\n')
  put(`${g}/refs/remotes/origin/HEAD`, `ref: refs/remotes/origin/${repo.head}\n`)
  vfs.mkdir(`${g}/refs/tags`, true)
  vfs.mkdir(`${g}/objects/info`, true)
  vfs.mkdir(`${g}/objects/pack`, true)
  const now = vfs.stat(`${g}/HEAD`)!.mtime
  put(`${g}/logs/HEAD`, reflogLine(ZERO, at, { user: owner, host, now }, `clone: from ${urlOf(repoPath)}`))
  return repo
}

const track = (branch: string) => `[branch "${branch}"]\n\tremote = origin\n\tmerge = refs/heads/${branch}\n`
const reflogLine = (from: string, to: string, who: Ident, msg: string) => `${from} ${to} ${who.user} <${who.user}@${who.host}> ${Math.floor(who.now.getTime() / 1000)} +0800\t${msg}\n`

export type Obj = { type: ObjectType; hash: string; /** 提交对象才有 */ commit?: Commit; name?: string }

const treeCache = new WeakMap<Repo, Map<string, TreeEntry[]>>()
/** 仓库里出现过的全部树对象 */
export function treesOf(repo: Repo) {
  let map = treeCache.get(repo)
  if (!map) {
    map = new Map()
    for (const c of Object.values(repo.commits)) for (const d of Object.values(buildTrees(c.tree).dirs)) map.set(d.hash, d.entries)
    treeCache.set(repo, map)
  }
  return map
}

export class Work {
  private constructor(
    public vfs: Vfs,
    public root: string,
    public repo: Repo,
  ) {}

  /** 从 cwd 往上找 .git */
  static async open(vfs: Vfs, cwd: string): Promise<Work> {
    for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf('/'))) {
      if (vfs.stat(join(dir, '.git/HEAD'))) {
        const url = /url = (?:\w+:\/\/|git@)?[^/:\s]+[/:](\S+?)(?:\.git)?\/?\s/.exec(vfs.read(join(dir, '.git/config')))
        const repo = url && findRepo(await loadRepos(), url[1])
        if (!repo) throw new GitError('fatal: bad config line 1 in file .git/config')
        return new Work(vfs, dir, repo)
      }
      if (!dir) throw new GitError('fatal: not a git repository (or any of the parent directories): .git')
    }
  }

  private file = (p: string) => join(this.root, '.git/' + p)
  /** 当前分支名，游离状态为 null */
  get branch(): string | null {
    return /^ref: refs\/heads\/(.+)/.exec(this.vfs.read(this.file('HEAD')))?.[1] ?? null
  }
  get head(): string {
    const b = this.branch
    return b ? this.heads[b] : this.vfs.read(this.file('HEAD')).trim()
  }
  get headCommit() {
    return this.repo.commits[this.head]
  }
  get heads(): Record<string, string> {
    const out: Record<string, string> = {}
    const walk = (rel: string) => {
      for (const n of this.vfs.list(this.file('refs/heads' + rel)))
        if (this.vfs.stat(this.file(`refs/heads${rel}/${n}`))!.type === 'dir') walk(`${rel}/${n}`)
        else out[`${rel}/${n}`.slice(1)] = this.vfs.read(this.file(`refs/heads${rel}/${n}`)).trim()
    }
    walk('')
    return out
  }
  get reflog(): { hash: string; msg: string }[] {
    return this.vfs.read(this.file('logs/HEAD')).trim().split('\n').map((l) => ({ hash: l.slice(41, 81), msg: l.slice(l.indexOf('\t') + 1) })).reverse()
  }
  /** 游离时，当初是按什么名字切过来的 */
  get detachedAt(): string {
    const to = this.reflog.map((r) => /^checkout: moving from \S+ to (\S+)/.exec(r.msg)?.[1]).find(Boolean) ?? this.head
    return /^[0-9a-f]{40}$/.test(to) ? short(to) : to
  }
  tracks(branch: string) {
    return branch in this.repo.branches && this.vfs.read(this.file('config')).includes(`[branch "${branch}"]`)
  }
  /** 本地分支比 origin 上的多几个、少几个提交 */
  drift(branch: string): [number, number] {
    const mine = ancestors(this.repo, this.heads[branch])
    const theirs = ancestors(this.repo, this.repo.branches[branch])
    return [[...mine].filter((h) => !theirs.has(h)).length, [...theirs].filter((h) => !mine.has(h)).length]
  }

  setHead(to: { branch: string } | { hash: string }, who: Ident, msg: string) {
    const from = this.head
    this.vfs.write(this.file('HEAD'), 'branch' in to ? `ref: refs/heads/${to.branch}\n` : to.hash + '\n')
    this.vfs.write(this.file('logs/HEAD'), reflogLine(from, this.head, who, msg), { append: true })
  }
  setBranch(name: string, hash: string, tracking = false) {
    const p = this.file('refs/heads/' + name)
    this.vfs.mkdir(p.slice(0, p.lastIndexOf('/')), true)
    this.vfs.write(p, hash + '\n')
    if (tracking) this.vfs.write(this.file('config'), track(name), { append: true })
  }
  dropBranch(name: string) {
    this.vfs.remove(this.file('refs/heads/' + name))
  }
  /** 当前分支（或游离的 HEAD）改指到 hash */
  moveTo(hash: string, who: Ident, msg: string) {
    const from = this.head
    const b = this.branch
    if (b) this.setBranch(b, hash)
    else this.vfs.write(this.file('HEAD'), hash + '\n')
    this.vfs.write(this.file('logs/HEAD'), reflogLine(from, hash, who, msg), { append: true })
  }

  /** 哈希 → 括号里那串引用名，顺序与 git log 相同 */
  refsAt(hash: string): string[] {
    const { repo, branch, head } = this
    const names = (o: Record<string, string>) => Object.keys(o).filter((k) => o[k] === hash).sort().reverse()
    return [
      ...(head === hash ? [branch ? `HEAD -> ${branch}` : 'HEAD'] : []),
      ...names(repo.tags).map((t) => 'tag: ' + t),
      ...names(repo.branches).map((b) => 'origin/' + b),
      ...(repo.branches[repo.head] === hash ? ['origin/HEAD'] : []),
      ...names(this.heads).filter((b) => b !== branch),
    ]
  }

  /** 解析 main~2、grad-20160624^{tree}、15f571c:ops/x 这类写法。认不出返回 null */
  parse(spec: string): Obj | null {
    const { repo } = this
    const colon = spec.indexOf(':')
    if (colon > 0) {
      const c = this.parse(spec.slice(0, colon))?.commit
      if (!c) return null
      const path = spec.slice(colon + 1).replace(/^\.\/|\/$/g, '')
      if (c.tree[path]) return { type: 'blob', hash: c.tree[path], name: path }
      const dir = buildTrees(c.tree).dirs[path]
      return dir ? { type: 'tree', hash: dir.hash, name: spec } : null
    }
    const m = /^(.*?)((?:[~^]\d*|\^\{\w*\}|@\{\d+\})*)$/.exec(spec)!
    let obj = this.name(m[1] || (m[2].startsWith('@{') ? 'HEAD' : ''))
    for (const [step] of m[2].matchAll(/[~^]\d*(?!\{)|\^\{\w*\}|@\{\d+\}/g)) {
      if (!obj) return null
      if (step.startsWith('@')) {
        const hash = this.reflog[Number(step.slice(2, -1))]?.hash
        obj = hash ? this.commit(hash) : null
        continue
      }
      if (obj.type === 'tag') obj = this.commit(Object.values(repo.annotated!).find((t) => t.hash === obj!.hash)!.target)
      if (step === '^{tree}') obj = obj.commit ? { type: 'tree', hash: buildTrees(obj.commit.tree).root, name: spec } : obj
      if (step.includes('{')) continue
      if (!obj.commit) return null
      const n = step.length > 1 ? Number(step.slice(1)) : 1
      let c: Commit | undefined = obj.commit
      if (step[0] === '~') for (let i = 0; i < n && c; i++) c = repo.commits[c.parents[0]]
      else if (n) c = repo.commits[c.parents[n - 1]]
      obj = c ? this.commit(c.hash) : null
    }
    return obj
  }
  private commit = (hash: string): Obj => ({ type: 'commit', hash, commit: this.repo.commits[hash] })
  private name(s: string): Obj | null {
    const { repo } = this
    if (s === 'HEAD' || s === '@') return this.commit(this.head)
    if (s === 'origin' || s === 'origin/HEAD') return this.commit(repo.branches[repo.head])
    const bare = s.replace(/^refs\//, '')
    const pick = (o: Record<string, string>, prefix: string, k = bare.startsWith(prefix) ? bare.slice(prefix.length) : s) => (Object.hasOwn(o, k) ? k : null)
    const t = pick(repo.tags, 'tags/')
    if (t) return repo.annotated?.[t] ? { type: 'tag', hash: repo.annotated[t].hash, name: t, commit: repo.commits[repo.tags[t]] } : this.commit(repo.tags[t])
    const b = pick(this.heads, 'heads/')
    if (b) return this.commit(this.heads[b])
    const r = pick(Object.fromEntries(Object.entries(repo.branches).map(([k, v]) => ['origin/' + k, v])), 'remotes/')
    if (r) return this.commit(repo.branches[r.slice(7)])
    if (!/^[0-9a-f]{4,40}$/i.test(s)) return null
    const hit = (hs: Iterable<string>) => [...hs].filter((h) => h.startsWith(s.toLowerCase()))
    const commits = hit(Object.keys(repo.commits))
    if (commits.length === 1) return this.commit(commits[0])
    if (commits.length) return null
    const tag = Object.entries(repo.annotated ?? {}).find(([, x]) => hit([x.hash]).length)
    if (tag) return { type: 'tag', hash: tag[1].hash, name: tag[0], commit: repo.commits[tag[1].target] }
    const blobs = hit(Object.keys(repo.blobs))
    if (blobs.length === 1) return { type: 'blob', hash: blobs[0] }
    const trees = hit(treesOf(repo).keys())
    return trees.length === 1 ? { type: 'tree', hash: trees[0], name: s } : null
  }

  /** 对象原文，cat-file 用 */
  body(o: Obj): string {
    const { repo } = this
    if (o.type === 'blob') return repo.blobs[o.hash]
    if (o.type === 'commit') return commitText(o.commit!, buildTrees(o.commit!.tree).root)
    if (o.type === 'tag') return tagText(o.name!, repo.annotated![o.name!])
    return treesOf(repo).get(o.hash)!.map((e) => `${e.mode} ${e.mode === '040000' ? 'tree' : 'blob'} ${e.hash}\t${e.name}\n`).join('')
  }

  /** 工作区里的全部文件，不含 .git */
  files(): Tree {
    const out: Tree = {}
    const walk = (rel: string) => {
      for (const n of this.vfs.list(join(this.root, rel))) {
        const p = join(rel, n).replace(/^\//, '')
        if (n === '.git') continue
        if (this.vfs.stat(join(this.root, p))!.type === 'dir') walk(p)
        else out[p] = ''
      }
    }
    walk('')
    return out
  }
  read = (p: string) => this.vfs.read(join(this.root, p))
  exists = (p: string) => this.vfs.stat(join(this.root, p))
  /** 跟踪中的文件此刻的内容，和一个能读到它们的函数 */
  snapshot(): { tree: Tree; text: (h: string) => string } {
    const extra: Record<string, string> = {}
    const tree: Tree = {}
    for (const p of Object.keys(this.headCommit.tree)) {
      if (this.exists(p)?.type !== 'file') continue
      const text = this.read(p)
      const h = hashObject('blob', text)
      if (!this.repo.blobs[h]) extra[h] = text
      tree[p] = h
    }
    return { tree, text: (h) => this.repo.blobs[h] ?? extra[h] }
  }
  status(): { changed: [' M' | ' D', string][]; untracked: string[]; ignored: string[] } {
    const base = this.headCommit.tree
    const now = this.snapshot().tree
    const changed = Object.keys(base).filter((p) => base[p] !== now[p]).map((p): [' M' | ' D', string] => [now[p] ? ' M' : ' D', p])
    const skip = ignorer([this.exists('.gitignore') ? this.read('.gitignore') : '', this.exists('.git/info/exclude') ? this.read('.git/info/exclude') : ''].join('\n'))
    const roll = (list: string[]) => {
      // 整个目录都没有被跟踪时只写目录名
      const out = new Set<string>()
      for (const p of list) {
        const seg = p.split('/')
        let name = p
        for (let i = 1; i < seg.length; i++) {
          const dir = seg.slice(0, i).join('/') + '/'
          if (!Object.keys(base).some((b) => b.startsWith(dir))) {
            name = dir
            break
          }
        }
        out.add(name)
      }
      return [...out]
    }
    const rest = Object.keys(this.files()).filter((p) => !base[p])
    return { changed, untracked: roll(rest.filter((p) => !skip(p))), ignored: roll(rest.filter(skip)) }
  }

  /** 工作区换到另一棵树。有会被盖掉的本地改动时报错，什么都不动；force 时直接盖掉 */
  checkout(to: Tree, verb: string, force = false): Moved {
    const from = this.headCommit.tree
    const now = this.snapshot().tree
    const all = [...new Set([...Object.keys(from), ...Object.keys(to)])].sort()
    const target = all.filter((p) => from[p] !== to[p])
    if (!force) {
      const list = (ps: string[]) => ps.map((p) => `\t${p}`).join('\n')
      const dirty = target.filter((p) => from[p] && now[p] && now[p] !== from[p] && now[p] !== to[p])
      if (dirty.length)
        throw new GitError(`error: Your local changes to the following files would be overwritten by ${verb}:\n${list(dirty)}\nPlease commit your changes or stash them before you ${verb === 'merge' ? 'merge' : 'switch branches'}.\nAborting`, 1)
      const loose = target.filter((p) => !from[p] && this.exists(p) && hashObject('blob', this.read(p)) !== to[p])
      if (loose.length)
        throw new GitError(`error: The following untracked working tree files would be overwritten by ${verb}:\n${list(loose)}\nPlease move or remove them before you ${verb === 'merge' ? 'merge' : 'switch branches'}.\nAborting`, 1)
    }
    this.apply(to, force ? all : target)
    return { kept: force ? [] : Object.keys(from).filter((p) => from[p] === to[p] && now[p] !== from[p]).map((p) => [now[p] ? 'M' : 'D', p]) }
  }
  /** 把 paths 写成 tree 里的样子，tree 里没有的删掉 */
  apply(tree: Tree, paths: string[]) {
    for (const p of paths) {
      const abs = join(this.root, p)
      if (tree[p]) {
        const text = this.repo.blobs[tree[p]]
        if (this.exists(p)?.type === 'file' && this.read(p) === text) continue
        this.vfs.mkdir(abs.slice(0, abs.lastIndexOf('/')), true)
        this.vfs.write(abs, text)
      } else if (this.exists(p)) {
        this.vfs.remove(abs)
        for (let d = p; d.includes('/'); ) {
          d = d.slice(0, d.lastIndexOf('/'))
          if (this.vfs.list(join(this.root, d)).length) break
          this.vfs.remove(join(this.root, d), true)
        }
      }
    }
  }
  title = (hash: string) => `${short(hash)} ${subject(this.repo.commits[hash])}`
}

/** .gitignore：支持 * ? **、末尾 /、中间的 / 表示从根算起、! 取反 */
function ignorer(text: string) {
  const rules = text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => {
      const not = l.startsWith('!')
      let p = not ? l.slice(1) : l
      const dir = p.endsWith('/')
      p = p.replace(/\/$/, '')
      const rooted = p.includes('/')
      const re = p
        .replace(/^\//, '')
        .replace(/[.+^${}()|\\]/g, '\\$&')
        .replace(/\*\*\/?|\*|\?/g, (x) => (x === '*' ? '[^/]*' : x === '?' ? '[^/]' : '.*'))
      return { not, re: new RegExp(`${rooted ? '^' : '(^|/)'}${re}${dir ? '/' : '(/|$)'}`) }
    })
  return (path: string) => rules.reduce((hit, r) => (r.re.test(path) ? !r.not : hit), false)
}
