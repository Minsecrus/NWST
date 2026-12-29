// 会改动仓库的子命令
import { date, patch, stat } from './format'
import { ancestors, log, short, subject, under } from './index'
import { diffText } from './diff'
import { mergeBase } from './merge'
import { isExec } from './object'
import { actor, author, badArg, commitOf, compose, glob, isRev, known, modeLines, need, okName, Opts, quote, rel, repoPath, SHOW, showDiff, sort, stampOf, tidy, treeDiff, wide, type Run, type Show, type Sub } from './run'
import { editConfig, fatal, GitDir, GitError, normKey, type Files } from './store'
import type { Author, Commit } from './types'
import { initDir, iso, reflogLine, Work, type Status } from './work'

type Side = Pick<Commit, 'tree' | 'exec'>
const NOTHING: Side = { tree: {}, exec: [] }
const plural = (n: number, s: string) => `${n} ${s}${n === 1 ? '' : 's'}`

// ---- init、config ----

async function init(r: Run) {
  let [quiet, branch] = [false, '']
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '-b' || a === '--initial-branch') branch = take()
    else return /^--(bare|shared|template)$/.test(a) && a !== '--bare'
  })
  const { vfs, opts } = r.c.sh
  const dir = vfs.resolve(r.cwd, rest[0] ?? '.', opts.home)
  if (vfs.stat(dir)?.type === 'file') fatal(`cannot mkdir ${rest[0]}: File exists`)
  vfs.mkdir(dir, true)
  const again = !!vfs.stat(dir + '/.git/HEAD')
  if (!again) {
    const conf = Work.config(vfs, opts.home).findLast((x) => x.key === 'init.defaultbranch')?.value
    initDir(vfs, dir, branch || r.extra['init.defaultbranch'] || conf || 'master')
  }
  if (!quiet) r.out(`${again ? 'Reinitialized existing' : 'Initialized empty'} Git repository in ${dir}/.git/`)
}

async function config(r: Run) {
  const { vfs, opts } = r.c.sh
  const has = (...f: string[]) => f.some((x) => r.args.includes(x))
  const rest = r.args.filter((a) => !/^--?[a-z-]+$/.test(a))
  const verb = /^(get|set|unset|list|edit)$/.test(rest[0] ?? '') ? rest.shift()! : ''
  const local = async () => (await need(r)).git.file('config')
  const file = has('--global') ? opts.home + '/.gitconfig' : has('--system') ? '/etc/gitconfig' : null
  const read = (p: string) => (vfs.stat(p) ? vfs.read(p) : '')
  if (has('-l', '--list') || verb === 'list') {
    let g: GitDir | undefined
    if (!file) await need(r).then((w) => (g = w.git), () => {})
    const { parseConfig } = await import('./store')
    const list = file ? parseConfig(read(file)) : Work.config(vfs, opts.home, g)
    if (list.length) r.out(...list.map((x) => `${x.key}=${x.value}`))
    return
  }
  if (has('-e', '--edit') || verb === 'edit') return r.c.sh.exec([r.c.sh.env.EDITOR ?? 'nano', file ?? (await local())], r.c.fds)
  const [key, value] = rest
  if (!key) throw new GitError('usage: git config [<options>]', 129)
  if (!key.includes('.')) throw new GitError(`error: key does not contain a section: ${key}`, 1)
  if (!/^[\w.-]+(\..*)?\.[a-zA-Z][\w-]*$/.test(key)) throw new GitError(`error: invalid key: ${key}`, 1)
  const put = async (v: string | null, add = false) => {
    const p = file ?? (await local().catch(() => fatal('not in a git directory')))
    const old = read(p)
    const next = editConfig(old, normKey(key), v, add)
    if (v === null && next === old) return 5
    try {
      vfs.write(p, next)
    } catch (e) {
      throw new GitError(`error: could not lock config file ${p}: ${(e as Error).message}`, 255)
    }
  }
  if (has('--unset', '--unset-all') || verb === 'unset') return put(null)
  if (value !== undefined && !has('--get')) return put(value, has('--add'))
  let g: GitDir | undefined
  if (!file) await need(r).then((w) => (g = w.git), () => {})
  const { parseConfig } = await import('./store')
  const list = (file ? parseConfig(read(file)) : Work.config(vfs, opts.home, g)).filter((x) => x.key === normKey(key))
  if (!list.length) return 1
  r.out(...(has('--get-all') ? list : list.slice(-1)).map((x) => x.value))
}

// ---- status ----

const upstreamLines = (w: Work, b: string): string[] => {
  const up = w.upstream(b)
  if (!up) return []
  if (!w.remotes[up]) return w.head ? [`Your branch is based on '${up}', but the upstream is gone.`, '  (use "git branch --unset-upstream" to fixup)'] : []
  const [more, less] = w.drift(b)
  if (!more && !less) return [`Your branch is up to date with '${up}'.`]
  if (!more) return [`Your branch is behind '${up}' by ${plural(less, 'commit')}, and can be fast-forwarded.`, '  (use "git pull" to update your local branch)']
  if (!less) return [`Your branch is ahead of '${up}' by ${plural(more, 'commit')}.`, '  (use "git push" to publish your local commits)']
  return [`Your branch and '${up}' have diverged,`, `and have ${more} and ${less} different commits each, respectively.`, '  (use "git pull" if you want to integrate the remote branch with yours)']
}
/** 正在做到一半的事 */
function midway(w: Work): string[] {
  const g = w.git
  const open = w.clash.size > 0
  if (g.has('rebase-merge')) {
    const name = g.read('rebase-merge/head-name').trim().replace('refs/heads/', '')
    const onto = short(g.read('rebase-merge/onto').trim())
    const done = g.read('rebase-merge/done').trim().split('\n').filter(Boolean)
    const todo = g.read('rebase-merge/git-rebase-todo').trim().split('\n').filter(Boolean)
    return [
      `interactive rebase in progress; onto ${onto}`,
      ...(done.length ? [`Last command${done.length > 1 ? 's' : ''} done (${plural(done.length, 'command')} done):`, ...done.slice(-2).map((l) => '   ' + l)] : []),
      ...(todo.length ? [`Next command${todo.length > 1 ? 's' : ''} to do (${plural(todo.length, 'remaining command')}):`, ...todo.slice(0, 2).map((l) => '   ' + l), '  (use "git rebase --edit-todo" to view and edit)'] : ['No commands remaining.']),
      `You are currently rebasing branch '${name}' on '${onto}'.`,
      ...(open ? ['  (fix conflicts and then run "git rebase --continue")', '  (use "git rebase --skip" to skip this patch)', '  (use "git rebase --abort" to check out the original branch)'] : ['  (all conflicts fixed: run "git rebase --continue")']),
      '',
    ]
  }
  if (g.has('MERGE_HEAD')) return open ? ['You have unmerged paths.', '  (fix conflicts and run "git commit")', '  (use "git merge --abort" to abort the merge)', ''] : ['All conflicts fixed but you are still merging.', '  (use "git commit" to conclude merge)', '']
  for (const [f, verb] of [['CHERRY_PICK_HEAD', 'cherry-pick'], ['REVERT_HEAD', 'revert']] as const)
    if (g.has(f))
      return [`You are currently ${verb}ing commit ${short(g.read(f))}.`, open ? `  (fix conflicts and run "git ${verb} --continue")` : `  (all conflicts fixed: run "git ${verb} --continue")`, `  (use "git ${verb} --skip" to skip this patch)`, `  (use "git ${verb} --abort" to cancel the ${verb} operation)`, '']
  if (g.has('BISECT_START')) return ['You are currently bisecting, started from branch ' + `'${g.read('BISECT_START').trim()}'.`, '  (use "git bisect reset" to get back to the original branch)', '']
  return []
}
const WORDS: Record<string, string> = { UU: 'both modified', AA: 'both added', DU: 'deleted by us', UD: 'deleted by them' }
function statusLines(r: Run, w: Work, s: Status = w.status()): string[] {
  const b = w.branch
  const up = b ? upstreamLines(w, b) : []
  const out = b ? [`On branch ${b}`, ...up] : [w.git.has('rebase-merge') ? r.paint('31', 'rebase in progress; onto ') + short(w.git.read('rebase-merge/onto').trim()) : r.paint('31', 'HEAD detached at ') + w.detachedAt]
  if (up.length) out.push('')
  if (!w.head) out.push('', 'No commits yet', '')
  out.push(...midway(w))
  const row = (hue: string, label: string, p: string, was?: string) => '\t' + r.paint(hue, `${label}:`.padEnd(12) + (was ? `${rel(r, w, was)} -> ` : '') + rel(r, w, p))
  if (s.staged.length) {
    out.push('Changes to be committed:', w.head ? '  (use "git restore --staged <file>..." to unstage)' : '  (use "git rm --cached <file>..." to unstage)')
    out.push(...s.staged.map((x) => row('32', { A: 'new file', M: 'modified', D: 'deleted', R: 'renamed' }[x.code], x.path, x.from)), '')
  }
  if (s.clash.length) {
    out.push('Unmerged paths:', ...(w.head && !w.git.has('MERGE_HEAD') ? ['  (use "git restore --staged <file>..." to unstage)'] : []), '  (use "git add <file>..." to mark resolution)')
    out.push(...s.clash.map((x) => '\t' + r.paint('31', `${WORDS[x.code]}:`.padEnd(17) + rel(r, w, x.path))), '')
  }
  if (s.changed.length) {
    out.push('Changes not staged for commit:', `  (use "git add${s.changed.some((c) => c.code === 'D') ? '/rm' : ''} <file>..." to update what will be committed)`, '  (use "git restore <file>..." to discard changes in working directory)')
    out.push(...s.changed.map((x) => row('31', x.code === 'M' ? 'modified' : 'deleted', x.path)), '')
  }
  if (s.untracked.length) out.push('Untracked files:', '  (use "git add <file>..." to include in what will be committed)', ...s.untracked.map((p) => '\t' + r.paint('31', rel(r, w, p))), '')
  if (!s.staged.length) {
    if (s.clash.length || s.changed.length) out.push('no changes added to commit (use "git add" and/or "git commit -a")')
    else if (s.untracked.length) out.push('nothing added to commit but untracked files present (use "git add" to track)')
    else out.push(w.head ? 'nothing to commit, working tree clean' : 'nothing to commit (create/copy files and use "git add" to track)')
  } else if (out[out.length - 1] === '' && !s.clash.length) out.pop()
  return out
}
async function status(r: Run) {
  const w = await need(r)
  let [brief, head, ignored, none] = [false, false, false, false]
  new Opts(r, r.args, (a) => {
    if (a === '-s' || a === '--short' || a === '--porcelain') brief = true
    else if (a === '-b' || a === '--branch') head = true
    else if (a === '--ignored') ignored = true
    else if (a === '-uno' || a === '--untracked-files') none = true
    else return /^(-u\w*|-v|--long|--show-stash|--ahead-behind)$/.test(a)
  }, 'sbv')
  const s = w.status()
  if (none) s.untracked = []
  if (!brief) {
    const lines = statusLines(r, w, s)
    if (ignored && s.ignored.length) lines.splice(-1, 0, 'Ignored files:', '  (use "git add -f <file>..." to include in what will be committed)', ...s.ignored.map((p) => '\t' + r.paint('31', rel(r, w, p))), '')
    return r.out(...lines)
  }
  const b = w.branch
  const up = b && w.upstream(b)
  const [more, less] = b ? w.drift(b) : [0, 0]
  const both = new Map<string, [string, string, string?]>()
  for (const x of s.staged) both.set(x.path, [x.code, ' ', x.from])
  for (const x of s.changed) both.set(x.path, [both.get(x.path)?.[0] ?? ' ', x.code, both.get(x.path)?.[2]])
  const lines = [
    ...(head ? [`## ${b ? (w.head ? '' : 'No commits yet on ') + b + (up && w.remotes[up] ? `...${up}${more || less ? ` [${[more && `ahead ${more}`, less && `behind ${less}`].filter(Boolean).join(', ')}]` : ''}` : '') : 'HEAD (no branch)'}`] : []),
    ...[...both].sort((x, y) => (x[0] < y[0] ? -1 : 1)).map(([p, [x, y, was]]) => (x === ' ' ? ' ' : r.paint('32', x)) + (y === ' ' ? ' ' : r.paint('31', y)) + ' ' + (was ? rel(r, w, was) + ' -> ' : '') + rel(r, w, p)),
    ...s.clash.map((x) => r.paint('31', x.code) + ' ' + rel(r, w, x.path)),
    ...s.untracked.map((p) => r.paint('31', '??') + ' ' + rel(r, w, p)),
    ...(ignored ? s.ignored.map((p) => r.paint('31', '!!') + ' ' + rel(r, w, p)) : []),
  ]
  if (lines.length) r.out(...lines)
}

