import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { findRepo, type Repo } from '@/kernel/git'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { dateText, dayName, hm, monthDay } from '@/world/time'
import { Calendar } from './calendar'
import { RepoHead } from './code'
import { ME, Sure, threadHref, useHub, User, visible, When } from './hub'
import { day, href } from './parts'
import { nameOf, ORGS, PEOPLE, userOf } from './people'
import { canPush, type Event } from './state'
import { Rows } from './talk'
import type { Thread } from './threads'
import { bio, follows, keys, MINE, stars, tokens, wantsMail } from './world'

/** 任何分支上最近一次提交；空仓库没有 */
const latest = (r: Repo) => Object.values(r.commits).reduce<Repo['commits'][string] | null>((a, b) => (a && Date.parse(a.date) >= Date.parse(b.date) ? a : b), null)
const born = (r: Repo, at?: number) => (latest(r) ? Date.parse(latest(r)!.date) : Date.parse('2026-09-21T00:00:00+08:00') + (at ?? 0) * 60000)

export function List({ repos, owner }: { repos: Repo[]; owner?: boolean }) {
  const hub = useHub()
  return (
    <ul className="rows git-repos">
      {[...repos].sort((a, b) => born(b, hub.meta[b.path]?.at) - born(a, hub.meta[a.path]?.at)).map((r) => {
        const [o, n] = r.path.split('/')
        const m = hub.meta[r.path]
        const last = latest(r)
        const extra = [m?.vis === 'private' && '私有', m?.from && `派生自 ${m.from}`].filter(Boolean).join('，')
        return (
          <li key={r.path}>
            <div className="mono">
              {owner && <><A href={'/' + o}>{o}</A> / </>}
              <A href={'/' + r.path}><b>{n}</b></A>
            </div>
            <time>{last ? day(last) : '空'}</time>
            {(r.desc || extra) && <p>{r.desc}{r.desc && extra && '　'}{extra}</p>}
          </li>
        )
      })}
    </ul>
  )
}
export const listLines = (repos: Repo[]) => repos.map((r) => `${r.path}  ${r.desc}`)

export function Home() {
  const hub = useHub()
  const w = useWorld()
  const { query } = useSite()
  const show = query.get('show') ?? ''
  const mark = stars(w)
  const pool = hub.repos.filter((r) => visible(hub, r))
  const list = show === 'mine' ? pool.filter((r) => canPush(r.path)) : show === 'stars' ? pool.filter((r) => mark.has(r.path)) : pool
  useTitle('CourseGit')
  usePageShot({ title: 'CourseGit', lines: listLines(list) })
  return (
    <>
      <div className="git-bar git-first">
        <nav className="git-tabs">
          {[['', '全部仓库'], ['mine', '我的'], ['stars', '星标']].map(([k, label]) => <A key={k} href={k ? '?show=' + k : '/'} aria-current={show === k ? 'page' : undefined}>{label}</A>)}
        </nav>
        <span className="git-side"><A className="btn" href="/new">新建仓库</A></span>
      </div>
      {list.length ? <List repos={list} owner /> : <p>{show === 'mine' ? '你还没有仓库。' : '还没有星标过仓库。'}</p>}
    </>
  )
}

// ————— 用户与组织

