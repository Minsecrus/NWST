// 工作区：HEAD、暂存区、文件三者之间的事
import { game } from '../store'
import type { Vfs } from '../sh/types'
import { ancestors, findRepo, HOST, loadRepos, short, subject } from './index'
import { hosted } from './hosted'
import { merge3 } from './merge'
import { buildTrees, commitText, hashObject, isExec, tagText, type ObjectType } from './object'
import { editConfig, GitDir, GitError, join, normKey, Objects, parseConfig, ZERO, type Entry, type Files, type Item, type Pack, type Stage } from './store'
import type { Author, Commit, Repo } from './types'

export { GitError } from './store'

export const urlOf = (path: string) => `https://${HOST}/${path}.git`

/** 服务器上此刻的仓库。改名、删除、别人推的提交由网站那边补上 */
export async function servers(): Promise<Repo[]> {
  const { repos } = await import('@/sites/git/state')
  return repos(game(), await loadRepos())
}
/** 包里的对象。仓库就算改名、删掉了，拿到手的那份还在 */
async function bases(packs: Pack[]): Promise<Repo[]> {
  if (!packs.length) return []
  const base = await loadRepos()
  const live = await servers()
  const kept = hosted(base, game().acts)
  return packs.flatMap((p) => {
    const repo = findRepo(live, p.path) ?? findRepo(kept, p.path)
    return repo ? [slice(repo, p.tips)] : []
  })
}
const slices = new WeakMap<Repo, Map<string, Repo>>()
/** 仓库里从 tips 够得着的那一部分。之后别人又推上去的，没 fetch 就看不到 */
function slice(repo: Repo, tips: string[]): Repo {
  const key = [...tips].sort().join()
  let map = slices.get(repo)
  if (!map) slices.set(repo, (map = new Map()))
  let out = map.get(key)
  if (!out) {
    const seen = ancestors(repo, tips.filter((h) => repo.commits[h]))
    const all = Object.keys(repo.commits)
    if (seen.size === all.length) out = repo
    else {
      const commits = Object.fromEntries(all.filter((h) => seen.has(h)).map((h) => [h, repo.commits[h]]))
      const used = new Set(Object.values(commits).flatMap((c) => Object.values(c.tree)))
      out = { ...repo, commits, blobs: Object.fromEntries([...used].map((h) => [h, repo.blobs[h]])), annotated: Object.fromEntries(Object.entries(repo.annotated ?? {}).filter(([, t]) => seen.has(t.target))) }
    }
    map.set(key, out)
  }
  return out
}
export const tipsOf = (repo: Repo) => [...new Set([...Object.values(repo.branches), ...Object.values(repo.tags)])]

export const iso = (d: Date) => new Date(d.getTime() + 8 * 3600000).toISOString().slice(0, 19) + '+08:00'
export const reflogLine = (from: string, to: string, who: Author, now: Date, msg: string) => `${from || ZERO} ${to || ZERO} ${who.name} <${who.email}> ${Math.floor(now.getTime() / 1000)} +0800\t${msg}\n`

/** 摆一个空的 .git */
export function initDir(vfs: Vfs, root: string, branch: string): GitDir {
  const g = new GitDir(vfs, join(root, '.git'))
  g.write('HEAD', `ref: refs/heads/${branch}\n`)
  g.write('config', '[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = false\n\tlogallrefupdates = true\n')
  g.write('description', "Unnamed repository; edit this file 'description' to name the repository.\n")
  g.write('info/exclude', '# git ls-files --others --exclude-from=.git/info/exclude\n')
  for (const d of ['objects/info', 'objects/pack', 'refs/heads', 'refs/tags', 'hooks']) vfs.mkdir(g.file(d), true)
  return g
}
/** 把远端的引用记成 origin/xxx，返回有哪些变了 */
export function trackRefs(g: GitDir, remote: string, repo: Repo, prune = false): { ref: string; from: string; to: string }[] {
  const out: { ref: string; from: string; to: string }[] = []
  const old = g.refs('remotes')
  for (const [b, h] of Object.entries(repo.branches).sort()) {
    const k = `${remote}/${b}`
    if (old[k] !== h) out.push({ ref: k, from: old[k] ?? '', to: h }), g.setRef(`refs/remotes/${k}`, h)
  }
  if (prune) for (const k of Object.keys(old)) if (k.startsWith(remote + '/') && k !== `${remote}/HEAD` && !(k.slice(remote.length + 1) in repo.branches)) out.push({ ref: k, from: old[k], to: '' }), g.setRef(`refs/remotes/${k}`, '')
  return out
}