// ---- 暂存与提交 ----

async function add(r: Run) {
  const w = await need(r)
  let [all, update, force, dry, loud] = [false, false, false, false, false]
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-A' || a === '--all' || a === '--no-ignore-removal') all = true
    else if (a === '-u' || a === '--update') update = true
    else if (a === '-f' || a === '--force') force = true
    else if (a === '-n' || a === '--dry-run') dry = true
    else if (a === '-v' || a === '--verbose') loud = true
    else if (a === '-p' || a === '--patch' || a === '-i') throw new GitError('fatal: 网页终端里没有做交互式的 add，可以写上要加的文件名', 128)
    else return a === '-N' || a === '--intent-to-add'
  }, 'Aufnv')
  const paths = rest.filter((a) => a !== '--')
  if (!paths.length && !all && !update) return r.err("Nothing specified, nothing added.\nhint: Maybe you wanted to say 'git add .'?\nhint: Disable this message with \"git config advice.addEmptyPathspec false\"")
  const files = w.list()
  const skip = w.ignorer()
  const tracked = new Set([...w.files.keys(), ...w.clash.keys()])
  const want = paths.length ? paths.map((a) => [a, repoPath(r, w, a)] as const) : [['', ''] as const]
  const hit = new Set<string>()
  const ignored: string[] = []
  for (const [a, p] of want) {
    const wild = /[*?[]/.test(p) ? glob([p]) : null
    const ok = (f: string) => (wild ? wild(f) : under(f, p))
    const mine = [...new Set([...tracked, ...(update ? [] : files)])].filter(ok)
    if (!mine.length) {
      if (w.exists(p)?.type === 'dir' || !a) continue
      fatal(`pathspec '${a}' did not match any files`)
    }
    for (const f of mine) {
      if (!tracked.has(f) && !force && skip(f)) {
        if (f === p) ignored.push(a)
      } else hit.add(f)
    }
  }
  for (const f of [...hit].sort()) {
    const now = w.entry(f)
    const old = w.files.get(f)
    if (now && old && now.hash === old.hash && now.exec === old.exec) continue
    if (loud || dry) r.out(`${now ? 'add' : 'remove'} '${f}'`)
    if (!dry) w.stage(f)
  }
  if (!dry) w.save()
  if (ignored.length) throw new GitError(`The following paths are ignored by one of your .gitignore files:\n${ignored.join('\n')}\nhint: Use -f if you really want to add them.\nhint: Disable this message with "git config advice.addIgnoredFile false"`, 1)
}

/** 提交完打的那几行 */
function announce(r: Run, w: Work, c: Commit, root: boolean, amend = false) {
  const files = treeDiff(w, w.repo.commits[c.parents[0]] ?? NOTHING, c)
  r.out(`[${w.branch ?? 'detached HEAD'}${root ? ' (root-commit)' : ''} ${short(c.hash)}] ${subject(c)}`)
  if (amend || c.committer || r.name === 'cherry-pick') r.out(` Date: ${date(c.date)}`)
  if (files.length && c.parents.length < 2) r.out(...stat(files, r.paint).slice(-1), ...modeLines(files))
}
const identOf = (r: Run, w: Work) => {
  const who = author(r, w)
  return { committer: who, committed: stampOf(r) }
}

async function commit(r: Run) {
  const w = await need(r)
  const g = w.git
  let [all, amend, empty, quiet, keep, dry, noMsg] = [false, false, false, false, false, false, false]
  let [reuse, by, when] = ['', '', '']
  const msgs: string[] = []
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-m' || a === '--message') msgs.push(take())
    else if (/^-m./.test(a)) msgs.push(a.slice(2))
    else if (a === '-F' || a === '--file') {
      const f = take()
      msgs.push(f === '-' ? r.c.stdin : r.c.sh.vfs.read(r.c.sh.vfs.resolve(r.cwd, f, r.c.sh.opts.home)))
    } else if (a === '-a' || a === '--all') all = true
    else if (a === '--amend') amend = true
    else if (a === '--allow-empty') empty = true
    else if (a === '--allow-empty-message') noMsg = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '--no-edit') keep = true
    else if (a === '-C' || a === '--reuse-message') reuse = take()
    else if (a === '--author') by = take()
    else if (a === '--date') when = take()
    else if (a === '--dry-run') dry = true
    else return /^(-v|--verbose|-n|--no-verify|-s|--signoff|-e|--edit|-S|--no-gpg-sign)$/.test(a)
  }, 'amqvnseS')
  const paths = rest.filter((a) => a !== '--').map((a) => {
    const p = repoPath(r, w, a)
    if (![...w.files.keys(), ...Object.keys(w.headCommit.tree)].some((f) => under(f, p))) throw new GitError(`error: pathspec '${a}' did not match any file(s) known to git`, 1)
    return p
  })
  if (amend && !w.head) fatal('You have nothing to amend.')
  if (amend && g.has('MERGE_HEAD')) fatal('You are in the middle of a merge -- cannot amend.')
  if (all) for (const x of w.status().changed) w.stage(x.path)
  if (all) for (const p of [...w.clash.keys()]) w.stage(p)
  if (w.clash.size) throw new GitError(`${[...w.clash.keys()].map((p) => `U\t${p}`).join('\n')}\nerror: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.`)
  // 写了路径时只提交这几个文件，别的暂存留着
  let later: typeof w.files | null = null
  if (paths.length) {
    later = new Map(w.files)
    const h = w.headCommit
    w.files = new Map(Object.keys(h.tree).map((p) => [p, Work.at(h, p)!]))
    for (const p of new Set([...later.keys(), ...w.files.keys()])) if (paths.some((x) => under(p, x))) w.stage(p), later.delete(p), w.files.has(p) && later.set(p, w.files.get(p)!)
  }
  w.save()
  const s = w.status()
  const old = w.headCommit
  const merging = g.has('MERGE_HEAD')
  if (dry) return r.out(...statusLines(r, w, s)), s.staged.length ? 0 : 1
  if (!s.staged.length && !empty && !amend && !merging) {
    if (later) (w.files = later), w.save()
    r.out(...statusLines(r, w, s))
    return 1
  }
  const who = author(r, w)
  let message = msgs.map((m) => m.trim()).join('\n\n')
  const init = amend ? old.message : reuse ? commitOf(w, reuse).message : merging || g.has('MERGE_MSG') ? tidy(g.read('MERGE_MSG')) : ''
  if (!message && (keep || reuse)) message = init
  if (!message) {
    const text = await compose(r, w, 'COMMIT_EDITMSG', `${init}\n\n# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n#\n${statusLines({ ...r, paint: (_, t) => t }, w, s).map((l) => ('# ' + l).trimEnd().replace(/^# \t/, '#\t')).join('\n')}\n#\n`)
    if (text === null) throw new GitError('error: Terminal is dumb, but EDITOR unset\nPlease supply the message using either -m or -F option.', 1)
    message = text
  } else g.write('COMMIT_EDITMSG', message + '\n')
  if (!message && !noMsg) throw new GitError('Aborting commit due to empty commit message.', 1)
  const m = /^(.*) <(.*)>$/.exec(by)
  if (by && !m) fatal(`--author '${by}' is not 'Name <email>' and matches no existing author`)
  let at = stampOf(r)
  if (when) {
    const d = new Date(/^\d+$/.test(when) ? Number(when) * 1000 : when.replace(' ', 'T'))
    if (Number.isNaN(d.getTime())) fatal(`invalid date format: ${when}`)
    at = iso(d)
  }
  const pick = g.has('CHERRY_PICK_HEAD') ? commitOf(w, 'CHERRY_PICK_HEAD') : null
  const base = amend ? old : pick
  const c = w.commitIndex({
    parents: amend ? old.parents : [...(w.head ? [w.head] : []), ...(merging ? [g.read('MERGE_HEAD').trim()] : [])],
    author: m ? { name: m[1], email: m[2] } : (base?.author ?? who), date: when ? at : (base?.date ?? at), message, committer: who, committed: stampOf(r),
  })
  const root = !w.head || (amend && !old.parents.length)
  w.moveTo(c.hash, who, r.now, `commit${amend ? ' (amend)' : merging ? ' (merge)' : root ? ' (initial)' : pick ? ' (cherry-pick)' : ''}: ${subject(c)}`)
  if (later) (w.files = later), w.save()
  g.drop('MERGE_HEAD', 'MERGE_MSG', 'CHERRY_PICK_HEAD', 'REVERT_HEAD')
  if (!quiet) announce(r, w, c, root, amend)
}

async function rm(r: Run) {
  const w = await need(r)
  let [cached, deep, force, quiet, dry] = [false, false, false, false, false]
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '--cached') cached = true
    else if (a === '-r') deep = true
    else if (a === '-f' || a === '--force') force = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '-n' || a === '--dry-run') dry = true
    else return a === '--ignore-unmatch'
  }, 'rfqn')
  const args = rest.filter((a) => a !== '--')
  if (!args.length) fatal('No pathspec was given. Which files should I remove?')
  const hit = new Set<string>()
  for (const a of args) {
    const p = repoPath(r, w, a)
    const wild = /[*?[]/.test(p) ? glob([p]) : null
    const mine = [...w.files.keys(), ...w.clash.keys()].filter((f) => (wild ? wild(f) : under(f, p)))
    if (!mine.length) fatal(`pathspec '${a}' did not match any files`)
    if (!deep && !wild && mine.some((f) => f !== p)) fatal(`not removing '${a}' recursively without -r`)
    mine.forEach((f) => hit.add(f))
  }
  if (!force) {
    const h = w.headCommit
    const [both, staged, local]: string[][] = [[], [], []]
    for (const p of hit) {
      const [i, now] = [w.files.get(p)?.hash, w.entry(p)?.hash]
      if (!now || !i) continue
      if (i !== h.tree[p] && now !== i) both.push(p)
      else if (i !== h.tree[p] && !cached) staged.push(p)
      else if (now !== i && !cached) local.push(p)
    }
    const say = (l: string[], one: string, hint: string) => l.length && `error: the following file${l.length > 1 ? 's have' : ' has'} ${one}:\n${l.map((p) => '    ' + p).join('\n')}\n(${hint})`
    const why = [say(both, 'staged content different from both the\nfile and the HEAD', 'use -f to force removal'), say(staged, 'changes staged in the index', 'use --cached to keep the file, or -f to force removal'), say(local, 'local modifications', 'use --cached to keep the file, or -f to force removal')].filter(Boolean)
    if (why.length) throw new GitError(why.join('\n'), 1)
  }
  for (const p of [...hit].sort()) {
    if (!quiet) r.out(`rm '${p}'`)
    if (dry) continue
    w.files.delete(p)
    w.clash.delete(p)
    if (!cached) w.put(p, null)
  }
  if (!dry) w.save()
}

