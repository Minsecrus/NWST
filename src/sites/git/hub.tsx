import { createContext, use, useContext, useState, type ReactNode } from 'react'
import { loadRepos, resolveRef, short, type Repo } from '@/kernel/git'
import { A } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { PAST } from './data/past'
import { Markdown } from './markdown'
import { nameOf, ORGS, PEOPLE } from './people'
import { canPush, play, type Hub } from './state'
import type { Thread } from './threads'
import { ME, stars, watches } from './world'

const Ctx = createContext<Hub | null>(null)
export function HubProvider({ children }: { children: ReactNode }) {
  const w = useWorld()
  const base = use(loadRepos())
  return <Ctx.Provider value={play(w, base, PAST)}>{children}</Ctx.Provider>
}
export const useHub = () => useContext(Ctx)!

/** 这个仓库里已有的议题，新的在前 */
export const threadsOf = (hub: Hub, repo: string): Thread[] => [...(hub.threads[repo] ?? [])].sort((a, b) => b.n - a.n)
export const nextNo = (hub: Hub, repo: string) => Math.max(0, ...(hub.threads[repo] ?? []).map((t) => t.n)) + 1
export const threadHref = (t: Pick<Thread, 'repo' | 'n' | 'pull'>) => `/${t.repo}/${t.pull ? 'pull' : 'issues'}/${t.n}`
export const stateText = (t: Thread) => ({ open: '开着', closed: '已关闭', merged: '已合并' })[t.state]

export const User = ({ id }: { id: string }) => (id in PEOPLE || id in ORGS ? <A href={'/' + id} title={nameOf(id)}>{id}</A> : <span>{id}</span>)
export const When = ({ at }: { at: number }) => <time>{stamp(at)}</time>

/** 议题、评论里的正文：#3、@谁、提交哈希、别的仓库的 所有者/仓库#3 都变成链接 */
export function Talk({ repo, text }: { repo: string; text: string }) {
  const hub = useHub()
  const r = hub.repos.find((x) => x.path === repo)
  const auto = (s: string): ReactNode =>
    s.split(/((?:[\w.-]+\/[\w.-]+)?#\d+\b|@[\w-]+|\b[0-9a-f]{7,40}\b)/).map((x, i) => {
      if (i % 2 === 0) return x
      if (x[0] === '@') return x.slice(1) in PEOPLE ? <A key={i} href={'/' + x.slice(1)}>{x}</A> : x
      if (x.includes('#')) {
        const [where, n] = x.split('#')
        const t = hub.threads[where || repo]?.find((y) => y.n === Number(n))
        return t ? <A key={i} href={threadHref(t)} title={t.title}>{x}</A> : x
      }
      const h = r && resolveRef(r, x)
      return h ? <A key={i} className="mono" href={`/${repo}/commit/${h}`}>{short(h)}</A> : x
    })
  return <Markdown text={text} auto={auto} link={(to) => (/^[/?#]|^https?:|^[\w-]+(\.[\w-]+)+(\/|$)/.test(to) ? to : `/${repo}/src/${r?.head ?? 'main'}/${to}`)} />
}

/** 星标、关注、派生 */
export function RepoActions({ repo }: { repo: Repo }) {
  const w = useWorld()
  const hub = useHub()
  const starred = stars(w).has(repo.path)
  const watching = watches(w, repo.path)
  const mine = canPush(repo.path)
  const copy = Object.entries(hub.meta).find(([p, m]) => m.from === repo.path && canPush(p))?.[0]
  return (
    <span className="git-acts">
      <button className="btn plain" onClick={() => act('git.star', { repo: repo.path, on: !starred })}>{starred ? '取消星标' : '星标'}</button>
      <button className="btn plain" onClick={() => act('git.watch', { repo: repo.path, on: !watching })}>{watching ? '取消关注' : '关注'}</button>
      {!mine && (copy ? <A href={'/' + copy}>我的派生</A> : <A href={`/${repo.path}/fork`}>派生</A>)}
    </span>
  )
}

/** 就地确认：第一下变成“确定”，点别处就算了 */
export function Sure({ label, sure, onYes, className = 'btn plain' }: { label: string; sure: string; onYes(): void; className?: string }) {
  const [on, setOn] = useState(false)
  return (
    <button className={className} onBlur={() => setOn(false)} onClick={() => (on ? (setOn(false), onYes()) : setOn(true))}>
      {on ? sure : label}
    </button>
  )
}

/** 我能不能看见它：公开的，或者是我自己的 */
export const visible = (hub: Hub, r: Repo) => hub.meta[r.path]?.vis !== 'private' || canPush(r.path)
export { ME }
