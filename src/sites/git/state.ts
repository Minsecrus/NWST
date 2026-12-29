import { ancestors, diffTrees, findRepo, log, subject, type Commit, type Repo } from '@/kernel/git'
import { hosted, seal, type Push } from '@/kernel/git/hosted'
import { hashObject, isExec } from '@/kernel/git/object'
import type { RawAct } from '@/kernel/types'
import { of, type Act, type Kind, type World } from '@/world/ledger'
import { clockOf, stamp } from '@/world/time'
import { LATER, type Later } from './data/later'
import { lint } from './lint'
import { joined, mergeBase, mergeTrees } from './merge'
import { nameOf, PEOPLE, userOf } from './people'
import { homework, leak, review, topicOf, voiceOf, type Change } from './rules'
import { add, start, type Item, type Thread } from './threads'
import { ME, MINE } from './world'

/** 推进主线的仓库，校内搜索不收 */
export const SECRET = ['cy_ops/cs1002a-lab']

export interface Meta {
  vis: 'public' | 'private'
  /** 派生自谁 */
  from?: string
  /** 建好的时刻 */
  at: number
}
/** 别人对我说的话、对我的东西做的事 */
export interface Note {
  id: string
  at: number
  by: string
  name: string
  repo: string
  n: number
  title: string
  pull: boolean
  what: string
  /** 当时开着邮件通知 */
  mail: boolean
  seen: boolean
}
/** 动态里的一条 */
export interface Event {
  id: string
  at: number
  by: string
  repo: string
  t: 'push' | 'tag' | 'new' | 'fork' | 'issue' | 'pull' | 'merge' | 'close' | 'star'
  text: string
  n?: number
  hash?: string
}
export interface Hub {
  repos: Repo[]
  meta: Record<string, Meta>
  threads: Record<string, Thread[]>
  notes: Note[]
  events: Event[]
  /** 改过名的仓库：旧路径 → 新路径 */
  moved: Record<string, string>
}

/** 所有人看得到、加上我自己名下的 */
export const canPush = (path: string) => path.startsWith(MINE)
export const iso = (clock: number, sec = 0) => `${stamp(clock).replace(' ', 'T')}:${String(sec % 60).padStart(2, '0')}+08:00`
const clockIso = (date: string) => Math.floor((Date.parse(date) - Date.parse('2026-09-21T00:00:00+08:00')) / 60000)

const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)
/** 同学什么时候回：过一阵子，半夜的话等第二天醒了 */
export function awake(at: number, [lo, hi]: [number, number], key: string) {
  const c = at + lo + (hash(key) % (hi - lo + 1))
  const t = ((c % 1440) + 1440) % 1440
  return t > 50 && t < 560 ? c - t + 560 + (hash(key + 'z') % 70) : c
}

const GIT = (k: string) => k.startsWith('git.')
let memo: { base: Repo[]; past: Thread[]; key: string; from: number; till: number; hub: Hub } | null = null

/**
 * 把流水账和时间一起往前放一遍：我做的事、别人这周做的事、维护者的回应，按发生先后排着来。
 * 同一段账、中间没有新的事到点时，返回同一个对象。
 */
export function play(w: Pick<World, 'acts' | 'clock'>, base: Repo[], past: Thread[] = []): Hub {
  const acts = (w.acts as RawAct[]).filter((a) => GIT(a.k))
  const key = acts.map((a) => a.id).join()
  if (memo && memo.base === base && memo.past === past && memo.key === key && w.clock >= memo.from && w.clock < memo.till) return memo.hub
  const p = new Player(base, past)
  for (const a of acts) {
    p.until(a.at)
    p.take(a as unknown as Act)
  }
  p.until(w.clock)
  const hub = p.hub()
  memo = { base, past, key, from: w.clock, till: p.next, hub }
  return hub
}
/** 只要仓库列表。终端用这个 */
export const repos = (w: Pick<World, 'acts' | 'clock'>, base: Repo[]) => play(w, base).repos

const START = clockOf('2026-09-21 09:40')