async function mv(r: Run) {
  const w = await need(r)
  let force = false
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-f' || a === '--force') force = true
    else return /^-[vnk]$/.test(a)
  })
  const args = rest.filter((a) => a !== '--')
  if (args.length < 2) throw new GitError('usage: git mv [<options>] <source>... <destination>', 129)
  const dst = args.pop()!
  const to = repoPath(r, w, dst)
  const dir = to === '' || w.exists(to)?.type === 'dir'
  if (args.length > 1 && !dir) fatal(`destination '${dst}' is not a directory`)
  for (const a of args) {
    const p = repoPath(r, w, a)
    const goal = dir ? (to ? to + '/' : '') + p.split('/').pop() : to
    const mine = [...w.files.keys()].filter((f) => under(f, p))
    if (!w.exists(p)) fatal(`bad source, source=${p}, destination=${goal}`)
    if (!mine.length) fatal(`not under version control, source=${p}, destination=${goal}`)
    if (w.exists(goal) && !force) fatal(`destination exists, source=${p}, destination=${goal}`)
    try {
      w.vfs.rename(w.abs(p), w.abs(goal))
    } catch (e) {
      fatal(`renaming '${p}' failed: ${(e as Error).message}`)
    }
    for (const f of mine) {
      w.files.set(goal + f.slice(p.length), w.files.get(f)!)
      w.files.delete(f)
    }
  }
  w.save()
}

// ---- diff ----

async function diff(r: Run) {
  const w = await need(r)
  let how: Show = 'patch'
  let [cached, context, code] = [false, 3, false]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (SHOW[a]) how = SHOW[a]
    else if (a === '--cached' || a === '--staged') cached = true
    else if (/^-U\d+$/.test(a)) context = Number(a.slice(2))
    else if (a === '--unified') context = Number(take())
    else if (a === '--exit-code' || a === '--quiet') (code = true), a === '--quiet' && (how = 'none')
    else return /^(--(color|no-color|minimal|patience|histogram|no-renames|find-renames|no-ext-diff|ignore-all-space|check|summary|diff-filter)|-[wbMa])$/.test(a)
  })
  const { revs, paths } = sort(r, w, rest)
  const range = revs.length === 1 ? /^(.*?)(\.{2,3})(.*)$/.exec(revs[0]) : null
  let sides: [Side, Side]
  let text = (h: string) => w.repo.blobs[h]
  const objs = revs.map((a) => (range ? null : w.parse(a)))
  if (objs.length === 2 && objs.every((o) => o?.type === 'blob')) {
    const name = objs[0]!.name ?? short(objs[0]!.hash)
    sides = [{ tree: { [name]: objs[0]!.hash }, exec: [] }, { tree: { [name]: objs[1]!.hash }, exec: [] }]
  } else if (range) {
    const [x, y] = [commitOf(w, range[1]), commitOf(w, range[3])]
    sides = [range[2] === '..' ? x : (w.repo.commits[mergeBase(w.repo, x.hash, y.hash) ?? ''] ?? NOTHING), y]
  } else if (revs.length > 1) sides = [commitOf(w, revs[0]), commitOf(w, revs[1])]
  else if (cached) sides = [revs[0] ? commitOf(w, revs[0]) : w.headCommit, w.index]
  else {
    const now = w.snapshot()
    text = now.text
    const base = revs[0] ? commitOf(w, revs[0]) : w.index
    sides = [base, now]
  }
  const bad = !revs.length ? [...w.clash.keys()].filter((p) => !paths.length || paths.some((x) => under(p, x))).sort() : []
  const drop = (s: Side): Side => (bad.length ? { ...s, tree: Object.fromEntries(Object.entries(s.tree).filter(([p]) => !bad.includes(p))) } : s)
  let files = treeDiff(w, drop(sides[0]), drop(sides[1]), paths, text)
  if (context !== 3) files = files.map((f) => (f.status === 'R' ? f : { ...f, hunks: diffText(f.from && text(f.from), f.to && text(f.to), context) }))
  const lines = showDiff(files, how, r.paint)
  if (bad.length) {
    if (cached || how !== 'patch') lines.unshift(...bad.map((p) => (how === 'names' ? p : `* Unmerged path ${p}`)))
    else for (const p of bad) lines.push(...unmerged(r, w, p))
  }
  if (lines.length) r.out(...lines)
  return code && (files.length || bad.length) ? 1 : 0
}
/** 冲突文件的 diff：两列加减号，分别对着两边 */
function unmerged(r: Run, w: Work, p: string): string[] {
  const s = w.clash.get(p)!
  const now = w.exists(p) ? w.read(p) : ''
  const [a, b] = [s[2] ? w.repo.blobs[s[2].hash] : '', s[3] ? w.repo.blobs[s[3].hash] : '']
  const mark = (old: string) => {
    const add = new Set<number>()
    for (const h of diffText(old, now, 0)) for (let i = 0, n = h.newStart; i < h.lines.length; i++) if (h.lines[i].op === '+') add.add(n++)
    return add
  }
  const [x, y] = [mark(a), mark(b)]
  const rows = now.replace(/\n$/, '').split('\n')
  const near = (i: number) => [...Array(7)].some((_, k) => x.has(i + k - 3) || y.has(i + k - 3))
  const out = [r.paint('1', `diff --cc ${p}`), r.paint('1', `index ${short(s[2]?.hash ?? '0000000')},${short(s[3]?.hash ?? '0000000')}..0000000`), r.paint('1', `--- a/${p}`), r.paint('1', `+++ b/${p}`)]
  rows.forEach((l, k) => {
    const i = k + 1
    if (!near(i)) return
    if (!near(i - 1)) out.push(r.paint('36', `@@@ -${i} -${i} +${i} @@@`))
    const c = (x.has(i) ? '+' : ' ') + (y.has(i) ? '+' : ' ')
    out.push(c === '  ' ? c + l : r.paint('32', c + l))
  })
  return out
}

// ---- 分支与标签 ----

async function branch(r: Run) {
  const w = await need(r)
  let mode = 'list' as 'list' | 'filter' | 'delete' | 'current' | 'move' | 'up' | 'noup' | 'copy'
  let which = 'local' as 'local' | 'all' | 'remote'
  let [verbose, force, up] = [0, false, '']
  const tests: ((h: string) => boolean)[] = []
  const inside = (spec: string) => ancestors(w.repo, commitOf(w, spec).hash)
  const { rest } = new Opts(r, r.args, (a, take, val) => {
    if (a === '-a' || a === '--all') which = 'all'
    else if (a === '-r' || a === '--remotes') which = 'remote'
    else if (/^-v+$/.test(a) || a === '--verbose') verbose += a.startsWith('--') ? 1 : a.length - 1
    else if (a === '-d' || a === '--delete') mode = 'delete'
    else if (a === '-D') (mode = 'delete'), (force = true)
    else if (a === '-m' || a === '--move') mode = 'move'
    else if (a === '-M') (mode = 'move'), (force = true)
    else if (a === '-c' || a === '--copy') mode = 'copy'
    else if (a === '-f' || a === '--force') force = true
    else if (a === '--show-current') mode = 'current'
    else if (a === '-l' || a === '--list') mode = 'filter'
    else if (a === '-u' || a === '--set-upstream-to') (mode = 'up'), (up = take())
    else if (a === '--unset-upstream') mode = 'noup'
    else if (a === '--contains') ((h) => tests.push((x) => ancestors(w.repo, x).has(h)))(commitOf(w, val ?? take()).hash)
    else if (a === '--merged' || a === '--no-merged') ((s) => tests.push((x) => s.has(x) === (a === '--merged')))(inside(val ?? 'HEAD'))
    else return /^--(no-)?color$|^--(sort|column|no-column)$/.test(a)
  }, 'avr')
  const cur = w.branch
  if (mode === 'current') return cur ? r.out(cur) : undefined
  if (mode === 'delete') {
    if (!rest.length) fatal('branch name required')
    let code = 0
    for (const n of rest) {
      if (which === 'remote') {
        if (!w.remotes[n]) r.err(`error: remote-tracking branch '${n}' not found`), (code = 1)
        else r.out(`Deleted remote-tracking branch ${n} (was ${short(w.remotes[n])}).`), w.git.setRef(`refs/remotes/${n}`, '')
        continue
      }
      if (!w.heads[n]) {
        r.err(`error: branch '${n}' not found`)
        code = 1
        continue
      }
      if (n === cur) throw new GitError(`error: cannot delete branch '${n}' used by worktree at '${w.root}'`, 1)
      const at = w.heads[n]
      const tip = w.remotes[w.upstream(n) ?? ''] ?? w.head
      if (!force && !ancestors(w.repo, tip).has(at) && !ancestors(w.repo, w.head).has(at)) {
        r.err(`error: the branch '${n}' is not fully merged\nhint: If you are sure you want to delete it, run 'git branch -D ${n}'\nhint: Disable this message with "git config advice.forceDeleteBranch false"`)
        code = 1
        continue
      }
      w.dropBranch(n)
      r.out(`Deleted branch ${n} (was ${short(at)}).`)
    }
    return code
  }
  if (mode === 'move' || mode === 'copy') {
    const [a, b] = rest.length > 1 ? rest : [cur ?? fatal('cannot rename the current branch while not on any'), rest[0]]
    if (!b) fatal('branch name required')
    if (!okName(b)) fatal(`'${b}' is not a valid branch name`)
    if (!w.heads[a] && !(a === cur && !w.head)) fatal(`no branch named '${a}'`)
    if (w.heads[b] && !force && a !== b) fatal(`a branch named '${b}' already exists`)
    if (a === b) return
    if (!w.heads[a]) return w.git.write('HEAD', `ref: refs/heads/${b}\n`)
    const at = w.heads[a]
    const past = w.git.read('logs/refs/heads/' + a)
    const [rm, me] = [w.cfg(`branch.${a}.remote`), w.cfg(`branch.${a}.merge`)]
    w.setBranch(b, at)
    if (past) w.git.write('logs/refs/heads/' + b, past)
    if (rm && me) w.setCfg(`branch.${b}.remote`, rm), w.setCfg(`branch.${b}.merge`, me)
    if (mode === 'move') {
      if (a === cur) w.git.write('HEAD', `ref: refs/heads/${b}\n`)
      w.dropBranch(a)
    }
    return
  }
  if (mode === 'up' || mode === 'noup') {
    const b = rest[0] ?? cur ?? fatal('could not set upstream of HEAD when it does not point to any branch')
    if (!w.heads[b]) fatal(`branch '${b}' does not exist`)
    if (mode === 'noup') {
      if (!w.upstream(b)) fatal(`branch '${b}' has no upstream information`)
      return w.setCfg(`branch.${b}.remote`, null), w.setCfg(`branch.${b}.merge`, null)
    }
    if (!w.remotes[up] && !w.heads[up]) fatal(`the requested upstream branch '${up}' does not exist\nhint:\nhint: If you are planning on basing your work on an upstream\nhint: branch that already exists at the remote, you may need to\nhint: run "git fetch" to retrieve it.`)
    trackBranch(w, b, up)
    return r.out(`branch '${b}' set up to track '${up}'.`)
  }
  if (mode === 'list' && rest.length) {
    const [name, start = 'HEAD'] = rest
    if (!okName(name)) fatal(`'${name}' is not a valid branch name`)
    if (w.heads[name] && !force) fatal(`a branch named '${name}' already exists`)
    if (!w.head && start === 'HEAD') fatal(`not a valid object name: '${cur}'`)
    const c = w.parse(start)?.commit ?? fatal(`not a valid object name: '${start}'`)
    w.setBranch(name, c.hash)
    w.git.write('logs/refs/heads/' + name, reflogLine('', c.hash, actor(r, w), r.now, `branch: Created from ${start}`), true)
    if (w.remotes[start]) trackBranch(w, name, start), r.out(`branch '${name}' set up to track '${start}'.`)
    return
  }
  const ok = (h: string) => tests.every((t) => t(h))
  const rows: [mark: string, name: string, hash: string, color: string, tail?: string][] = []
  if (which !== 'remote') {
    if (!cur && ok(w.head)) rows.push(['* ', `(HEAD detached at ${w.detachedAt})`, w.head, '32'])
    for (const n of Object.keys(w.heads).sort()) if (ok(w.heads[n])) rows.push([n === cur ? '* ' : '  ', n, w.heads[n], n === cur ? '32' : ''])
  }
  if (which !== 'local') {
    const pre = which === 'all' ? 'remotes/' : ''
    const { repo } = w
    if (w.git.has('refs/remotes/origin/HEAD') && repo.branches[repo.head] && ok(repo.branches[repo.head])) rows.push(['  ', `${pre}origin/HEAD`, repo.branches[repo.head], '31', ` -> origin/${repo.head}`])
    for (const n of Object.keys(w.remotes).sort()) if (ok(w.remotes[n])) rows.push(['  ', pre + n, w.remotes[n], '31'])
  }
  const list = rows.filter((x) => mode !== 'filter' || glob(rest)(x[1]))
  const w1 = wide(list.map((x) => x[1]))
  const lines = list.map(([mark, name, hash, color, tail]) => {
    const n = color ? r.paint(color, name) : name
    if (!verbose || tail) return mark + n + (verbose ? ' '.repeat(w1 - name.length) : '') + (tail ?? '')
    const u = w.heads[name] === hash && mark ? w.upstream(name) : null
    const [more, less] = u ? w.drift(name) : [0, 0]
    const gap = [more && `ahead ${more}`, less && `behind ${less}`].filter(Boolean).join(', ')
    const at = u && (verbose > 1 || gap) ? `[${verbose > 1 ? r.paint('34', u) + (gap && ': ') : ''}${w.remotes[u] ? gap : 'gone'}] ` : ''
    return `${mark}${n}${' '.repeat(w1 - name.length)} ${short(hash)} ${at}${subject(w.repo.commits[hash])}`
  })
  if (lines.length) r.out(...lines)
}
export function trackBranch(w: Work, b: string, up: string) {
  const remote = Object.keys(w.urls).find((x) => up.startsWith(x + '/'))
  w.setCfg(`branch.${b}.remote`, remote ?? '.')
  w.setCfg(`branch.${b}.merge`, 'refs/heads/' + (remote ? up.slice(remote.length + 1) : up))
}