export function Owner({ id }: { id: string }) {
  const hub = useHub()
  const w = useWorld()
  const org = ORGS[id]
  const me = id === ME.user
  const mine = hub.repos.filter((r) => r.path.startsWith(id + '/') && visible(hub, r))
  const on = follows(w).has(id)
  const about = me ? bio(w) : (org?.about ?? PEOPLE[id]?.bio)
  const joined = Object.entries(ORGS).filter(([, o]) => o.people.includes(id))
  const touched = org || me ? [] : hub.repos.filter((r) => !r.path.startsWith(id + '/') && visible(hub, r) && Object.values(r.commits).some((c) => userOf(c.author) === id))
  useTitle(id)
  usePageShot({ title: `${nameOf(id)} ${id}`, lines: listLines(mine) })
  return (
    <>
      <div className="git-title">
        <h1>{nameOf(id)} <span className="soft">{id}</span></h1>
        <span className="git-acts">
          {me ? <><A href="/new">新建仓库</A><A href="/settings">设置</A></> : <button className="btn plain" onClick={() => act('git.follow', { user: id, on: !on })}>{on ? '取消关注' : '关注'}</button>}
        </span>
      </div>
      {about && <p className="git-desc">{about}</p>}
      {org?.site && <p className="git-desc"><A href={org.site}>{org.site}</A></p>}
      {org && <p className="git-desc">{org.people.map((p, i) => <span key={p}>{i > 0 && '、'}<User id={p} /></span>)}</p>}
      {joined.length > 0 && <p className="git-desc">{joined.map(([k, o], i) => <span key={k}>{i > 0 && '、'}<A href={'/' + k}>{o.name}</A></span>)}</p>}
      {!org && <Calendar user={id} />}
      {mine.length > 0 ? <List repos={mine} /> : me ? <p>还没有仓库。看到想改的，打开它点“派生”，或者<A href="/new">新建一个</A>。</p> : null}
      {touched.length > 0 && <p className="git-desc">还参与了 {touched.map((r, i) => <span key={r.path}>{i > 0 && '、'}<A href={'/' + r.path}>{r.path}</A></span>)}</p>}
    </>
  )
}

// ————— 动态

const DID: Record<Event['t'], (e: Event) => ReactNode> = {
  push: (e) => <>推送到 <A href={'/' + e.repo}>{e.repo}</A><p><A href={`/${e.repo}/commit/${e.hash}`}>{e.text}</A></p></>,
  tag: (e) => <>在 <A href={'/' + e.repo}>{e.repo}</A> 打了标签 <A className="mono" href={`/${e.repo}/src/${e.text}`}>{e.text}</A></>,
  new: (e) => <>新建了 <A href={'/' + e.repo}>{e.repo}</A></>,
  fork: (e) => <>派生了 <A href={'/' + e.text}>{e.text}</A></>,
  issue: (e) => <>在 <A href={'/' + e.repo}>{e.repo}</A> 提了议题<p><A href={threadHref({ repo: e.repo, n: e.n!, pull: false })}>{e.text}</A></p></>,
  pull: (e) => <>向 <A href={'/' + e.repo}>{e.repo}</A> 提了合并请求<p><A href={threadHref({ repo: e.repo, n: e.n!, pull: true })}>{e.text}</A></p></>,
  merge: (e) => <>合并了 <A href={'/' + e.repo}>{e.repo}</A> 的请求<p><A href={`/${e.repo}/commit/${e.hash}`}>{e.text}</A></p></>,
  close: (e) => <>关闭了 <A href={'/' + e.repo}>{e.repo}</A> 的<p><A href={`/${e.repo}/issues/${e.n}`}>{e.text}</A></p></>,
  star: (e) => <>星标了 <A href={'/' + e.repo}>{e.repo}</A></>,
}

export function Activity() {
  const hub = useHub()
  const w = useWorld()
  const { query } = useSite()
  const only = query.get('show') === 'follow'
  const [more, setMore] = useState(40)
  const [people, marks] = [follows(w), stars(w)]
  const ok = new Map(hub.repos.map((r) => [r.path, visible(hub, r)]))
  const list = hub.events.filter((e) => ok.get(e.repo) && (!only || people.has(e.by) || people.has(e.repo.split('/')[0]) || marks.has(e.repo) || e.by === ME.user))
  const shown = list.slice(0, more)
  const days = [...new Set(shown.map((e) => Math.floor(e.at / 1440)))]
  useTitle('动态')
  usePageShot({ title: 'CourseGit 动态', lines: shown.slice(0, 12).map((e) => `${e.by}  ${e.repo}  ${e.text}`) })
  return (
    <>
      <nav className="git-tabs git-first">
        <A href="/activity" aria-current={!only ? 'page' : undefined}>全部</A>
        <A href="?show=follow" aria-current={only ? 'page' : undefined}>关注的人和仓库</A>
      </nav>
      {!list.length && <p>还没有。</p>}
      {days.map((d) => (
        <section key={d} className="git-day">
          <h2>{dateText(d * 1440).startsWith('2026') ? `${monthDay(d * 1440)} ${d >= 0 ? dayName(d * 1440) : ''}` : dateText(d * 1440)}</h2>
          <ul>
            {shown.filter((e) => Math.floor(e.at / 1440) === d).map((e) => <li key={e.id + e.t}><time>{hm(((e.at % 1440) + 1440) % 1440)}</time><div><User id={e.by} /> {DID[e.t](e)}</div></li>)}
          </ul>
        </section>
      ))}
      {list.length > more && <button className="btn plain" onClick={() => setMore(more + 60)}>更早的</button>}
    </>
  )
}

