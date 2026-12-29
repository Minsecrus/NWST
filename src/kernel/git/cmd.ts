import type { Cmd } from '../sh/types'
import type { Completer, Ctx } from '../sh/shell'
import { width } from '../sh/fmt'
import { page } from '../sh/pager'
import { change } from './change'
import { commitHead, date, painter, pretty, tagHead } from './format'
import { Graph, topo } from './graph'
import { ancestors, blame, describe, log, short, subject, under, type FileDiff } from './index'
import { buildTrees, hashObject } from './object'
import { lineMap } from './diff'
import { mergeBase } from './merge'
import { remoteCmds } from './remote'
import { badArg, commitOf, glob, need, Opts, quote, repoPath, SHOW, showDiff, sort, treeDiff, USAGE, wide, type Run, type Show, type Sub } from './run'
import { fatal, GitDir, GitError } from './store'
import type { Commit } from './types'
import { Work, type Obj } from './work'

export { cloneInto } from './work'

const VERSION = 'git version 2.39.5'

/** 还没有任何提交时，log、show 这些都没得看 */
export function born(w: Work) {
  if (!w.head) fatal(`your current branch '${w.branch}' does not have any commits yet`)
}
const parentOf = (w: Work, c: Commit) => w.repo.commits[c.parents[0]] ?? { tree: {}, exec: [] }

function deco(r: Run, w: Work, hash: string): string {
  const refs = r.color ? w.refsAt(hash) : []
  if (!refs.length) return ''
  const y = (s: string) => r.paint('33', s)
  const one = (ref: string) => {
    const [head, to] = ref.split(' -> ')
    if (to) return r.paint('1;36', head) + y(' -> ') + r.paint('1;32', to)
    if (ref === 'HEAD') return r.paint('1;36', ref)
    return r.paint(ref.startsWith('tag: ') ? '1;33' : ref === 'refs/stash' ? '1;35' : ref in w.remotes || ref.endsWith('/HEAD') ? '1;31' : '1;32', ref)
  }
  return y(' (') + refs.map(one).join(y(', ')) + y(')')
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
  born(w)
  const o = { max: Infinity, skip: 0, graph: false, reverse: false, date: undefined as string | undefined, how: 'none' as Show, format: 'medium', deco: true, from: [] as string[], follow: false }
  const tests: ((c: Commit) => boolean)[] = []
  let ignoreCase = false
  let first = false
  let filter = ''
  let only: (f: FileDiff) => boolean = () => true
  const re = (s: string) => {
    try {
      return new RegExp(s, ignoreCase ? 'i' : '')
    } catch {
      return new RegExp(s.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'))
    }
  }
  const pick = (kind: 'S' | 'G', needle: string) => (c: Commit) => {
    const files = treeDiff(w, parentOf(w, c), c)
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
    else if (a === '--first-parent') first = true
    else if (a === '--diff-filter') filter = take()
    else if (a === '--patch-with-stat') o.how = 'patch'
    else return /^--(decorate|abbrev-commit|topo-order|date-order|author-date-order|color|no-color|full-history|abbrev|no-renames|find-renames|cc|no-merges|word-diff|left-right|show-signature|no-ext-diff)$|^-[MCwbm]$/.test(a)
  })
  if (filter) {
    // 小写字母是排除
    const [yes, no] = [filter.replace(/[a-z]/g, ''), filter.replace(/[A-Z]/g, '').toUpperCase()]
    const ok = (f: FileDiff) => (!yes || yes.includes(f.status)) && !no.includes(f.status)
    tests.push((c) => c.parents.length < 2 && treeDiff(w, parentOf(w, c), c).some(ok))
    only = ok
  }
  const { revs, paths } = sort(r, w, rest)
  const { from, not } = tips(w, revs, o.from)
  let list = log(w.repo, from, { paths, not })
  const keep = new Set(list.filter((c) => tests.every((t) => t(c))).map((c) => c.hash))
  if (first) {
    const main = new Set<string>()
    for (const h of from) for (let c = w.repo.commits[h]; c; c = w.repo.commits[c.parents[0]]) main.add(c.hash)
    list = list.filter((c) => main.has(c.hash))
  }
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
    else if (!names) head = pretty(custom, real, buildTrees(c.tree, real.exec).root, w.refsAt(c.hash).join(', '), r.color, o.date, r.now).split('\n')
    else head = commitHead(real, d, o.date, r.paint, r.now, o.format)
    const files = o.how === 'none' || real.parents.length > 1 ? [] : treeDiff(w, parentOf(w, real), real, paths).filter(only)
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
    if (g === '--all' && w.head) from.push(w.head)
    if (g !== '--tags' && g !== '--remotes') from.push(...Object.values(w.heads))
    if (g === '--all' || g === '--remotes') from.push(...Object.values(w.remotes))
    if (g === '--all' || g === '--tags') from.push(...Object.values(w.repo.tags))
    if (g === '--all' && w.git.has('refs/stash')) from.push(w.git.read('refs/stash').trim())
  }
  for (const a of revs) {
    const range = /^(.*?)(\.{2,3})(.*)$/.exec(a)
    if (range) {
      const [x, y] = [commitOf(w, range[1]).hash, commitOf(w, range[3]).hash]
      from.push(y)
      if (range[2] === '..') not.push(x)
      else {
        from.push(x)
        const base = mergeBase(w.repo, x, y)
        if (base) not.push(base)
      }
    } else if (a.startsWith('^')) not.push(commitOf(w, a.slice(1)).hash)
    else from.push(commitOf(w, a).hash)
  }
  return { from: (from.length ? from : [w.head]).filter((h) => w.repo.commits[h]), not }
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
    else return /^--(decorate|no-decorate|color|no-color|cc|first-parent|abbrev-commit|no-ext-diff|word-diff)$|^-[mw]$/.test(a)
  })
  if (!rest.length) born(w)
  const { revs, paths } = sort(r, w, rest)
  const showCommit = (c: Commit) => {
    if (format === 'oneline') r.out(r.paint('33', short(c.hash)) + deco(r, w, c.hash) + ' ' + subject(c))
    else if (format === 'medium') r.out(...commitHead(c, deco(r, w, c.hash), when, r.paint, r.now))
    else if (format) r.out(pretty(format.replace(/^t?format:/, ''), c, buildTrees(c.tree, c.exec).root, w.refsAt(c.hash).join(', '), r.color, when, r.now))
    const files = c.parents.length > 1 && how !== 'stat' ? [] : treeDiff(w, parentOf(w, c), c, paths)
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
      if (obj.type === 'tag') r.out(...tagHead(obj.name!, w.objs.tags.get(obj.hash)!, r.paint))
      showCommit(obj.commit!)
    }
  })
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
  if (!args.length) born(w)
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

