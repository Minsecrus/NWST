// 各个子命令共用的：参数解析、版本与路径、改动的写法、身份
import { width } from '../sh/fmt'
import type { Ctx } from '../sh/shell'
import { asTty } from '../sh/tty'
import { patch, stat, summary, type Paint } from './format'
import { diffTrees, under, type FileDiff } from './index'
import { isExec } from './object'
import { fatal, GitError } from './store'
import type { Author, Commit } from './types'
import { iso, Work } from './work'

/** 一次 git 调用的上下文 */
export interface Run {
  c: Ctx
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
  /** git -c 名=值 */
  extra: Record<string, string>
}
export type Sub = (r: Run) => number | void | Promise<number | void>

export const need = async (r: Run) => {
  const w = await Work.open(r.c.sh.vfs, r.cwd, r.c.sh.opts.home)
  for (const [k, v] of Object.entries(r.extra)) w.config.push({ key: k.toLowerCase(), value: v })
  return w
}

// ---- 身份与时间 ----

const pair = (r: Run, w?: Work): Partial<Author> => {
  const list = w?.config ?? Work.config(r.c.sh.vfs, r.c.sh.opts.home)
  const get = (k: string) => r.extra[k] ?? list.findLast((x) => x.key === k)?.value
  const env = r.c.sh.env ?? {}
  return { name: env.GIT_AUTHOR_NAME ?? get('user.name'), email: env.GIT_AUTHOR_EMAIL ?? get('user.email') }
}
/** 提交要有名有姓 */
export function author(r: Run, w: Work): Author {
  const { name, email } = pair(r, w)
  if (name && email) return { name, email }
  throw new GitError(
    `Author identity unknown\n\n*** Please tell me who you are.\n\nRun\n\n  git config --global user.email "you@example.com"\n  git config --global user.name "Your Name"\n\nto set your account's default identity.\nOmit --global to set the identity only in this repository.\n\nfatal: ${name ? `unable to auto-detect email address (got '${r.c.sh.opts.user}@${r.c.sh.opts.host}.(none)')` : email ? `empty ident name (for <${email}>) not allowed` : `unable to auto-detect email address (got '${r.c.sh.opts.user}@${r.c.sh.opts.host}.(none)')`}`,
  )
}
/** 写操作日志时用的，没配置也能凑合 */
export const actor = (r: Run, w?: Work): Author => {
  const { name, email } = pair(r, w)
  const { user, host } = r.c.sh.opts
  return { name: name ?? user, email: email ?? `${user}@${host}` }
}
export const stampOf = (r: Run) => iso(r.now)

// ---- 版本与路径 ----