class Player {
  /** 交给 hosted 的账：建仓库和推送，含替别人补上的 */
  private run: RawAct[] = []
  private all: Repo[]
  private meta: Record<string, Meta> = {}
  private threads: Record<string, Thread[]> = {}
  private notes: Note[] = []
  private events: Event[] = []
  private moved: Record<string, string> = {}
  private heads: Record<string, string> = {}
  private descs: Record<string, string> = {}
  private queue: { at: number; tag: string; go(): void }[] = []
  private seen = -Infinity
  private mail = true
  private watch: Record<string, boolean> = {}
  private seq = 0

  constructor(
    private base: Repo[],
    past: Thread[],
  ) {
    this.all = base
    for (const r of base) this.meta[r.path] = { vis: 'public', at: Math.min(...Object.values(r.commits).map((c) => clockIso(c.date))) }
    for (const l of LATER) this.plan(clockOf(l.at), '', () => this.later(l))
    for (const t of past) {
      const copy: Thread = { ...t, labels: t.labels, items: [], state: 'open', landed: undefined }
      const put = () => {
        const list = (this.threads[t.repo] ??= [])
        copy.n ||= Math.max(0, ...list.map((x) => x.n)) + 1
        list.push(copy)
        if (t.at > START) this.tell({ id: `new.${t.repo}.${t.at}`, at: t.at, by: t.by }, copy, t.body)
      }
      if (t.at <= START) put()
      else this.plan(t.at, '', put)
      for (const i of t.items) {
        const go = () => {
          add(copy, i)
          if (i.at > START && i.t === 'say') this.tell({ id: i.id, at: i.at, by: i.by }, copy, i.text)
        }
        if (i.at <= START) go()
        else this.plan(i.at, '', go)
      }
    }
  }

  // ————— 时间

  private plan(at: number, tag: string, go: () => void) {
    this.queue.push({ at, tag, go })
    this.queue.sort((a, b) => a.at - b.at)
  }
  private cancel(tag: string) {
    this.queue = this.queue.filter((q) => q.tag !== tag)
  }
  /** 把到点的事都办了 */
  until(clock: number) {
    while (this.queue.length && this.queue[0].at <= clock) {
      const q = this.queue.shift()!
      this.now = q.at
      q.go()
    }
  }
  get next() {
    return this.queue[0]?.at ?? Infinity
  }

  // ————— 仓库

  private refresh() {
    this.all = hosted(this.base, this.run)
  }
  private repo = (path: string): Repo | undefined => findRepo(this.all, path)
  private real = (path: string): string => (this.moved[path] ? this.real(this.moved[path]) : path)
  private push(p: Push, at: number) {
    this.run = [...this.run, { ...p, k: 'git.push', id: 's' + this.seq++, at }]
    this.refresh()
  }
  private headOf = (r: Repo) => (this.heads[r.path] && r.branches[this.heads[r.path]] ? this.heads[r.path] : r.head)

  /** 别人往自己的仓库里推了一次 */
  private later(l: Later) {
    const r = this.repo(l.repo)!
    const at = clockOf(l.at)
    const tip = r.branches[r.head]
    const tree = { ...r.commits[tip].tree }
    const blobs: Record<string, string> = {}
    for (const [path, v] of Object.entries(l.files)) {
      let text = typeof v === 'string' ? v : (r.blobs[tree[path]] ?? '')
      if (typeof v !== 'string')
        for (const [a, b] of v) {
          if (text.split(a).length !== 2) return
          text = text.replace(a, () => b)
        }
      const h = hashObject('blob', text)
      blobs[h] = text
      tree[path] = h
    }
    const c = seal({ parents: [tip], author: { name: l.who[0], email: `${l.who[1]}@mail.nwst.edu.cn` }, date: iso(at, 31), message: l.message, tree, exec: Object.keys(tree).filter((p) => isExec(r.commits[tip], p)).sort() })
    this.push({ repo: r.path, ref: 'refs/heads/' + r.head, to: c.hash, commits: [c], blobs }, at)
    this.events.push({ id: c.hash, at, by: l.who[1], repo: r.path, t: 'push', text: l.message.split('\n')[0], hash: c.hash })
  }