// ————— 和我有关的

export function MyThreads({ pull }: { pull: boolean }) {
  const hub = useHub()
  const { query } = useSite()
  const show = query.get('show') ?? ''
  const all = Object.values(hub.threads).flat().filter((t) => t.pull === pull && findRepo(hub.repos, t.repo) && visible(hub, findRepo(hub.repos, t.repo)!)).sort((a, b) => lastAt(b) - lastAt(a))
  const mine = (t: Thread) => t.by === ME.user || t.who.includes(ME.user) || t.items.some((i) => i.by === ME.user) || canPush(t.repo)
  const list = show === 'all' ? all.filter((t) => t.state === 'open') : all.filter(mine)
  const what = pull ? '合并请求' : '议题'
  useTitle(what)
  usePageShot({ title: what, lines: list.slice(0, 12).map((t) => `${t.repo}#${t.n}  ${t.title}`) })
  return (
    <>
      <nav className="git-tabs git-first">
        <A href={pull ? '/pulls' : '/issues'} aria-current={show === '' ? 'page' : undefined}>和我有关</A>
        <A href="?show=all" aria-current={show === 'all' ? 'page' : undefined}>全站开着的</A>
      </nav>
      {list.length ? <Rows list={list} where /> : <p>{show === 'all' ? `现在没有开着的${what}。` : pull ? '你还没有提过合并请求。看到错字，打开文件点“修改”就可以开始。' : '你还没有提过议题，也没有人指派给你。'}</p>}
    </>
  )
}
const lastAt = (t: Thread) => t.items.at(-1)?.at ?? t.at

export function Notices() {
  const hub = useHub()
  const w = useWorld()
  const fresh = hub.notes.some((n) => !n.seen)
  useTitle('通知')
  usePageShot({ title: 'CourseGit 通知', lines: hub.notes.slice(0, 10).map((n) => `${n.by}  ${n.title}`) })
  return (
    <>
      {fresh && <p className="git-first"><button className="btn plain" onClick={() => act('git.seen', { upto: w.clock })}>全部标为已读</button></p>}
      {!hub.notes.length && <p>没有通知。有人回复你提的议题和请求，或者关注的仓库有新议题，会出现在这里。</p>}
      <ul className="rows git-notes">
        {hub.notes.map((n) => (
          <li key={n.id} className={n.seen ? undefined : 'on'}>
            <A href={threadHref(n)}>{n.title}</A>
            <p>{n.what.split('\n')[0]}</p>
            <p className="soft"><User id={n.by} /> <A href={'/' + n.repo}>{n.repo}</A> <When at={n.at} /></p>
          </li>
        ))}
      </ul>
    </>
  )
}

// ————— 搜索

