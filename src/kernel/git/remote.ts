// 和别的仓库打交道的子命令：CourseGit 上的，或者本机另一个目录里的
import { act, worldNow } from '@/world/ledger'
import { game } from '../store'
import { human } from '../sh/fmt'
import { holds, pairs, trust } from '../sh/keys'
import { DNS } from '@/sites/nic/data'
import { PUSH_MAX, type Push } from './hosted'
import { ancestors, findRepo, HOST, short } from './index'
import { buildTrees } from './object'
import { join as mergeIn, trackBranch } from './change'
import { actor, need, Opts, type Run, type Sub } from './run'
import { fatal, GitDir, GitError, parseConfig } from './store'
import type { Repo } from './types'
import { cloneInto, reflogLine, servers, tipsOf, trackRefs, Work } from './work'

/** 连上的那一头 */
interface Far {
  url: string
  repo: Repo
  /** 把对面的对象拿到 g 里 */
  take(g: GitDir): void
  /** 本机目录才有 */
  dir?: GitDir
  /** CourseGit 上的路径 */
  path?: string
}

const NOACCESS = 'fatal: Could not read from remote repository.\n\nPlease make sure you have the correct access rights\nand the repository exists.'
/** 登记过公钥的那把私钥在不在这台机器上 */
async function hasKey(r: Run): Promise<boolean> {
  const { keys } = await import('@/sites/git/world')
  const known = keys(worldNow()).map((k) => k.key)
  const mine = pairs(r.c)
  if (mine.warn) r.err(mine.warn)
  return mine.keys.some((k) => holds(known, k.pub))
}

/** 网址 → 主机、仓库路径、走不走 ssh。本机目录返回 null */
function parseUrl(url: string): { host: string; path: string; ssh: boolean } | null {
  const web = /^(https?|ssh|git):\/\/(?:[^@/]+@)?([^/:]+)(?::\d+)?\/(.+)$/.exec(url)
  const scp = web ? null : /^(?:[\w.-]+@)?([\w-]+(?:\.[\w-]+)+):(?!\/\/)(.+)$/.exec(url)
  const m = web ? [web[2], web[3]] : scp ? [scp[1], scp[2]] : null
  if (!m) return url.startsWith(HOST + '/') ? { host: HOST, path: tidyPath(url.slice(HOST.length + 1)), ssh: false } : null
  return { host: m[0].toLowerCase(), path: tidyPath(m[1]), ssh: !!scp || web![1] === 'ssh' }
}
const tidyPath = (p: string) => p.replace(/^\/|\/+$/g, '').replace(/\.git$/, '')