async function tag(r: Run) {
  const w = await need(r)
  let [n, mode, force, note] = [0, '', false, false]
  const msgs: string[] = []
  const tests: ((h: string) => boolean)[] = []
  const { rest } = new Opts(r, r.args, (a, take, val) => {
    const m = /^-n(\d*)$/.exec(a)
    if (m) n = Number(m[1] || 1)
    else if (a === '-l' || a === '--list') mode = 'list'
    else if (a === '-d' || a === '--delete') mode = 'delete'
    else if (a === '-a' || a === '--annotate') note = true
    else if (a === '-m' || a === '--message') msgs.push(take()), (note = true)
    else if (a === '-f' || a === '--force') force = true
    else if (a === '-s') throw new GitError('gpg: skipped "' + actor(r, w).email + '": No secret key\nerror: gpg failed to sign the data\nerror: unable to sign the tag', 128)
    else if (a === '--contains') ((h) => tests.push((x) => ancestors(w.repo, x).has(h)))(commitOf(w, val ?? take()).hash)
    else if (a === '--points-at') ((h) => tests.push((x) => x === h))(commitOf(w, take()).hash)
    else return a === '--sort' ? void take() : false
  }, 'afd')
  const tags = w.repo.tags
  if (mode === 'delete') {
    let code = 0
    for (const t of rest) {
      if (!tags[t]) r.err(`error: tag '${t}' not found.`), (code = 1)
      else r.out(`Deleted tag '${t}' (was ${short(w.repo.annotated?.[t]?.hash ?? tags[t])})`), w.git.setRef('refs/tags/' + t, '')
    }
    return code
  }
  if (rest.length && !mode && !n && !tests.length) {
    const [name, at = 'HEAD'] = rest
    if (!okName(name)) fatal(`'${name}' is not a valid tag name.`)
    if (tags[name] && !force) fatal(`tag '${name}' already exists`)
    const c = w.parse(at)?.commit ?? fatal(`Failed to resolve '${at}' as a valid ref.`)
    if (!note) return w.git.setRef('refs/tags/' + name, c.hash)
    const who = author(r, w)
    const message = msgs.join('\n\n').trim() || (await compose(r, w, 'TAG_EDITMSG', `\n#\n# Write a message for tag:\n#   ${name}\n# Lines starting with '#' will be ignored.\n`))
    if (!message) fatal('no tag message?')
    return w.git.setRef('refs/tags/' + name, w.objs.addTag(name, { target: c.hash, tagger: who, date: stampOf(r), message: message! }))
  }
  const names = Object.keys(tags).sort().filter(glob(rest)).filter((t) => tests.every((f) => f(tags[t])))
  const text = (t: string) => w.repo.annotated?.[t]?.message ?? w.repo.commits[tags[t]].message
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
  let [create, detach, force, orphan, side] = ['', false, false, false, 0]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if ((isSwitch ? /^(-c|--create|-C|--force-create)$/ : /^(-b|-B)$/).test(a)) (create = take()), (force ||= /[BC]$/.test(a))
    else if (a === '--orphan') (create = take()), (orphan = true)
    else if (a === '--detach' || a === '-d') detach = true
    else if (a === '-f' || a === '--force' || a === '--discard-changes') force = true
    else if (a === '--ours' || a === '-2') side = 2
    else if (a === '--theirs' || a === '-3') side = 3
    else return /^(-q|--quiet|--guess|--no-guess|-t|--track|--no-track|-m|--merge|--progress)$/.test(a)
  })
  // 恢复文件
  const cut = rest.indexOf('--')
  if (!isSwitch && !create && cut >= 0 && cut < rest.length - 1) return restoreFiles(r, w, cut ? rest[0] : null, rest.slice(cut + 1), side, true)
  if (cut >= 0) rest.splice(cut, 1)
  let [to] = rest
  if (create) {
    if (w.heads[create] && !force) fatal(`a branch named '${create}' already exists`)
    if (!okName(create)) fatal(`'${create}' is not a valid branch name`)
    if (orphan || (!w.head && !to)) {
      w.git.write('HEAD', `ref: refs/heads/${create}\n`)
      return r.err(`Switched to a new branch '${create}'`)
    }
    const c = to ? (w.parse(to)?.commit ?? fatal(`'${to}' is not a commit and a branch '${create}' cannot be created from it`)) : w.headCommit
    return move(r, w, c, { branch: create, fresh: true, tracking: w.remotes[to ?? ''] ? to : undefined }, to ?? 'HEAD', false)
  }
  if (!to) {
    if (isSwitch) fatal('missing branch or commit argument')
    if (detach) return move(r, w, w.headCommit, null, 'HEAD', force, true)
    if (force) return void w.checkout(w.headCommit, 'checkout', true)
    const up = w.branch ? upstreamLines(w, w.branch) : []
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
  const far = Object.keys(w.remotes).filter((k) => k.slice(k.indexOf('/') + 1) === to && !k.endsWith('/HEAD'))
  if (!obj && far.length === 1 && !detach) return move(r, w, w.repo.commits[w.remotes[far[0]]], { branch: to, fresh: true, tracking: far[0] }, to, force)
  if (obj?.commit) {
    if (isSwitch && !detach) {
      const kind = to in w.repo.tags ? 'tag' : to in w.remotes ? 'remote branch' : 'commit'
      fatal(`a branch is expected, got ${kind} '${to}'\nhint: If you want to detach HEAD at the commit, try again with the --detach option.`)
    }
    if (rest.length > 1) return restoreFiles(r, w, to, rest.slice(1), side)
    return move(r, w, obj.commit, null, to, force, detach)
  }
  if (isSwitch) fatal(`invalid reference: ${to}`)
  return restoreFiles(r, w, null, rest, side)
}

function move(r: Run, w: Work, c: Commit, to: { branch: string; fresh?: boolean; tracking?: string } | null, spec: string, force: boolean, quiet = false) {
  if (w.git.has('MERGE_HEAD') && !force) fatal('cannot switch branch while merging\nConsider "git merge --quit" or "git worktree add".')
  if (w.git.has('rebase-merge') && !force) fatal('cannot switch branch while rebasing\nConsider "git rebase --quit" or "git worktree add".')
  const was = w.branch
  const old = w.head
  if (to && !to.fresh && to.branch === was) {
    if (force) w.checkout(c, 'checkout', true)
    r.err(`Already on '${to.branch}'`)
    const up = upstreamLines(w, to.branch)
    return up.length ? r.out(...up) : undefined
  }
  const kept = w.checkout(c, 'checkout', force)
  if (kept.length) r.out(...kept.map(([s, p]) => `${s}\t${p}`))
  const from = was ?? old
  const who = actor(r, w)
  const msg = `checkout: moving from ${from} to ${to ? to.branch : spec === 'HEAD' ? c.hash : spec}`
  if (!was && old !== c.hash) {
    const held = ancestors(w.repo, [...Object.values(w.heads), ...Object.values(w.remotes), ...Object.values(w.repo.tags), c.hash])
    const lost = log(w.repo, old, { not: [...held] })
    if (lost.length) r.err(`Warning: you are leaving ${plural(lost.length, 'commit')} behind, not connected to\nany of your branches:\n\n${lost.slice(0, 4).map((x) => '  ' + w.title(x.hash)).join('\n')}\n\nIf you want to keep ${lost.length > 1 ? 'them' : 'it'} by creating a new branch, this may be a good time\nto do so with:\n\n git branch <new-branch-name> ${short(old)}\n`)
    else r.err(`Previous HEAD position was ${w.title(old)}`)
  }
  if (!to) {
    w.setHead({ hash: c.hash }, who, r.now, msg)
    if (was && !quiet && w.cfg('advice.detachedHead') !== 'false') r.err(DETACHED(spec) + '\n')
    return r.err(`HEAD is now at ${w.title(c.hash)}`)
  }
  if (to.fresh) {
    w.setBranch(to.branch, c.hash)
    w.git.write('logs/refs/heads/' + to.branch, reflogLine('', c.hash, who, r.now, `branch: Created from ${spec}`), true)
    if (to.tracking) trackBranch(w, to.branch, to.tracking)
  }
  w.setHead({ branch: to.branch }, who, r.now, msg)
  r.err(`Switched to ${to.fresh ? 'a new branch' : 'branch'} '${to.branch}'`)
  if (to.tracking) r.out(`branch '${to.branch}' set up to track '${to.tracking}'.`)
  else if (!to.fresh) {
    const up = upstreamLines(w, to.branch)
    if (up.length) r.out(...up)
  }
}

