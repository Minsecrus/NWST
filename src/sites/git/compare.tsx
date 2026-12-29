import { useMemo, useState } from 'react'
import { log, subject, type Repo } from '@/kernel/git'
import { A, useSite, useTitle } from '@/kernel/site'
import { act } from '@/world/ledger'
import { RepoHead } from './code'
import { nextNo, useHub, visible } from './hub'
import { between, joined, mergeBase, mergeTrees } from './merge'
import { changedLines, Changes, minute } from './parts'
import { canPush } from './state'
import { MINE } from './world'

/** 地址里的一头：main、一串哈希，或者 xz_lu/仓库:分支 */
function side(repos: Repo[], here: Repo, text: string): { repo: Repo; ref: string; hash: string } | null {
  const cut = text.lastIndexOf(':')
  const repo = cut < 0 ? here : repos.find((r) => r.path === text.slice(0, cut))
  const ref = text.slice(cut + 1)
  if (!repo) return null
  const hash = repo.branches[ref] ?? repo.tags[ref] ?? Object.keys(repo.commits).find((h) => /^[0-9a-f]{7,40}$/.test(ref) && h.startsWith(ref))
  return hash ? { repo, ref, hash } : null
}

export function Compare({ repo, spec }: { repo: Repo; spec: string }) {
  const hub = useHub()
  const { go } = useSite()
  // 自己派生的那几份，和它派生来的那一份，都能拿来比
  const origin = hub.meta[repo.path]?.from
  const kin = hub.repos.filter((r) => visible(hub, r) && (r.path === repo.path || (r.path.startsWith(MINE) && hub.meta[r.path]?.from === repo.path) || r.path === origin))
  const [a = repo.head, b = ''] = spec.split('...')
  const base = side(hub.repos, repo, a)
  const head = b ? side(hub.repos, repo, b) : null
  const names = (r: Repo) => Object.keys({ ...r.branches, ...r.tags }).sort().map((n) => (r === repo ? n : `${r.path}:${n}`))
  const pick = (label: string, value: string, to: (v: string) => string) => (
    <select aria-label={label} value={value} onChange={(e) => go(`/${repo.path}/compare/${to(e.target.value)}`)}>
      {!kin.some((r) => names(r).includes(value)) && <option value={value}>{value ? value.slice(0, 10) : '选一个'}</option>}
      {kin.map((r) => <optgroup key={r.path} label={r.path}>{names(r).map((n) => <option key={n}>{n}</option>)}</optgroup>)}
    </select>
  )
  useTitle(b ? `${a}...${b}` : '比较')
  const open = head && (hub.threads[base?.repo.path ?? ''] ?? []).find((t) => t.pull && t.state === 'open' && t.from === head.repo.path && t.ref === head.ref)
  return (
    <>
      <RepoHead repo={repo} tab="compare" />
      <div className="git-bar git-pair">
        {pick('基准', a, (v) => `${v}...${b}`)}
        <span>←</span>
        {pick('要比较的', b, (v) => `${a}...${v}`)}
      </div>
      {!base || (b && !head) ? <p>没有这个分支或提交。</p> : !head ? null : (
        <Between key={a + b} base={base} head={head} open={open || undefined} />
      )}
    </>
  )
}

type Side = NonNullable<ReturnType<typeof side>>
function Between({ base, head, open }: { base: Side; head: Side; open?: { n: number; title: string } }) {
  const j = useMemo(() => joined(base.repo, head.repo), [base.repo, head.repo])
  const from = mergeBase(j, base.hash, head.hash)
  const commits = useMemo(() => log(j, head.hash, { not: [base.hash] }), [j, base.hash, head.hash])
  const files = useMemo(() => between(j, base.hash, head.hash), [j, base.hash, head.hash])
  const clash = useMemo(() => mergeTrees(j, base.hash, head.hash).conflicts, [j, base.hash, head.hash])
  const branches = base.ref in base.repo.branches && head.ref in head.repo.branches
  if (!commits.length) return <p>{head.ref} 上没有 {base.ref} 还没有的提交。</p>
  return (
    <>
      {open ? <p>已经有一个请求了：<A href={`/${base.repo.path}/pull/${open.n}`}>{open.title}</A></p>
        : branches && canPush(head.repo.path) && <Propose base={base} head={head} title={commits.length === 1 ? subject(commits[0]) : ''} />}
      {clash.length > 0 && <p className="git-warn">不能自动合并，{clash.join('、')} 两边都改了。</p>}
      {!from && <p className="git-warn">这两个分支没有共同的历史。</p>}
      <table className="git-commits">
        <tbody>
          {commits.map((c) => (
            <tr key={c.hash}>
              <td><A href={`/${head.repo.path}/commit/${c.hash}`}>{subject(c)}</A></td>
              <td>{c.author.name}</td>
              <td>{minute(c)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <Changes repo={j} files={files} shot={{ title: `比较 ${base.ref}...${head.ref}`, lines: changedLines(files).slice(0, 12) }} linkOf={(f) => (f.to ? `/${head.repo.path}/src/${head.ref}/${f.path}` : undefined)} />
    </>
  )
}

function Propose({ base, head, title: init }: { base: Side; head: Side; title: string }) {
  const hub = useHub()
  const { go } = useSite()
  const [title, setTitle] = useState(init)
  const [body, setBody] = useState('')
  const n = nextNo(hub, base.repo.path)
  return (
    <form
      className="git-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        act('git.pull', { repo: base.repo.path, n, title: title.trim(), body: body.trim(), base: base.ref, from: head.repo.path, ref: head.ref })
        go(`/${base.repo.path}/pull/${n}`)
      }}
    >
      <input type="text" aria-label="标题" placeholder="标题，写清楚改了什么" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea aria-label="说明" placeholder="为什么要改（可以不写）" value={body} onChange={(e) => setBody(e.target.value)} />
      <button className="btn" disabled={!title.trim()}>提交合并请求</button>
    </form>
  )
}