/** 连上去看看对面有什么。push 时仓库可以还不存在 */
async function reach(r: Run, url: string, push = false): Promise<Far> {
  const at = parseUrl(url)
  if (!at) {
    const { vfs, opts } = r.c.sh
    const dir = vfs.resolve(r.cwd, url.replace(/^file:\/\//, ''), opts.home)
    if (!vfs.stat(dir + '/.git/HEAD')) throw new GitError(`fatal: '${url}' does not appear to be a git repository\n${NOACCESS}`)
    const w = await Work.open(vfs, dir, opts.home)
    return {
      url,
      dir: w.git,
      repo: { path: dir, desc: '', head: w.branch ?? 'main', branches: w.heads, tags: w.repo.tags, annotated: w.repo.annotated, commits: w.repo.commits, blobs: w.repo.blobs },
      take(g) {
        for (const p of w.git.packs()) g.addPack(p.path, p.tips)
        for (const [h, o] of w.git.loose()) g.put(o.type, o.body, h)
      },
    }
  }
  await r.c.io.sleep(160)
  if (at.host !== HOST || game().net === 'lab') {
    if (at.ssh) throw new GitError(`ssh: Could not resolve hostname ${at.host}: Temporary failure in name resolution\n${NOACCESS}`)
    fatal(`unable to access '${url}': Could not resolve host: ${at.host}`)
  }
  if (at.ssh && !(await trust(r.c, HOST, DNS[HOST]))) throw new GitError(NOACCESS)
  if (at.ssh && !(await hasKey(r))) throw new GitError(`git@${HOST}: Permission denied (publickey).\n${NOACCESS}`)
  const { canPush } = await import('@/sites/git/state')
  const repo = findRepo(await servers(), at.path)
  const mine = canPush(at.path)
  if (!repo && !(push && mine && /^[^/]+\/[\w.-]+$/.test(at.path))) throw new GitError(at.ssh ? `ERROR: Repository not found.\n${NOACCESS}` : `remote: Repository not found.\nfatal: repository '${url}' not found`)
  if (push && !mine) throw new GitError(at.ssh ? `ERROR: Permission to ${at.path}.git denied to xz_lu.\n${NOACCESS}` : `remote: Permission to ${at.path}.git denied to xz_lu.\nfatal: unable to access '${url}': The requested URL returned error: 403`)
  const path = repo?.path ?? at.path
  return { url, path, repo: repo ?? { path, desc: '', head: 'main', branches: {}, tags: {}, commits: {}, blobs: {} }, take: (g) => g.addPack(path, tipsOf(repo!)) }
}
/** 从 tips 够得着、对面还没有的对象数 */
function count(repo: Pick<Repo, 'commits'>, tips: string[], has: (h: string) => boolean) {
  const seen = new Set<string>()
  let n = 0
  let bytes = 0
  const trees = new Set<string>()
  for (const h of ancestors(repo as Repo, tips)) {
    if (has(h)) continue
    const c = repo.commits[h]
    n++
    bytes += 220
    for (const b of Object.values(c.tree)) seen.add(b)
    for (const d of Object.values(buildTrees(c.tree, c.exec).dirs)) trees.add(d.hash)
  }
  return { n: n + trees.size + seen.size, bytes: bytes + trees.size * 90, blobs: seen }
}
const sizeOf = (repo: Pick<Repo, 'blobs'>, blobs: Iterable<string>) => {
  let n = 0
  for (const h of blobs) n += Math.ceil((repo.blobs[h]?.length ?? 0) * 0.42)
  return n
}
const kib = (n: number) => (n < 1024 ? `${n} bytes` : n < 2 ** 20 ? `${(n / 1024).toFixed(2)} KiB` : `${(n / 2 ** 20).toFixed(2)} MiB`)

// ---- clone ----

async function clone(r: Run) {
  let [quiet, depth, name, on] = [false, 0, 'origin', '']
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '--depth') depth = Number(take())
    else if (a === '-b' || a === '--branch') on = take()
    else if (a === '-o' || a === '--origin') name = take()
    else if (a === '--bare' || a === '--mirror') throw new GitError('fatal: 这里只能克隆带工作区的仓库', 128)
    else return /^(-v|--verbose|--progress|--single-branch|--no-single-branch|--recursive|--recurse-submodules|--no-tags|-l|--local)$/.test(a)
  })
  const [url, to] = rest.filter((a) => a !== '--')
  if (!url) throw new GitError('fatal: You must specify a repository to clone.\n\nusage: git clone [<options>] [--] <repo> [<dir>]', 129)
  const { vfs, opts } = r.c.sh
  const dirName = to ?? url.replace(/\/+$/, '').replace(/\.git$/, '').split(/[/:]/).pop()!
  const dir = vfs.resolve(r.cwd, dirName, opts.home)
  const st = vfs.stat(dir)
  if (st && (st.type !== 'dir' || vfs.list(dir).length)) fatal(`destination path '${dirName}' already exists and is not an empty directory.`)
  if (!quiet) r.err(`Cloning into '${dirName}'...`)
  const far = await reach(r, url)
  const { repo } = far
  if (on && !repo.branches[on] && !repo.tags[on]) throw new GitError(`warning: Could not find remote branch ${on} to clone.\nfatal: Remote branch ${on} not found in upstream ${name}`)
  const total = count(repo, [...Object.values(repo.branches), ...Object.values(repo.tags)], () => false)
  if (!quiet && total.n && !far.dir) {
    const size = total.bytes + sizeOf(repo, total.blobs)
    r.err(`remote: Enumerating objects: ${total.n}, done.`)
    await r.c.io.sleep(180)
    r.err(`remote: Counting objects: 100% (${total.n}/${total.n}), done.\nremote: Compressing objects: 100% (${Math.ceil(total.n * 0.6)}/${Math.ceil(total.n * 0.6)}), done.\nremote: Total ${total.n} (delta 0), reused ${total.n} (delta 0), pack-reused 0`)
    await r.c.io.sleep(Math.min(1500, 120 + size / 800))
    r.err(`Receiving objects: 100% (${total.n}/${total.n}), ${kib(size)} | ${(3 + (total.n % 17) / 4).toFixed(2)} MiB/s, done.`)
  }
  if (far.dir) {
    // 本机的目录：把 .git 里的对象搬过来，再按它的 HEAD 检出
    if (!quiet && depth) r.err("warning: --depth is ignored in local clones; use file:// instead.")
    await localClone(r, far, dir, on, name)
  } else {
    await cloneInto(vfs, far.path!, dir, opts.user, opts.host, { url, on: on || undefined, live: true, name })
    if (depth > 0) {
      const g = new GitDir(vfs, dir + '/.git')
      const w = await Work.open(vfs, dir, opts.home)
      const cut: string[] = []
      for (let c = w.headCommit, i = 1; c?.hash; c = w.repo.commits[c.parents[0]], i++) if (i === depth) cut.push(c.hash)
      if (cut.length) g.write('shallow', cut.join('\n') + '\n')
      for (const b of Object.keys(w.remotes)) if (b !== `${name}/${w.branch}` && b !== `${name}/HEAD`) g.setRef(`refs/remotes/${b}`, '')
    }
  }
  if (!Object.keys(repo.branches).length) r.err('warning: You appear to have cloned an empty repository.')
  else if (on && !repo.branches[on]) r.err(`Note: switching to '${repo.tags[on]}'.\n\nYou are in 'detached HEAD' state.`)
}
async function localClone(r: Run, far: Far, dir: string, on: string, name: string) {
  const { vfs, opts } = r.c.sh
  const { initDir } = await import('./work')
  const { repo } = far
  const b = on || repo.head
  const g = initDir(vfs, dir, b)
  g.write('config', `[remote "${name}"]\n\turl = ${vfs.resolve(r.cwd, far.url.replace(/^file:\/\//, ''), opts.home)}\n\tfetch = +refs/heads/*:refs/remotes/${name}/*\n`, true)
  far.take(g)
  trackRefs(g, name, repo)
  for (const [t, h] of Object.entries(repo.tags)) g.setRef('refs/tags/' + t, repo.annotated?.[t]?.hash ?? h)
  if (repo.branches[b]) {
    g.write('config', `[branch "${b}"]\n\tremote = ${name}\n\tmerge = refs/heads/${b}\n`, true)
    g.write(`refs/remotes/${name}/HEAD`, `ref: refs/remotes/${name}/${b}\n`)
    g.setRef('refs/heads/' + b, repo.branches[b])
  }
  const w = await Work.open(vfs, dir, opts.home)
  if (!w.head) return
  g.write('logs/HEAD', reflogLine('', w.head, actor(r), r.now, `clone: from ${far.url}`))
  w.files.clear()
  w.checkout(w.headCommit, 'checkout', true)
}