/** 参数 → 仓库内路径。'' 表示整个仓库 */
export function repoPath(r: Run, w: Work, arg: string): string {
  const abs = r.c.sh.vfs.resolve(r.cwd, arg, r.c.sh.opts.home)
  if (abs !== w.root && !abs.startsWith(w.root + '/')) fatal(`${arg}: '${arg}' is outside repository at '${w.root}'`)
  return abs.slice(w.root.length + 1)
}
const has = (names: Iterable<string>, p: string) => {
  for (const f of names) if (under(f, p)) return true
  return false
}
export const known = (w: Work, p: string) => p === '' || !!w.exists(p) || has(w.files.keys(), p) || has(w.clash.keys(), p) || has(Object.keys(w.headCommit.tree), p)
export const badArg = (arg: string, w?: Work): never => {
  const [, rev, path] = /^([^:]+):(.+)$/.exec(arg) ?? []
  if (path && w?.parse(rev)) fatal(`path '${path}' does not exist in '${rev}'`)
  return fatal(`ambiguous argument '${arg}': unknown revision or path not in the working tree.\nUse '--' to separate paths from revisions, like this:\n'git <command> [<revision>...] -- [<file>...]'`)
}
export const isRev = (w: Work, a: string) => a.replace(/^\^/, '').split(/\.{2,3}/).every((x) => x === '' || !!w.parse(x)) && a !== '..' && a !== '.'
export const commitOf = (w: Work, spec: string): Commit => w.parse(spec || 'HEAD')?.commit ?? badArg(spec)
/** 把参数分成版本和路径。-- 之后都是路径 */
export function sort(r: Run, w: Work, args: string[]) {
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
/** 非 ASCII 的文件名，git 默认写成八进制 */
export const quote = (p: string) =>
  /^[\x20-\x7e]*$/.test(p) && !/["\\]/.test(p) ? p : `"${[...new TextEncoder().encode(p)].map((b) => (b > 126 || b < 32 ? '\\' + b.toString(8).padStart(3, '0') : b === 34 || b === 92 ? '\\' + String.fromCharCode(b) : String.fromCharCode(b))).join('')}"`
/** 仓库内路径写成相对当前目录的样子 */
export function rel(r: Run, w: Work, p: string) {
  const here = r.cwd.slice(w.root.length + 1).split('/').filter(Boolean)
  const seg = p.split('/')
  while (here.length && seg.length > 1 && here[0] === seg[0]) {
    here.shift()
    seg.shift()
  }
  return quote('../'.repeat(here.length) + seg.join('/')) || './'
}
export const glob = (pats: string[]) => (name: string) =>
  !pats.length || pats.some((p) => new RegExp('^' + p.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$').test(name))
export const okName = (n: string) => !/^[-/.]|[\s~^:?*[\\]|\.\.|\/$|\.lock$|@\{/.test(n) && n !== 'HEAD'

// ---- 改动 ----

type Side = Pick<Commit, 'tree' | 'exec'>
/** 两棵树的差别，带上权限变化，内容完全一样的一删一加合成改名 */
export function treeDiff(w: Work, a: Side, b: Side, paths: string[] = [], text: (h: string) => string = (h) => w.repo.blobs[h]): FileDiff[] {
  const files = diffTrees(w.repo, a.tree, b.tree, paths, text)
  for (const f of files) {
    f.exec = [f.from ? isExec(a, f.path) : false, f.to ? isExec(b, f.path) : false]
  }
  for (const p of Object.keys(b.tree)) {
    if (a.tree[p] !== b.tree[p] || isExec(a, p) === isExec(b, p) || (paths.length && !paths.some((x) => under(p, x)))) continue
    files.push({ path: p, status: 'M', from: a.tree[p], to: b.tree[p], hunks: [], add: 0, del: 0, exec: [isExec(a, p), isExec(b, p)] })
  }
  for (const d of files.filter((f) => f.status === 'D')) {
    const to = files.find((f) => f.status === 'A' && f.to === d.from && text(d.from))
    if (!to) continue
    Object.assign(to, { status: 'R', was: d.path, from: d.from, hunks: [], add: 0, del: 0, exec: [d.exec![0], to.exec![1]] })
    files.splice(files.indexOf(d), 1)
  }
  return files.sort((x, y) => (x.path < y.path ? -1 : 1))
}

export type Show = 'patch' | 'stat' | 'shortstat' | 'numstat' | 'names' | 'status' | 'summary' | 'none'
export const SHOW: Record<string, Show> = { '-p': 'patch', '-u': 'patch', '--patch': 'patch', '--stat': 'stat', '--shortstat': 'shortstat', '--numstat': 'numstat', '--name-only': 'names', '--name-status': 'status', '--summary': 'summary', '-s': 'none', '--no-patch': 'none' }
/** 新建、删除、改名、改权限各一行，提交和合并之后也打这些 */
export const modeLines = (files: FileDiff[]) =>
  files.flatMap((f) => {
    const m = (x: boolean | undefined) => (x ? '100755' : '100644')
    if (f.status === 'A') return [` create mode ${m(f.exec?.[1])} ${f.path}`]
    if (f.status === 'D') return [` delete mode ${m(f.exec?.[0])} ${f.path}`]
    if (f.status === 'R') return [` rename ${f.was} => ${f.path} (100%)`]
    return f.exec && f.exec[0] !== f.exec[1] ? [` mode change ${m(f.exec[0])} => ${m(f.exec[1])} ${f.path}`] : []
  })
export const showDiff = (files: FileDiff[], how: Show, paint: Paint, width = 80): string[] => {
  if (!files.length) return []
  if (how === 'stat') return stat(files, paint, width)
  if (how === 'shortstat') return [summary(files)]
  if (how === 'numstat') return files.map((f) => `${f.add}\t${f.del}\t${f.path}`)
  if (how === 'names') return files.map((f) => f.path)
  if (how === 'status') return files.map((f) => (f.status === 'R' ? `R100\t${f.was}\t${f.path}` : `${f.status}\t${f.path}`))
  if (how === 'summary') return modeLines(files)
  return how === 'patch' ? files.flatMap((f) => patch(f, paint)) : []
}

// ---- 选项 ----

/** 依次取出选项。take 返回该选项的值（--x=v、--x v、-xv） */
export class Opts {
  rest: string[] = []
  constructor(
    private r: Run,
    args: string[],
    each: (a: string, take: () => string, val: string | undefined) => boolean | void,
    /** 可以连写的短选项，如 commit -am */
    short = '',
  ) {
    args = args.flatMap((a, i) => (short && /^-[a-zA-Z]{2,}$/.test(a) && !args.slice(0, i).includes('--') && [...a.slice(1)].every((x) => short.includes(x)) ? [...a.slice(1)].map((x) => '-' + x) : [a]))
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
        if (i + 1 >= args.length) throw new GitError(`error: ${name.startsWith('--') ? 'option' : 'switch'} \`${name.replace(/^-+/, '')}' requires a value`, 129)
        return args[++i]
      }
      if (each(name, take, eq > 0 ? a.slice(eq + 1) : undefined) === false) this.bad(a)
    }
  }
  bad(a: string) {
    if (/^(log|show|diff)$/.test(this.r.name)) fatal(this.r.name === 'diff' ? `invalid option: ${a}` : `unrecognized argument: ${a}`)
    const usage = USAGE[this.r.name]
    throw new GitError(`error: unknown ${a.startsWith('--') ? `option \`${a.slice(2).split('=')[0]}'` : `switch \`${a[1]}'`}${usage ? `\nusage: git ${usage}` : ''}`, 129)
  }
}
export const USAGE: Record<string, string> = {
  status: 'status [<options>] [--] [<pathspec>...]',
  branch: 'branch [<options>] [-r | -a] [--merged] [--no-merged]\n   or: git branch [<options>] [-f] [--recurse-submodules] <branch-name> [<start-point>]\n   or: git branch [<options>] [-l] [<pattern>...]\n   or: git branch [<options>] [-r] (-d | -D) <branch-name>...\n   or: git branch [<options>] (-m | -M) [<old-branch>] <new-branch>',
  tag: 'tag [-a | -s | -u <key-id>] [-f] [-m <msg> | -F <file>] [-e]\n               <tagname> [<commit> | <object>]\n   or: git tag -d <tagname>...\n   or: git tag [-n[<num>]] -l [<pattern>...]',
  checkout: 'checkout [<options>] <branch>\n   or: git checkout [<options>] [<branch>] -- <file>...',
  switch: 'switch [<options>] [<branch>]',
  blame: 'blame [<options>] [<rev-opts>] [<rev>] [--] <file>',
  clone: 'clone [<options>] [--] <repo> [<dir>]',
  'ls-files': 'ls-files [<options>] [<file>...]',
  'cat-file': 'cat-file <type> <object>\n   or: git cat-file (-e | -p | -t | -s) <object>',
  restore: 'restore [<options>] [--source=<branch>] <file>...',
  add: 'add [<options>] [--] <pathspec>...',
  commit: 'commit [-a | --interactive | --patch] [-s] [-v] [-u[<mode>]] [--amend]\n                  [--dry-run] [(-m <msg>)...] [--allow-empty] [--] [<pathspec>...]',
  rm: 'rm [-f | --force] [-n] [-r] [--cached] [--] [<pathspec>...]',
  mv: 'mv [<options>] <source>... <destination>',
  push: 'push [<options>] [<repository> [<refspec>...]]',
  init: 'init [-q | --quiet] [-b <branch-name>] [<directory>]',
  merge: 'merge [<options>] [<commit>...]\n   or: git merge --abort\n   or: git merge --continue',
  rebase: 'rebase [-i] [options] [--onto <newbase>] [<upstream> [<branch>]]\n   or: git rebase --continue | --abort | --skip',
  'cherry-pick': 'cherry-pick [-e] [-n] [-x] <commit>...\n   or: git cherry-pick (--continue | --skip | --abort | --quit)',
  revert: 'revert [--[no-]edit] [-n] <commit>...\n   or: git revert (--continue | --skip | --abort | --quit)',
  clean: 'clean [-d] [-f] [-i] [-n] [-q] [-x | -X] [--] [<pathspec>...]',
  stash: 'stash list\n   or: git stash show [<stash>]\n   or: git stash drop [<stash>]\n   or: git stash pop [<stash>]\n   or: git stash apply [<stash>]\n   or: git stash clear\n   or: git stash [push [-m <message>] [-u] [--] [<pathspec>...]]',
}

/** 打开编辑器写一段话，去掉 # 开头的行。没有终端时返回 null */
export async function compose(r: Run, w: Work, file: string, init: string): Promise<string | null> {
  w.git.write(file, init)
  if (!asTty(r.c.io) && !r.c.term) return null
  const env = r.c.sh.env
  const ed = env.GIT_EDITOR ?? w.cfg('core.editor') ?? env.VISUAL ?? env.EDITOR ?? 'nano'
  const code = await r.c.sh.exec([...ed.split(/\s+/), w.git.file(file)], r.c.fds)
  if (code) throw new GitError(`error: There was a problem with the editor '${ed}'.\nPlease supply the message using either -m or -F option.`, 1)
  return tidy(w.git.read(file))
}
export const tidy = (s: string, comments = true) =>
  s
    .split('\n')
    .filter((l) => !comments || !l.startsWith('#'))
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
export const wide = (s: string[]) => Math.max(0, ...s.map(width))
