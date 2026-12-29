import type { Cmd, CmdCtx } from '../sh/types'
import { width } from '../sh/fmt'
import { commitHead, date, painter, patch, pretty, stat, summary, tagHead, type Paint } from './format'
import { Graph, topo } from './graph'
import { ancestors, blame, describe, diffTrees, findRepo, HOST, loadRepos, log, short, subject, under, type FileDiff } from './index'
import { buildTrees } from './object'
import { diffText, lineMap } from './diff'
import type { Commit } from './types'
import { cloneInto, GitError, urlOf, Work, type Ident, type Obj } from './work'

export { cloneInto } from './work'

const VERSION = 'git version 2.47.3'

/** 一次 git 调用的上下文 */
interface Run {
  c: CmdCtx
  /** 子命令名 */
  name: string
  args: string[]
  cwd: string
  color: boolean
  paint: Paint
  /** 逐行输出 */
  out(...lines: string[]): void
  /** 原样输出一段自带换行的文字 */
  raw(text: string): void
  err(text: string): void
  now: Date
  who: Ident
}
type Sub = (r: Run) => number | void | Promise<number | void>

const fatal = (msg: string): never => {
  throw new GitError('fatal: ' + msg)
}
const need = (r: Run) => Work.open(r.c.sh.vfs, r.cwd)
const DENIED = 'error: insufficient permission for adding an object to repository database .git/objects'

/** 参数 → 仓库内路径。'' 表示整个仓库 */
function repoPath(r: Run, w: Work, arg: string): string {
  const abs = r.c.sh.vfs.resolve(r.cwd, arg, r.c.sh.opts.home)
  if (abs !== w.root && !abs.startsWith(w.root + '/')) fatal(`${arg}: '${arg}' is outside repository at '${w.root}'`)
  return abs.slice(w.root.length + 1)
}
const known = (w: Work, p: string) => p === '' || !!w.exists(p) || Object.keys(w.headCommit.tree).some((f) => under(f, p))
const badArg = (arg: string, w?: Work) => {
  const [, rev, path] = /^([^:]+):(.+)$/.exec(arg) ?? []
  if (path && w?.parse(rev)) fatal(`path '${path}' does not exist in '${rev}'`)
  return fatal(`ambiguous argument '${arg}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`)
}

/** 把参数分成版本和路径。-- 之后都是路径 */
function sort(r: Run, w: Work, args: string[]) {
  const cut = args.indexOf('--')
  const head = cut < 0 ? args : args.slice(0, cut)
  const paths: string[] = []
  const revs: string[] = []
  head.forEach((a) => {
    if (!paths.length && isRev(w, a)) revs.push(a)
    else if (cut < 0 && known(w, repoPath(r, w, a))) paths.push(repoPath(r, w, a))
    else badArg(a, w)
  })
  if (cut >= 0) paths.push(...args.slice(cut + 1).map((p) => repoPath(r, w, p)))
  return { revs, paths: paths.includes('') ? [] : paths }
}
const isRev = (w: Work, a: string) => a.replace(/^\^/, '').split(/\.{2,3}/).every((x) => x === '' || !!w.parse(x)) && a !== '..' && a !== '.'
const commitOf = (w: Work, spec: string): Commit => w.parse(spec || 'HEAD')?.commit ?? badArg(spec)
const mergeBase = (w: Work, a: string, b: string) => {
  const mine = ancestors(w.repo, a)
  return log(w.repo, b).find((c) => mine.has(c.hash))!.hash
}

function deco(r: Run, w: Work, hash: string): string {
  const refs = r.color ? w.refsAt(hash) : []
  if (!refs.length) return ''
  const y = (s: string) => r.paint('33', s)
  const one = (ref: string) => {
    const [head, to] = ref.split(' -> ')
    if (to) return r.paint('1;36', head) + y(' -> ') + r.paint('1;32', to)
    if (ref === 'HEAD') return r.paint('1;36', ref)
    return r.paint(ref.startsWith('tag: ') ? '1;33' : ref.startsWith('origin/') ? '1;31' : '1;32', ref)
  }
  return y(' (') + refs.map(one).join(y(', ')) + y(')')
}

type Show = 'patch' | 'stat' | 'shortstat' | 'names' | 'status' | 'none'
const SHOW: Record<string, Show> = { '-p': 'patch', '-u': 'patch', '--patch': 'patch', '--stat': 'stat', '--shortstat': 'shortstat', '--name-only': 'names', '--name-status': 'status', '-s': 'none', '--no-patch': 'none' }
const showDiff = (files: FileDiff[], how: Show, paint: Paint, width = 80): string[] => {
  if (!files.length) return []
  if (how === 'stat') return stat(files, paint, width)
  if (how === 'shortstat') return [summary(files)]
  if (how === 'names') return files.map((f) => f.path)
  if (how === 'status') return files.map((f) => `${f.status}\t${f.path}`)
  return how === 'patch' ? files.flatMap((f) => patch(f, paint)) : []
}