  /** 把一个请求合进去。冲突时什么都不做，返回 false */
  private land(t: Thread, by: string, at: number): boolean {
    const target = this.repo(t.repo)
    const source = this.repo(t.from!) ?? target
    const ours = target?.branches[t.base!]
    if (!target || !source || !ours || !t.tip) return false
    const j = joined(target, source)
    if (!j.commits[t.tip]) return false
    const m = mergeTrees(j, ours, t.tip)
    if (m.conflicts.length) return false
    const blobs: Record<string, string> = {}
    const tree = { ...m.tree }
    for (const [p, text] of Object.entries(m.texts)) blobs[(tree[p] = hashObject('blob', text))] = text
    const person = by === ME.user ? ME.name : nameOf(by)
    const c = seal({
      parents: [ours, t.tip],
      author: { name: person, email: `${by}@mail.nwst.edu.cn` },
      date: iso(at, 40),
      message: `Merge pull request #${t.n} from ${t.from === t.repo ? '' : t.from!.split('/')[0] + '/'}${t.ref}\n\n${t.title}`,
      tree: Object.fromEntries(Object.entries(tree).sort(([a], [b]) => (a < b ? -1 : 1))),
      exec: Object.keys(tree).filter((p) => isExec(j.commits[ours], p) || isExec(j.commits[t.tip!], p)).sort(),
    })
    const fresh = [...ancestors(j, t.tip)].filter((h) => !target.commits[h]).map((h) => j.commits[h])
    for (const x of fresh) for (const h of Object.values(x.tree)) if (!target.blobs[h]) blobs[h] = j.blobs[h]
    this.push({ repo: t.repo, ref: 'refs/heads/' + t.base, to: c.hash, commits: [...fresh, c], blobs }, at)
    this.item(t, { by, at, t: 'merge', text: c.hash })
    this.events.push({ id: c.hash, at, by, repo: t.repo, t: 'merge', text: t.title, n: t.n, hash: c.hash })
    return true
  }

  // ————— 说话

  private item(t: Thread, i: Omit<Item, 'id'>, id = `${t.repo}#${t.n}.${t.items.length}`) {
    add(t, { ...i, id })
    if (i.by !== ME.user) this.tell({ id, at: i.at, by: i.by }, t, i.t === 'say' ? i.text : i.t === 'merge' ? '合并了这个请求。' : i.t === 'close' ? '关闭了。' : i.t === 'open' ? '重新打开了。' : '')
  }
  /** 和我有关的才通知 */
  private tell(i: { id: string; at: number; by: string }, t: Thread, what: string) {
    if (!what || i.by === ME.user) return
    const mine = t.by === ME.user || t.items.some((x) => x.by === ME.user) || t.who.includes(ME.user) || new RegExp(`@${ME.user}\\b`).test(what)
    if (!mine && !(this.watch[t.repo] ?? canPush(t.repo))) return
    this.notes.push({ id: i.id, at: i.at, by: i.by, name: nameOf(i.by), repo: t.repo, n: t.n, title: t.title, pull: t.pull, what, mail: this.mail, seen: false })
  }
  private thread = (repo: string, n: number) => this.threads[this.real(repo)]?.find((t) => t.n === n)

  /** 维护者看议题 */
  private answer(t: Thread, a: { id: string; at: number }, said: string) {
    const v = voiceOf(t.repo)
    const tag = `${t.repo}#${t.n}`
    if (!v || t.state === 'merged') return
    this.cancel(tag)
    const spoke = new Set(t.items.filter((i) => i.by === v.by).map((i) => i.text))
    const say = (text: string, end = false) =>
      this.plan(awake(a.at, v.wait, a.id), tag, () => {
        const at = this.now
        const other = /^@(\w+)\s*/.exec(text)
        const by = other && PEOPLE[other[1]] && voicePerson(other[1]) ? other[1] : v.by
        this.item(t, { by, at, t: 'say', text: by === v.by ? text : text.slice(other![0].length) })
        if (end && t.state === 'open') this.item(t, { by, at, t: 'close', text: '' })
      })
    if (/^(谢谢|好的|好|收到|明白了?|懂了|解决了|可以了|ok|thanks?|感谢)[，。,.!！~～\s]*/i.test(said) && said.length < 14) {
      if (t.by === ME.user && t.state === 'open' && t.items.some((i) => i.by !== ME.user)) say(v.bye, true)
      return
    }
    const hit = topicOf(v, said)
    if (hit && !spoke.has(hit.text)) return say(hit.text, hit.end && t.by === ME.user)
    // 在别人的议题下面插一句，没说到点子上就不一定有人接
    if (t.by !== ME.user) return
    const rich = said.replace(/\s/g, '').length >= 24
    const line = rich ? v.full : v.vague
    if (!spoke.has(line) && !spoke.has(v.full)) say(line)
  }
  private now = 0