const MAX = 60
export function Search() {
  const hub = useHub()
  const { query } = useSite()
  const q = (query.get('q') ?? '').trim()
  const kind = query.get('in') ?? 'repos'
  const within = query.get('repo') ?? ''
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const pool = hub.repos.filter((r) => visible(hub, r) && (!within || r.path === within))
  const found = useMemo(() => {
    const hit = (s: string) => words.length > 0 && words.every((w) => s.toLowerCase().includes(w))
    const repos = pool.filter((r) => hit(`${r.path} ${r.desc} ${nameOf(r.path.split('/')[0])}`))
    const code = pool.flatMap((r) => {
      const c = r.commits[r.branches[r.head]]
      return c ? Object.entries(c.tree).flatMap(([p, h]) => {
        const rows = r.blobs[h].split('\n')
        const at = rows.flatMap((l, i) => (q && l.toLowerCase().includes(q.toLowerCase()) ? [i] : []))
        return at.length ? [{ repo: r, path: p, lines: at.slice(0, 4).map((i) => [i + 1, rows[i]] as const) }] : []
      }) : []
    })
    const threads = Object.values(hub.threads).flat().filter((t) => pool.some((r) => r.path === t.repo) && hit([t.title, t.body, ...t.items.filter((i) => i.t === 'say').map((i) => i.text)].join(' ')))
    const users = within ? [] : Object.values(PEOPLE).filter((p) => hit(`${p.id} ${p.name}`))
    return { repos, code, threads, users }
  }, [q, within, hub])
  const tabs = ([['repos', '仓库'], ['code', '代码'], ['threads', '议题'], ['users', '用户']] as const).filter(([k]) => !within || k === 'code' || k === 'threads')
  const to = (k: string) => '/search?' + new URLSearchParams({ q, in: k, ...(within ? { repo: within } : {}) })
  const mark = (s: string) => {
    const at = s.toLowerCase().indexOf(q.toLowerCase())
    return at < 0 ? s : <>{s.slice(0, at)}<mark>{s.slice(at, at + q.length)}</mark>{s.slice(at + q.length)}</>
  }
  useTitle(q ? `${q} - 搜索` : '搜索')
  usePageShot(q ? { title: `CourseGit 搜索 ${q}`, lines: kind === 'code' ? found.code.slice(0, 10).map((c) => `${c.repo.path}/${c.path}`) : kind === 'threads' ? found.threads.slice(0, 10).map((t) => t.title) : listLines(found.repos) } : null)
  const none = <p>没有找到“{q}”。</p>
  return (
    <>
      <nav className="git-tabs git-first">
        {tabs.map(([k, label]) => <A key={k} href={to(k)} aria-current={k === kind ? 'page' : undefined}>{label}{q && found[k].length > 0 && ` ${found[k].length}`}</A>)}
        {within && <A href={'/search?' + new URLSearchParams({ q, in: kind })}>不只在 {within} 里找</A>}
      </nav>
      {!q ? <p>在上面写要找的词。</p>
        : kind === 'repos' ? (found.repos.length ? <List repos={found.repos} owner /> : none)
        : kind === 'threads' ? (found.threads.length ? <Rows list={[...found.threads].sort((a, b) => lastAt(b) - lastAt(a)).slice(0, MAX)} where /> : none)
        : kind === 'users' ? (found.users.length ? <ul className="rows">{found.users.map((u) => <li key={u.id}><A href={'/' + u.id}>{u.id}</A> {u.name}</li>)}</ul> : none)
        : found.code.length ? (
          <div className="git-found">
            {found.code.slice(0, MAX).map((c) => (
              <section key={c.repo.path + c.path}>
                <h3><A href={'/' + c.repo.path}>{c.repo.path}</A> <A href={href(c.repo, 'src', c.repo.head, c.path)}>{c.path}</A></h3>
                <table className="git-code"><tbody>{c.lines.map(([n, l]) => <tr key={n}><td className="git-n">{n}</td><td>{mark(l)}</td></tr>)}</tbody></table>
              </section>
            ))}
          </div>
        ) : none}
    </>
  )
}