/** 依次取出选项。take 返回该选项的值（--x=v、--x v、-xv） */
class Opts {
  rest: string[] = []
  constructor(
    private r: Run,
    args: string[],
    each: (a: string, take: () => string) => boolean | void,
  ) {
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '--') {
        this.rest.push(...args.slice(i))
        break
      }
      if (!a.startsWith('-') || a === '-') {
        this.rest.push(a)
        continue
      }
      const eq = a.startsWith('--') ? a.indexOf('=') : -1
      const name = eq > 0 ? a.slice(0, eq) : a
      const take = () => {
        if (eq > 0) return a.slice(eq + 1)
        if (i + 1 >= args.length) throw new GitError(`error: option '${name.replace(/^-+/, '')}' requires a value`, 129)
        return args[++i]
      }
      if (each(name, take) === false) this.bad(a)
    }
  }
  bad(a: string) {
    if (/^(log|show|diff)$/.test(this.r.name)) fatal(this.r.name === 'diff' ? `invalid option: ${a}` : `unrecognized argument: ${a}`)
    const usage = USAGE[this.r.name]
    throw new GitError(`error: unknown ${a.startsWith('--') ? `option \`${a.slice(2).split('=')[0]}'` : `switch \`${a[1]}'`}${usage ? `\nusage: git ${usage}` : ''}`, 129)
  }
}
const USAGE: Record<string, string> = {
  status: 'status [<options>] [--] [<pathspec>...]',
  branch: 'branch [<options>] [-r | -a] [--merged] [--no-merged]\n   or: git branch [<options>] [-f] [--recurse-submodules] <branch-name> [<start-point>]\n   or: git branch [<options>] [-l] [<pattern>...]\n   or: git branch [<options>] [-r] (-d | -D) <branch-name>...',
  tag: 'tag -l [-n[<num>]] [<pattern>...]',
  checkout: 'checkout [<options>] <branch>\n   or: git checkout [<options>] [<branch>] -- <file>...',
  switch: 'switch [<options>] [<branch>]',
  blame: 'blame [<options>] [<rev-opts>] [<rev>] [--] <file>',
  clone: 'clone [<options>] [--] <repo> [<dir>]',
  'ls-files': 'ls-files [<options>] [<file>...]',
  'cat-file': 'cat-file <type> <object>\n   or: git cat-file (-e | -p | -t | -s) <object>',
  restore: 'restore [<options>] [--source=<branch>] <file>...',
}

const parseWhen = (s: string, now: Date) => {
  const ago = /^(\d+)[ .]*(second|minute|hour|day|week|month|year)s?([ .]*ago)?$/.exec(s)
  const unit: Record<string, number> = { second: 1, minute: 60, hour: 3600, day: 86400, week: 604800, month: 2629800, year: 31557600 }
  if (ago) return now.getTime() - Number(ago[1]) * unit[ago[2]] * 1000
  const iso = s.trim().replace(/^(\d{4})[./](\d\d?)[./](\d\d?)/, '$1-$2-$3')
  const full = /^\d{4}$/.test(iso) ? `${iso}-01-01` : /^\d{4}-\d\d?$/.test(iso) ? `${iso}-01` : iso
  return Date.parse(/[ T]\d/.test(full) ? full.replace(' ', 'T') + (/([+-]\d\d:?\d\d|Z)$/.test(full) ? '' : '+08:00') : full + 'T00:00:00+08:00')
}

async function gitLog(r: Run) {
  const w = await need(r)
  const o = { max: Infinity, skip: 0, graph: false, reverse: false, date: undefined as string | undefined, how: 'none' as Show, format: 'medium', deco: true, from: [] as string[], follow: false }
  const tests: ((c: Commit) => boolean)[] = []
  let ignoreCase = false
  const re = (s: string) => {
    try {
      return new RegExp(s, ignoreCase ? 'i' : '')
    } catch {
      return new RegExp(s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    }
  }
  const pick = (kind: 'S' | 'G', needle: string) => (c: Commit) => {
    const files = diffTrees(w.repo, w.repo.commits[c.parents[0]]?.tree ?? {}, c.tree)
    if (kind === 'G') return files.some((f) => f.hunks.some((h) => h.lines.some((l) => l.op !== ' ' && re(needle).test(l.text))))
    const n = (h: string) => (h ? w.repo.blobs[h].split(needle).length : 1)
    return c.parents.length < 2 && files.some((f) => n(f.from) !== n(f.to))
  }
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (SHOW[a]) o.how = SHOW[a]
    else if (/^-\d+$/.test(a)) o.max = Number(a.slice(1))
    else if (/^-n\d+$/.test(a)) o.max = Number(a.slice(2))
    else if (a === '-n' || a === '--max-count') o.max = Number(take())
    else if (a === '--skip') o.skip = Number(take())
    else if (a === '--oneline') o.format = 'oneline'
    else if (a === '--pretty' || a === '--format') o.format = take()
    else if (a === '--graph') o.graph = true
    else if (a === '--reverse') o.reverse = true
    else if (a === '--no-decorate') o.deco = false
    else if (a === '--all' || a === '--branches' || a === '--tags' || a === '--remotes') o.from.push(a)
    else if (a === '--date') o.date = take()
    else if (a === '-i' || a === '--regexp-ignore-case') ignoreCase = true
    else if (a === '--author' || a === '--committer') {
      const v = take()
      tests.push((c) => re(v).test(`${c.author.name} <${c.author.email}>`))
    } else if (a === '--grep') {
      const v = take()
      tests.push((c) => re(v).test(c.message))
    } else if (a === '--since' || a === '--after') {
      const t = parseWhen(take(), r.now)
      tests.push((c) => Date.parse(c.date) >= t)
    } else if (a === '--until' || a === '--before') {
      const t = parseWhen(take(), r.now)
      tests.push((c) => Date.parse(c.date) <= t)
    } else if (a === '--merges') tests.push((c) => c.parents.length > 1)
    else if (a === '--no-merges') tests.push((c) => c.parents.length < 2)
    else if (/^-[SG]/.test(a)) tests.push(pick(a[1] as 'S' | 'G', a.length > 2 ? a.slice(2) : take()))
    else if (a === '--follow') o.follow = true
    else return /^--(decorate|abbrev-commit|topo-order|date-order|first-parent|color|no-color|full-history|abbrev)$/.test(a)
  })
  const { revs, paths } = sort(r, w, rest)
  const { from, not } = tips(w, revs, o.from)
  let list = log(w.repo, from, { paths, not })
  const keep = new Set(list.filter((c) => tests.every((t) => t(c))).map((c) => c.hash))
  if (o.graph) list = topo(rewire(w, list, not))
  list = list.filter((c) => keep.has(c.hash)).slice(o.skip, o.skip + o.max)
  if (o.reverse) list.reverse()

  const lines: string[] = []
  const g = o.graph ? new Graph(r.color) : null
  const custom = /^(?:t?format:)?(.*)$/s.exec(o.format)![1]
  const names = /^(oneline|short|medium|full|fuller|reference)$/.test(o.format)
  const tight = o.format === 'oneline' || o.format === 'reference' || !names
  list.forEach((c, i) => {
    const d = o.deco ? deco(r, w, c.hash) : ''
    const real = w.repo.commits[c.hash]
    let head: string[]
    if (o.format === 'oneline') head = [r.paint('33', short(c.hash)) + d + ' ' + subject(c)]
    else if (o.format === 'reference') head = [`${short(c.hash)} (${subject(c)}, ${date(c.date, 'short')})`]
    else if (!names) head = pretty(custom, real, buildTrees(c.tree).root, w.refsAt(c.hash).join(', '), r.color, o.date, r.now).split('\n')
    else head = commitHead(real, d, o.date, r.paint, r.now, o.format)
    const files = o.how === 'none' || real.parents.length > 1 ? [] : diffTrees(w.repo, w.repo.commits[real.parents[0]]?.tree ?? {}, c.tree, paths)
    g?.update(c)
    const diff = showDiff(files, o.how, r.paint, 80 - (g?.width ?? 0))
    // 非单行格式在改动前空一行；提交之间也空一行
    const body = [...head, ...(diff.length && !tight ? [''] : []), ...diff]
    if (!g) {
      lines.push(...body, ...(tight || i === list.length - 1 ? [] : ['']))
      return
    }
    const block: string[] = []
    body.forEach((l, k) => block.push((k ? g.line() : g.commitLine()) + l))
    while (!g.done) block.push(g.line())
    if (!tight && i < list.length - 1) block.push(g.line())
    lines.push(...block)
  })
  if (lines.length) r.out(...lines)
}

function tips(w: Work, revs: string[], groups: string[] = []) {
  const from: string[] = []
  const not: string[] = []
  for (const g of groups) {
    if (g === '--all') from.push(w.head)
    if (g !== '--tags' && g !== '--remotes') from.push(...Object.values(w.heads))
    if (g === '--all' || g === '--remotes') from.push(...Object.values(w.repo.branches))
    if (g === '--all' || g === '--tags') from.push(...Object.values(w.repo.tags))
  }
  for (const a of revs) {
    const range = /^(.*?)(\.{2,3})(.*)$/.exec(a)
    if (range) {
      const [x, y] = [commitOf(w, range[1]).hash, commitOf(w, range[3]).hash]
      from.push(y)
      if (range[2] === '..') not.push(x)
      else {
        from.push(x)
        not.push(mergeBase(w, x, y))
      }
    } else if (a.startsWith('^')) not.push(commitOf(w, a.slice(1)).hash)
    else from.push(commitOf(w, a).hash)
  }
  return { from: from.length ? from : [w.head], not }
}

/** 只留下要显示的提交时，把父提交接到最近的、也要显示的祖先上 */
function rewire(w: Work, list: Commit[], not: string[]): Commit[] {
  const shown = new Set(list.map((c) => c.hash))
  const hidden = ancestors(w.repo, not)
  const near = (h: string): string[] => (hidden.has(h) ? [] : shown.has(h) ? [h] : w.repo.commits[h].parents.flatMap(near))
  return list.map((c) => ({ ...c, parents: [...new Set(c.parents.flatMap(near))] }))
}

async function show(r: Run) {
  const w = await need(r)
  let how: Show | null = null
  let format = 'medium'
  let when: string | undefined
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (SHOW[a]) how = SHOW[a]
    else if (a === '--oneline') format = 'oneline'
    else if (a === '--format' || a === '--pretty') format = take()
    else if (a === '--date') when = take()
    else return /^--(decorate|no-decorate|color|no-color|cc|first-parent|abbrev-commit)$/.test(a)
  })
  const { revs, paths } = sort(r, w, rest)
  const showCommit = (c: Commit) => {
    if (format === 'oneline') r.out(r.paint('33', short(c.hash)) + deco(r, w, c.hash) + ' ' + subject(c))
    else if (format === 'medium') r.out(...commitHead(c, deco(r, w, c.hash), when, r.paint, r.now))
    else if (format) r.out(pretty(format.replace(/^t?format:/, ''), c, buildTrees(c.tree).root, w.refsAt(c.hash).join(', '), r.color, when, r.now))
    const files = c.parents.length > 1 && how !== 'stat' ? [] : diffTrees(w.repo, w.repo.commits[c.parents[0]]?.tree ?? {}, c.tree, paths)
    const diff = showDiff(files, how ?? 'patch', r.paint)
    if (how !== 'none' && (format === 'medium' || (c.parents.length > 1 && files.length))) r.out('')
    if (diff.length) r.out(...diff)
  }
  ;(revs.length ? revs : ['HEAD']).forEach((a, i) => {
    const obj = w.parse(a) ?? badArg(a)
    if (i && obj.type !== 'blob') r.out('')
    if (obj.type === 'blob') r.raw(w.body(obj))
    else if (obj.type === 'tree') r.out(r.paint('33', `tree ${a}`), '', ...w.body(obj).trim().split('\n').map((l) => l.split('\t')[1] + (l.startsWith('04') ? '/' : '')))
    else {
      if (obj.type === 'tag') r.out(...tagHead(obj.name!, w.repo.annotated![obj.name!], r.paint))
      showCommit(obj.commit!)
    }
  })
}

async function diff(r: Run) {
  const w = await need(r)
  let how: Show = 'patch'
  let cached = false
  let context = 3
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (SHOW[a]) how = SHOW[a]
    else if (a === '--cached' || a === '--staged') cached = true
    else if (/^-U\d+$/.test(a)) context = Number(a.slice(2))
    else if (a === '--unified') context = Number(take())
    else return /^--(color|no-color|minimal|patience|histogram)$/.test(a)
  })
  const { revs, paths } = sort(r, w, rest)
  const range = revs.length === 1 ? /^(.*?)(\.{2,3})(.*)$/.exec(revs[0]) : null
  let sides: [Record<string, string>, Record<string, string>]
  let text = (h: string) => w.repo.blobs[h]
  const objs = revs.map((a) => (range ? null : w.parse(a)))
  if (objs.length === 2 && objs.every((o) => o?.type === 'blob')) sides = [{ [objs[0]!.name ?? short(objs[0]!.hash)]: objs[0]!.hash }, { [objs[0]!.name ?? short(objs[0]!.hash)]: objs[1]!.hash }]
  else if (range) {
    const [x, y] = [commitOf(w, range[1]), commitOf(w, range[3])]
    sides = [(range[2] === '..' ? x : w.repo.commits[mergeBase(w, x.hash, y.hash)]).tree, y.tree]
  } else if (revs.length > 1) sides = [commitOf(w, revs[0]).tree, commitOf(w, revs[1]).tree]
  else if (cached) sides = [commitOf(w, revs[0]).tree, w.headCommit.tree]
  else {
    const now = w.snapshot()
    text = now.text
    sides = [commitOf(w, revs[0]).tree, now.tree]
  }
  let files = diffTrees(w.repo, sides[0], sides[1], paths, text)
  if (context !== 3) files = files.map((f) => ({ ...f, hunks: diffText(f.from && text(f.from), f.to && text(f.to), context) }))
  const lines = showDiff(files, how, r.paint)
  if (lines.length) r.out(...lines)
}

const upstream = (w: Work, b: string): string[] => {
  if (!w.tracks(b)) return []
  const [more, less] = w.drift(b)
  const n = (k: number) => `${k} commit${k === 1 ? '' : 's'}`
  if (!more && !less) return [`Your branch is up to date with 'origin/${b}'.`]
  if (!more) return [`Your branch is behind 'origin/${b}' by ${n(less)}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)']
  if (!less) return [`Your branch is ahead of 'origin/${b}' by ${n(more)}.`, '  (use "git push" to publish your local commits)']
  return [`Your branch and 'origin/${b}' have diverged,`, `and have ${more} and ${less} different commits each, respectively.`, '  (use "git pull" if you want to integrate the remote branch with yours)']
}
/** 非 ASCII 的文件名，git 默认写成八进制 */
const quote = (p: string) =>
  /^[\x20-\x7e]*$/.test(p) && !/["\\]/.test(p) ? p : `"${[...new TextEncoder().encode(p)].map((b) => (b > 126 || b < 32 ? '\\' + b.toString(8).padStart(3, '0') : b === 34 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b))).join('')}"`