  /** 维护者看合并请求 */
  private look(t: Thread, a: { id: string; at: number }) {
    const v = voiceOf(t.repo)
    const tag = `${t.repo}#${t.n}`
    if (!v || t.state !== 'open') return
    this.cancel(tag)
    this.plan(awake(a.at, v.wait, a.id), tag, () => {
      const at = this.now
      const target = this.repo(t.repo)
      const source = this.repo(t.from!)
      if (!target || !t.tip) return
      const j = source ? joined(target, source) : target
      if (!j.commits[t.tip] || !target.branches[t.base!]) return
      const text = (h?: string) => (h ? (j.blobs[h] ?? '') : null)
      const old = j.commits[t.root ?? '']?.tree ?? {}
      const now = j.commits[t.tip].tree
      const changes: Change[] = diffTrees(j, old, now).map((d) => ({
        path: d.path, before: text(old[d.path]), after: text(now[d.path]),
        plus: d.hunks.flatMap((h) => h.lines.filter((l) => l.op === '+').map((l) => l.text)),
        minus: d.hunks.flatMap((h) => h.lines.filter((l) => l.op === '-').map((l) => l.text)),
      }))
      const mine = t.items.filter((i) => i.by === ME.user && i.t === 'say').map((i) => i.text)
      const r = review(v, {
        repo: t.repo, title: t.title, body: t.body, changes, said: mine,
        conflicts: mergeTrees(j, target.branches[t.base!], t.tip).conflicts,
        asked: t.items.filter((i) => i.by === v.by).length,
        read: (p) => text(now[p]), lint,
        open: new Map((this.threads[t.repo] ?? []).filter((x) => x.state === 'open').map((x) => [x.title, x.n])),
      })
      if (r.then === 'wait' && t.items.some((i) => i.by === v.by && i.text === r.text)) return
      this.item(t, { by: v.by, at, t: 'say', text: r.text })
      if (r.then === 'close') this.item(t, { by: v.by, at: at + 1, t: 'close', text: '' })
      if (r.then !== 'merge') return
      this.plan(at + 2 + (hash(a.id) % 6), tag, () => {
        if (t.state !== 'open' || !this.land(t, v.by, this.now)) return
        for (const n of r.fixes ?? []) {
          const x = this.thread(t.repo, n)
          if (x?.state !== 'open') continue
          this.item(x, { by: v.by, at: this.now, t: 'say', text: `#${t.n} 里改好了。` })
          this.item(x, { by: v.by, at: this.now, t: 'close', text: '' })
        }
      })
    })
  }