/** 用某个版本（缺省是暂存区）里的内容盖掉工作区 */
function restoreFiles(r: Run, w: Work, source: string | null, args: string[], side = 0, quiet = false, where: 'work' | 'index' | 'both' = source ? 'both' : 'work') {
  const from: Side = source ? commitOf(w, source) : where === 'index' ? w.headCommit : w.index
  const all = new Set<string>()
  for (const a of args) {
    const p = repoPath(r, w, a)
    const wild = /[*?[]/.test(p) ? glob([p]) : null
    const names = new Set([...Object.keys(from.tree), ...(side || where !== 'work' ? w.clash.keys() : []), ...(where !== 'work' ? w.files.keys() : [])])
    const hit = [...names].filter((f) => (wild ? wild(f) : under(f, p)))
    if (!hit.length) {
      if ([...w.clash.keys()].some((f) => under(f, p))) throw new GitError(`error: path '${p}' is unmerged`, 1)
      throw new GitError(`error: pathspec '${a}' did not match any file(s) known to git`, 1)
    }
    hit.forEach((f) => all.add(f))
  }
  let n = 0
  for (const p of all) {
    const s = w.clash.get(p)
    if (side && s) {
      const e = s[side as 2 | 3]
      if (!e) throw new GitError(`error: path '${p}' does not have ${side === 2 ? 'our' : 'their'} version`, 1)
      w.put(p, e)
      n++
      continue
    }
    const e = Work.at(from, p)
    if (where !== 'index') {
      const now = w.entry(p)
      if (now?.hash !== e?.hash || now?.exec !== e?.exec) n++, w.put(p, e)
    }
    if (where !== 'work') {
      w.clash.delete(p)
      if (e) w.files.set(p, e)
      else w.files.delete(p)
    }
  }
  w.save()
  if (!quiet) r.err(side ? `Updated ${plural(n, 'path')} from the index` : `Updated ${plural(n, 'path')} from ${source ? short(commitOf(w, source).hash) : 'the index'}`)
}
async function restore(r: Run) {
  const w = await need(r)
  let [source, staged, work, side]: [string | null, boolean, boolean, number] = [null, false, false, 0]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-s' || a === '--source') source = take()
    else if (a === '-S' || a === '--staged') staged = true
    else if (a === '-W' || a === '--worktree') work = true
    else if (a === '--ours') side = 2
    else if (a === '--theirs') side = 3
    else return /^(-q|--quiet|--progress|-m|--merge)$/.test(a)
  }, 'SW')
  const files = rest.filter((a) => a !== '--')
  if (!files.length) fatal('you must specify path(s) to restore')
  restoreFiles(r, w, source ?? (staged && work ? 'HEAD' : null), files, side, true, staged ? (work ? 'both' : 'index') : 'work')
}

async function reset(r: Run) {
  const w = await need(r)
  let mode = 'mixed' as 'soft' | 'mixed' | 'hard' | 'keep'
  let quiet = false
  const { rest } = new Opts(r, r.args, (a) => {
    if (/^--(soft|mixed|hard|keep|merge)$/.test(a)) mode = a === '--merge' ? 'keep' : (a.slice(2) as typeof mode)
    else if (a === '-q' || a === '--quiet') quiet = true
    else return a === '-N'
  })
  const cut = rest.indexOf('--')
  const head = cut >= 0 ? rest.slice(0, cut) : rest
  const obj = head[0] && isRev(w, head[0]) ? w.parse(head[0]) : null
  const paths = [...(obj ? head.slice(1) : head), ...(cut >= 0 ? rest.slice(cut + 1) : [])]
  if (paths.length) {
    if (mode !== 'mixed') fatal(`Cannot do ${mode} reset with paths.`)
    for (const a of paths) if (!known(w, repoPath(r, w, a))) badArg(a)
    restoreFiles(r, w, obj ? head[0] : null, paths, 0, true, 'index')
    if (!quiet) later(r, w)
    return
  }
  if (!w.head && !obj) {
    w.files.clear()
    return w.save()
  }
  const c = obj?.commit ?? w.headCommit
  const from = w.head
  if (mode === 'hard' || mode === 'keep') w.checkout(c, 'reset', mode === 'hard')
  if (mode === 'mixed') {
    w.files = new Map(Object.keys(c.tree).map((p) => [p, Work.at(c, p)!]))
    w.clash.clear()
    w.save()
  }
  if (mode === 'soft' && w.clash.size) fatal('Cannot do a soft reset in the middle of a merge.')
  w.git.write('ORIG_HEAD', from + '\n')
  if (c.hash !== from || head.length) w.moveTo(c.hash, actor(r, w), r.now, `reset: moving to ${head[0] ?? 'HEAD'}`)
  w.git.drop('MERGE_HEAD', 'MERGE_MSG', 'CHERRY_PICK_HEAD', 'REVERT_HEAD')
  if (mode === 'hard') {
    if (!quiet) r.out(`HEAD is now at ${w.title(c.hash)}`)
  } else if (mode === 'mixed' && !quiet) later(r, w)
}
/** reset 之后还有哪些改动没暂存 */
function later(r: Run, w: Work) {
  const { changed } = w.status()
  if (changed.length) r.out('Unstaged changes after reset:', ...changed.map((x) => `${x.code}\t${x.path}`))
}

// ---- 合并一类 ----

/** 没有本地改动才能开工 */
function clean(w: Work, verb: string) {
  const s = w.status()
  if (s.clash.length) throw new GitError(`error: ${verb === 'merge' ? 'Merging' : verb === 'rebase' ? 'Rebasing' : verb === 'revert' ? 'Reverting' : 'Cherry-picking'} is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.`)
  return s
}
export function forward(r: Run, w: Work, to: Commit, verb: string) {
  const from = w.headCommit
  w.guard(treeDiff(w, from, to).map((f) => f.path), to, 'merge')
  w.checkout(to, 'merge')
  const files = treeDiff(w, from, to)
  if (w.head) r.out(`Updating ${short(from.hash)}..${short(to.hash)}`, 'Fast-forward', ...stat(files, r.paint), ...modeLines(files))
  w.git.write('ORIG_HEAD', from.hash + '\n')
  w.moveTo(to.hash, actor(r, w), r.now, `${verb}: ${w.head ? 'Fast-forward' : 'storing head'}`)
}
/** 把 c 合进当前分支。label 是对方的名字，message 是合并提交的说明 */
export async function join(r: Run, w: Work, c: Commit, label: string, message: string, o: { ff?: boolean; only?: boolean; squash?: boolean; stop?: boolean; verb?: string; strange?: boolean } = {}): Promise<number> {
  if (w.git.has('MERGE_HEAD')) fatal('You have not concluded your merge (MERGE_HEAD exists).\nPlease, commit your changes before you merge.')
  clean(w, 'merge')
  if (!w.head) return forward(r, w, c, o.verb ?? 'merge'), 0
  const mine = ancestors(w.repo, w.head)
  if (mine.has(c.hash)) return r.out('Already up to date.'), 0
  const base = mergeBase(w.repo, w.head, c.hash)
  if (base === w.head && o.ff !== false && !o.squash) return forward(r, w, c, o.verb ?? `merge ${label}`), 0
  if (o.only) throw new GitError("hint: Diverging branches can't be fast-forwarded, you need to either:\nhint:\nhint: \tgit merge --no-ff\nhint:\nhint: or:\nhint:\nhint: \tgit rebase\nhint:\nhint: Disable this message with \"git config advice.diverging false\"\nfatal: Not possible to fast-forward, aborting.")
  if (!base && !o.strange) fatal('refusing to merge unrelated histories')
  const who = author(r, w)
  if (w.status().staged.length) throw new GitError(`error: Your local changes to the following files would be overwritten by merge:\n  ${w.status().staged.map((x) => x.path).join('\n  ')}\nMerge with strategy ort failed.`, 2)
  const { said, clash } = w.apply3(w.repo.commits[base ?? ''] ?? NOTHING, c, ['HEAD', label], 'merge')
  if (said.length) r.out(...said)
  w.git.write('ORIG_HEAD', w.head + '\n')
  if (clash.length || o.stop) {
    if (!o.squash) w.git.write('MERGE_HEAD', c.hash + '\n')
    w.git.write('MERGE_MSG', message + '\n' + (clash.length ? `\n# Conflicts:\n${clash.map((p) => '#\t' + p).join('\n')}\n` : ''))
    r.out(clash.length ? 'Automatic merge failed; fix conflicts and then commit the result.' : 'Automatic merge went well; stopped before committing as requested')
    return clash.length ? 1 : 0
  }
  if (o.squash) {
    w.git.write('MERGE_MSG', 'Squashed commit of the following:\n')
    r.out('Squash commit -- not updating HEAD')
    return 0
  }
  const old = w.headCommit
  const m = w.commitIndex({ parents: [w.head, c.hash], author: who, date: stampOf(r), message })
  w.moveTo(m.hash, who, r.now, `${o.verb ?? `merge ${label}`}: Merge made by the 'ort' strategy.`)
  const files = treeDiff(w, old, m)
  r.out("Merge made by the 'ort' strategy.", ...stat(files, r.paint), ...modeLines(files))
  return 0
}
async function merge(r: Run) {
  const w = await need(r)
  let [verb, ff, only, squash, stop, strange]: [string, boolean | undefined, boolean, boolean, boolean, boolean] = ['', undefined, false, false, false, false]
  const msgs: string[] = []
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (/^--(abort|continue|quit)$/.test(a)) verb = a
    else if (a === '--no-ff') ff = false
    else if (a === '--ff') ff = true
    else if (a === '--ff-only') only = true
    else if (a === '--squash') squash = true
    else if (a === '--no-commit') stop = true
    else if (a === '-m' || a === '--message') msgs.push(take())
    else if (a === '--allow-unrelated-histories') strange = true
    else return /^(--no-edit|-e|--edit|--stat|-n|--no-stat|-q|--quiet|-v|--verbose|--log|--progress)$/.test(a) || (/^(-s|-X|--strategy|--strategy-option)$/.test(a) ? void take() : false)
  })
  if (verb) {
    if (!w.git.has('MERGE_HEAD')) fatal(`There is no merge ${verb === '--continue' ? 'in progress' : 'to abort'} (MERGE_HEAD missing).`)
    if (verb === '--continue') return commit({ ...r, name: 'commit', args: [] })
    if (verb === '--abort') w.checkout(w.headCommit, 'merge', true)
    return w.git.drop('MERGE_HEAD', 'MERGE_MSG')
  }
  let [to] = rest
  if (!to) {
    const up = w.branch && w.upstream(w.branch)
    if (!up) fatal('No remote for the current branch.')
    to = up!
  }
  if (rest.length > 1) fatal('一次只能合并一个分支')
  const c = w.parse(to)?.commit
  if (!c) throw new GitError(`merge: ${to} - not something we can merge`, 1)
  const kind = w.heads[to] ? 'branch' : w.remotes[to] ? 'remote-tracking branch' : w.repo.tags[to] ? 'tag' : 'commit'
  const into = w.branch && !/^(main|master)$/.test(w.branch) ? ` into ${w.branch}` : ''
  return join(r, w, c, to, msgs.join('\n\n') || `Merge ${kind} '${to}'${into}`, { ff, only, squash, stop, strange })
}

/** 把一个提交的改动搬到当前位置。成功返回新提交，冲突返回 null */
function replay(r: Run, w: Work, c: Commit, o: { undo?: boolean; main?: number; message?: string; verb: string; author?: Author; date?: string; stage?: boolean }): Commit | null | 'empty' {
  if (c.parents.length > 1 && !o.main) throw new GitError(`error: commit ${c.hash} is a merge but no -m option was given.\nfatal: ${o.verb === 'revert' ? 'revert' : 'cherry-pick'} failed`)
  const before: Side = w.repo.commits[c.parents[(o.main || 1) - 1]] ?? NOTHING
  const label = `${short(c.hash)} (${subject(c)})`
  const { said, clash } = o.undo ? w.apply3(c, before, ['HEAD', `parent of ${label}`], o.verb) : w.apply3(before, c, ['HEAD', label], o.verb)
  if (said.length) r.out(...said)
  if (clash.length) return null
  if (o.stage) return 'empty'
  const h = w.headCommit
  const { tree, exec } = w.index
  if (!treeDiff(w, h, { tree, exec }).length) return 'empty'
  const who = author(r, w)
  const n = w.commitIndex({ parents: w.head ? [w.head] : [], author: o.undo ? who : (o.author ?? c.author), date: o.undo ? stampOf(r) : (o.date ?? c.date), message: o.message ?? c.message, ...identOf(r, w) })
  return n
}