/** 仓库内路径写成相对当前目录的样子 */
function rel(r: Run, w: Work, p: string) {
  const here = r.cwd.slice(w.root.length + 1).split('/').filter(Boolean)
  const seg = p.split('/')
  while (here.length && seg.length > 1 && here[0] === seg[0]) {
    here.shift()
    seg.shift()
  }
  return quote('../'.repeat(here.length) + seg.join('/')) || './'
}
function statusLines(r: Run, w: Work): string[] {
  const { changed, untracked } = w.status()
  const b = w.branch
  const up = b ? upstream(w, b) : []
  const out = b ? [`On branch ${b}`, ...up] : [r.paint('31', 'HEAD detached at ') + w.detachedAt]
  if (up.length) out.push('')
  if (changed.length) {
    out.push('Changes not staged for commit:', `  (use "git add${changed.some((c) => c[0] === ' D') ? '/rm' : ''} <file>..." to update what will be committed)`, '  (use "git restore <file>..." to discard changes in working directory)')
    out.push(...changed.map(([s, p]) => '\t' + r.paint('31', `${s === ' M' ? 'modified' : 'deleted'}:`.padEnd(12) + rel(r, w, p))), '')
  }
  if (untracked.length) out.push('Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...untracked.map((p) => '\t' + r.paint('31', rel(r, w, p))), '')
  if (changed.length) out.push('no changes added to commit (use "git add" and/or "git commit -a")')
  else if (untracked.length) out.push('nothing added to commit but untracked files present (use "git add" to track)')
  else out.push('nothing to commit, working tree clean')
  return out
}
async function status(r: Run) {
  const w = await need(r)
  let brief = false
  let head = false
  let ignored = false
  new Opts(r, r.args, (a) => {
    if (a === '-s' || a === '--short' || a === '--porcelain') brief = true
    else if (a === '-b' || a === '--branch') head = true
    else if (a === '-sb' || a === '-bs') brief = head = true
    else if (a === '--ignored') ignored = true
    else return /^(-u\w*|--untracked-files|-v|--long)$/.test(a)
  })
  const s = w.status()
  if (!brief) {
    const lines = statusLines(r, w)
    if (ignored && s.ignored.length) lines.splice(-1, 0, 'Ignored files:', '  (use "git add -f <file>..." to include in what will be committed)', ...s.ignored.map((p) => '\t' + r.paint('31', rel(r, w, p))), '')
    return r.out(...lines)
  }
  const b = w.branch
  const lines = [
    ...(head ? [`## ${b ? b + (w.tracks(b) ? `...origin/${b}` : '') : 'HEAD (no branch)'}`] : []),
    ...s.changed.map(([k, p]) => r.paint('31', k) + ' ' + rel(r, w, p)),
    ...s.untracked.map((p) => r.paint('31', '??') + ' ' + rel(r, w, p)),
    ...(ignored ? s.ignored.map((p) => r.paint('31', '!!') + ' ' + rel(r, w, p)) : []),
  ]
  if (lines.length) r.out(...lines)
}

const glob = (pats: string[]) => (name: string) =>
  !pats.length || pats.some((p) => new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(name))

async function branch(r: Run) {
  const w = await need(r)
  let mode = 'list'
  let which = 'local'
  let verbose = 0
  let contains: string | null = null
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-a' || a === '--all') which = 'all'
    else if (a === '-r' || a === '--remotes') which = 'remote'
    else if (/^-v+$/.test(a) || a === '--verbose') verbose += a.startsWith('--') ? 1 : a.length - 1
    else if (/^-(av+|v+a)$/.test(a)) (which = 'all'), (verbose += a.length - 2)
    else if (a === '-d' || a === '-D' || a === '--delete') mode = 'delete'
    else if (a === '--show-current') mode = 'current'
    else if (a === '-l' || a === '--list') mode = 'filter'
    else if (a === '--contains') contains = commitOf(w, take()).hash
    else return /^--(no-)?color$/.test(a)
  })
  const cur = w.branch
  if (mode === 'current') return cur ? r.out(cur) : undefined
  if (mode === 'delete') {
    for (const n of rest) {
      if (!w.heads[n]) throw new GitError(`error: branch '${n}' not found`, 1)
      if (n === cur) throw new GitError(`error: cannot delete branch '${n}' used by worktree at '${w.root}'`, 1)
      const at = w.heads[n]
      w.dropBranch(n)
      r.out(`Deleted branch ${n} (was ${short(at)}).`)
    }
    return
  }
  if (mode === 'list' && rest.length) {
    const [name, start = 'HEAD'] = rest
    if (w.heads[name]) fatal(`a branch named '${name}' already exists`)
    if (!okName(name)) fatal(`'${name}' is not a valid branch name`)
    return w.setBranch(name, (w.parse(start)?.commit ?? fatal(`not a valid object name: '${start}'`)).hash)
  }
  const has = (h: string) => !contains || ancestors(w.repo, h).has(contains)
  const rows: [mark: string, name: string, hash: string, color: string, tail?: string][] = []
  if (which !== 'remote') {
    if (!cur && has(w.head)) rows.push(['* ', `(HEAD detached at ${w.detachedAt})`, w.head, '32'])
    for (const n of Object.keys(w.heads).sort()) if (has(w.heads[n])) rows.push([n === cur ? '* ' : '  ', n, w.heads[n], n === cur ? '32' : ''])
  }
  if (which !== 'local') {
    const pre = which === 'all' ? 'remotes/' : ''
    if (has(w.repo.branches[w.repo.head])) rows.push(['  ', `${pre}origin/HEAD`, w.repo.branches[w.repo.head], '31', ` -> origin/${w.repo.head}`])
    for (const n of Object.keys(w.repo.branches).sort()) if (has(w.repo.branches[n])) rows.push(['  ', `${pre}origin/${n}`, w.repo.branches[n], '31'])
  }
  const list = rows.filter((x) => mode !== 'filter' || glob(rest)(x[1]))
  const wide = Math.max(0, ...list.map((x) => x[1].length))
  const lines = list.map(([mark, name, hash, color, tail]) => {
    const n = color ? r.paint(color, name) : name
    if (!verbose || tail) return mark + n + (verbose ? ' '.repeat(wide - name.length) : '') + (tail ?? '')
    const up = verbose > 1 && w.heads[name] && w.tracks(name) ? `[${r.paint('34', `origin/${name}`)}] ` : ''
    return `${mark}${n}${' '.repeat(wide - name.length)} ${short(hash)} ${up}${subject(w.repo.commits[hash])}`
  })
  if (lines.length) r.out(...lines)
}
const okName = (n: string) => !/^[-/.]|[\s~^:?*[\\]|\.\.|\/$|\.lock$|@\{/.test(n)

async function tag(r: Run) {
  const w = await need(r)
  let n = 0
  let list = false
  const { rest } = new Opts(r, r.args, (a) => {
    const m = /^-n(\d*)$/.exec(a)
    if (m) n = Number(m[1] || 1)
    else if (a === '-l' || a === '--list') list = true
    else if (/^(-a|-m|-d|-s|-f|--delete|--annotate|--message)$/.test(a)) throw new GitError(DENIED + `\nerror: unable to write tag file`, 128)
    else return a === '--sort'
  })
  if (rest.length && !list && !n) fatal(`cannot lock ref 'refs/tags/${rest[0]}': Unable to create '${w.root}/.git/refs/tags/${rest[0]}.lock': Permission denied`)
  const names = Object.keys(w.repo.tags).sort().filter(glob(rest))
  const text = (t: string) => w.repo.annotated?.[t]?.message ?? w.repo.commits[w.repo.tags[t]].message
  if (names.length) r.out(...names.map((t) => (n ? `${t.padEnd(15)} ${text(t).split('\n').slice(0, n).join('\n    ')}` : t)))
}

const DETACHED = (name: string) => `Note: switching to '${name}'.

You are in 'detached HEAD' state. You can look around, make experimental
changes and commit them, and you can discard any commits you make in this
state without impacting any branches by switching back to a branch.

If you want to create a new branch to retain commits you create, you may
do so (now or later) by using -c with the switch command. Example:

  git switch -c <new-branch-name>

Or undo this operation with:

  git switch -

Turn off this advice by setting config variable advice.detachedHead to false
`

/** checkout 与 switch 共用 */
async function checkout(r: Run) {
  const w = await need(r)
  const isSwitch = r.name === 'switch'
  let create: string | null = null
  let detach = false
  let force = false
  const { rest } = new Opts(r, r.args, (a, take) => {
    if ((isSwitch ? /^(-c|-C|--create)$/ : /^(-b|-B)$/).test(a)) create = take()
    else if (a === '--detach' || a === '-d') detach = true
    else if (a === '-f' || a === '--force' || a === '--discard-changes') force = true
    else return /^(-q|--quiet|--guess|-t|--track|--no-track)$/.test(a)
  })
  // 恢复文件
  const cut = rest.indexOf('--')
  if (!isSwitch && !create && cut >= 0 && cut < rest.length - 1) return restoreFiles(r, w, cut ? rest[0] : null, rest.slice(cut + 1), true)
  if (cut >= 0) rest.splice(cut, 1)
  let [to] = rest
  if (create) {
    if (w.heads[create]) fatal(`a branch named '${create}' already exists`)
    if (!okName(create)) fatal(`'${create}' is not a valid branch name`)
    const c = to ? (w.parse(to)?.commit ?? fatal(`'${to}' is not a commit and a branch '${create}' cannot be created from it`)) : w.headCommit
    return move(r, w, c, { branch: create, fresh: true, tracking: to?.startsWith('origin/') ? to : undefined }, to ?? 'HEAD', force)
  }
  if (!to) {
    if (isSwitch) fatal('missing branch or commit argument')
    if (detach) return move(r, w, w.headCommit, null, 'HEAD', force, true)
    const up = w.branch ? upstream(w, w.branch) : []
    return up.length ? r.out(...up) : undefined
  }
  if (to === '-') {
    const back = w.reflog.map((x) => /^checkout: moving from (\S+) to /.exec(x.msg)?.[1]).find(Boolean)
    if (!back) {
      if (isSwitch) fatal('invalid reference: -')
      throw new GitError(`error: pathspec '-' did not match any file(s) known to git`, 1)
    }
    to = back
  }
  if (w.heads[to] && !detach) return move(r, w, w.repo.commits[w.heads[to]], { branch: to }, to, force)
  const obj = w.parse(to)
  if (!obj && w.repo.branches[to] && !detach) return move(r, w, w.repo.commits[w.repo.branches[to]], { branch: to, fresh: true, tracking: `origin/${to}` }, to, force)
  if (obj?.commit) {
    if (isSwitch && !detach) {
      const kind = to in w.repo.tags ? 'tag' : to.startsWith('origin/') ? 'remote branch' : 'commit'
      fatal(`a branch is expected, got ${kind} '${to}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`)
    }
    return move(r, w, obj.commit, null, to, force, detach)
  }
  if (isSwitch) fatal(`invalid reference: ${to}`)
  return restoreFiles(r, w, null, rest)
}

function move(r: Run, w: Work, c: Commit, to: { branch: string; fresh?: boolean; tracking?: string } | null, spec: string, force: boolean, quiet = false) {
  const was = w.branch
  const old = w.head
  if (to && !to.fresh && to.branch === was) {
    if (force) w.checkout(c.tree, 'checkout', true)
    r.err(`Already on '${to.branch}'`)
    const up = upstream(w, to.branch)
    return up.length ? r.out(...up) : undefined
  }
  const { kept } = w.checkout(c.tree, 'checkout', force)
  if (kept.length) r.out(...kept.map(([s, p]) => `${s}\t${p}`))
  const from = was ?? old
  const msg = `checkout: moving from ${from} to ${to ? to.branch : spec === 'HEAD' ? c.hash : spec}`
  if (!was && old !== c.hash) r.err(`Previous HEAD position was ${w.title(old)}`)
  if (!to) {
    w.setHead({ hash: c.hash }, r.who, msg)
    if (was && !quiet) r.err(DETACHED(spec) + '\n')
    return r.err(`HEAD is now at ${w.title(c.hash)}`)
  }
  if (to.fresh) w.setBranch(to.branch, c.hash, !!to.tracking && to.tracking === `origin/${to.branch}`)
  w.setHead({ branch: to.branch }, r.who, msg)
  r.err(`Switched to ${to.fresh ? 'a new branch' : 'branch'} '${to.branch}'`)
  if (to.tracking) r.out(`branch '${to.branch}' set up to track '${to.tracking}'.`)
  else if (!to.fresh) {
    const up = upstream(w, to.branch)
    if (up.length) r.out(...up)
  }
}

function restoreFiles(r: Run, w: Work, source: string | null, args: string[], quiet = false) {
  const tree = source ? commitOf(w, source).tree : w.headCommit.tree
  const all = new Set<string>()
  for (const a of args) {
    const p = repoPath(r, w, a)
    const hit = Object.keys(tree).filter((f) => under(f, p))
    if (!hit.length) throw new GitError(`error: pathspec '${a}' did not match any file(s) known to git`, 1)
    hit.forEach((f) => all.add(f))
  }
  const now = w.snapshot().tree
  const n = [...all].filter((f) => now[f] !== tree[f]).length
  w.apply(tree, [...all])
  if (!quiet) r.err(`Updated ${n} path${n === 1 ? '' : 's'} from ${source ? short(commitOf(w, source).hash) : 'the index'}`)
}
async function restore(r: Run) {
  const w = await need(r)
  let source: string | null = null
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-s' || a === '--source') source = take()
    else return /^(-W|--worktree|-S|--staged|-q)$/.test(a)
  })
  const files = rest.filter((a) => a !== '--')
  if (!files.length) fatal('you must specify path(s) to restore')
  if (r.args.includes('--staged') || r.args.includes('-S')) return
  restoreFiles(r, w, source, files, true)
}