  /** 公开仓库里出现了密钥，或者像是作业答案：站长会来开议题 */
  private inspect(path: string, a: { id: string; at: number }) {
    const r = this.repo(path)
    if (!r || this.meta[path]?.vis === 'private') return
    const tip = r.commits[r.branches[this.headOf(r)]]
    if (!tip) return
    // 派生来的内容不是我写的，不查
    const from = this.meta[path].from ? this.repo(this.meta[path].from!) : undefined
    const files = Object.entries(tip.tree).filter(([, h]) => !from?.blobs[h])
    const found = files.map(([p, h]) => ({ p, l: leak(r.blobs[h] ?? '') })).find((x) => x.l)
    const list = (this.threads[path] ??= [])
    const old = list.find((t) => t.by === 'shiyu' && t.state === 'open' && t.title.startsWith('先去作废'))
    if (old && !found) {
      this.cancel('leak' + path)
      this.plan(awake(a.at, [12, 40], a.id), 'leak' + path, () => {
        if (old.state !== 'open') return
        const bad = log(r, tip.hash).find((c) => Object.values(c.tree).some((h) => leak(r.blobs[h] ?? '')))
        this.item(old, { by: 'shiyu', at: this.now, t: 'say', text: `现在这一版没有了，但是 ${bad ? bad.hash.slice(0, 7) + ' 那次' : '之前的'}提交里还能看到，别人克隆过的那份也还在。\n\n所以关键还是作废。作废了，历史里那串字就只是一串字，不用急着改历史。` })
        this.item(old, { by: 'shiyu', at: this.now, t: 'close', text: '' })
      })
      return
    }
    if (found && !old)
      this.open(path, a, 'leak' + path, [8, 35], '先去作废：' + `${found.p} 里有${found.l!.what}`, `[${found.p}](/${path}/src/${this.headOf(r)}/${found.p}) 第 ${found.l!.line} 行。这个仓库是公开的，推上来的那一刻起就当全世界都知道了。\n\n1. 现在就去改掉或者作废它，这一步最要紧，别的都可以等。\n2. 换到环境变量或者一个写进 \`.gitignore\` 的文件里。\n3. 再推一版。历史里还会有，作废了就没关系。\n\n每学期都有几个人中，不丢人。`)
    if (!found && homework(`${path} ${r.desc} ${files.map(([p]) => p).join(' ')}`) && !list.some((t) => t.title.startsWith('这个学期')))
      this.open(path, a, 'hw' + path, [60, 300], '这个学期还没截止的作业，先设成私有', '看名字像是作业答案。截止以前放出来，助教查重会把你和抄的人一起算进去，说不清谁先写的。\n\n在“设置”里改成私有就行，考完再公开。如果是我看错了，直接关掉这条。')
  }
  private open(path: string, a: { id: string; at: number }, tag: string, wait: [number, number], title: string, body: string) {
    if (this.queue.some((q) => q.tag === tag)) return
    this.plan(awake(a.at, wait, a.id), tag, () => {
      const here = this.real(path)
      if (!this.repo(here) || this.meta[here]?.vis === 'private') return
      const list = (this.threads[here] ??= [])
      const t = start({ repo: here, n: Math.max(0, ...list.map((x) => x.n)) + 1, pull: false, title, by: 'shiyu', at: this.now, body })
      list.push(t)
      this.tell({ id: `new.${here}#${t.n}`, at: this.now, by: 'shiyu' }, t, body)
    })
  }

  // ————— 我做的事