/** 按文件名找。写几个字母，顺序对上就算 */
export function Find({ repo, at }: { repo: Repo; at: string }) {
  const { query, go } = useSite()
  const q = query.get('q') ?? ''
  const [v, setV] = useState(q)
  const hash = repo.branches[at] ?? repo.tags[at] ?? at
  const all = Object.keys(repo.commits[hash].tree)
  const score = (p: string) => {
    if (!v) return 0
    const [s, k] = [p.toLowerCase(), v.toLowerCase().replace(/\s/g, '')]
    if (s.includes(k)) return s.split('/').pop()!.includes(k) ? 0 : 1
    let i = 0
    for (const ch of s) if (ch === k[i]) i++
    return i === k.length ? 2 : -1
  }
  const list = all.map((p) => [p, score(p)] as const).filter(([, s]) => s >= 0).sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1)).map(([p]) => p)
  useTitle(`查找文件 - ${repo.path}`)
  usePageShot({ title: `${repo.path} 查找文件`, lines: list.slice(0, 12) })
  return (
    <>
      <RepoHead repo={repo} tab="find" />
      <form className="git-bar" onSubmit={(e) => (e.preventDefault(), list[0] && go(href(repo, 'src', at, list[0])))}>
        <input type="search" className="mono git-name" aria-label="文件名" placeholder="文件名" autoFocus value={v} onChange={(e) => setV(e.target.value)} />
        <A href={'/search?' + new URLSearchParams({ q: v, in: 'code', repo: repo.path })}>在内容里找</A>
      </form>
      {list.length ? <ul className="git-paths mono">{list.map((p) => <li key={p}><A href={href(repo, 'src', at, p)}>{p}</A></li>)}</ul> : <p>没有这样的文件。</p>}
    </>
  )
}

// ————— 设置

export function RepoSettings({ repo }: { repo: Repo }) {
  const hub = useHub()
  const { go } = useSite()
  const w = useWorld()
  const name = repo.path.split('/')[1]
  const [title, setTitle] = useState(name)
  const [desc, setDesc] = useState(repo.desc)
  const [bye, setBye] = useState('')
  const [said, setSaid] = useState('')
  const vis = hub.meta[repo.path]?.vis ?? 'public'
  const to = MINE + title.trim()
  const taken = to !== repo.path && hub.repos.some((r) => r.path === to)
  const bad = !/^[\w][\w.-]*$/.test(title.trim())
  const waiting = Object.values(hub.threads).flat().filter((t) => t.pull && t.state === 'open' && t.from === repo.path && t.repo !== repo.path)
  useTitle(`设置 - ${repo.path}`)
  usePageShot(null)
  return (
    <>
      <RepoHead repo={repo} tab="settings" />
      <form className="git-form" onSubmit={(e) => {
        e.preventDefault()
        if (desc.trim() !== repo.desc) act('git.set', { repo: repo.path, desc: desc.trim() })
        if (to !== repo.path && !taken && !bad) {
          act('git.move', { repo: repo.path, to })
          return go(`/${to}/settings`)
        }
        setSaid('已保存')
      }}>
        <label className="git-line">仓库名 <input type="text" className="mono" value={title} onChange={(e) => (setTitle(e.target.value), setSaid(''))} /></label>
        <label className="git-line">说明 <input type="text" className="git-name" value={desc} onChange={(e) => (setDesc(e.target.value), setSaid(''))} /></label>
        {taken && <p className="git-warn">你已经有一个叫 {title.trim()} 的仓库了。</p>}
        {bad && <p className="git-warn">仓库名用字母、数字、短横线、下划线和点。</p>}
        <div className="git-btns"><button className="btn" disabled={taken || bad}>保存</button> {said}</div>
      </form>
      <h2>谁能看</h2>
      <div className="git-where">
        <label><input type="radio" name="vis" checked={vis === 'public'} onChange={() => act('git.set', { repo: repo.path, vis: 'public' })} /> 公开，校内谁都能看</label>
        <label><input type="radio" name="vis" checked={vis === 'private'} onChange={() => act('git.set', { repo: repo.path, vis: 'private' })} /> 私有，只有自己能看</label>
      </div>
      {Object.keys(repo.branches).length > 1 && (
        <>
          <h2>默认分支</h2>
          <select aria-label="默认分支" value={repo.head} onChange={(e) => act('git.set', { repo: repo.path, head: e.target.value })}>
            {Object.keys(repo.branches).sort().map((b) => <option key={b}>{b}</option>)}
          </select>
        </>
      )}
      <h2>删除</h2>
      <p>删掉以后，议题、合并请求和全部历史都没有了，找不回来。别人派生的那几份不受影响。{waiting.length > 0 && `还有 ${waiting.length} 个从这里提出去的合并请求没有处理，会一起关掉。`}</p>
      <form className="git-bar" onSubmit={(e) => {
        e.preventDefault()
        if (bye !== name) return
        act('git.drop', { repo: repo.path })
        go('/' + ME.user)
      }}>
        <input type="text" className="mono" aria-label="仓库名" placeholder={`输入 ${name} 确认`} value={bye} onChange={(e) => setBye(e.target.value)} />
        <button className="btn git-danger" disabled={bye !== name || w.net !== 'wlan'}>删除这个仓库</button>
      </form>
    </>
  )
}