async function gitBlame(r: Run) {
  const w = await need(r)
  let range: string | null = null
  let quiet = false
  let email = false
  let long = false
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a.startsWith('-L')) range = a.length > 2 ? a.slice(2) : take()
    else if (a === '-s') quiet = true
    else if (a === '-e' || a === '--show-email') email = true
    else if (a === '-l') long = true
    else return a === '-w'
  })
  const args = rest.filter((a) => a !== '--')
  const file = args.pop() ?? fatal('no path')
  const path = repoPath(r, w, file)
  const at = args.length ? commitOf(w, args[0]) : w.headCommit
  if (!at.tree[path]) fatal(args.length ? `no such path ${path} in ${args[0]}` : `no such path '${path}' in HEAD`)
  let rows = blame(w.repo, at.hash, path).map((l) => ({ hash: l.commit.hash, who: email ? `<${l.commit.author.email}>` : l.commit.author.name, date: l.commit.date, text: l.text, first: l.boundary }))
  if (!args.length && w.exists(path) && w.read(path) !== w.repo.blobs[at.tree[path]]) {
    const text = w.read(path)
    const map = lineMap(w.repo.blobs[at.tree[path]], text)
    const now = new Date(r.now.getTime() + 8 * 3600000).toISOString().slice(0, 19) + '+08:00'
    rows = text.replace(/\n$/, '').split('\n').map((t, i) => (map[i] >= 0 ? rows[map[i]] : { hash: '0'.repeat(40), who: 'Not Committed Yet', date: now, text: t, first: false }))
  }
  const [a = 1, b = rows.length] = (range as string | null)?.split(',').map((x, i, all) => (i && x.startsWith('+') ? Number(all[0]) + Number(x) - 1 : x ? Number(x) : undefined)) ?? []
  if (a > rows.length) fatal(`file ${path} has only ${rows.length} line${rows.length === 1 ? '' : 's'}`)
  const part = rows.map((x, i) => ({ ...x, n: i + 1 })).slice(a - 1, b)
  const wide = Math.max(...part.map((x) => width(x.who)))
  const num = String(part[part.length - 1].n).length
  const len = long ? 40 : 8
  r.out(
    ...part.map((x) => {
      const id = (x.first ? '^' : '') + x.hash
      const meta = quiet ? '' : `(${x.who}${' '.repeat(wide - width(x.who))} ${date(x.date, 'iso')} `
      return `${id.slice(0, len)} ${meta}${String(x.n).padStart(num)}) ${x.text}`
    }),
  )
}