/** 把一个仓库克隆到 dir。仓库不存在时返回 null */
export async function cloneInto(vfs: Vfs, repoPath: string, dir: string, owner: string, host = 'freeshell', o: { url?: string; on?: string; live?: boolean; name?: string } = {}): Promise<Repo | null> {
  const repo = findRepo(o.live ? await servers() : await loadRepos(), repoPath)
  if (!repo) return null
  vfs.mkdir(dir, true)
  const on = o.on ?? repo.head
  const g = initDir(vfs, dir, repo.branches[on] ? on : repo.head)
  const url = o.url ?? urlOf(repoPath)
  const { name = 'origin' } = o
  g.write('config', `[remote "${name}"]\n\turl = ${url}\n\tfetch = +refs/heads/*:refs/remotes/${name}/*\n`, true)
  if (!Object.keys(repo.branches).length) return repo
  g.addPack(repoPath, tipsOf(repo))
  g.write(
    'packed-refs',
    [
      '# pack-refs with: peeled fully-peeled sorted ',
      ...Object.keys(repo.branches).sort().map((b) => `${repo.branches[b]} refs/remotes/${name}/${b}`),
      ...Object.keys(repo.tags).sort().flatMap((t) => (repo.annotated?.[t] ? [`${repo.annotated[t].hash} refs/tags/${t}`, `^${repo.tags[t]}`] : [`${repo.tags[t]} refs/tags/${t}`])),
      '',
    ].join('\n'),
  )
  g.write(`refs/remotes/${name}/HEAD`, `ref: refs/remotes/${name}/${repo.head}\n`)
  const branch = repo.branches[on] ? on : null
  const at = branch ? repo.branches[on] : (repo.tags[on] ?? repo.branches[repo.head])
  if (branch) {
    g.write('config', `[branch "${on}"]\n\tremote = ${name}\n\tmerge = refs/heads/${on}\n`, true)
    g.setRef(`refs/heads/${on}`, at)
  } else g.write('HEAD', at + '\n')
  const c = repo.commits[at]
  const files = new Map<string, Entry>()
  for (const [p, h] of Object.entries(c.tree)) {
    const exec = isExec(c, p)
    const f = join(dir, p)
    vfs.mkdir(f.slice(0, f.lastIndexOf('/')), true)
    vfs.write(f, repo.blobs[h], { mode: exec ? 0o755 : 0o644 })
    files.set(p, { hash: h, exec })
  }
  g.writeIndex(files, new Map())
  const now = vfs.stat(g.file('HEAD'))!.mtime
  g.write('logs/HEAD', reflogLine('', at, { name: owner, email: `${owner}@${host}` }, now, `clone: from ${url}`))
  return repo
}

export type Obj = { type: ObjectType; hash: string; /** 提交对象才有 */ commit?: Commit; name?: string }
export interface Status {
  /** 暂存区相对 HEAD：A M D R */
  staged: { code: 'A' | 'M' | 'D' | 'R'; path: string; from?: string }[]
  /** 工作区相对暂存区：M D */
  changed: { code: 'M' | 'D'; path: string }[]
  /** 冲突的文件和它在 git status 里的两个字母 */
  clash: { code: string; path: string }[]
  untracked: string[]
  ignored: string[]
}
const EMPTY: Commit = { hash: '', parents: [], author: { name: '', email: '' }, date: '1970-01-01T00:00:00+00:00', message: '', tree: {}, exec: [] }
const hashes = new Map<string, string>()
export const hashText = (text: string) => {
  let h = hashes.get(text)
  if (!h) {
    if (hashes.size > 400) hashes.clear()
    hashes.set(text, (h = hashObject('blob', text)))
  }
  return h
}

export class Work {
  /** 合成的视图：全部对象，origin 的分支，本地的标签 */
  repo!: Repo
  heads!: Record<string, string>
  /** origin/main 这样的全名 */
  remotes!: Record<string, string>
  files!: Map<string, Entry>
  clash!: Map<string, Stage>
  private conf: Item[] | null = null