async function lsFiles(r: Run) {
  const w = await need(r)
  let [stage, others, changed, gone, unmerged] = [false, false, false, false, false]
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-s' || a === '--stage') stage = true
    else if (a === '-o' || a === '--others') others = true
    else if (a === '-m' || a === '--modified') changed = true
    else if (a === '-d' || a === '--deleted') gone = true
    else if (a === '-u' || a === '--unmerged') unmerged = stage = true
    else return /^(-c|--cached|--exclude-standard|-i|--ignored|-t|-z)$/.test(a)
  })
  const here = r.cwd.slice(w.root.length + 1)
  const want = rest.filter((a) => a !== '--').map((a) => repoPath(r, w, a))
  const ok = (p: string) => under(p, here) && (!want.length || want.some((x) => under(p, x)))
  const name = (p: string) => quote(here ? p.slice(here.length + 1) : p)
  const st = others || changed || gone ? w.status() : null
  const rows: [string, string][] = []
  const mode = (e: { exec: boolean }) => (e.exec ? '100755' : '100644')
  if (others) for (const p of w.list()) if (!w.files.has(p) && (!r.args.includes('--exclude-standard') || !w.ignorer()(p))) rows.push([p, name(p)])
  if (changed || gone) for (const x of st!.changed) if (changed || x.code === 'D') rows.push([x.path, name(x.path)])
  if (!st) {
    if (!unmerged) for (const [p, e] of w.files) rows.push([p, stage ? `${mode(e)} ${e.hash} 0\t${name(p)}` : name(p)])
    for (const [p, s] of w.clash) for (const [k, e] of Object.entries(s)) rows.push([p, stage ? `${mode(e!)} ${e!.hash} ${k}\t${name(p)}` : name(p)])
  }
  const out = rows.filter(([p]) => ok(p)).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  if (out.length) r.out(...out.map((x) => x[1]))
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
  const { dirs } = buildTrees(c.tree, c.exec)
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