async function clone(r: Run) {
  let on: string | null = null
  let quiet = false
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-b' || a === '--branch') on = take()
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '--depth' || a === '-o' || a === '-j') take()
    else return /^--(recursive|recurse-submodules|single-branch|no-tags|progress)$/.test(a)
  })
  const [url, into] = rest.filter((a) => a !== '--')
  if (!url) throw new GitError('fatal: You must specify a repository to clone.\n\nusage: git ' + USAGE.clone, 129)
  const m = /^(?:(https?|git|ssh):\/\/(?:[^@/]*@)?|([^@/]+@))?([^/:]+)(?::\d+)?[/:](.*?)\/*$/.exec(url)
  const local = r.c.sh.vfs.resolve(r.cwd, url, r.c.sh.opts.home)
  if (!m || (!m[1] && !m[2] && m[3] !== HOST)) fatal(r.c.sh.vfs.stat(local) ? `'${url}' does not appear to be a git repository` : `repository '${url}' does not exist`)
  const path = m![4].replace(/\.git$/, '')
  const dir = (into ?? path.split('/').pop()!).replace(/\/+$/, '')
  const abs = r.c.sh.vfs.resolve(r.cwd, dir, r.c.sh.opts.home)
  const old = r.c.sh.vfs.stat(abs)
  if (old && (old.type === 'file' || r.c.sh.vfs.list(abs).length)) fatal(`destination path '${dir}' already exists and is not an empty directory.`)
  if (!quiet) r.err(`Cloning into '${dir}'...`)
  if (m![2] || m![1] === 'ssh') {
    r.err(m![3] === HOST ? `${m![2] ?? 'git@'}${HOST}: Permission denied (publickey).` : `ssh: Could not resolve hostname ${m![3]}: Temporary failure in name resolution`)
    fatal('Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.')
  }
  if (m![3] !== HOST) {
    await r.c.io.sleep(1500)
    fatal(`unable to access '${url}${url.endsWith('/') ? '' : '/'}': Could not resolve host: ${m![3]}`)
  }
  const repo = findRepo(await loadRepos(), path)
  if (!repo) {
    await r.c.io.sleep(300)
    fatal(`repository '${m![1] ? url : 'https://' + url}/' not found`)
  }
  if (on && !repo!.branches[on] && !repo!.tags[on]) fatal(`Remote branch ${on} not found in upstream origin`)
  await r.c.io.sleep(400)
  await cloneInto(r.c.sh.vfs, path, abs, r.who.user, r.who.host)
  if (!quiet) {
    const trees = new Set(Object.values(repo!.commits).flatMap((c) => Object.values(buildTrees(c.tree).dirs).map((d) => d.hash)))
    const n = Object.keys(repo!.commits).length + Object.keys(repo!.blobs).length + trees.size + Object.keys(repo!.annotated ?? {}).length
    const kib = Object.values(repo!.blobs).reduce((s, t) => s + t.length, 0) / 1024 / 2.2
    const deltas = Math.floor(n * 0.31)
    r.err(
      [
        `remote: Enumerating objects: ${n}, done.`,
        `remote: Counting objects: 100% (${n}/${n}), done.`,
        `remote: Compressing objects: 100% (${n - deltas}/${n - deltas}), done.`,
        `remote: Total ${n} (delta ${deltas}), reused ${n} (delta ${deltas}), pack-reused 0`,
        `Receiving objects: 100% (${n}/${n}), ${kib.toFixed(2)} KiB | ${(kib / 9).toFixed(2)} MiB/s, done.`,
        `Resolving deltas: 100% (${deltas}/${deltas}), done.`,
      ].join('\n'),
    )
  }
  if (on && on !== repo!.head) {
    const w = await Work.open(r.c.sh.vfs, abs)
    const hash = repo!.branches[on] ?? repo!.tags[on]
    w.checkout(repo!.commits[hash].tree, 'checkout', true)
    if (repo!.branches[on]) {
      w.setBranch(on, hash, true)
      w.setHead({ branch: on }, r.who, `checkout: moving from ${repo!.head} to ${on}`)
    } else {
      w.setHead({ hash }, r.who, `checkout: moving from ${repo!.head} to ${on}`)
      r.err(DETACHED(on) + '\n')
    }
  }
}

async function lsFiles(r: Run) {
  const w = await need(r)
  let stage = false
  let others = false
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-s' || a === '--stage') stage = true
    else if (a === '-o' || a === '--others') others = true
    else return /^(-c|--cached|--exclude-standard|-m|-d)$/.test(a)
  })
  const here = r.cwd.slice(w.root.length + 1)
  const want = rest.filter((a) => a !== '--').map((a) => repoPath(r, w, a))
  const { tree } = w.headCommit
  const names = (others ? w.status().untracked : Object.keys(tree)).filter((p) => under(p, here) && (!want.length || want.some((x) => under(p, x)))).sort((a, b) => (a < b ? -1 : 1))
  const name = (p: string) => quote(here ? p.slice(here.length + 1) : p)
  if (names.length) r.out(...names.map((p) => (stage && !others ? `100644 ${tree[p]} 0\t${name(p)}` : name(p))))
}

async function lsTree(r: Run) {
  const w = await need(r)
  let deep = false
  let only = false
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-r') deep = true
    else if (a === '--name-only' || a === '--name-status') only = true
    else return a === '-t' || a === '--full-tree'
  })
  const [spec, ...paths] = rest.filter((a) => a !== '--')
  if (!spec) throw new GitError('usage: git ls-tree [<options>] <tree-ish> [<path>...]', 129)
  const c = w.parse(spec)?.commit ?? fatal(`Not a valid object name ${spec}`)
  const { dirs } = buildTrees(c.tree)
  const rows: string[] = []
  const walk = (dir: string) => {
    for (const e of dirs[dir]?.entries ?? []) {
      const p = dir ? `${dir}/${e.name}` : e.name
      if (e.mode === '040000' && (deep || paths.some((x) => x !== p && under(x, p)))) walk(p)
      else if (!paths.length || paths.some((x) => under(p, x.replace(/\/$/, '')))) rows.push(only ? p : `${e.mode} ${e.mode === '040000' ? 'tree' : 'blob'} ${e.hash}\t${p}`)
    }
  }
  walk('')
  if (rows.length) r.out(...rows)
}

async function catFile(r: Run) {
  const w = await need(r)
  let how = ''
  const { rest } = new Opts(r, r.args, (a) => {
    if (!/^-[ptse]$/.test(a)) return false
    how = a
  })
  const spec = rest[how ? 0 : 1]
  if (!spec) throw new GitError('usage: git ' + USAGE['cat-file'], 129)
  const obj: Obj = w.parse(spec) ?? fatal(`Not a valid object name ${spec}`)
  if (how === '-e') return
  if (how === '-t') return r.out(obj.type)
  if (how === '-s') return r.out(String(new TextEncoder().encode(w.body(obj)).length))
  if (!how && rest[0] !== obj.type) fatal(`git cat-file ${spec}: bad file`)
  r.raw(w.body(obj))
}

async function revParse(r: Run) {
  const w = await need(r)
  let brief = 0
  let abbrev = false
  for (const a of r.args) {
    const m = /^--short(?:=(\d+))?$/.exec(a)
    if (m) brief = Number(m[1] ?? 7)
    else if (a === '--abbrev-ref') abbrev = true
    else if (a === '--show-toplevel') r.out(w.root)
    else if (a === '--git-dir') r.out(r.cwd === w.root ? '.git' : `${w.root}/.git`)
    else if (a === '--is-inside-work-tree') r.out('true')
    else if (a === '--show-prefix') r.out(r.cwd === w.root ? '' : r.cwd.slice(w.root.length + 1) + '/')
    else if (a === '--all') r.out(...new Set([...Object.values(w.heads), ...Object.values(w.repo.branches), ...Object.values(w.repo.tags)]))
    else if (a.startsWith('--')) continue
    else {
      const obj = w.parse(a) ?? badArg(a)
      if (abbrev) r.out(a === 'HEAD' || a === '@' ? (w.branch ?? 'HEAD') : a)
      else r.out(brief ? obj.hash.slice(0, brief) : obj.hash)
    }
  }
}

async function reflog(r: Run) {
  const w = await need(r)
  if (r.args[0] === 'expire' || r.args[0] === 'delete') throw new GitError(`error: cannot lock ref 'HEAD': Unable to create '${w.root}/.git/HEAD.lock': Permission denied`, 1)
  r.out(...w.reflog.map((e, i) => `${r.paint('33', short(e.hash))}${deco(r, w, e.hash)} HEAD@{${i}}: ${e.msg}`))
}

async function remote(r: Run) {
  const w = await need(r)
  const url = urlOf(w.repo.path)
  const [sub] = r.args.filter((a) => !a.startsWith('-'))
  if (!sub && r.args.some((a) => a === '-v' || a === '--verbose')) return r.out(`origin\t${url} (fetch)`, `origin\t${url} (push)`)
  if (!sub) return r.out('origin')
  if (sub === 'get-url') return r.out(url)
  if (sub === 'show')
    return r.out('* remote origin', `  Fetch URL: ${url}`, `  Push  URL: ${url}`, `  HEAD branch: ${w.repo.head}`, '  Remote branches:', ...Object.keys(w.repo.branches).sort().map((b) => `    ${b} tracked`))
  throw new GitError(`error: could not lock config file .git/config: Permission denied`, 3)
}

async function describeCmd(r: Run) {
  const w = await need(r)
  let tags = false
  let always = false
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '--tags' || a === '--all') tags = true
    else if (a === '--always') always = true
    else return a === '--abbrev' || a === '--dirty' || a === '--long'
  })
  const c = rest[0] ? (w.parse(rest[0])?.commit ?? fatal(`Not a valid object name ${rest[0]}`)) : w.headCommit
  const text = describe(w.repo, c.hash, tags)
  if (text || always) return r.out(text ?? short(c.hash))
  if (Object.keys(w.repo.tags).length && !tags) fatal(`No annotated tags can describe '${c.hash}'.\nHowever, there were unannotated tags: try --tags.`)
  fatal('No names found, cannot describe anything.')
}

async function grep(r: Run) {
  const w = await need(r)
  let flags = ''
  let pattern: string | null = null
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-e') pattern = take()
    else if (/^-[nilwEFh]+$/.test(a)) flags += a.slice(1)
    else return false
  })
  const args = [...rest]
  pattern ??= args.shift() ?? fatal('no pattern given')
  const { revs, paths } = sort(r, w, args)
  const src = flags.includes('F') ? pattern.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&') : pattern
  const re = new RegExp(flags.includes('w') ? `\\b(?:${src})\\b` : src, flags.includes('i') ? 'i' : '')
  const rows: string[] = []
  const scan = (label: string, tree: Record<string, string>, text: (h: string) => string) => {
    for (const p of Object.keys(tree).sort()) {
      if (paths.length && !paths.some((x) => under(p, x))) continue
      const hits = text(tree[p]).replace(/\n$/, '').split('\n').map((l, i) => [i + 1, l] as const).filter(([, l]) => re.test(l))
      const name = label + r.paint('35', p)
      if (flags.includes('l')) hits.length && rows.push(name)
      else rows.push(...hits.map(([n, l]) => `${name}${r.paint('36', ':')}${flags.includes('n') ? r.paint('32', String(n)) + r.paint('36', ':') : ''}${l}`))
    }
  }
  if (revs.length) for (const a of revs) scan(`${a}:`, commitOf(w, a).tree, (h) => w.repo.blobs[h])
  else {
    const now = w.snapshot()
    scan('', now.tree, now.text)
  }
  if (!rows.length) return 1
  r.out(...rows)
}

async function shortlog(r: Run) {
  const w = await need(r)
  const flags = r.args.filter((a) => /^-[a-z]+$/.test(a)).join('')
  const { revs } = sort(r, w, r.args.filter((a) => !a.startsWith('-')))
  const by = new Map<string, Commit[]>()
  const { from, not } = tips(w, revs, r.args.includes('--all') ? ['--all'] : [])
  for (const c of log(w.repo, from, { not }).reverse()) {
    const k = c.author.name + (flags.includes('e') ? ` <${c.author.email}>` : '')
    by.set(k, [...(by.get(k) ?? []), c])
  }
  const list = [...by].sort((a, b) => (flags.includes('n') ? b[1].length - a[1].length : 0) || (a[0] < b[0] ? -1 : 1))
  r.out(...list.flatMap(([k, cs]) => (flags.includes('s') ? [`${String(cs.length).padStart(6)}\t${k}`] : [`${k} (${cs.length}):`, ...cs.map((c) => '      ' + subject(c)), ''])))
}

async function revList(r: Run) {
  const w = await need(r)
  const count = r.args.includes('--count')
  const { revs, paths } = sort(r, w, r.args.filter((a) => !/^--(all|count)$/.test(a)))
  const { from, not } = tips(w, revs, r.args.includes('--all') ? ['--all'] : [])
  const list = log(w.repo, from, { paths, not })
  if (count) r.out(String(list.length))
  else if (list.length) r.out(...list.map((c) => c.hash))
}

/** 只往前走，不产生新提交 */
function forward(r: Run, w: Work, to: Commit, verb: string) {
  const from = w.headCommit
  if (ancestors(w.repo, from.hash).has(to.hash)) return r.out('Already up to date.')
  if (!ancestors(w.repo, to.hash).has(from.hash)) throw new GitError(DENIED, 128)
  w.checkout(to.tree, 'merge')
  const files = diffTrees(w.repo, from.tree, to.tree)
  r.out(`Updating ${short(from.hash)}..${short(to.hash)}`, 'Fast-forward', ...stat(files, r.paint), ...files.filter((f) => f.status !== 'M').map((f) => ` ${f.status === 'A' ? 'create' : 'delete'} mode 100644 ${f.path}`))
  w.moveTo(to.hash, r.who, `${verb}: Fast-forward`)
}
async function pull(r: Run) {
  const w = await need(r)
  const b = w.branch
  if (!b) throw new GitError('You are not currently on a branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n', 1)
  if (!w.tracks(b)) throw new GitError(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=origin/<branch> ${b}\n`, 1)
  await r.c.io.sleep(300)
  forward(r, w, w.repo.commits[w.repo.branches[b]], 'pull')
}
async function merge(r: Run) {
  const w = await need(r)
  const [to] = r.args.filter((a) => !a.startsWith('-'))
  if (!to) return pull(r)
  const c = w.parse(to)?.commit
  if (!c) throw new GitError(`merge: ${to} - not something we can merge`, 1)
  forward(r, w, c, `merge ${to}`)
}
async function reset(r: Run) {
  const w = await need(r)
  const hard = r.args.includes('--hard')
  const args = r.args.filter((a) => a !== '--hard' && a !== '--soft' && a !== '--mixed' && a !== '-q' && a !== '--')
  const c = args[0] ? w.parse(args[0])?.commit : w.headCommit
  if (!c) {
    if (known(w, repoPath(r, w, args[0]))) return
    return badArg(args[0])
  }
  if (!hard) {
    if (c.hash !== w.head) throw new GitError(`error: unable to write new index file\nfatal: Could not reset index file to revision '${args[0]}'.`, 128)
    return
  }
  w.checkout(c.tree, 'checkout', true)
  w.moveTo(c.hash, r.who, `reset: moving to ${args[0] ?? 'HEAD'}`)
  r.out(`HEAD is now at ${w.title(c.hash)}`)
}
async function add(r: Run) {
  const w = await need(r)
  if (!r.args.length) return r.err('Nothing specified, nothing added.\nhint: Maybe you wanted to say \'git add .\'?')
  const paths = r.args.filter((a) => !a.startsWith('-')).map((a) => {
    const p = repoPath(r, w, a)
    if (!known(w, p)) fatal(`pathspec '${a}' did not match any files`)
    return p
  })
  const { changed, untracked } = w.status()
  const hit = [...changed.map((x) => x[1]), ...untracked].filter((f) => !paths.length || paths.some((p) => under(f, p) || under(p, f.replace(/\/$/, ''))))
  if (hit.length) throw new GitError(`${DENIED}\nerror: ${hit[0]}: failed to insert into database\nerror: unable to index file '${hit[0]}'\nfatal: adding files failed`)
}
async function commit(r: Run) {
  const w = await need(r)
  r.out(...statusLines(r, w))
  return 1
}
async function stash(r: Run) {
  const w = await need(r)
  const [sub = 'push'] = r.args
  if (sub === 'list' || sub === 'clear') return
  if (sub !== 'push' && sub !== 'save' && !sub.startsWith('-')) throw new GitError('No stash entries found.', 1)
  if (!w.status().changed.length) return r.out('No local changes to save')
  throw new GitError(`${DENIED}\nCannot save the current worktree state`, 1)
}
async function push(r: Run) {
  const w = await need(r)
  if (!w.branch) fatal('You are not currently on a branch.\nTo push the history leading to the current (detached HEAD)\nstate now, use\n\n    git push origin HEAD:<name-of-remote-branch>\n')
  await r.c.io.sleep(300)
  if (w.repo.branches[w.branch!] === w.head) return r.err('Everything up-to-date')
  fatal(`Authentication failed for '${urlOf(w.repo.path)}/'`)
}

const HELP = `usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]
           [-p | --paginate | -P | --no-pager] <command> [<args>]

These are common Git commands used in various situations:

start a working area (see also: git help tutorial)
   clone     Clone a repository into a new directory

work on the current change (see also: git help everyday)
   add       Add file contents to the index
   restore   Restore working tree files

examine the history and state (see also: git help revisions)
   blame     Show what revision and author last modified each line of a file
   diff      Show changes between commits, commit and working tree, etc
   grep      Print lines matching a pattern
   log       Show commit logs
   show      Show various types of objects
   status    Show the working tree status

grow, mark and tweak your common history
   branch    List, create, or delete branches
   commit    Record changes to the repository
   merge     Join two or more development histories together
   reset     Reset current HEAD to the specified state
   switch    Switch branches
   tag       List tags

collaborate (see also: git help workflows)
   fetch     Download objects and refs from another repository
   pull      Fetch from and integrate with another repository or a local branch
   push      Update remote refs along with associated objects`

const SUBS: Record<string, Sub> = {
  status, log: gitLog, show, diff, branch, tag, checkout, switch: checkout, restore, blame: gitBlame, annotate: gitBlame, clone, reflog, remote, shortlog, grep, reset, add, commit, stash, push, pull, merge,
  'ls-files': lsFiles, 'ls-tree': lsTree, 'cat-file': catFile, 'rev-parse': revParse, 'rev-list': revList, describe: describeCmd,
  fetch: async (r) => {
    await need(r)
    await r.c.io.sleep(300)
  },
  help: (r) => {
    if (!r.args.length) return r.out(HELP)
    r.err(`No manual entry for git-${r.args[0]}`)
    return 16
  },
  version: (r) => r.out(VERSION),
}

/** 编辑距离，相邻两个字母敲反算一次 */
function distance(a: string, b: string) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) d[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1)
    }
  return d[a.length][b.length]
}

export const gitCmd: Cmd = async (c) => {
  const args = [...c.args]
  let cwd = c.sh.cwd
  let color = (c as { tty?: boolean }).tty ?? true
  const err = (t: string) => c.err(t)
  try {
    while (args[0]?.startsWith('-')) {
      const a = args.shift()!
      if (a === '-v' || a === '--version') return c.out(VERSION)
      if (a === '-h' || a === '--help') return c.out(HELP)
      if (a === '-C') cwd = c.sh.vfs.resolve(cwd, args.shift() ?? '.', c.sh.opts.home)
      else if (a === '-c') args.shift()
      else if (!/^(-p|--paginate|-P|--no-pager|--no-optional-locks)$/.test(a)) {
        err(`unknown option: ${a}\n${HELP.split('\n\n')[0]}`)
        return 129
      }
    }
    if (c.sh.vfs.stat(cwd)?.type !== 'dir') fatal(`cannot change to '${cwd}': No such file or directory`)
    const name = args.shift()
    if (!name) {
      c.out(HELP)
      return 1
    }
    if (args.some((a) => a === '--no-color' || a === '--color=never')) color = false
    const sub = SUBS[name]
    if (!sub) {
      const near = Object.keys(SUBS).filter((k) => distance(k, name) <= 2).sort((a, b) => distance(a, name) - distance(b, name))
      err(`git: '${name}' is not a git command. See 'git --help'.` + (near.length ? `\n\nThe most similar command${near.length > 1 ? 's are' : ' is'}\n${near.map((k) => '\t' + k).join('\n')}` : ''))
      return 1
    }
    if (args.includes('--help')) return SUBS.help({ args: [name], err } as unknown as Run)
    const { user, host, now } = c.sh.opts
    const at = now?.() ?? new Date()
    return await sub({ c, name, args, cwd, color, paint: painter(color), out: (...lines) => c.out(lines.join('\n') + '\n'), raw: (t) => t && c.out(t), err, now: at, who: { user, host, now: at } })
  } catch (e) {
    if (e instanceof GitError) {
      err(e.message)
      return e.code
    }
    throw e
  }
}