  private constructor(
    public git: GitDir,
    public root: string,
    public objs: Objects,
    private home: string,
  ) {
    this.refresh()
  }

  /** 从 cwd 往上找 .git */
  static async open(vfs: Vfs, cwd: string, home = '/root'): Promise<Work> {
    for (let dir = cwd; ; dir = dir.slice(0, dir.lastIndexOf('/'))) {
      if (vfs.stat(join(dir, '.git/HEAD'))) {
        const g = new GitDir(vfs, join(dir, '.git'))
        return new Work(g, dir, new Objects(g, await bases(g.packs())), home)
      }
      if (!dir) throw new GitError('fatal: not a git repository (or any of the parent directories): .git')
    }
  }
  /** 引用和暂存区重新读一遍 */
  refresh() {
    const { git, objs } = this
    this.heads = git.refs('heads')
    this.remotes = git.refs('remotes')
    const origin = Object.fromEntries(Object.entries(this.remotes).flatMap(([k, v]) => (k.startsWith('origin/') && k !== 'origin/HEAD' ? [[k.slice(7), v]] : [])))
    const tags = git.refs('tags')
    const annotated: NonNullable<Repo['annotated']> = {}
    for (const [n, h] of Object.entries(tags)) {
      const t = objs.tags.get(h)
      if (t) (annotated[n] = t), (tags[n] = t.target)
    }
    const head = /refs\/remotes\/origin\/(.+)/.exec(git.read('refs/remotes/origin/HEAD'))?.[1] ?? 'main'
    this.repo = { path: this.root.split('/').pop()!, desc: '', head, branches: origin, tags, annotated, commits: objs.commits, blobs: objs.blobs }
    Object.assign(this, git.readIndex())
    // 老版本存档里的克隆没有暂存区，补一份
    if (!git.has('index') && this.head) {
      const c = this.headCommit
      this.files = new Map(Object.entries(c.tree).map(([p, hash]) => [p, { hash, exec: isExec(c, p) }]))
      git.writeIndex(this.files, this.clash)
    }
    this.conf = null
  }
  save() {
    this.git.writeIndex(this.files, this.clash)
  }
  get vfs() {
    return this.git.vfs
  }

  // ---- 配置 ----

  static config(vfs: Vfs, home: string, git?: GitDir): Item[] {
    const read = (p: string) => {
      try {
        return parseConfig(vfs.read(p))
      } catch (e) {
        if (e instanceof GitError) throw new GitError(e.message + p)
        return []
      }
    }
    return [...read('/etc/gitconfig'), ...read(home + '/.gitconfig'), ...(git ? read(git.file('config')) : [])]
  }
  get config() {
    return (this.conf ??= Work.config(this.vfs, this.home, this.git))
  }
  cfg(key: string): string | undefined {
    const k = normKey(key)
    return this.config.findLast((x) => x.key === k)?.value
  }
  setCfg(key: string, value: string | null) {
    this.git.write('config', editConfig(this.git.read('config'), key, value))
    this.conf = null
  }
  /** 远端名字 → 地址 */
  get urls(): Record<string, string> {
    return Object.fromEntries(this.config.flatMap((x) => (/^remote\..+\.url$/.test(x.key) ? [[x.key.slice(7, -4), x.value]] : [])))
  }

  // ---- HEAD 与分支 ----