const SET = [['', '个人主页'], ['keys', 'SSH 公钥'], ['tokens', '访问令牌'], ['mail', '邮件通知']]
export function Settings({ tab }: { tab: string }) {
  const w = useWorld()
  useTitle('设置')
  usePageShot(null)
  return (
    <>
      <nav className="git-tabs git-first">
        {SET.map(([k, label]) => <A key={k} href={'/settings' + (k && '/' + k)} aria-current={tab === k ? 'page' : undefined}>{label}</A>)}
      </nav>
      {tab === 'keys' ? <Keys /> : tab === 'tokens' ? <Tokens /> : tab === 'mail' ? (
        <label><input type="checkbox" checked={wantsMail(w)} onChange={(e) => act('git.me', { mail: e.target.checked })} /> 有人回复我，或者我的请求有了结果，发一封邮件到 {ME.mail}</label>
      ) : <Profile />}
    </>
  )
}
function Profile() {
  const w = useWorld()
  const now = bio(w)
  const [text, setText] = useState(now)
  return (
    <form className="git-form" onSubmit={(e) => (e.preventDefault(), text.trim() !== now && act('git.me', { bio: text.trim() }))}>
      <label className="git-line">一句话介绍 <input type="text" className="git-name" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="git-btns"><button className="btn" disabled={text.trim() === now}>保存</button><A href={'/' + ME.user}>看看主页</A></div>
      <p className="soft">提交里的名字和邮箱是 {ME.name} &lt;{ME.mail}&gt;，跟统一认证走，改不了。命令行里要自己设成一样的，不然贡献图认不出你：</p>
      <pre>{`git config --global user.name "${ME.name}"\ngit config --global user.email ${ME.mail}`}</pre>
    </form>
  )
}

/** 公钥的指纹，和 ssh-keygen -lf 打出来的一样 */
async function finger(key: string) {
  const raw = Uint8Array.from(atob(key.trim().split(/\s+/)[1]), (c) => c.charCodeAt(0))
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', raw))
  return 'SHA256:' + btoa(String.fromCharCode(...sum)).replace(/=+$/, '')
}
/** 看看贴进来的是不是公钥。返回哪里不对 */
export function badKey(text: string): string | null {
  const s = text.trim()
  if (/PRIVATE KEY/.test(s)) return '这是私钥。不要贴到任何地方，也不要发给任何人，包括这里。要贴的是同名的 .pub 文件。\n如果已经贴到过别处，这一把就不能要了，重新生成一把。'
  const [type, body, ...rest] = s.split(/\s+/)
  if (/\n/.test(s)) return '公钥只有一行，中间不能有换行。'
  if (!/^(ssh-(ed25519|rsa|dss)|ecdsa-sha2-nistp\d+)$/.test(type)) return '不像公钥。它应该以 ssh-ed25519 或 ssh-rsa 开头。'
  if (type === 'ssh-dss') return 'DSA 已经不安全了，用 ssh-keygen -t ed25519 重新生成一把。'
  try {
    const raw = atob(body ?? '')
    const n = (raw.charCodeAt(0) << 24) | (raw.charCodeAt(1) << 16) | (raw.charCodeAt(2) << 8) | raw.charCodeAt(3)
    if (raw.slice(4, 4 + n) !== type) throw 0
    if (type === 'ssh-ed25519' && raw.length !== 51) throw 0
  } catch {
    return '公钥中间缺了一段，回去重新复制。'
  }
  return rest.length > 6 ? '后面多了东西，只要一行。' : null
}
function Keys() {
  const w = useWorld()
  const [title, setTitle] = useState('')
  const [key, setKey] = useState('')
  const [bad, setBad] = useState('')
  const list = keys(w)
  return (
    <>
      {list.length > 0 && <ul className="rows">{list.map((k) => <KeyRow key={k.id} id={k.id} title={k.title} text={k.key} at={k.at} />)}</ul>}
      <form className="git-form" onSubmit={(e) => {
        e.preventDefault()
        const why = badKey(key) ?? (list.some((k) => k.key.split(/\s+/)[1] === key.trim().split(/\s+/)[1]) ? '这把已经加过了。' : null)
        if (why) return setBad(why)
        act('git.key', { title: title.trim() || key.trim().split(/\s+/)[2] || '未命名', key: key.trim() })
        setTitle('')
        setKey('')
      }}>
        <input type="text" aria-label="名字" placeholder="给它起个名字，比如“宿舍的笔记本”" value={title} onChange={(e) => setTitle(e.target.value)} />
        <textarea className="mono" aria-label="公钥" placeholder="ssh-ed25519 AAAA… 整行贴进来" spellCheck={false} value={key} onChange={(e) => (setKey(e.target.value), setBad(''))} />
        {bad && <p className="git-warn">{bad}</p>}
        <button className="btn" disabled={!key.trim()}>添加</button>
        <p className="soft">没有的话先在自己电脑上生成，私钥留在原处不要动，只把 .pub 那个贴过来：</p>
        <pre>{'ssh-keygen -t ed25519\ncat ~/.ssh/id_ed25519.pub'}</pre>
      </form>
    </>
  )
}
function KeyRow({ id, title, text, at }: { id: string; title: string; text: string; at: number }) {
  const [sum, setSum] = useState('')
  useEffect(() => void finger(text).then(setSum, () => {}), [text])
  return (
    <li className="git-key">
      <div><b>{title}</b><p className="mono">{sum}</p><p className="soft">{monthDay(at)}添加</p></div>
      <Sure label="删除" sure="确定删除" onYes={() => act('git.unkey', { key: id })} />
    </li>
  )
}