  take(a: Act) {
    this.now = a.at
    if (!GIT(a.k)) return
    ;(this[a.k as keyof this] as unknown as (a: Act) => void | undefined)?.call(this, a)
  }
  'git.repo'(a: Act<'git.repo'>) {
    if (this.repo(a.path) || !canPush(a.path)) return
    this.run = [...this.run, a as unknown as RawAct]
    this.refresh()
    delete this.moved[a.path]
    this.meta[a.path] = { vis: a.vis ?? 'public', from: a.from, at: a.at }
    this.events.push({ id: a.id, at: a.at, by: ME.user, repo: a.path, t: a.from ? 'fork' : 'new', text: a.from ?? a.desc })
  }
  'git.push'(a: Act<'git.push'>) {
    const path = this.real(a.repo)
    if (!canPush(path)) return
    const had = this.repo(path)
    // 终端里直接推到一个还没有的名字：建好，先设成私有
    this.meta[path] ??= { vis: 'private', at: a.at }
    const [, kind, name] = /^refs\/(heads|tags)\/(.+)$/.exec(a.ref) ?? []
    if (!name) return
    const before = had?.branches[name]
    this.push({ repo: path, ref: a.ref, to: a.to, commits: a.commits, blobs: a.blobs, tag: a.tag }, a.at)
    if (!had) this.events.push({ id: a.id + '.new', at: a.at, by: ME.user, repo: path, t: 'new', text: '' })
    if (!a.to) return
    const r = this.repo(path)!
    this.events.push({ id: a.id, at: a.at, by: ME.user, repo: path, t: kind === 'tags' ? 'tag' : 'push', text: kind === 'tags' ? name : subject(r.commits[a.to]), hash: a.to })
    if (kind === 'tags') return
    for (const list of Object.values(this.threads))
      for (const t of list)
        if (t.pull && t.state === 'open' && t.from === path && t.ref === name && t.tip !== a.to) {
          t.tip = a.to
          const target = this.repo(t.repo)
          if (target) t.root = mergeBase(joined(target, r), target.branches[t.base!], a.to) ?? undefined
          this.item(t, { by: ME.user, at: a.at, t: 'push', text: `${before ?? ''} ${a.to}` })
          this.look(t, a)
        }
    this.inspect(path, a)
  }
  'git.set'(a: Act<'git.set'>) {
    const path = this.real(a.repo)
    if (!this.meta[path] || !canPush(path)) return
    if (a.desc !== undefined) this.descs[path] = a.desc
    if (a.head) this.heads[path] = a.head
    if (a.vis) {
      this.meta[path] = { ...this.meta[path], vis: a.vis }
      if (a.vis === 'public') this.inspect(path, a)
      else {
        // 设成私有以后，关于作业的那条就了了
        const t = this.threads[path]?.find((x) => x.by === 'shiyu' && x.state === 'open' && x.title.startsWith('这个学期'))
        if (t) this.item(t, { by: 'shiyu', at: a.at, t: 'close', text: '' })
      }
    }
  }
  'git.move'(a: Act<'git.move'>) {
    const from = this.real(a.repo)
    if (!this.repo(from) || this.repo(a.to)) return
    this.moved[from] = a.to
    delete this.moved[a.to]
    const fix = (p: unknown) => (p === from ? a.to : p)
    this.run = this.run.map((x) => ({ ...x, ...('repo' in x ? { repo: fix(x.repo) } : {}), ...('path' in x ? { path: fix(x.path) } : {}), ...('from' in x ? { from: fix(x.from) } : {}) }))
    for (const m of [this.meta, this.threads, this.descs, this.heads, this.watch] as Record<string, unknown>[])
      if (from in m) {
        m[a.to] = m[from]
        delete m[from]
      }
    for (const m of Object.values(this.meta)) if (m.from === from) m.from = a.to
    for (const list of Object.values(this.threads))
      for (const t of list) {
        if (t.repo === from) t.repo = a.to
        if (t.from === from) t.from = a.to
      }
    for (const e of this.events) if (e.repo === from) e.repo = a.to
    for (const n of this.notes) if (n.repo === from) n.repo = a.to
    this.refresh()
  }
  'git.drop'(a: Act<'git.drop'>) {
    const path = this.real(a.repo)
    if (!canPush(path)) return
    for (const list of Object.values(this.threads)) for (const t of list) if (t.from === path && t.repo !== path && t.state === 'open') this.item(t, { by: ME.user, at: a.at, t: 'close', text: '' })
    this.run = this.run.filter((x) => x.repo !== path && x.path !== path)
    delete this.meta[path]
    delete this.threads[path]
    delete this.descs[path]
    delete this.heads[path]
    this.events = this.events.filter((e) => e.repo !== path)
    this.notes = this.notes.filter((n) => n.repo !== path)
    this.refresh()
  }
  'git.issue'(a: Act<'git.issue'>) {
    const repo = this.real(a.repo)
    if (!this.repo(repo)) return
    const t = start({ repo, n: a.n, pull: false, title: a.title, by: ME.user, at: a.at, body: a.body })
    ;(this.threads[repo] ??= []).push(t)
    this.events.push({ id: a.id, at: a.at, by: ME.user, repo, t: 'issue', text: a.title, n: a.n })
    this.answer(t, a, `${a.title}\n${a.body}`)
  }
  'git.pull'(a: Act<'git.pull'>) {
    const repo = this.real(a.repo)
    const from = this.real(a.from)
    const [target, source] = [this.repo(repo), this.repo(from)]
    const tip = source?.branches[a.ref]
    if (!target || !source || !tip) return
    const j = joined(target, source)
    const root = mergeBase(j, target.branches[a.base], tip) ?? undefined
    const t = start({ repo, n: a.n, pull: true, title: a.title, by: ME.user, at: a.at, body: a.body, base: a.base, from, ref: a.ref, tip, root })
    ;(this.threads[repo] ??= []).push(t)
    this.events.push({ id: a.id, at: a.at, by: ME.user, repo, t: 'pull', text: a.title, n: a.n })
    this.look(t, a)
  }
  'git.say'(a: Act<'git.say'>) {
    const t = this.thread(a.repo, a.n)
    if (!t) return
    this.item(t, { by: ME.user, at: a.at, t: 'say', text: a.text }, a.id)
    if (t.pull && t.by === ME.user && t.state === 'open') this.look(t, a)
    else this.answer(t, a, a.text)
  }
  'git.turn'(a: Act<'git.turn'>) {
    const t = this.thread(a.repo, a.n)
    if (!t || t.state === 'merged' || (t.state === 'open') === a.open) return
    this.item(t, { by: ME.user, at: a.at, t: a.open ? 'open' : 'close', text: '' }, a.id)
    if (!a.open) {
      this.cancel(`${t.repo}#${t.n}`)
      this.events.push({ id: a.id, at: a.at, by: ME.user, repo: t.repo, t: 'close', text: t.title, n: t.n })
    } else if (t.pull) this.look(t, a)
  }
  'git.mark'(a: Act<'git.mark'>) {
    const t = this.thread(a.repo, a.n)
    if (!t) return
    if (a.labels) this.item(t, { by: ME.user, at: a.at, t: 'label', text: a.labels.join(' ') }, a.id + '.l')
    if (a.who) this.item(t, { by: ME.user, at: a.at, t: 'who', text: a.who.join(' ') }, a.id + '.w')
    if (a.title) this.item(t, { by: ME.user, at: a.at, t: 'title', text: a.title }, a.id + '.t')
  }
  'git.merge'(a: Act<'git.merge'>) {
    const t = this.thread(a.repo, a.n)
    if (t?.state === 'open' && canPush(t.repo)) this.land(t, ME.user, a.at)
  }
  'git.star'(a: Act<'git.star'>) {
    if (a.on) this.events.push({ id: a.id, at: a.at, by: ME.user, repo: a.repo, t: 'star', text: '' })
  }
  'git.watch'(a: Act<'git.watch'>) {
    this.watch[this.real(a.repo)] = a.on
  }
  'git.seen'(a: Act<'git.seen'>) {
    if (a.upto !== undefined) this.seen = Math.max(this.seen, a.upto)
    else for (const n of this.notes) if (n.repo === a.repo && n.n === a.n) n.seen = true
  }
  'git.me'(a: Act<'git.me'>) {
    if (a.mail !== undefined) this.mail = a.mail
  }