  /** 当前分支名，游离状态为 null */
  get branch(): string | null {
    return /^ref: refs\/heads\/(.+)/.exec(this.git.read('HEAD'))?.[1] ?? null
  }
  /** 当前提交，还没有提交时为空串 */
  get head(): string {
    const b = this.branch
    return b ? (this.heads[b] ?? '') : this.git.read('HEAD').trim()
  }
  get headCommit(): Commit {
    return this.repo.commits[this.head] ?? EMPTY
  }
  /** b 跟踪的远端分支，如 origin/main */
  upstream(b: string): string | null {
    const [r, m] = [this.cfg(`branch.${b}.remote`), this.cfg(`branch.${b}.merge`)]
    return r && m ? (r === '.' ? '' : r + '/') + m.replace(/^refs\/heads\//, '') : null
  }
  get reflog(): { hash: string; msg: string }[] {
    return this.logOf('HEAD')
  }
  logOf(ref: string): { hash: string; msg: string }[] {
    const t = this.git.read('logs/' + ref).trim()
    return t ? t.split('\n').map((l) => ({ hash: l.slice(41, 81), msg: l.slice(l.indexOf('\t') + 1) })).reverse() : []
  }
  /** 游离时，当初是按什么名字切过来的 */
  get detachedAt(): string {
    const to = this.reflog.map((r) => /^checkout: moving from \S+ to (\S+)/.exec(r.msg)?.[1]).find(Boolean) ?? this.head
    return /^[0-9a-f]{40}$/.test(to) || this.parse(to)?.commit?.hash !== this.head ? short(this.head) : to
  }
  /** 本地分支比上游多几个、少几个提交 */
  drift(branch: string): [number, number] {
    const up = this.remotes[this.upstream(branch) ?? '']
    if (!up || !this.heads[branch]) return [0, 0]
    const [mine, theirs] = [ancestors(this.repo, this.heads[branch]), ancestors(this.repo, up)]
    return [[...mine].filter((h) => !theirs.has(h)).length, [...theirs].filter((h) => !mine.has(h)).length]
  }

  setHead(to: { branch: string } | { hash: string }, who: Author, now: Date, msg: string) {
    const from = this.head
    this.git.write('HEAD', 'branch' in to ? `ref: refs/heads/${to.branch}\n` : to.hash + '\n')
    this.git.write('logs/HEAD', reflogLine(from, this.head, who, now, msg), true)
  }
  setBranch(name: string, hash: string) {
    this.git.setRef('refs/heads/' + name, hash)
    this.heads[name] = hash
  }
  dropBranch(name: string) {
    this.git.setRef('refs/heads/' + name, '')
    this.git.drop('logs/refs/heads/' + name)
    delete this.heads[name]
    for (const k of ['remote', 'merge']) this.setCfg(`branch.${name}.${k}`, null)
  }
  /** 当前分支（或游离的 HEAD）改指到 hash */
  moveTo(hash: string, who: Author, now: Date, msg: string) {
    const from = this.head
    const b = this.branch
    if (b) {
      this.setBranch(b, hash)
      this.git.write('logs/refs/heads/' + b, reflogLine(from, hash, who, now, msg), true)
    } else this.git.write('HEAD', hash + '\n')
    this.git.write('logs/HEAD', reflogLine(from, hash, who, now, msg), true)
  }

  /** 哈希 → 括号里那串引用名，顺序与 git log 相同 */
  refsAt(hash: string): string[] {
    const { repo, branch, head } = this
    const names = (o: Record<string, string>) => Object.keys(o).filter((k) => o[k] === hash).sort().reverse()
    return [
      ...(head === hash ? [branch ? `HEAD -> ${branch}` : 'HEAD'] : []),
      ...names(repo.tags).map((t) => 'tag: ' + t),
      ...names(this.remotes),
      ...(this.git.has('refs/remotes/origin/HEAD') && repo.branches[repo.head] === hash ? ['origin/HEAD'] : []),
      ...(this.git.read('refs/stash').trim() === hash ? ['refs/stash'] : []),
      ...names(this.heads).filter((b) => b !== branch),
    ]
  }

  // ---- 找对象 ----

  /** 解析 main~2、grad-20160624^{tree}、15f571c:ops/x、stash@{1}、@{u} 这类写法。认不出返回 null */
  parse(spec: string): Obj | null {
    const { repo } = this
    if (/^:(?!\/)/.test(spec)) {
      const e = this.files.get(spec.replace(/^:(0:)?/, ''))
      return e ? { type: 'blob', hash: e.hash, name: spec.replace(/^:(0:)?/, '') } : null
    }
    if (spec.startsWith(':/')) {
      const c = [...ancestors(repo, this.head)].map((h) => repo.commits[h]).sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).find((x) => x.message.includes(spec.slice(2)))
      return c ? this.commit(c.hash) : null
    }
    const colon = spec.indexOf(':')
    if (colon > 0) {
      const c = this.parse(spec.slice(0, colon))?.commit
      if (!c) return null
      const path = spec.slice(colon + 1).replace(/^\.\/|\/$/g, '')
      if (c.tree[path]) return { type: 'blob', hash: c.tree[path], name: path }
      const dir = buildTrees(c.tree, c.exec).dirs[path]
      return dir ? { type: 'tree', hash: dir.hash, name: spec } : null
    }
    const m = /^(.*?)((?:[~^]\d*|\^\{\w*\}|@\{[^}]*\})*)$/.exec(spec)!
    let base = m[1]
    let obj: Obj | null = this.name(base || (m[2].startsWith('@{') ? 'HEAD' : ''))
    for (const [step] of m[2].matchAll(/[~^]\d*(?!\{)|\^\{\w*\}|@\{[^}]*\}/g)) {
      if (!obj) return null
      if (step.startsWith('@')) {
        const what = step.slice(2, -1)
        if (/^(u|upstream|push)$/.test(what)) {
          const up = this.remotes[this.upstream(base || (this.branch ?? '')) ?? '']
          obj = up ? this.commit(up) : null
        } else if (/^\d+$/.test(what)) {
          const ref = !base || base === 'HEAD' ? 'HEAD' : base === 'stash' ? 'refs/stash' : 'refs/heads/' + base
          const hash = this.logOf(ref)[Number(what)]?.hash
          obj = hash && repo.commits[hash] ? this.commit(hash) : null
        } else return null
        base = ''
        continue
      }
      if (obj.type === 'tag') obj = this.commit(obj.commit!.hash)
      if (!obj) return null
      if (step === '^{tree}') obj = obj.commit ? { type: 'tree', hash: buildTrees(obj.commit.tree, obj.commit.exec).root, name: spec } : obj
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
  private commit = (hash: string): Obj | null => (this.repo.commits[hash] ? { type: 'commit', hash, commit: this.repo.commits[hash] } : null)
  private name(s: string): Obj | null {
    const { repo, git } = this
    if (s === 'HEAD' || s === '@') return this.commit(this.head)
    if (/^[A-Z_]+_HEAD$/.test(s) && git.has(s)) return this.commit(git.read(s).slice(0, 40))
    if (s === 'stash' || s === 'refs/stash') return this.commit(git.read('refs/stash').trim())
    if (s in this.urls && git.has(`refs/remotes/${s}/HEAD`)) return this.commit(this.remotes[`${s}/${repo.head}`])
    if (/^\w+\/HEAD$/.test(s) && git.has(`refs/remotes/${s}`)) return this.commit(this.remotes[s.replace('HEAD', repo.head)])
    const bare = s.replace(/^refs\//, '')
    const pick = (o: Record<string, string>, prefix: string, k = bare.startsWith(prefix) ? bare.slice(prefix.length) : s) => (Object.hasOwn(o, k) ? k : null)
    const t = pick(repo.tags, 'tags/')
    if (t) return repo.annotated?.[t] ? { type: 'tag', hash: repo.annotated[t].hash, name: t, commit: repo.commits[repo.tags[t]] } : this.commit(repo.tags[t])
    const b = pick(this.heads, 'heads/')
    if (b) return this.commit(this.heads[b])
    const r = pick(this.remotes, 'remotes/')
    if (r) return this.commit(this.remotes[r])
    if (!/^[0-9a-f]{4,40}$/i.test(s)) return null
    const hits = [...new Map([...this.objs.all()].filter(([h]) => h.startsWith(s.toLowerCase())))]
    const best = hits.filter(([, k]) => k === 'commit')
    const [hit, more] = best.length ? best : hits
    if (!hit || more) return null
    if (hit[1] === 'commit') return this.commit(hit[0])
    if (hit[1] === 'tag') {
      const tag = this.objs.tags.get(hit[0])!
      return { type: 'tag', hash: hit[0], name: tag.name, commit: repo.commits[tag.target] }
    }
    return { type: hit[1], hash: hit[0], name: s }
  }

  /** 对象原文，cat-file 用 */
  body(o: Obj): string {
    if (o.type === 'blob') return this.repo.blobs[o.hash]
    if (o.type === 'commit') return commitText(o.commit!, buildTrees(o.commit!.tree, o.commit!.exec).root)
    if (o.type === 'tag') return tagText(o.name!, this.objs.tags.get(o.hash)!)
    return this.objs.entries(o.hash)!.map((e) => `${e.mode} ${e.mode === '040000' ? 'tree' : 'blob'} ${e.hash}\t${e.name}\n`).join('')
  }
  title = (hash: string) => `${short(hash)} ${subject(this.repo.commits[hash])}`

  // ---- 文件 ----

  abs = (p: string) => join(this.root, p)
  read = (p: string) => this.vfs.read(this.abs(p))
  exists = (p: string) => this.vfs.stat(this.abs(p))
  /** 工作区里的全部文件，不含 .git */
  list(): string[] {
    const out: string[] = []
    const walk = (rel: string) => {
      let names: string[] = []
      try {
        names = this.vfs.list(this.abs(rel))
      } catch {
        return
      }
      for (const n of names) {
        const p = join(rel, n).replace(/^\//, '')
        if (n === '.git') continue
        const st = this.vfs.stat(this.abs(p))
        if (st?.type === 'dir') walk(p)
        else if (st) out.push(p)
      }
    }
    walk('')
    return out
  }
  /** 文件此刻的样子；没有或读不了返回 null */
  entry(p: string): Entry | null {
    const st = this.exists(p)
    if (st?.type !== 'file') return null
    try {
      return { hash: hashText(this.read(p)), exec: !!(st.mode & 0o100) }
    } catch {
      return null
    }
  }
  /** 跟踪中的文件在工作区里的内容 */
  snapshot(): { tree: Files; exec: string[]; text: (h: string) => string } {
    const extra: Files = {}
    const tree: Files = {}
    const exec: string[] = []
    for (const p of new Set([...this.files.keys(), ...this.clash.keys()])) {
      const e = this.entry(p)
      if (!e) continue
      if (!(e.hash in this.repo.blobs)) extra[e.hash] = this.read(p)
      tree[p] = e.hash
      if (e.exec) exec.push(p)
    }
    return { tree, exec, text: (h) => this.repo.blobs[h] ?? extra[h] }
  }
  /** 暂存区当作一棵树 */
  get index(): { tree: Files; exec: string[] } {
    return { tree: Object.fromEntries([...this.files].map(([p, e]) => [p, e.hash])), exec: [...this.files].filter(([, e]) => e.exec).map(([p]) => p) }
  }
  status(): Status {
    const head = this.headCommit
    const staged: Status['staged'] = []
    for (const p of [...new Set([...Object.keys(head.tree), ...this.files.keys()])].sort()) {
      if (this.clash.has(p)) continue
      const [a, b] = [head.tree[p], this.files.get(p)]
      if (!a) staged.push({ code: 'A', path: p })
      else if (!b) staged.push({ code: 'D', path: p })
      else if (a !== b.hash || isExec(head, p) !== b.exec) staged.push({ code: 'M', path: p })
    }
    // 内容一样、一删一加的算改名
    for (const d of staged.filter((x) => x.code === 'D')) {
      const to = staged.find((x) => x.code === 'A' && this.files.get(x.path)!.hash === head.tree[d.path] && this.repo.blobs[head.tree[d.path]])
      if (!to) continue
      Object.assign(to, { code: 'R', from: d.path })
      staged.splice(staged.indexOf(d), 1)
    }
    const changed: Status['changed'] = []
    for (const [p, e] of [...this.files].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const now = this.entry(p)
      if (!now) changed.push({ code: 'D', path: p })
      else if (now.hash !== e.hash || now.exec !== e.exec) changed.push({ code: 'M', path: p })
    }
    const clash = [...this.clash].sort().map(([path, s]) => ({ path, code: !s[1] ? 'AA' : !s[2] ? 'DU' : !s[3] ? 'UD' : 'UU' }))
    const known = new Set([...this.files.keys(), ...this.clash.keys()])
    const roll = (list: string[]) => {
      // 整个目录都没有被跟踪时只写目录名
      const out = new Set<string>()
      for (const p of list) {
        const seg = p.split('/')
        let name = p
        for (let i = 1; i < seg.length; i++) {
          const dir = seg.slice(0, i).join('/') + '/'
          if (![...known].some((b) => b.startsWith(dir))) {
            name = dir
            break
          }
        }
        out.add(name)
      }
      return [...out]
    }
    const skip = this.ignorer()
    const rest = this.list().filter((p) => !known.has(p))
    return { staged, changed, clash, untracked: roll(rest.filter((p) => !skip(p))), ignored: roll(rest.filter(skip)) }
  }
  /** .gitignore 每层目录都可以有一份 */
  ignorer(): (path: string) => boolean {
    const sets = new Map<string, ReturnType<typeof rules>>()
    const load = (dir: string) => {
      const f = join(dir, '.gitignore').replace(/^\//, '')
      if (!sets.has(dir)) sets.set(dir, rules((this.exists(f)?.type === 'file' ? this.read(f) : '') + (dir ? '' : '\n' + this.git.read('info/exclude'))))
      return sets.get(dir)!
    }
    return (path) => {
      const seg = path.split('/')
      let hit = false
      for (let i = 0; i < seg.length; i++) {
        const dir = seg.slice(0, i).join('/')
        const rel = seg.slice(i).join('/')
        for (const r of load(dir)) if (r.re.test(rel)) hit = !r.not
      }
      return hit
    }
  }

  // ---- 改动 ----

  /** 把工作区里的 p 放进暂存区；文件没了就从暂存区去掉 */
  stage(p: string) {
    const e = this.entry(p)
    this.clash.delete(p)
    if (!e) this.files.delete(p)
    else {
      if (this.files.get(p)?.hash !== e.hash) this.objs.addBlob(this.read(p))
      this.files.set(p, e)
    }
    this.repo.blobs = this.objs.blobs
  }
  /** 写文件并保持权限；entry 为 null 是删掉 */
  put(p: string, e: Entry | null, text = e ? this.repo.blobs[e.hash] : '') {
    const abs = this.abs(p)
    if (e) {
      const st = this.exists(p)
      const mode = e.exec ? 0o755 : 0o644
      if (st?.type === 'file' && this.read(p) === text && !!(st.mode & 0o100) === e.exec) return
      this.vfs.mkdir(abs.slice(0, abs.lastIndexOf('/')) || '/', true)
      this.vfs.write(abs, text, { mode })
    } else if (this.exists(p)) {
      this.vfs.remove(abs)
      for (let d = p; d.includes('/'); ) {
        d = d.slice(0, d.lastIndexOf('/'))
        if (this.vfs.list(this.abs(d)).length) break
        this.vfs.remove(this.abs(d), true)
      }
    }
  }
  static at(c: Pick<Commit, 'tree' | 'exec'>, p: string): Entry | null {
    return c.tree[p] ? { hash: c.tree[p], exec: isExec(c, p) } : null
  }
  /**
   * 工作区和暂存区换到另一个提交。有会被盖掉的本地改动时报错，什么都不动；force 时直接盖掉。
   * 返回带着走的本地改动。
   */
  checkout(to: Pick<Commit, 'tree' | 'exec'>, verb: string, force = false): [string, string][] {
    const from = this.headCommit
    const same = (a: Entry | null | undefined, b: Entry | null | undefined) => a?.hash === b?.hash && a?.exec === b?.exec
    const all = [...new Set([...Object.keys(from.tree), ...Object.keys(to.tree), ...this.files.keys()])].sort()
    const target = all.filter((p) => !same(Work.at(from, p), Work.at(to, p)))
    if (!force) {
      if (this.clash.size) throw new GitError(`error: you need to resolve your current index first\n${[...this.clash.keys()].map((p) => `${p}: needs merge`).join('\n')}`, 1)
      this.guard(target, to, verb)
    }
    for (const p of force ? all : target) {
      const e = Work.at(to, p)
      this.put(p, e)
      if (e) this.files.set(p, e)
      else this.files.delete(p)
    }
    if (force) this.clash.clear()
    this.save()
    if (force) return []
    return all.flatMap((p): [string, string][] => {
      if (target.includes(p)) return []
      const [h, i, w] = [Work.at(from, p), this.files.get(p) ?? null, this.entry(p)]
      if (same(h, i) && (same(i, w) || (!i && !h))) return []
      return [[!w ? 'D' : !h ? 'A' : 'M', p]]
    })
  }
  /** 要动 paths，看看会不会盖掉没提交的东西 */
  guard(paths: string[], to: Pick<Commit, 'tree' | 'exec'>, verb: string) {
    const from = this.headCommit
    const list = (ps: string[]) => ps.map((p) => `\t${p}`).join('\n')
    const doing = verb === 'checkout' ? 'switch branches' : verb
    const dirty = paths.filter((p) => {
      const [h, i, w, t] = [from.tree[p], this.files.get(p)?.hash, this.entry(p)?.hash, to.tree[p]]
      if (!h && !i) return false
      return !((i === h || i === t) && (w === i || w === t || w === undefined))
    })
    if (dirty.length) throw new GitError(`error: Your local changes to the following files would be overwritten by ${verb}:\n${list(dirty)}\nPlease commit your changes or stash them before you ${doing}.\nAborting`, 1)
    const loose = paths.filter((p) => !from.tree[p] && !this.files.has(p) && to.tree[p] && this.exists(p) && this.entry(p)?.hash !== to.tree[p])
    if (loose.length) throw new GitError(`error: The following untracked working tree files would be overwritten by ${verb}:\n${list(loose)}\nPlease move or remove them before you ${doing}.\nAborting`, 1)
  }
  /**
   * 把 base → theirs 的改动合到当前提交上，结果写进暂存区和工作区。
   * names 是冲突标记上的两个名字。返回要打印的话和冲突的文件。
   */
  apply3(base: Pick<Commit, 'tree' | 'exec'>, theirs: Pick<Commit, 'tree' | 'exec'>, names: [string, string], verb: string): { said: string[]; clash: string[] } {
    const ours = this.headCommit
    const said: string[] = []
    const next = new Map<string, { e: Entry | null; text?: string }>()
    const stages = new Map<string, Stage>()
    const key = (e: Entry | null) => (e ? e.hash + e.exec : '')
    for (const p of [...new Set([...Object.keys(base.tree), ...Object.keys(theirs.tree)])].sort()) {
      const [b, o, t] = [Work.at(base, p), Work.at(ours, p), Work.at(theirs, p)]
      if (key(b) === key(t) || key(o) === key(t)) continue
      if (key(b) === key(o)) {
        next.set(p, { e: t })
        continue
      }
      const stage: Stage = { ...(b && { 1: b }), ...(o && { 2: o }), ...(t && { 3: t }) }
      if (!o || !t) {
        said.push(`CONFLICT (modify/delete): ${p} deleted in ${o ? names[1] : names[0]} and modified in ${o ? names[0] : names[1]}.  Version ${o ? names[0] : names[1]} of ${p} left in tree.`)
        stages.set(p, stage)
        next.set(p, { e: o ?? t })
        continue
      }
      said.push(`Auto-merging ${p}`)
      const { blobs } = this.repo
      const m = merge3(b ? blobs[b.hash] : '', blobs[o.hash], blobs[t.hash], names)
      const exec = b && o.exec === b.exec ? t.exec : o.exec
      if (m.clash) {
        said.push(`CONFLICT (${b ? 'content' : 'add/add'}): Merge conflict in ${p}`)
        stages.set(p, stage)
        next.set(p, { e: { hash: o.hash, exec }, text: m.text })
      } else next.set(p, { e: { hash: hashText(m.text), exec }, text: m.text })
    }
    const target = { tree: Object.fromEntries([...next].flatMap(([p, n]) => (n.e ? [[p, n.e.hash]] : []))), exec: [] }
    this.guard([...next.keys()], target, verb)
    for (const [p, n] of next) {
      if (n.text !== undefined && !stages.has(p)) this.objs.addBlob(n.text)
      this.repo.blobs = this.objs.blobs
      this.put(p, n.e, n.text)
      if (stages.has(p)) this.files.delete(p), this.clash.set(p, stages.get(p)!)
      else if (n.e) this.files.set(p, n.e)
      else this.files.delete(p)
    }
    this.save()
    return { said, clash: [...stages.keys()] }
  }
  /** 把暂存区做成一个提交，不动引用 */
  commitIndex(c: { parents: string[]; author: Author; date: string; message: string; committer?: Author; committed?: string }): Commit {
    const { tree, exec } = this.index
    const same = c.committer && c.committer.name === c.author.name && c.committer.email === c.author.email && c.committed === c.date
    const { committer: _a, committed: _b, ...rest } = c
    const out = this.objs.addCommit({ ...(same ? rest : c), tree, exec: exec.sort() })
    this.repo.commits = this.objs.commits
    return out
  }
}

/** .gitignore：支持 * ? **、末尾 /、中间的 / 表示从这一层算起、! 取反 */
function rules(text: string) {
  return text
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
}