// ---- fetch、pull ----

/** 不写远端名字时用哪个 */
const remoteOf = (w: Work, b = w.branch) => (b && w.cfg(`branch.${b}.remote`)) || (Object.keys(w.urls).length === 1 ? Object.keys(w.urls)[0] : 'origin')
const urlFor = (w: Work, name: string, push = false) => (push && w.cfg(`remote.${name}.pushurl`)) || w.urls[name] || (parseUrl(name) || /[/.]/.test(name) ? name : fatal(`'${name}' does not appear to be a git repository\n${NOACCESS}`))

const WIDTH = 10
/** 取回一个远端。返回重新打开的仓库和 FETCH_HEAD */
async function fetchFrom(r: Run, w: Work, name: string, o: { prune?: boolean; tags?: boolean; quiet?: boolean; only?: string } = {}): Promise<{ w: Work; head: string; label: string }> {
  const named = name in w.urls
  const far = await reach(r, urlFor(w, name))
  const { repo } = far
  if (o.only && !repo.branches[o.only] && !repo.tags[o.only]) fatal(`couldn't find remote ref ${o.only}`)
  const had = new Set(Object.keys(w.repo.commits))
  const old = { ...w.repo.tags }
  const fresh = count(repo, o.only ? [repo.branches[o.only] ?? repo.tags[o.only]] : Object.values(repo.branches), (h) => had.has(h))
  if (fresh.n && !o.quiet && !far.dir) {
    r.err(`remote: Enumerating objects: ${fresh.n}, done.\nremote: Counting objects: 100% (${fresh.n}/${fresh.n}), done.\nremote: Total ${fresh.n} (delta 0), reused 0 (delta 0), pack-reused 0`)
    await r.c.io.sleep(200)
    r.err(`Unpacking objects: 100% (${fresh.n}/${fresh.n}), ${kib(fresh.bytes + sizeOf(repo, fresh.blobs))} | 512.00 KiB/s, done.`)
  }
  far.take(w.git)
  const rows: string[] = []
  const row = (flag: string, what: string, from: string, to: string, why = '') => rows.push(` ${flag} ${what.padEnd(17)} ${from.padEnd(WIDTH)} -> ${to}${why}`)
  const target = o.only ? { ...repo, branches: repo.branches[o.only] ? { [o.only]: repo.branches[o.only] } : {} } : repo
  if (named) {
    const kin = { commits: { ...w.repo.commits, ...repo.commits } } as Repo
    for (const c of trackRefs(w.git, name, target, o.prune && !o.only)) {
      const b = c.ref.slice(name.length + 1)
      if (!c.to) row('-', '[deleted]', '(none)', c.ref)
      else if (!c.from) row('*', '[new branch]', b, c.ref)
      else if (ancestors(kin, c.to).has(c.from)) row(' ', `${short(c.from)}..${short(c.to)}`, b, c.ref)
      else row('+', `${short(c.from)}...${short(c.to)}`, b, c.ref, '  (forced update)')
    }
  } else if (o.only) row('*', 'branch', o.only, 'FETCH_HEAD')
  if (named || o.tags) {
    const live = o.tags ? null : ancestors(repo, Object.values(target.branches))
    for (const [t, h] of Object.entries(repo.tags)) {
      if (old[t] || (live && !live.has(h))) continue
      w.git.setRef('refs/tags/' + t, repo.annotated?.[t]?.hash ?? h)
      row('*', '[new tag]', t, t)
    }
  }
  if (rows.length && !o.quiet) r.err(`From ${far.url.replace(/\.git$/, '')}\n${rows.join('\n')}`)
  const pick = o.only ?? (w.branch && w.cfg(`branch.${w.branch}.merge`)?.replace('refs/heads/', '')) ?? repo.head
  const head = repo.branches[pick] ?? repo.tags[pick] ?? ''
  if (head) w.git.write('FETCH_HEAD', `${head}\t\tbranch '${pick}' of ${far.url.replace(/\.git$/, '')}\n`)
  return { w: await need(r), head, label: named ? `branch '${pick}' of ${far.url.replace(/\.git$/, '')}` : `'${pick}'` }
}
async function fetch(r: Run) {
  const w = await need(r)
  let [all, prune, tags, quiet] = [false, false, false, false]
  const { rest } = new Opts(r, r.args, (a, take) => {
    if (a === '--all') all = true
    else if (a === '-p' || a === '--prune') prune = true
    else if (a === '-t' || a === '--tags') tags = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '--unshallow') w.git.drop('shallow')
    else return a === '--depth' ? void take() : /^(-v|--verbose|-f|--force|-n|--no-tags|--progress)$/.test(a)
  })
  const names = all ? Object.keys(w.urls) : [rest[0] ?? remoteOf(w)]
  if (!all && !rest[0] && !Object.keys(w.urls).length) return
  for (const n of names) {
    if (all && !quiet) r.out(`Fetching ${n}`)
    await fetchFrom(r, w, n, { prune: prune || w.cfg('fetch.prune') === 'true', tags, quiet, only: rest[1]?.split(':')[0] })
  }
}
async function pull(r: Run) {
  const w = await need(r)
  let [rebase, ff, only, quiet]: [boolean | undefined, boolean | undefined, boolean, boolean] = [undefined, undefined, false, false]
  const { rest } = new Opts(r, r.args, (a, _take, val) => {
    if (a === '-r' || a === '--rebase') rebase = val !== 'false'
    else if (a === '--no-rebase') rebase = false
    else if (a === '--ff-only') only = true
    else if (a === '--no-ff') ff = false
    else if (a === '--ff') ff = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else return /^(-v|--verbose|--autostash|--no-edit|--stat|--tags|-p|--prune)$/.test(a)
  })
  const b = w.branch
  const name = rest[0] ?? remoteOf(w)
  const only1 = rest[1]?.replace(/^refs\/heads\//, '')
  if (!only1 && !(b && w.upstream(b))) {
    if (!b) throw new GitError('You are not currently on a branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n', 1)
    if (!(name in w.urls)) urlFor(w, name)
    await fetchFrom(r, w, name, { quiet })
    throw new GitError(`There is no tracking information for the current branch.\nPlease specify which branch you want to merge with.\nSee git-pull(1) for details.\n\n    git pull <remote> <branch>\n\nIf you wish to set tracking information for this branch you can do so with:\n\n    git branch --set-upstream-to=${name}/<branch> ${b}\n`, 1)
  }
  const got = await fetchFrom(r, w, name, { quiet, only: only1 })
  const at = got.w
  if (!got.head) throw new GitError(`Your configuration specifies to merge with the ref 'refs/heads/${b}'\nfrom the remote, but no such ref was fetched.`, 1)
  const c = at.repo.commits[got.head]
  const mine = at.head ? ancestors(at.repo, at.head) : new Set<string>()
  if (mine.has(got.head)) return r.out('Already up to date.')
  const conf = at.cfg('pull.rebase')
  const both = !!at.head && !ancestors(at.repo, got.head).has(at.head)
  if (both && rebase === undefined && conf === undefined && ff === undefined && !only && at.cfg('pull.ff') === undefined)
    throw new GitError("hint: You have divergent branches and need to specify how to reconcile them.\nhint: You can do so by running one of the following commands sometime before\nhint: your next pull:\nhint:\nhint:   git config pull.rebase false  # merge\nhint:   git config pull.rebase true   # rebase\nhint:   git config pull.ff only       # fast-forward only\nhint:\nhint: You can replace \"git config\" with \"git config --global\" to set a default\nhint: preference for all repositories. You can also pass --rebase, --no-rebase,\nhint: or --ff-only on the command line to override the configured default per\nhint: invocation.\nfatal: Need to specify how to reconcile divergent branches.")
  if (both && (rebase ?? (conf !== undefined && conf !== 'false'))) {
    const { change } = await import('./change')
    return change.rebase({ ...r, name: 'rebase', args: [got.head] })
  }
  return mergeIn(r, at, c, got.head, `Merge ${got.label}${b && !/^(main|master)$/.test(b) ? ` into ${b}` : ''}`, { ff, only: only || at.cfg('pull.ff') === 'only', verb: 'pull' })
}

// ---- push ----

async function push(r: Run) {
  const w = await need(r)
  let [force, lease, up, tags, all, del, quiet, dry] = [false, false, false, false, false, false, false, false]
  const { rest } = new Opts(r, r.args, (a) => {
    if (a === '-f' || a === '--force') force = true
    else if (a === '--force-with-lease') force = lease = true
    else if (a === '-u' || a === '--set-upstream') up = true
    else if (a === '--tags') tags = true
    else if (a === '--follow-tags') tags = true
    else if (a === '--all' || a === '--branches') all = true
    else if (a === '-d' || a === '--delete') del = true
    else if (a === '-q' || a === '--quiet') quiet = true
    else if (a === '-n' || a === '--dry-run') dry = true
    else return /^(-v|--verbose|--no-verify|--progress|--porcelain|--atomic)$/.test(a)
  }, 'fudqnv')
  const b = w.branch
  const name = rest[0] ?? remoteOf(w)
  if (!rest[0] && !(name in w.urls)) fatal(`No configured push destination.\nEither specify the URL from the command-line or configure a remote repository using\n\n    git remote add <name> <url>\n\nand then push using the remote name\n\n    git push <name>\n`)
  let specs = rest.slice(1).flatMap((s, i, a) => (s === 'tag' ? [] : [a[i - 1] === 'tag' ? `refs/tags/${s}` : s]))
  if (all) specs = Object.keys(w.heads)
  if (tags) specs.push(...Object.keys(w.repo.tags).map((t) => `refs/tags/${t}`))
  if (!specs.length) {
    if (!b) fatal(`You are not currently on a branch.\nTo push the history leading to the current (detached HEAD)\nstate now, use\n\n    git push ${name} HEAD:<name-of-remote-branch>\n`)
    const to = w.upstream(b!)
    const want = to?.slice(name.length + 1)
    if (!to && !up && w.cfg('push.default') !== 'current' && w.cfg('push.autoSetupRemote') !== 'true')
      fatal(`The current branch ${b} has no upstream branch.\nTo push the current branch and set the remote as upstream, use\n\n    git push --set-upstream ${name} ${b}\n\nTo have this happen automatically for branches without a tracking\nupstream, see 'push.autoSetupRemote' in 'git help config'.\n`)
    if (to && to.startsWith(name + '/') && want !== b && w.cfg('push.default') !== 'upstream') fatal(`The upstream branch of your current branch does not match\nthe name of your current branch.  To push to the upstream branch\non the remote, use\n\n    git push ${name} HEAD:${want}\n\nTo push to the branch of the same name on the remote, use\n\n    git push ${name} HEAD\n`)
    if (!to && w.cfg('push.autoSetupRemote') === 'true') up = true
    specs = [b!]
  }
  const url = urlFor(w, name, true)
  // 先在本地核对要推的东西，再去连对面
  interface Plan { src: string; from: string; ref: string; force: boolean; tag?: string }
  const plans = specs.map((s): Plan => {
    const plus = s.startsWith('+')
    if (plus) s = s.slice(1)
    if (del) s = ':' + s
    const [src, dst] = s.includes(':') ? s.split(':') : [s, '']
    const full = (n: string, like: string) => (n.startsWith('refs/') ? n : `refs/${like}/${n}`)
    const kind = (n: string) => (n.startsWith('refs/tags/') || (!w.heads[n] && w.repo.tags[n]) ? 'tags' : 'heads')
    if (!src) return { src: '', from: '', ref: full(dst, kind(dst)), force: true }
    const at = src === 'HEAD' || src === '@' ? w.head : (w.heads[src.replace(/^refs\/heads\//, '')] ?? w.parse(src)?.commit?.hash)
    if (!at) throw new GitError(`error: src refspec ${src} does not match any\nerror: failed to push some refs to '${url}'`, 1)
    const short = src.replace(/^refs\/(heads|tags)\//, '')
    const k = kind(src)
    if (!dst && src === 'HEAD' && !b) fatal('不在分支上时要写明推到哪个分支，例如 HEAD:main')
    if (!dst && k === 'heads' && !w.heads[short] && src !== 'HEAD') throw new GitError(`error: The destination you provided is not a full refname (i.e.,\nstarting with "refs/"). Neither worked, so we gave up.\nerror: failed to push some refs to '${url}'`, 1)
    const ref = dst ? full(dst, k) : `refs/${k}/${src === 'HEAD' ? b : short}`
    return { src: src === 'HEAD' ? 'HEAD' : short, from: at, ref, force: force || plus, tag: ref.startsWith('refs/tags/') ? (Object.keys(w.repo.tags).find((t) => t === short) ?? undefined) : undefined }
  })
  const far = await reach(r, url, true)
  const { repo } = far
  const rows: string[] = []
  const moves: { plan: Plan; old: string }[] = []
  let bad = ''
  for (const p of plans) {
    const isTag = p.ref.startsWith('refs/tags/')
    const to = p.ref.replace(/^refs\/(heads|tags)\//, '')
    const old = (isTag ? repo.tags : repo.branches)[to] ?? ''
    if (!p.from) {
      if (!old) {
        r.err(`error: unable to delete '${to}': remote ref does not exist`)
        bad ||= 'missing'
      } else if (to === repo.head && !isTag) rows.push(` ! [remote rejected] ${to} (refusing to delete the current branch: ${p.ref})`), (bad ||= 'deny')
      else moves.push({ plan: p, old }), rows.push(` - [deleted]         ${to}`)
      continue
    }
    if (old === p.from) continue
    if (old && isTag && !p.force) {
      rows.push(` ! [rejected]        ${to} -> ${to} (already exists)`)
      bad ||= 'exists'
      continue
    }
    if (far.dir && !isTag && repo.head === to && old) {
      rows.push(` ! [remote rejected] ${p.src} -> ${to} (branch is currently checked out)`)
      bad ||= 'out'
      continue
    }
    const forward = old && w.repo.commits[old] && ancestors(w.repo, p.from).has(old)
    const track = w.remotes[`${name}/${to}`]
    if (old && !isTag && !forward && (!p.force || (lease && track !== old))) {
      const known = !!w.repo.commits[old]
      rows.push(` ! [rejected]        ${p.src} -> ${to} (${lease ? 'stale info' : known ? 'non-fast-forward' : 'fetch first'})`)
      bad ||= lease ? 'stale' : known ? 'behind' : 'fetch'
      continue
    }
    moves.push({ plan: p, old })
    rows.push(old ? ` ${forward ? ' ' : '+'} ${`${short(old)}${forward ? '..' : '...'}${short(p.from)}`.padEnd(17)} ${p.src} -> ${to}${forward ? '' : ' (forced update)'}` : ` * ${(isTag ? '[new tag]' : '[new branch]').padEnd(17)} ${p.src} -> ${to}`)
  }
  if (!rows.length && !bad) {
    r.err('Everything up-to-date')
    return track()
  }
  const packs: Push[] = []
  const sent = new Set<string>()
  for (const { plan } of moves) {
    const fresh = plan.from ? [...ancestors(w.repo, plan.from)].filter((h) => !repo.commits[h] && !sent.has(h)) : []
    fresh.forEach((h) => sent.add(h))
    const commits = fresh.map((h) => w.repo.commits[h])
    const blobs: Record<string, string> = {}
    for (const c of commits) for (const h of Object.values(c.tree)) if (!(h in repo.blobs) && !packs.some((k) => h in k.blobs)) blobs[h] = w.repo.blobs[h]
    packs.push({ repo: far.path ?? '', ref: plan.ref, to: plan.from, commits, blobs, ...(plan.tag && w.repo.annotated?.[plan.tag] && { tag: strip(w, plan.tag) }) })
  }
  const total = packs.reduce((n, p) => n + Object.values(p.blobs).reduce((k, t) => k + t.length, 0), 0)
  const n = packs.reduce((k, p) => k + p.commits.length + Object.keys(p.blobs).length + new Set(p.commits.flatMap((c) => Object.values(buildTrees(c.tree, c.exec).dirs).map((d) => d.hash))).size, 0)
  if (n && !quiet) {
    r.err(`Enumerating objects: ${n}, done.\nCounting objects: 100% (${n}/${n}), done.\nDelta compression using up to ${r.c.sh.opts.box?.cpus ?? 2} threads\nCompressing objects: 100% (${Math.ceil(n * 0.6)}/${Math.ceil(n * 0.6)}), done.`)
    await r.c.io.sleep(Math.min(1500, 150 + total / 200))
    r.err(`Writing objects: 100% (${n}/${n}), ${kib(Math.ceil(total * 0.42) + n * 90)} | ${kib(Math.ceil(total * 0.42) + n * 90)}/s, done.\nTotal ${n} (delta 0), reused 0 (delta 0), pack-reused 0`)
  } else if (!n && !quiet && moves.some((m) => m.plan.from)) r.err('Total 0 (delta 0), reused 0 (delta 0), pack-reused 0')
  if (far.path && total > PUSH_MAX) {
    r.err(`remote: 一次推送的内容不能超过 ${human(PUSH_MAX)}，这次有 ${human(total)}。把编译产物和大文件写进 .gitignore 再提交。\nerror: remote unpack failed: index-pack abnormal exit\nTo ${far.url}\n${moves.map((m) => ` ! [remote rejected] ${m.plan.src} -> ${m.plan.ref.replace(/^refs\/(heads|tags)\//, '')} (unpacker error)`).join('\n')}\nerror: failed to push some refs to '${far.url}'`)
    return 1
  }
  if (!dry) {
    for (const p of packs) {
      if (far.dir) {
        for (const [h, o] of w.git.loose()) far.dir.put(o.type, o.body, h)
        for (const k of w.git.packs()) far.dir.addPack(k.path, k.tips)
        far.dir.setRef(p.ref, p.tag?.hash ?? p.to)
      } else act('git.push', p)
      const to = /^refs\/heads\/(.+)$/.exec(p.ref)?.[1]
      if (to && name in w.urls) w.git.setRef(`refs/remotes/${name}/${to}`, p.to)
    }
  }
  const first = far.path && moves.find((m) => !m.old && m.plan.ref.startsWith('refs/heads/') && Object.keys(repo.branches).length)
  if (first && !quiet) {
    const to = first.plan.ref.slice(11)
    r.err(`remote: \nremote: 新分支 ${to}，要请人合并的话打开：\nremote:   https://${HOST}/${far.path}/compare/${repo.head}...${to}\nremote: `)
  }
  if (!quiet || bad) r.err(`To ${far.url}\n${rows.join('\n')}`)
  if (!bad) return track()
  r.err(`error: failed to push some refs to '${far.url}'`)
  const why: Record<string, string> = {
    behind: `Updates were rejected because the tip of your current branch is behind\nits remote counterpart. If you want to integrate the remote changes,\nuse 'git pull' before pushing again.\nSee the 'Note about fast-forwards' in 'git push --help' for details.`,
    fetch: `Updates were rejected because the remote contains work that you do not\nhave locally. This is usually caused by another repository pushing to\nthe same ref. If you want to integrate the remote changes, use\n'git pull' before pushing again.\nSee the 'Note about fast-forwards' in 'git push --help' for details.`,
    exists: 'Updates were rejected because the tag already exists in the remote.',
  }
  if (why[bad]) r.err(why[bad].split('\n').map((l) => 'hint: ' + l).join('\n'))
  if (up) track()
  return 1

  /** push -u：记下上游 */
  function track() {
    if (!up || dry || !(name in w.urls)) return
    for (const p of plans) {
      const to = /^refs\/heads\/(.+)$/.exec(p.ref)?.[1]
      const from = p.src === 'HEAD' ? b : p.src
      if (!to || !from || !w.heads[from]) continue
      trackBranch(w, from, `${name}/${to}`)
      r.out(`branch '${from}' set up to track '${name}/${to}'.`)
    }
  }
}
const strip = (w: Work, t: string) => {
  const { hash, target, tagger, date, message } = w.repo.annotated![t]
  return { hash, target, tagger, date, message }
}

// ---- remote、ls-remote ----

async function remote(r: Run) {
  const w = await need(r)
  const [verb = '', ...args] = r.args.filter((a) => a !== '-v' && a !== '--verbose')
  const has = (n: string | undefined): string => (n && n in w.urls ? n : fatal(`No such remote: '${n ?? ''}'`, 2)) as string
  if (!verb) {
    const names = Object.keys(w.urls).sort()
    if (names.length) r.out(...names.flatMap((n) => (r.args.length ? [`${n}\t${w.urls[n]} (fetch)`, `${n}\t${w.cfg(`remote.${n}.pushurl`) ?? w.urls[n]} (push)`] : [n])))
    return
  }
  if (verb === 'add') {
    const [name, url] = args.filter((a) => !a.startsWith('-'))
    if (!url) throw new GitError('usage: git remote add [<options>] <name> <url>', 129)
    if (!/^[\w][\w.-]*$/.test(name)) fatal(`'${name}' is not a valid remote name`)
    if (name in w.urls) throw new GitError(`error: remote ${name} already exists.`, 3)
    w.setCfg(`remote.${name}.url`, url)
    w.setCfg(`remote.${name}.fetch`, `+refs/heads/*:refs/remotes/${name}/*`)
    if (args.includes('-f')) await fetchFrom(r, w, name)
    return
  }
  if (verb === 'remove' || verb === 'rm') {
    const n = has(args[0])
    for (const x of parseConfig(w.git.read('config'))) if (x.key.startsWith(`remote.${n}.`) || (x.key.endsWith('.remote') && x.value === n)) w.setCfg(x.key, null)
    for (const x of parseConfig(w.git.read('config'))) if (/^branch\..+\.merge$/.test(x.key) && !w.cfg(x.key.replace(/merge$/, 'remote'))) w.setCfg(x.key, null)
    for (const k of Object.keys(w.remotes)) if (k.startsWith(n + '/')) w.git.setRef('refs/remotes/' + k, '')
    return w.git.drop('refs/remotes/' + n)
  }
  if (verb === 'rename') {
    const [a, b] = [has(args[0]), args[1]]
    if (!b) throw new GitError('usage: git remote rename [--[no-]progress] <old> <new>', 129)
    if (b in w.urls) fatal(`remote ${b} already exists.`, 3)
    const url = w.urls[a]
    for (const x of parseConfig(w.git.read('config'))) {
      if (x.key.startsWith(`remote.${a}.`)) w.setCfg(x.key, null)
      else if (/^branch\..+\.remote$/.test(x.key) && x.value === a) w.setCfg(x.key, b)
    }
    w.setCfg(`remote.${b}.url`, url)
    w.setCfg(`remote.${b}.fetch`, `+refs/heads/*:refs/remotes/${b}/*`)
    const head = w.git.read(`refs/remotes/${a}/HEAD`)
    for (const [k, h] of Object.entries(w.remotes)) if (k.startsWith(a + '/')) w.git.setRef('refs/remotes/' + k, ''), w.git.setRef(`refs/remotes/${b}/${k.slice(a.length + 1)}`, h)
    if (head) w.git.write(`refs/remotes/${b}/HEAD`, head.replace(`/${a}/`, `/${b}/`))
    return w.git.drop('refs/remotes/' + a)
  }
  if (verb === 'get-url') return r.out(w.urls[has(args[0])])
  if (verb === 'set-url') {
    const [name, url] = args.filter((a) => !a.startsWith('-'))
    if (!url) throw new GitError('usage: git remote set-url [--push] <name> <newurl> [<oldurl>]', 129)
    return w.setCfg(`remote.${has(name)}.${args.includes('--push') ? 'pushurl' : 'url'}`, url)
  }
  if (verb === 'prune') return void (await fetchFrom(r, w, has(args[0]), { prune: true }))
  if (verb === 'update') return fetch({ ...r, name: 'fetch', args: ['--all'] })
  if (verb === 'show') {
    if (!args[0]) return remote({ ...r, args: [] })
    const n = has(args[0])
    const { repo } = await reach(r, w.urls[n])
    const local = Object.keys(w.heads).filter((b) => w.cfg(`branch.${b}.remote`) === n)
    const both = Object.keys(w.heads).filter((b) => repo.branches[b])
    const stale = (b: string) => (repo.branches[b] === w.heads[b] ? 'up to date' : ancestors(w.repo, w.heads[b]).has(repo.branches[b]) ? 'fast-forwardable' : 'local out of date')
    return r.out(`* remote ${n}`, `  Fetch URL: ${w.urls[n]}`, `  Push  URL: ${w.cfg(`remote.${n}.pushurl`) ?? w.urls[n]}`, `  HEAD branch: ${repo.head}`, `  Remote branch${Object.keys(repo.branches).length > 1 ? 'es' : ''}:`, ...Object.keys(repo.branches).sort().map((b) => `    ${b} ${w.remotes[`${n}/${b}`] ? 'tracked' : `new (next fetch will store in remotes/${n})`}`), ...(local.length ? [`  Local branch${local.length > 1 ? 'es' : ''} configured for 'git pull':`, ...local.map((b) => `    ${b} merges with remote ${w.upstream(b)!.slice(n.length + 1)}`)] : []), ...(both.length ? [`  Local ref${both.length > 1 ? 's' : ''} configured for 'git push':`, ...both.map((b) => `    ${b} pushes to ${b} (${stale(b)})`)] : []))
  }
  throw new GitError(`error: unknown subcommand: \`${verb}'\nusage: git remote [-v | --verbose]\n   or: git remote add [<options>] <name> <url>\n   or: git remote rename <old> <new>\n   or: git remote remove <name>\n   or: git remote set-url <name> <newurl>`, 129)
}
async function lsRemote(r: Run) {
  const args = r.args.filter((a) => !a.startsWith('-'))
  let url = args[0]
  if (!url || !(parseUrl(url) || /[/.]/.test(url))) {
    const w = await need(r)
    const n = url ?? remoteOf(w)
    url = urlFor(w, n)
    if (!args[0]) r.err(`From ${url}`)
  }
  const { repo } = await reach(r, url)
  const heads = Object.entries(repo.branches).sort().map(([b, h]) => `${h}\trefs/heads/${b}`)
  const tags = Object.entries(repo.tags).sort().flatMap(([t, h]) => (repo.annotated?.[t] ? [`${repo.annotated[t].hash}\trefs/tags/${t}`, `${h}\trefs/tags/${t}^{}`] : [`${h}\trefs/tags/${t}`]))
  const [h, t] = [r.args.includes('--heads') || r.args.includes('--branches') || r.args.includes('-h'), r.args.includes('--tags') || r.args.includes('-t')]
  const head = repo.branches[repo.head]
  const rows = [...(!h && !t && head ? [`${head}\tHEAD`] : []), ...(h || !t ? heads : []), ...(t || !h ? tags : [])]
  if (rows.length) r.out(...rows)
}

export const remoteCmds: Record<string, Sub> = { clone, fetch, pull, push, remote, 'ls-remote': lsRemote }