const SCOPES: [string, string][] = [['read', '读仓库'], ['write', '推送'], ['issue', '写议题和评论']]
function Tokens() {
  const w = useWorld()
  const [name, setName] = useState('')
  const [scopes, setScopes] = useState(['read'])
  const [shown, setShown] = useState('')
  const list = tokens(w)
  return (
    <>
      {shown && (
        <div className="git-once">
          <code>{shown}</code>
          <p>只显示这一次，离开这页就看不到了。它和密码一样，拿到的人能以你的名义做事：不要写进代码，不要发到群里，也不要截图。</p>
        </div>
      )}
      {list.length > 0 && (
        <ul className="rows">
          {list.map((t) => (
            <li key={t.id} className="git-key">
              <div><b>{t.name}</b> <span className="mono">nwst_pat_…{t.tail}</span><p className="soft">{t.scopes.map((s) => SCOPES.find(([k]) => k === s)![1]).join('、')}，{monthDay(t.at)}生成</p></div>
              <Sure label="作废" sure="确定作废" onYes={() => (act('git.untoken', { token: t.id }), setShown(''))} />
            </li>
          ))}
        </ul>
      )}
      <form className="git-form" onSubmit={(e) => {
        e.preventDefault()
        const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'
        const body = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => abc[b % abc.length]).join('')
        act('git.token', { name: name.trim(), scopes, tail: body.slice(-4) })
        setShown('nwst_pat_' + body)
        setName('')
      }}>
        <input type="text" aria-label="用来做什么" placeholder="用来做什么，比如“实验室服务器拉代码”" value={name} onChange={(e) => setName(e.target.value)} />
        <div className="git-where">{SCOPES.map(([k, label]) => <label key={k}><input type="checkbox" checked={scopes.includes(k)} onChange={() => setScopes(scopes.includes(k) ? scopes.filter((s) => s !== k) : [...scopes, k])} /> {label}</label>)}</div>
        <button className="btn" disabled={!name.trim() || !scopes.length}>生成令牌</button>
        <p className="soft">一个用途一个令牌，只勾用得到的。用完就作废，漏了也只漏这一个。</p>
      </form>
    </>
  )
}