  hub(): Hub {
    const list = this.all.map((r) => {
      const head = this.headOf(r)
      const desc = this.descs[r.path] ?? r.desc
      return head === r.head && desc === r.desc ? r : { ...r, head, desc }
    })
    const old = this.base.flatMap((r) =>
      Object.values(r.commits).map((c): Event => ({ id: c.hash, at: clockIso(c.date), by: userOf(c.author), repo: r.path, t: c.parents.length > 1 ? 'merge' : 'push', text: c.parents.length > 1 ? c.message.split('\n').slice(1).join('').trim() || subject(c) : subject(c), hash: c.hash })),
    )
    const talk = Object.values(this.threads).flatMap((ts) => ts.filter((t) => t.by !== ME.user).map((t): Event => ({ id: `${t.repo}#${t.n}`, at: t.at, by: t.by, repo: t.repo, t: t.pull ? 'pull' : 'issue', text: t.title, n: t.n })))
    return {
      repos: list,
      meta: this.meta,
      threads: this.threads,
      notes: this.notes.map((n) => ({ ...n, seen: n.seen || n.at <= this.seen })).sort((a, b) => b.at - a.at),
      events: [...old, ...talk, ...this.events].sort((a, b) => b.at - a.at),
      moved: this.moved,
    }
  }
}
/** 能替别人答话的人：镜像站的事转给庄晓，小聚的事转给毕然 */
const voicePerson = (id: string) => id === 'zhuangx' || id === 'biran'

export type { Commit, Kind }
/** 同一分钟里提交两次，秒数往后排，先后才分得清 */
export const secondOf = (w: Pick<World, 'acts' | 'clock'>) => 5 + of(w, 'git.push').filter((a) => a.at === w.clock).length * 9