async function hashObj(r: Run) {
  const write = r.args.includes('-w')
  const files = r.args.filter((a) => !a.startsWith('-'))
  const w = write ? await need(r) : null
  const texts = files.length ? files.map((f) => {
    const p = r.c.sh.vfs.resolve(r.cwd, f, r.c.sh.opts.home)
    if (r.c.sh.vfs.stat(p)?.type !== 'file') fatal(`could not open '${f}' for reading: No such file or directory`)
    return r.c.sh.vfs.read(p)
  }) : r.args.includes('--stdin') ? [r.c.stdin] : []
  for (const t of texts) r.out(w ? w.objs.addBlob(t) : hashObject('blob', t))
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
    else if (a === '--all') r.out(...new Set([...Object.values(w.heads), ...Object.values(w.remotes), ...Object.values(w.repo.tags)]))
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
  const [sub, ref] = r.args[0] === 'show' ? ['show', r.args[1]] : /^(expire|delete)$/.test(r.args[0] ?? '') ? [r.args[0], r.args[1]] : ['show', r.args[0]]
  if (sub === 'expire') return w.git.write('logs/HEAD', '')
  if (sub === 'delete') return fatal('reflog delete 需要写成 HEAD@{n}')
  const name = !ref || ref.startsWith('-') ? 'HEAD' : ref
  const rows = w.logOf(name === 'HEAD' ? 'HEAD' : name === 'stash' ? 'refs/stash' : 'refs/heads/' + name)
  if (!rows.length && !w.head) born(w)
  r.out(...rows.map((e, i) => `${r.paint('33', short(e.hash))}${w.repo.commits[e.hash] ? deco(r, w, e.hash) : ''} ${name}@{${i}}: ${e.msg}`))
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
  if (!rest[0]) born(w)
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
    else return /^--(cached|color|no-color|break|heading)$|^-[IPG]$/.test(a)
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
  if (r.args.includes('--cached')) scan('', w.index.tree, (h) => w.repo.blobs[h])
  else if (revs.length) for (const a of revs) scan(`${a}:`, commitOf(w, a).tree, (h) => w.repo.blobs[h])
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

async function showRef(r: Run) {
  const w = await need(r)
  const all: [string, string][] = [
    ...Object.entries(w.heads).map(([k, h]): [string, string] => ['refs/heads/' + k, h]),
    ...Object.entries(w.remotes).map(([k, h]): [string, string] => ['refs/remotes/' + k, h]),
    ...Object.entries(w.git.refs('tags')).map(([k, h]): [string, string] => ['refs/tags/' + k, h]),
  ].sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const want = r.args.filter((a) => !a.startsWith('-'))
  if (r.name === 'show-ref') {
    const hit = all.filter(([n]) => (!r.args.includes('--heads') || n.startsWith('refs/heads/')) && (!r.args.includes('--tags') || n.startsWith('refs/tags/')) && (!want.length || want.some((x) => n === x || n.endsWith('/' + x))))
    if (!hit.length) return 1
    return r.out(...hit.map(([n, h]) => `${h} ${n}`))
  }
  const fmt = /^--format=(.*)$/.exec(r.args.find((a) => a.startsWith('--format=')) ?? '')?.[1]
  const rows = all.filter(([n]) => !want.length || want.some((x) => n === x || n.startsWith(x.replace(/\/?\**$/, '/'))))
  for (const [n, h] of rows) {
    const type = w.objs.tags.has(h) ? 'tag' : 'commit'
    const c = w.repo.commits[w.objs.tags.get(h)?.target ?? h]
    const f: Record<string, string> = { refname: n, 'refname:short': n.replace(/^refs\/(heads|tags|remotes)\//, ''), objectname: h, 'objectname:short': short(h), objecttype: type, subject: subject(c), authorname: c.author.name, committerdate: date(c.committed ?? c.date), 'committerdate:short': date(c.committed ?? c.date, 'short'), 'committerdate:relative': date(c.committed ?? c.date, 'relative', r.now) }
    r.out(fmt !== undefined ? fmt.replace(/%\(([^)]+)\)/g, (all, k: string) => f[k] ?? all) : `${h} ${type}\t${n}`)
  }
}
async function mergeBaseCmd(r: Run) {
  const w = await need(r)
  const [a, b] = r.args.filter((x) => !x.startsWith('-')).map((x) => commitOf(w, x).hash)
  if (!b) throw new GitError('usage: git merge-base [-a | --all] <commit> <commit>...', 129)
  if (r.args.includes('--is-ancestor')) return ancestors(w.repo, b).has(a) ? 0 : 1
  const base = mergeBase(w.repo, a, b)
  if (!base) return 1
  r.out(base)
}
/** 从各个引用出发够不着的对象 */
async function fsck(r: Run) {
  const w = await need(r)
  const live = new Set<string>()
  const roots = [...Object.values(w.heads), ...Object.values(w.remotes), ...Object.values(w.repo.tags), ...(r.args.includes('--no-reflogs') ? [] : w.reflog.map((e) => e.hash)), w.git.read('refs/stash').trim(), w.head].filter((h) => w.repo.commits[h])
  for (const h of ancestors(w.repo, roots)) live.add(h)
  const kin = new Set([...live].flatMap((h) => [...Object.values(w.repo.commits[h].tree), ...Object.values(buildTrees(w.repo.commits[h].tree, w.repo.commits[h].exec).dirs).map((d) => d.hash)]))
  for (const e of w.files.values()) kin.add(e.hash)
  if (r.name === 'fsck' && !r.args.includes('--no-progress')) r.err('Checking object directories: 100% (256/256), done.')
  const loose = [...w.git.loose()]
  const lost = loose.filter(([h, o]) => !live.has(h) && !kin.has(h) && o.type !== 'tag')
  // 只报最外面的：被别的丢失对象引用着的不算悬空
  const held = new Set(lost.flatMap(([h, o]) => (o.type === 'commit' ? (w.repo.commits[h]?.parents ?? []).concat(Object.values(w.repo.commits[h]?.tree ?? {}), Object.values(buildTrees(w.repo.commits[h]?.tree ?? {}, w.repo.commits[h]?.exec).dirs).map((d) => d.hash)) : [])))
  for (const [h, o] of lost) if (r.args.includes('--unreachable') || !held.has(h)) r.out(`${r.args.includes('--unreachable') ? 'unreachable' : 'dangling'} ${o.type} ${h}`)
}
async function gc(r: Run) {
  const w = await need(r)
  const loose = [...w.git.loose()]
  if (r.name === 'count-objects') {
    const kib = Math.ceil(loose.reduce((n, [, o]) => n + o.body.length, 0) / 1024)
    return r.out(r.args.includes('-v') ? `count: ${loose.length}\nsize: ${kib}\npacks: ${w.git.packs().length}\ngarbage: 0` : `${loose.length} objects, ${kib} kilobytes`)
  }
  const keep = new Set([...ancestors(w.repo, [w.head, ...Object.values(w.heads), ...Object.values(w.remotes), ...Object.values(w.repo.tags), ...(r.args.includes('--prune=now') ? [] : w.reflog.map((e) => e.hash)), w.git.read('refs/stash').trim()].filter((h) => w.repo.commits[h]))])
  const kin = new Set([...keep].flatMap((h) => [...Object.values(w.repo.commits[h].tree), ...Object.values(buildTrees(w.repo.commits[h].tree, w.repo.commits[h].exec).dirs).map((d) => d.hash)]))
  for (const e of w.files.values()) kin.add(e.hash)
  for (const [h, o] of loose) if (o.type !== 'tag' && !keep.has(h) && !kin.has(h)) w.git.drop(`objects/${h.slice(0, 2)}/${h.slice(2)}`)
  const n = loose.length
  if (n) r.err(`Enumerating objects: ${n}, done.\nCounting objects: 100% (${n}/${n}), done.\nWriting objects: 100% (${n}/${n}), done.\nTotal ${n} (delta 0), reused ${n} (delta 0), pack-reused 0`)
}

const HELP = `usage: git [-v | --version] [-h | --help] [-C <path>] [-c <name>=<value>]
           [-p | --paginate | -P | --no-pager] <command> [<args>]

These are common Git commands used in various situations:

start a working area (see also: git help tutorial)
   clone     Clone a repository into a new directory
   init      Create an empty Git repository or reinitialize an existing one

work on the current change (see also: git help everyday)
   add       Add file contents to the index
   mv        Move or rename a file, a directory, or a symlink
   restore   Restore working tree files
   rm        Remove files from the working tree and from the index

examine the history and state (see also: git help revisions)
   bisect    Use binary search to find the commit that introduced a bug
   diff      Show changes between commits, commit and working tree, etc
   grep      Print lines matching a pattern
   log       Show commit logs
   show      Show various types of objects
   status    Show the working tree status

grow, mark and tweak your common history
   branch    List, create, or delete branches
   commit    Record changes to the repository
   merge     Join two or more development histories together
   rebase    Reapply commits on top of another base tip
   reset     Reset current HEAD to the specified state
   switch    Switch branches
   tag       Create, list, delete or verify a tag object signed with GPG

collaborate (see also: git help workflows)
   fetch     Download objects and refs from another repository
   pull      Fetch from and integrate with another repository or a local branch
   push      Update remote refs along with associated objects

'git help -a' and 'git help -g' list available subcommands and some
concept guides. See 'git help <command>' or 'git help <concept>'
to read about a specific subcommand or concept.`

const SUBS: Record<string, Sub> = {
  log: gitLog, show, blame: gitBlame, annotate: gitBlame, reflog, shortlog, grep, whatchanged: (r) => ((r.args = ['--name-status', '--no-merges', ...r.args]), (r.name = 'log'), gitLog(r)),
  'ls-files': lsFiles, 'ls-tree': lsTree, 'cat-file': catFile, 'hash-object': hashObj, 'rev-parse': revParse, 'rev-list': revList, describe: describeCmd, 'show-ref': showRef, 'for-each-ref': showRef, 'merge-base': mergeBaseCmd, fsck, gc, prune: gc, 'count-objects': gc,
  ...change,
  ...remoteCmds,
  help: (r) => {
    const [a] = r.args.filter((x) => !x.startsWith('-'))
    if (r.args.includes('-a')) return r.out(Object.keys(SUBS).sort().map((k) => '   ' + k).join('\n'))
    if (!a) return r.out(HELP)
    if (!SUBS[a]) return r.err(`No manual entry for git-${a}`), 16
    r.out(`usage: git ${USAGE[a] ?? a + ' [<options>]'}`)
  },
  version: (r) => r.out(VERSION),
}
/** 输出长的时候交给 less */
const PAGED = new Set(['log', 'show', 'diff', 'blame', 'annotate', 'reflog', 'shortlog', 'grep', 'whatchanged', 'help'])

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


const gitMain = async (c: Ctx): Promise<number | void> => {
  const args = [...c.args]
  let cwd = c.sh.cwd
  let color = c.tty ?? true
  let pager = true
  const extra: Record<string, string> = {}
  const err = (t: string) => c.err(t)
  const { vfs, opts: { home } } = c.sh
  try {
    while (args[0]?.startsWith('-')) {
      const a = args.shift()!
      if (a === '-v' || a === '--version') return c.out(VERSION)
      if (a === '-h' || a === '--help') return c.out(HELP)
      if (a === '-C') cwd = vfs.resolve(cwd, args.shift() ?? '.', home)
      else if (a === '-c') {
        const [k, v] = (args.shift() ?? '').split(/=(.*)/s)
        extra[k.toLowerCase()] = v ?? 'true'
      } else if (a === '-P' || a === '--no-pager') pager = false
      else if (!/^(-p|--paginate|--no-optional-locks)$/.test(a)) {
        err(`unknown option: ${a}\n${HELP.split('\n\n')[0]}`)
        return 129
      }
    }
    if (vfs.stat(cwd)?.type !== 'dir') fatal(`cannot change to '${cwd}': No such file or directory`)
    let name = args.shift()
    if (!name) {
      c.out(HELP)
      return 1
    }
    const conf = Work.config(vfs, home, vfs.stat(cwd + '/.git/config') ? new GitDir(vfs, cwd + '/.git') : undefined)
    if (!SUBS[name]) {
      // git config alias.st status
      const alias = extra['alias.' + name] ?? conf.findLast((x) => x.key === 'alias.' + name!.toLowerCase())?.value
      if (alias?.startsWith('!')) return c.sh.exec(['bash', '-c', alias.slice(1) + ' "$@"', name, ...args], c.fds)
      if (alias) {
        const words = (alias.match(/(?:"[^"]*"|'[^']*'|[^\s"'])+/g) ?? []).map((x) => x.replace(/["']/g, ''))
        name = words.shift()!
        args.unshift(...words)
      }
    }
    if (args.some((a) => a === '--no-color' || a === '--color=never')) color = false
    const sub = SUBS[name]
    if (!sub) {
      const near = Object.keys(SUBS).filter((k) => distance(k, name!) <= 2).sort((a, b) => distance(a, name!) - distance(b, name!))
      err(`git: '${name}' is not a git command. See 'git --help'.` + (near.length ? `\n\nThe most similar command${near.length > 1 ? 's are' : ' is'}\n${near.map((k) => '\t' + k).join('\n')}` : ''))
      return 1
    }
    const at = c.sh.now?.() ?? c.sh.opts.now?.() ?? new Date()
    const paged = pager && !!c.term && c.tty && PAGED.has(name) && conf.findLast((x) => x.key === 'core.pager')?.value !== 'cat' && c.sh.env.GIT_PAGER !== 'cat'
    let held = ''
    const put = (t: string) => {
      if (paged) held += t.replace(/\n?$/, '\n')
      else c.out(t)
    }
    const run: Run = { c, name, args, cwd, color, extra, paint: painter(color), out: (...lines) => put(lines.join('\n') + '\n'), raw: (t) => t && put(t), err, now: at }
    if (args.includes('--help') || (args.length === 1 && args[0] === '-h' && name !== 'grep')) return await SUBS.help({ ...run, name: 'help', args: [name] })
    try {
      return await sub(run)
    } finally {
      if (held) await page(c, held, { keep: true })
    }
  } catch (e) {
    if (e instanceof GitError) {
      err(e.message)
      return e.code
    }
    throw e
  }
}

/** 子命令，以及跟在后面的分支、标签名 */
const complete: Completer = (words, cur, sh) => {
  if (words.length === 1) return cur.startsWith('-') ? null : Object.keys(SUBS).filter((k) => !/^(annotate|whatchanged|version|prune|cat-file|hash-object|count-objects|rev-list|merge-base|ls-tree|for-each-ref|show-ref)$/.test(k)).sort()
  if (!/^(checkout|switch|merge|rebase|branch|show|log|diff|cherry-pick|revert|reset|tag|push|pull|fetch|describe|blame|bisect)$/.test(words[1]) || cur.startsWith('-')) return null
  for (let dir = sh.cwd; dir; dir = dir.slice(0, dir.lastIndexOf('/'))) {
    if (!sh.vfs.stat(dir + '/.git/HEAD')) continue
    const g = new GitDir(sh.vfs, dir + '/.git')
    const [heads, tags, far] = [g.refs('heads'), g.refs('tags'), g.refs('remotes')].map(Object.keys)
    if (/^(push|pull|fetch)$/.test(words[1]) && words.length === 2) return [...new Set(far.map((x) => x.split('/')[0]))]
    const all = words[1] === 'switch' ? [...new Set([...heads, ...far.map((x) => x.replace(/^[^/]+\//, ''))])] : ['HEAD', ...heads, ...tags, ...far, ...(words[1] === 'checkout' ? far.map((x) => x.replace(/^[^/]+\//, '')) : [])]
    const hit = [...new Set(all)].filter((x) => x.startsWith(cur) && !x.endsWith('/HEAD')).sort()
    return hit.length && (cur || words[1] === 'switch') ? hit : null
  }
  return null
}
export const gitCmd: Cmd = Object.assign(gitMain as unknown as Cmd, { complete })