/** cherry-pick 与 revert */
async function pick(r: Run) {
  const w = await need(r)
  const undo = r.name === 'revert'
  const FILE = undo ? 'REVERT_HEAD' : 'CHERRY_PICK_HEAD'
  let [verb, stage, main, edit, cite] = ['', false, 0, undo, false]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (/^--(abort|continue|skip|quit)$/.test(a)) verb = a.slice(2)
    else if (a === '-n' || a === '--no-commit') stage = true
    else if (a === '-m' || a === '--mainline') main = Number(take())
    else if (a === '--no-edit') edit = false
    else if (a === '-e' || a === '--edit') edit = true
    else if (a === '-x') cite = true
    else return /^(-s|--signoff|--ff|--allow-empty|--keep-redundant-commits)$/.test(a)
  })
  const g = w.git
  const queue = () => g.read('sequencer/todo').split('\n').filter(Boolean)
  const save = (list: string[]) => (list.length ? g.write('sequencer/todo', list.join('\n') + '\n') : g.drop('sequencer'))
  let list: Commit[]
  if (verb) {
    if (!g.has(FILE) && !g.has('sequencer')) throw new GitError(`error: no cherry-pick or revert in progress\nfatal: ${r.name} failed`)
    if (verb === 'quit') return g.drop(FILE, 'MERGE_MSG', 'sequencer')
    if (verb === 'abort') {
      const start = g.read('sequencer/head').trim() || w.head
      w.checkout(w.repo.commits[start], r.name, true)
      if (start !== w.head) w.moveTo(start, actor(r, w), r.now, `reset: moving to ${start}`)
      return g.drop(FILE, 'MERGE_MSG', 'sequencer')
    }
    if (verb === 'skip') w.checkout(w.headCommit, r.name, true), g.drop(FILE, 'MERGE_MSG')
    else {
      if (w.clash.size) throw new GitError(`error: Committing is not possible because you have unmerged files.\nhint: Fix them up in the work tree, and then use 'git add/rm <file>'\nhint: as appropriate to mark resolution and make a commit.\nfatal: Exiting because of an unresolved conflict.`)
      if (g.has(FILE)) {
        const code = await commit({ ...r, name: 'commit', args: ['--no-edit', ...(w.status().staged.length ? [] : ['--allow-empty'])] })
        if (code) return code
        g.drop(FILE)
        Object.assign(w, await need(r))
      }
    }
    list = queue().map((h) => w.repo.commits[h])
  } else {
    if (!rest.length) throw new GitError(`usage: git ${r.name} [<options>] <commit-ish>...`, 129)
    list = rest.flatMap((a) => {
      const m = /^(.*?)\.\.(.*)$/.exec(a)
      if (!m) return [w.parse(a)?.commit ?? fatal(`bad revision '${a}'`)]
      const l = log(w.repo, commitOf(w, m[2]).hash, { not: [commitOf(w, m[1]).hash] })
      return undo ? l : l.reverse()
    })
    const s = clean(w, r.name)
    if (s.staged.length && !stage) throw new GitError(`error: your local changes would be overwritten by ${r.name}.\nhint: commit your changes or stash them to proceed.\nfatal: ${r.name} failed`)
    if (!stage) author(r, w)
    if (list.length > 1) g.write('sequencer/head', w.head + '\n')
  }
  while (list.length) {
    const c = list.shift()!
    save(list.map((x) => x.hash))
    const quoted = /^Revert "(.*)"$/.exec(subject(c))
    let message = undo ? `${quoted ? `Reapply "${quoted[1]}"` : `Revert "${subject(c)}"`}\n\nThis reverts commit ${c.hash}.` : c.message + (cite ? `\n\n(cherry picked from commit ${c.hash})` : '')
    if (edit && !stage && r.c.term && !verb) message = (await compose(r, w, 'COMMIT_EDITMSG', message + "\n\n# Please enter the commit message for your changes. Lines starting\n# with '#' will be ignored, and an empty message aborts the commit.\n")) ?? message
    if (!message) throw new GitError('Aborting commit due to empty commit message.', 1)
    const n = replay(r, w, c, { undo, main, message, verb: r.name, stage })
    if (!n) {
      g.write(FILE, c.hash + '\n')
      g.write('MERGE_MSG', message + '\n')
      throw new GitError(`error: could not ${undo ? 'revert' : 'apply'} ${w.title(c.hash)}\nhint: After resolving the conflicts, mark them with\nhint: "git add/rm <pathspec>", then run\nhint: "git ${r.name} --continue".\nhint: You can instead skip this commit with "git ${r.name} --skip".\nhint: To abort and get back to the state before "git ${r.name}",\nhint: run "git ${r.name} --abort".\nhint: Disable this message with "git config advice.mergeConflict false"`, 1)
    }
    if (n === 'empty') {
      if (stage) continue
      g.write(FILE, c.hash + '\n')
      r.out(...statusLines(r, w))
      r.err(`The previous ${r.name} is now empty, possibly due to conflict resolution.\nIf you wish to commit it anyway, use:\n\n    git commit --allow-empty\n\nOtherwise, please use 'git ${r.name} --skip'`)
      return 1
    }
    w.moveTo(n.hash, author(r, w), r.now, `${r.name}: ${subject(n)}`)
    announce(r, w, n, false)
  }
  g.drop('sequencer', 'MERGE_MSG')
}

// ---- rebase ----

async function rebase(r: Run) {
  const w = await need(r)
  const g = w.git
  const D = 'rebase-merge/'
  let [verb, inter, onto, root] = ['', false, '', false]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (/^--(abort|continue|skip|quit|edit-todo)$/.test(a)) verb = a.slice(2)
    else if (a === '-i' || a === '--interactive') inter = true
    else if (a === '--onto') onto = take()
    else if (a === '--root') root = true
    else return /^(-q|--quiet|-v|--verbose|--stat|--autostash|--no-autostash|--no-ff|-f|--force-rebase|--autosquash|--no-autosquash|--keep-base|--fork-point|--no-fork-point|--update-refs|-r|--rebase-merges)$/.test(a)
  })
  const who = actor(r, w)
  const finish = () => {
    const name = g.read(D + 'head-name').trim()
    const [orig, at] = [g.read(D + 'orig-head').trim(), w.head]
    g.write('ORIG_HEAD', orig + '\n')
    if (name.startsWith('refs/heads/')) {
      const b = name.slice(11)
      w.setBranch(b, at)
      g.write('logs/' + name, reflogLine(orig, at, who, r.now, `rebase (finish): ${name} onto ${g.read(D + 'onto').trim()}`), true)
      w.setHead({ branch: b }, who, r.now, `rebase (finish): returning to ${name}`)
    }
    g.drop('rebase-merge', 'MERGE_MSG', 'CHERRY_PICK_HEAD')
    r.err(`Successfully rebased and updated ${name || 'detached HEAD'}.`)
  }
  /** 一条条做 todo。停下来时返回 1 */
  const run = async (): Promise<number> => {
    for (;;) {
      const todo = g.read(D + 'git-rebase-todo').split('\n').filter((l) => l.trim() && !l.startsWith('#'))
      if (!todo.length) return finish(), 0
      const [line, ...more] = todo
      g.write(D + 'git-rebase-todo', more.map((l) => l + '\n').join(''))
      g.write(D + 'done', line + '\n', true)
      const n = g.read(D + 'done').trim().split('\n').length
      const [cmd, id, ...tail] = line.trim().split(/\s+/)
      const act = { p: 'pick', r: 'reword', e: 'edit', s: 'squash', f: 'fixup', d: 'drop', x: 'exec', b: 'break' }[cmd] ?? cmd
      if (act === 'drop') continue
      if (act === 'break') return 0
      if (act === 'exec') {
        const code = await r.c.sh.exec(['bash', '-c', [id, ...tail].join(' ')], r.c.fds)
        if (code) return r.err(`warning: execution failed: ${[id, ...tail].join(' ')}\nYou can fix the problem, and then run\n\n  git rebase --continue\n`), 1
        continue
      }
      const c = w.parse(id)?.commit
      if (!c) fatal(`could not parse '${id}'`)
      if (r.c.term && r.color) r.err(`Rebasing (${n}/${n + more.length})`)
      if (act === 'pick' && c!.parents[0] === w.head) {
        w.checkout(c!, 'rebase')
        w.moveTo(c!.hash, who, r.now, `rebase (pick): ${subject(c!)}`)
        continue
      }
      const got = replay(r, w, c!, { verb: 'rebase' })
      if (!got) {
        g.write('CHERRY_PICK_HEAD', c!.hash + '\n')
        g.write('MERGE_MSG', c!.message + '\n')
        g.write(D + 'stopped-sha', `${act} ${c!.hash}\n`)
        r.err(`error: could not apply ${w.title(c!.hash)}\nhint: Resolve all conflicts manually, mark them as resolved with\nhint: "git add/rm <conflicted_files>", then run "git rebase --continue".\nhint: You can instead skip this commit: run "git rebase --skip".\nhint: To abort and get back to the state before "git rebase", run "git rebase --abort".\nhint: Disable this message with "git config advice.mergeConflict false"\nCould not apply ${short(c!.hash)}... ${subject(c!)}`)
        return 1
      }
      if (got === 'empty') {
        r.err(`dropping ${c!.hash} ${subject(c!)} -- patch contents already upstream`)
        continue
      }
      await settle(act, c!, got)
      if (act === 'edit') {
        r.err(`Stopped at ${short(w.head)}...  ${subject(c!)}\nYou can amend the commit now, with\n\n  git commit --amend \n\nOnce you are satisfied with your changes, run\n\n  git rebase --continue`)
        return 0
      }
    }
  }
  /** 改动已经搬过来了：照 reword、squash、fixup 收尾 */
  const settle = async (act: string, c: Commit, got: Commit) => {
    if (act === 'squash' || act === 'fixup') {
      const prev = w.headCommit
      let message = prev.message
      if (act === 'squash') message = (await compose(r, w, 'COMMIT_EDITMSG', `# This is a combination of 2 commits.\n# This is the 1st commit message:\n\n${prev.message}\n\n# This is the commit message #2:\n\n${c.message}\n`)) || `${prev.message}\n\n${c.message}`
      const one = w.commitIndex({ parents: prev.parents, author: prev.author, date: prev.date, message, ...identOf(r, w) })
      return w.moveTo(one.hash, who, r.now, `rebase (${act}): ${subject(one)}`)
    }
    if (act === 'reword') {
      const message = await compose(r, w, 'COMMIT_EDITMSG', c.message + '\n')
      if (message && message !== c.message) got = w.commitIndex({ parents: got.parents, author: c.author, date: c.date, message, ...identOf(r, w) })
    }
    w.moveTo(got.hash, who, r.now, `rebase (${act}): ${subject(got)}`)
  }
  if (verb) {
    if (!g.has('rebase-merge')) fatal('No rebase in progress?')
    if (verb === 'edit-todo') return r.c.sh.exec([w.cfg('core.editor') ?? 'nano', g.file(D + 'git-rebase-todo')], r.c.fds)
    if (verb === 'quit') return g.drop('rebase-merge')
    if (verb === 'abort') {
      const [orig, name] = [g.read(D + 'orig-head').trim(), g.read(D + 'head-name').trim()]
      w.checkout(w.repo.commits[orig], 'rebase', true)
      if (name.startsWith('refs/heads/')) w.setHead({ branch: name.slice(11) }, who, r.now, `rebase (abort): returning to ${name}`)
      else w.setHead({ hash: orig }, who, r.now, `rebase (abort): returning to ${orig}`)
      return g.drop('rebase-merge', 'MERGE_MSG', 'CHERRY_PICK_HEAD')
    }
    if (verb === 'skip') w.checkout(w.headCommit, 'rebase', true)
    else {
      if (w.clash.size) throw new GitError(`${[...w.clash.keys()].map((p) => `${p}: needs merge`).join('\n')}\nYou must edit all merge conflicts and then\nmark them as resolved using git add`, 1)
      const [act, id] = g.read(D + 'stopped-sha').trim().split(' ')
      const c = w.parse(id ?? '')?.commit
      if (w.status().staged.length && c) {
        let message = tidy(g.read('MERGE_MSG')) || c.message
        if (act !== 'fixup' && act !== 'squash') message = (await compose(r, w, 'COMMIT_EDITMSG', message + '\n')) || message
        const n = w.commitIndex({ parents: [w.head], author: c.author, date: c.date, message, ...identOf(r, w) })
        if (act === 'squash' || act === 'fixup') await settle(act, c, n)
        else w.moveTo(n.hash, who, r.now, `rebase (continue): ${subject(n)}`), announce(r, w, n, false)
      }
    }
    g.drop(D + 'stopped-sha', 'CHERRY_PICK_HEAD', 'MERGE_MSG')
    return run()
  }
  if (g.has('rebase-merge')) fatal(`It seems that there is already a rebase-merge directory, and\nI wonder if you are in the middle of another rebase.  If that is the\ncase, please try\n\tgit rebase (--continue | --abort | --skip)\nIf that is not the case, please\n\trm -fr "${g.file('rebase-merge')}"\nand run me again.  I am stopping in case you still have something\nvaluable there.`)
  const s = clean(w, 'rebase')
  if (s.changed.length || s.staged.length) throw new GitError(`error: cannot rebase: You have ${s.changed.length ? 'unstaged changes' : 'uncommitted changes'}.\nerror: Please commit or stash them.`, 1)
  author(r, w)
  if (rest[1]) await checkout({ ...r, name: 'checkout', args: [rest[1]] }), w.refresh()
  const up = rest[0] ?? (root ? '' : (w.branch && w.upstream(w.branch)) || '')
  if (!up && !root) throw new GitError(`There is no tracking information for the current branch.\nPlease specify which branch you want to rebase against.\nSee git-rebase(1) for details.\n\n    git rebase '<branch>'\n`, 1)
  const base = root ? '' : (w.parse(up)?.commit ?? fatal(`invalid upstream '${up}'`)).hash
  const target = onto ? commitOf(w, onto).hash : base
  const list = log(w.repo, w.head, { not: base ? [base] : [] }).filter((c) => c.parents.length < 2).reverse()
  const plan = list.map((c) => `pick ${short(c.hash)} ${subject(c)}`)
  if (inter) {
    const text = await compose(r, w, 'git-rebase-todo', `${plan.join('\n') || 'noop'}\n\n# Rebase ${short(target)}..${short(w.head)} onto ${short(target)} (${plural(list.length, 'command')})\n#\n# Commands:\n# p, pick <commit> = use commit\n# r, reword <commit> = use commit, but edit the commit message\n# e, edit <commit> = use commit, but stop for amending\n# s, squash <commit> = use commit, but meld into previous commit\n# f, fixup <commit> = like "squash" but keep only the previous\n#                    commit's log message\n# x, exec <command> = run command (the rest of the line) using shell\n# b, break = stop here (continue rebase later with 'git rebase --continue')\n# d, drop <commit> = remove commit\n#\n# These lines can be re-ordered; they are executed from top to bottom.\n#\n# If you remove a line here THAT COMMIT WILL BE LOST.\n#\n# However, if you remove everything, the rebase will be aborted.\n#\n`)
    if (text === null) throw new GitError('error: Terminal is dumb, but EDITOR unset', 1)
    const rows = text.split('\n').filter((l) => l.trim() && l !== 'noop')
    if (!rows.length && list.length) throw new GitError('error: nothing to do', 1)
    const odd = rows.find((l) => !/^(p|pick|r|reword|e|edit|s|squash|f|fixup|d|drop|x|exec|b|break)\b/.test(l))
    if (odd) throw new GitError(`error: invalid command '${odd.split(' ')[0]}'\nerror: invalid line: ${odd}`, 1)
    if (/^(s|squash|f|fixup)\b/.test(rows[0] ?? '')) throw new GitError(`error: cannot '${rows[0].split(' ')[0]}' without a previous commit`, 1)
    plan.splice(0, plan.length, ...rows)
  } else if ((base === target && ancestors(w.repo, w.head).has(base)) || !list.length) {
    if (ancestors(w.repo, w.head).has(target)) return r.out(`Current branch ${w.branch ?? 'HEAD'} is up to date.`)
  }
  const [name, orig] = [w.branch ? 'refs/heads/' + w.branch : '', w.head]
  const to = target ? w.repo.commits[target] : null
  if (to) {
    w.checkout(to, 'checkout')
    w.setHead({ hash: to.hash }, who, r.now, `rebase (start): checkout ${onto || up}`)
  }
  g.write(D + 'head-name', name + '\n')
  g.write(D + 'orig-head', orig + '\n')
  g.write(D + 'onto', target + '\n')
  g.write(D + 'git-rebase-todo', plan.map((l) => l + '\n').join(''))
  return run()
}

