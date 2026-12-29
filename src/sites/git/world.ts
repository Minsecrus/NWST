import type { Repo } from '@/kernel/git'
import { game } from '@/kernel/store'
import { of, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import type { Hub } from './state'

/*
 * 终端也要用“现在有哪些仓库”。推送仍按 sites/freeshell/world.ts 的约定记 git.push，读的时候用
 *   import { repos } from '@/sites/git/state'
 *   const all = repos(worldNow(), await loadRepos())
 * 它在 kernel/git/hosted.ts 的 hosted 外面又补了几样只有网站知道、或者要看时间的事：
 * 改名、删除、私有、默认分支，别人这几天推的提交，还有维护者把我的合并请求合进去。
 * 写权限用 canPush(path)。
 */
declare module '@/world/ledger' {
  interface ActMap {
    'git.repo': { path: string; desc: string; from?: string; vis?: 'private' }
    'git.set': { repo: string; desc?: string; vis?: 'public' | 'private'; head?: string }
    'git.move': { repo: string; to: string }
    'git.drop': { repo: string }
    'git.issue': { repo: string; n: number; title: string; body: string }
    /** 从 from 仓库的 ref 分支合进 repo 的 base 分支 */
    'git.pull': { repo: string; n: number; title: string; body: string; base: string; from: string; ref: string }
    'git.say': { repo: string; n: number; text: string }
    'git.turn': { repo: string; n: number; open: boolean }
    'git.mark': { repo: string; n: number; title?: string; labels?: string[]; who?: string[] }
    /** 合并进自己仓库的请求 */
    'git.merge': { repo: string; n: number }
    'git.star': { repo: string; on: boolean }
    'git.watch': { repo: string; on: boolean }
    'git.follow': { user: string; on: boolean }
    /** 看过了：某一条议题的，或者到某个时刻为止的全部 */
    'git.seen': { upto?: number; repo?: string; n?: number }
    'git.key': { title: string; key: string }
    'git.unkey': { key: string }
    /** 只记末四位，全文只在生成的那一次显示 */
    'git.token': { name: string; scopes: string[]; tail: string }
    'git.untoken': { token: string }
    'git.me': { bio?: string; mail?: boolean }
  }
}
export { ME }

/** 我名下的仓库路径 */
export const MINE = `${ME.user}/`

/** 开关类的账：最后一笔说了算 */
const on = (list: { on: boolean }[], key: (a: never) => string) => {
  const m = new Map<string, boolean>()
  for (const a of list) m.set(key(a as never), a.on)
  return new Set([...m].filter(([, v]) => v).map(([k]) => k))
}
export const stars = (w: Pick<World, 'acts'>) => on(of(w, 'git.star'), (a: { repo: string }) => a.repo)
export const follows = (w: Pick<World, 'acts'>) => on(of(w, 'git.follow'), (a: { user: string }) => a.user)
/** 自己的仓库缺省就关注着 */
export function watches(w: Pick<World, 'acts'>, repo: string) {
  return of(w, 'git.watch').filter((a) => a.repo === repo).at(-1)?.on ?? repo.startsWith(MINE)
}
export const keys = (w: Pick<World, 'acts'>) => {
  const gone = new Set(of(w, 'git.unkey').map((a) => a.key))
  return of(w, 'git.key').filter((k) => !gone.has(k.id))
}
export const tokens = (w: Pick<World, 'acts'>) => {
  const gone = new Set(of(w, 'git.untoken').map((a) => a.token))
  return of(w, 'git.token').filter((k) => !gone.has(k.id))
}
export const bio = (w: Pick<World, 'acts'>) => of(w, 'git.me').filter((a) => a.bio !== undefined).at(-1)?.bio ?? ''
export const wantsMail = (w: Pick<World, 'acts'>) => of(w, 'git.me').filter((a) => a.mail !== undefined).at(-1)?.mail ?? true

/**
 * 谁回了我、合没合，要拿仓库内容才推得出来，而仓库数据不进首屏。
 * 所以只有我在 CourseGit 上开过口才去加载，载好以后动一下 acts 的引用，让看着流水账的地方重算。
 */
type Engine = (w: World) => Hub
let engine: Engine | null = null
let loading: Promise<void> | null = null
export const warm = () =>
  (loading ??= Promise.all([import('./state'), import('./data/past'), import('@/kernel/git')]).then(async ([s, past, g]) => {
    const base = await g.loadRepos()
    engine = (w) => s.play(w, base, past.PAST)
    game().set({ acts: [...game().acts] })
  }))
/** 我提的、合进某个组织的请求。协会拿它算来过几次 */
export function landed(w: World, owner: string): { repo: string; n: number; title: string; at: number }[] {
  if (!w.acts.some((a) => a.k === 'git.pull' && String(a.repo).startsWith(owner))) return []
  if (!engine) return void warm(), []
  return Object.values(engine(w).threads).flat()
    .filter((t) => t.pull && t.by === ME.user && t.state === 'merged' && t.repo.startsWith(owner))
    .map((t) => ({ repo: t.repo, n: t.n, title: t.title, at: t.items.find((i) => i.t === 'merge')!.at }))
}

const letters = (hub: Hub): Mail[] =>
  hub.notes
    .filter((n) => n.mail)
    .map((n) => ({
      id: 'git.' + n.id,
      at: n.at + 1,
      from: addr(`${n.name}（CourseGit）`, 'coursegit@lug.nwst.edu.cn'),
      to: ME.mail,
      subject: `[${n.repo}] ${n.title}（#${n.n}）`,
      body: `${n.what}\n\n[在 CourseGit 上查看](git.lug.nwst.edu.cn/${n.repo}/${n.pull ? 'pull' : 'issues'}/${n.n})`,
    }))

export type { Repo }
export default {
  mails(w) {
    if (!w.acts.some((a) => a.k === 'git.issue' || a.k === 'git.pull' || a.k === 'git.say' || a.k === 'git.push' || a.k === 'git.repo')) return []
    if (!engine) return void warm(), []
    return letters(engine(w))
  },
  answer(m) {
    if (!/^coursegit@lug\.nwst\.edu\.cn$/.test(m.to)) return undefined
    return [{ id: 're.' + m.id, at: m.at + 1, from: addr('CourseGit', 'coursegit@lug.nwst.edu.cn'), to: ME.mail, re: m.id, subject: `回复：${m.subject}`, body: '这个地址只发通知，不收信。要回复，打开通知里的链接，在页面上写。' }]
  },
  async pages() {
    const [{ loadRepos }, { SECRET }] = await Promise.all([import('@/kernel/git'), import('./state')])
    return (await loadRepos())
      .filter((r) => !SECRET.includes(r.path))
      .map((r) => {
        const tree = r.commits[r.branches[r.head]].tree
        return { title: r.path, url: 'git.lug.nwst.edu.cn/' + r.path, text: `${r.desc}。${(r.blobs[tree['README.md']] ?? '').replace(/[#*`|>\n]+/g, ' ').slice(0, 1500)}` }
      })
  },
} satisfies Part