// ---- stash ----

async function stash(r: Run) {
  const w = await need(r)
  const g = w.git
  const LOG = 'logs/refs/stash'
  const list = () => w.logOf('refs/stash')
  const VERBS = /^(push|save|list|show|pop|apply|drop|clear|branch)$/
  const sub = VERBS.test(r.args[0] ?? '') ? r.args[0] : r.args[0] && !r.args[0].startsWith('-') ? fatal(`subcommand wasn't specified; 'push' can't be assumed due to unexpected token '${r.args[0]}'`) : 'push'
  const args = VERBS.test(r.args[0] ?? '') ? r.args.slice(1) : r.args
  const drop = (i: number) => {
    const rows = g.read(LOG).trim().split('\n').reverse()
    rows.splice(i, 1)
    if (!rows.length) return g.drop('refs/stash', LOG)
    g.write(LOG, rows.reverse().join('\n') + '\n')
    g.write('refs/stash', rows[rows.length - 1].slice(41, 81) + '\n')
  }
  const at = (a?: string): number => {
    const n = a === undefined ? 0 : Number(/^(?:stash@\{)?(\d+)\}?$/.exec(a)?.[1] ?? fatal(`'${a}' is not a stash-like commit`))
    if (!list().length) throw new GitError('No stash entries found.', 1)
    if (!list()[n]) throw new GitError(`error: stash@{${n}} is not a valid reference`, 1)
    return n
  }
  if (sub === 'list') return list().length ? r.out(...list().map((e, i) => `stash@{${i}}: ${e.msg}`)) : undefined
  if (sub === 'clear') return g.drop('refs/stash', LOG)
  if (sub === 'drop') {
    const n = at(args.find((a) => !a.startsWith('-')))
    const { hash } = list()[n]
    drop(n)
    return r.out(`Dropped stash@{${n}} (${hash})`)
  }
  if (sub === 'show') {
    const c = w.repo.commits[list()[at(args.find((a) => !a.startsWith('-')))].hash]
    const how = args.some((a) => a === '-p' || a === '--patch') ? 'patch' : 'stat'
    return r.out(...showDiff(treeDiff(w, w.repo.commits[c.parents[0]], c), how, r.paint))
  }
  if (sub === 'pop' || sub === 'apply' || sub === 'branch') {
    const names = args.filter((a) => !a.startsWith('-'))
    const n = at(sub === 'branch' ? names[1] : names[0])
    const c = w.repo.commits[list()[n].hash]
    if (sub === 'branch') {
      await checkout({ ...r, name: 'checkout', args: ['-b', names[0] ?? fatal('No branch name specified'), c.parents[0]] })
      w.refresh()
    }
    if (w.clash.size) throw new GitError([...w.clash.keys()].map((p) => `${p}: needs merge`).join('\n'), 1)
    const files = w.files
    const { said, clash } = w.apply3(w.repo.commits[c.parents[0]], c, ['Updated upstream', 'Stashed changes'], 'merge')
    if (said.length) r.out(...said)
    // 没跟踪的文件单独存在第三个父提交里
    const extra = w.repo.commits[c.parents[2]]
    if (extra) for (const p of Object.keys(extra.tree)) if (!w.exists(p)) w.put(p, Work.at(extra, p))
    if (!clash.length) {
      // 除了新文件，恢复出来的改动不进暂存区
      const h = w.headCommit
      for (const p of [...w.files.keys()]) if (h.tree[p]) w.files.set(p, files.get(p) ?? Work.at(h, p)!)
      for (const p of Object.keys(h.tree)) if (!w.files.has(p)) w.files.set(p, Work.at(h, p)!)
      w.save()
    }
    r.out(...statusLines(r, w))
    if (clash.length) return r.err(sub === 'pop' ? 'The stash entry is kept in case you need it again.' : ''), 1
    if (sub !== 'apply') {
      const { hash } = list()[n]
      drop(n)
      r.out(`Dropped refs/stash@{${n}} (${hash})`)
    }
    return
  }
  let [message, loose, keep] = ['', false, false]
  const { rest } = new Opts(r, args, (a, take) => {
    if (a === '-m' || a === '--message') message = take()
    else if (a === '-u' || a === '--include-untracked' || a === '-a' || a === '--all') loose = true
    else if (a === '-k' || a === '--keep-index') keep = true
    else return /^(-q|--quiet|--no-keep-index)$/.test(a)
  })
  if (sub === 'save') message = rest.filter((a) => a !== '--').join(' ')
  const paths = sub === 'save' ? [] : rest.filter((a) => a !== '--').map((a) => repoPath(r, w, a))
  if (!w.head) throw new GitError('You do not have the initial commit yet', 1)
  if (w.clash.size) throw new GitError([...w.clash.keys()].map((p) => `${p}: needs merge`).join('\n') + '\nerror: could not write index', 1)
  const s = w.status()
  const ok = (p: string) => !paths.length || paths.some((x) => under(p, x))
  const mine = [...new Set([...s.staged.flatMap((x) => [x.path, ...(x.from ? [x.from] : [])]), ...s.changed.map((x) => x.path)])].filter(ok)
  const skip = w.ignorer()
  const fresh = loose ? w.list().filter((p) => !w.files.has(p) && !skip(p) && ok(p)) : []
  if (!mine.length && !fresh.length) return r.out('No local changes to save')
  const who = actor(r, w)
  const h = w.headCommit
  const where = `${w.branch ?? '(no branch)'}: ${w.title(h.hash)}`
  const stamp = stampOf(r)
  const index = w.commitIndex({ parents: [h.hash], author: who, date: stamp, message: `index on ${where}` })
  const keepFiles = new Map(w.files)
  const make = (tree: Files, exec: string[], parents: string[], msg: string) => {
    const c = w.objs.addCommit({ parents, author: who, date: stamp, message: msg, tree, exec: exec.sort() })
    w.repo.commits = w.objs.commits
    return c
  }
  const side = (list: string[], base: Side) => {
    const tree = { ...base.tree }
    const exec = new Set(Object.keys(tree).filter((p) => isExec(base, p)))
    for (const p of list) {
      const e = w.entry(p)
      delete tree[p]
      exec.delete(p)
      if (!e) continue
      tree[p] = w.objs.addBlob(w.read(p))
      if (e.exec) exec.add(p)
    }
    w.repo.blobs = w.objs.blobs
    return [tree, [...exec]] as [Files, string[]]
  }
  const third = fresh.length ? make(...side(fresh, NOTHING), [], `untracked files on ${where}`) : null
  const msg = message ? `On ${w.branch ?? '(no branch)'}: ${message}` : `WIP on ${where}`
  const c = make(...side(mine, h), [h.hash, index.hash, ...(third ? [third.hash] : [])], msg)
  g.write(LOG, reflogLine(g.read('refs/stash').trim(), c.hash, who, r.now, msg), true)
  g.write('refs/stash', c.hash + '\n')
  for (const p of mine) {
    const e = keep ? (keepFiles.get(p) ?? null) : Work.at(h, p)
    w.put(p, e)
    if (e) w.files.set(p, e)
    else w.files.delete(p)
  }
  for (const p of fresh) w.put(p, null)
  w.save()
  r.out(`Saved working directory and index state ${msg}`)
}

// ---- clean、bisect 与零碎 ----

async function cleanCmd(r: Run) {
  const w = await need(r)
  let [force, dry, dirs, ignored, only, quiet] = [false, false, false, false, false, false]
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-f' || a === '--force') force = true
    else if (a === '-n' || a === '--dry-run') dry = true
    else if (a === '-d') dirs = true
    else if (a === '-x') ignored = true
    else if (a === '-X') ignored = only = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else return a === '-i'
  }, 'fndxXq')
  if (!force && !dry && w.cfg('clean.requireForce') !== 'false') fatal('clean.requireForce is true and -f not given: refusing to clean')
  const s = w.status()
  const want = rest.filter((a) => a !== '--').map((a) => repoPath(r, w, a))
  for (const p of [...(only ? [] : s.untracked), ...(ignored ? s.ignored : [])].sort()) {
    if (want.length && !want.some((x) => under(p.replace(/\/$/, ''), x))) continue
    if (p.endsWith('/') && !dirs && !want.length) continue
    if (!quiet || dry) r.out(`${dry ? 'Would remove' : 'Removing'} ${rel(r, w, p)}`)
    if (!dry) w.vfs.remove(w.abs(p.replace(/\/$/, '')), true)
  }
}

async function bisect(r: Run) {
  const w = await need(r)
  const g = w.git
  const [verb = '', ...args] = r.args
  const who = actor(r, w)
  const refs = () => ({ bad: g.read('refs/bisect/bad').trim(), good: g.ls('refs/bisect').filter((n) => n.startsWith('good-')).map((n) => n.slice(5)), skip: g.ls('refs/bisect').filter((n) => n.startsWith('skip-')).map((n) => n.slice(5)) })
  const step = (): number => {
    const { bad, good, skip } = refs()
    if (!bad || !good.length) {
      r.out(!bad && !good.length ? 'status: waiting for both good and bad commits' : bad ? 'status: waiting for good commit(s), bad commit known' : `status: waiting for bad commit, ${plural(good.length, 'good commit')} known`)
      return 0
    }
    const list = log(w.repo, bad, { not: good })
    const open = list.filter((c) => c.hash !== bad && !skip.includes(c.hash))
    if (!open.length) {
      const c = w.repo.commits[bad]
      r.out(`${bad} is the first bad commit`, `commit ${bad}`, `Author: ${c.author.name} <${c.author.email}>`, `Date:   ${date(c.date)}`, '', ...c.message.split('\n').map((l) => '    ' + l), '', ...stat(treeDiff(w, w.repo.commits[c.parents[0]] ?? NOTHING, c), r.paint))
      return 0
    }
    // 挑祖先数最接近一半的那个
    const n = list.length
    const inside = new Set(list.map((c) => c.hash))
    const weigh = (c: Commit) => [...ancestors(w.repo, c.hash)].filter((h) => inside.has(h)).length
    const next = open.map((c) => [Math.min(weigh(c), n - weigh(c)), c] as const).sort((a, b) => b[0] - a[0])[0][1]
    const left = Math.floor((n - 1) / 2)
    r.out(`Bisecting: ${plural(left, 'revision')} left to test after this (roughly ${plural(Math.max(0, Math.floor(Math.log2(Math.max(1, n)))), 'step')})`)
    w.checkout(next, 'checkout')
    w.setHead({ hash: next.hash }, who, r.now, `checkout: moving from ${w.branch ?? w.head} to ${next.hash}`)
    r.out(`[${next.hash}] ${subject(next)}`)
    return 0
  }
  const mark = (kind: string, spec: string) => {
    const c = commitOf(w, spec)
    g.write(kind === 'bad' ? 'refs/bisect/bad' : `refs/bisect/${kind}-${c.hash}`, c.hash + '\n')
    g.write('BISECT_LOG', `# ${kind}: [${c.hash}] ${subject(c)}\ngit bisect ${kind} ${c.hash}\n`, true)
  }
  if (verb === 'start') {
    if (!g.has('BISECT_START')) g.write('BISECT_START', (w.branch ?? w.head) + '\n')
    g.write('BISECT_LOG', 'git bisect start\n')
    if (args[0]) mark('bad', args[0])
    for (const a of args.slice(1)) mark('good', a)
    return step()
  }
  if (verb === 'log') return g.has('BISECT_LOG') ? r.raw(g.read('BISECT_LOG')) : (r.err('error: We are not bisecting.'), 1)
  if (!g.has('BISECT_START')) {
    if (verb === 'reset') return r.err('We are not bisecting.')
    if (!verb) throw new GitError('usage: git bisect (start | bad | good | skip | reset | log | run) ...', 129)
    throw new GitError(`You need to start by "git bisect start"`, 1)
  }
  if (verb === 'reset') {
    const to = args[0] ?? g.read('BISECT_START').trim()
    g.drop('BISECT_START', 'BISECT_LOG', 'refs/bisect')
    return checkout({ ...r, name: 'checkout', args: [to] })
  }
  if (/^(bad|good|new|old|skip)$/.test(verb)) {
    const kind = { new: 'bad', old: 'good' }[verb] ?? verb
    for (const a of args.length ? args : ['HEAD']) mark(kind, a)
    return step()
  }
  if (verb === 'run') {
    if (!args.length) throw new GitError("error: 'git bisect run' failed: no command provided.", 1)
    for (let i = 0; i < 50; i++) {
      r.out(`running ${args.map((a) => `'${a}'`).join(' ')}`)
      const code = await r.c.sh.exec(args, r.c.fds)
      if (code > 127) return r.err(`error: bisect run failed: exit code ${code} from '${args.join(' ')}' is < 0 or >= 128`), 1
      mark(code === 125 ? 'skip' : code ? 'bad' : 'good', 'HEAD')
      const { bad, good, skip } = refs()
      step()
      if (bad && good.length && !log(w.repo, bad, { not: good }).some((c) => c.hash !== bad && !skip.includes(c.hash))) return r.out('bisect found first bad commit'), 0
    }
    return 1
  }
  throw new GitError(`error: unknown command: 'git bisect ${verb}'`, 1)
}

async function apply(r: Run) {
  const w = await need(r).catch(() => null)
  const files = r.args.filter((a) => !a.startsWith('-'))
  const { vfs, opts } = r.c.sh
  const text = files.length ? files.map((f) => vfs.read(vfs.resolve(r.cwd, f, opts.home))).join('') : r.c.stdin
  const root = w?.root ?? r.cwd
  const undo = r.args.includes('-R')
  for (const part of text.split(/^(?=diff --git |--- (?:a\/|\/dev))/m)) {
    const [, a] = /^--- (?:a\/)?(\S+)/m.exec(part) ?? []
    const [, b] = /^\+\+\+ (?:b\/)?(\S+)/m.exec(part) ?? []
    if (!a || !b) continue
    const name = b === '/dev/null' ? a : b
    const path = `${root}/${name}`
    const lines = a === '/dev/null' ? [] : vfs.stat(path) ? vfs.read(path).replace(/\n$/, '').split('\n') : (() => { throw new GitError(`error: ${name}: No such file or directory`, 1) })()
    let shift = 0
    for (const h of part.split(/^(?=@@ )/m).slice(1)) {
      const [, a0, an = '1', bn = '1'] = /^@@ -(\d+)(?:,(\d+))? \+\d+(?:,(\d+))? @@/.exec(h) ?? fatal('corrupt patch')
      const at = Number(a0)
      // 按头上写的行数取，后面可能还跟着签名
      const body: string[] = []
      let [x, y] = [Number(an), Number(bn)]
      for (const l of h.split('\n').slice(1)) {
        if (l[0] === '\\') continue
        if (x <= 0 && y <= 0) break
        if (l[0] !== '+') x--
        if (l[0] !== '-') y--
        body.push(l || ' ')
      }
      const [from, to] = ['-', '+'].map((x) => body.filter((l) => l[0] === ' ' || l[0] === (undo ? (x === '-' ? '+' : '-') : x)).map((l) => l.slice(1)))
      let i = Math.max(0, at - 1 + shift)
      const fits = (k: number) => from.every((l, n) => lines[k + n] === l)
      for (let d = 0; !fits(i) && d < lines.length + 1; d++) i = fits(at - 1 + shift - d) ? at - 1 + shift - d : fits(at - 1 + shift + d) ? at - 1 + shift + d : i
      if (!fits(i)) throw new GitError(`error: patch failed: ${name}:${at}\nerror: ${name}: patch does not apply`, 1)
      lines.splice(i, from.length, ...to)
      shift += to.length - from.length
    }
    if (r.args.includes('--check') || r.args.includes('--stat')) continue
    if (b === '/dev/null' && !undo) vfs.remove(path)
    else {
      vfs.mkdir(path.slice(0, path.lastIndexOf('/')), true)
      vfs.write(path, lines.length ? lines.join('\n') + '\n' : '')
    }
  }
}
async function formatPatch(r: Run) {
  const w = await need(r)
  const [a = '@{u}'] = r.args.filter((x) => !x.startsWith('-') || /^-\d+$/.test(x))
  const n = /^-(\d+)$/.exec(a)
  const list = n ? log(w.repo, w.head).slice(0, Number(n[1])) : log(w.repo, w.head, { not: [commitOf(w, a.split('..')[0]).hash] })
  list.reverse().forEach((c, i) => {
    const files = treeDiff(w, w.repo.commits[c.parents[0]] ?? NOTHING, c)
    const text = `From ${c.hash} Mon Sep 17 00:00:00 2001\nFrom: ${c.author.name} <${c.author.email}>\nDate: ${date(c.date)}\nSubject: [PATCH${list.length > 1 ? ` ${i + 1}/${list.length}` : ''}] ${c.message}\n\n---\n${stat(files, (_, t) => t).join('\n')}\n\n${files.flatMap((f) => patch(f, (_, t) => t)).join('\n')}\n-- \n2.39.5\n\n`
    if (r.args.includes('--stdout')) return r.raw(text)
    const name = `${String(i + 1).padStart(4, '0')}-${subject(c).replace(/[^\w.\u4e00-\u9fff]+/g, '-').replace(/^-|-$/g, '').slice(0, 52)}.patch`
    w.vfs.write(w.vfs.resolve(r.cwd, name), text)
    r.out(quote(name))
  })
}

export const change: Record<string, Sub> = {
  init, config, status, add, stage: add, commit, rm, mv, diff, branch, tag, checkout, switch: checkout, restore, reset, merge, 'cherry-pick': pick, revert: pick, rebase, stash, clean: cleanCmd, bisect, apply, 'format-patch': formatPatch,
  worktree: async (r) => {
    const w = await need(r)
    if ((r.args[0] ?? 'list') !== 'list') throw new GitError('fatal: 网页终端里只有一个工作区', 128)
    r.out(`${w.root}  ${short(w.head)} [${w.branch ?? 'detached HEAD'}]`)
  },
  submodule: async (r) => void (await need(r)),
}
