import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { diffTrees, findRepo, log, subject, type Repo } from '@/kernel/git'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { RepoHead } from './code'
import { ME, nextNo, stateText, Talk, threadHref, threadsOf, useHub, User, When } from './hub'
import { joined, mergeTrees } from './merge'
import { changedLines, Changes, minute } from './parts'
import { canPush } from './state'
import { oldDiff, type Thread } from './threads'

/** 自己仓库里缺省就有的几个标签 */
const LABELS = ['错误', '想法', '文档', '欢迎认领']

/** 列表地址里的筛选条件 */
interface Filter {
  state: string
  label: string
  by: string
  q: string
}
const read = (q: URLSearchParams): Filter => ({ state: q.get('state') ?? 'open', label: q.get('label') ?? '', by: q.get('by') ?? '', q: q.get('q') ?? '' })
const write = (f: Filter) => {
  const p = new URLSearchParams()
  if (f.state !== 'open') p.set('state', f.state)
  for (const k of ['label', 'by', 'q'] as const) if (f[k]) p.set(k, f[k])
  return '?' + p
}
const pass = (f: Filter) => (t: Thread) =>
  (f.state === 'all' || (t.state === 'open') === (f.state === 'open')) &&
  (!f.label || t.labels.includes(f.label)) &&
  (!f.by || t.by === f.by || t.who.includes(f.by)) &&
  f.q.toLowerCase().split(/\s+/).every((w) => `#${t.n} ${t.title} ${t.body} ${t.items.map((i) => (i.t === 'say' ? i.text : '')).join(' ')}`.toLowerCase().includes(w))

/** state：混着列的时候才写明是开着还是关了 */
export function Rows({ list, where, state = where }: { list: Thread[]; where?: boolean; state?: boolean }) {
  return (
    <ul className="rows git-threads">
      {list.map((t) => (
        <li key={t.repo + t.n + t.pull}>
          <div>
            <A href={threadHref(t)}>{t.title}</A>
            {t.labels.map((l) => <span key={l} className="soft">{l}</span>)}
            {state && t.state !== 'open' && <span className="soft">{stateText(t)}</span>}
          </div>
          <p>{where && <><A href={'/' + t.repo}>{t.repo}</A> </>}#{t.n} <User id={t.by} /> <When at={t.at} /></p>
        </li>
      ))}
    </ul>
  )
}

export function Threads({ repo, pull }: { repo: Repo; pull: boolean }) {
  const hub = useHub()
  const { query, go } = useSite()
  const f = read(query)
  const all = threadsOf(hub, repo.path).filter((t) => t.pull === pull)
  const list = all.filter(pass(f))
  const [q, setQ] = useState(f.q)
  const labels = [...new Set(all.flatMap((t) => t.labels))].sort()
  const people = [...new Set(all.flatMap((t) => [t.by, ...t.who]))].sort()
  const what = pull ? '合并请求' : '议题'
  useTitle(`${what} - ${repo.path}`)
  usePageShot({ title: `${repo.path} ${what}`, lines: list.slice(0, 12).map((t) => `#${t.n}  ${t.title}  ${t.by}`) })
  const to = (p: Partial<Filter>) => write({ ...f, ...p })
  const pick = (label: string, k: 'label' | 'by', of: string[]) => of.length > 1 && (
    <select aria-label={label} value={f[k]} onChange={(e) => go(to({ [k]: e.target.value }))}>
      <option value="">{label}</option>
      {of.map((x) => <option key={x}>{x}</option>)}
    </select>
  )
  return (
    <>
      <RepoHead repo={repo} tab={pull ? 'pulls' : 'issues'} />
      <div className="git-bar">
        <nav>
          {[['open', '开着'], ['closed', '已关闭'], ['all', '全部']].map(([k, label]) => <A key={k} href={to({ state: k })} aria-current={f.state === k ? 'page' : undefined}>{label}</A>)}
        </nav>
        {pick('标签', 'label', labels)}
        {pick('谁', 'by', people)}
        <form onSubmit={(e) => (e.preventDefault(), go(to({ q: q.trim() })))}>
          <input type="search" aria-label={`搜索${what}`} placeholder="搜索" value={q} onChange={(e) => setQ(e.target.value)} />
        </form>
        <span className="git-side"><A className="btn" href={pull ? `/${repo.path}/compare` : `/${repo.path}/issues/new`}>{pull ? '新建请求' : '新建议题'}</A></span>
      </div>
      {list.length ? <Rows list={list} state={pull || f.state === 'all'} /> : <p>{f.q || f.label || f.by ? '没有符合条件的。' : f.state === 'open' ? `没有开着的${what}。` : `没有${what}。`}</p>}
    </>
  )
}

/** 写字的框：能预览，Ctrl+回车提交 */
function Write({ repo, value, set, label, onSend }: { repo: string; value: string; set(v: string): void; label: string; onSend?(): void }) {
  const [show, setShow] = useState(false)
  return (
    <div className="git-write">
      {show ? <div className="git-view"><Talk repo={repo} text={value} /></div> : (
        <textarea aria-label={label} placeholder={label} value={value} onChange={(e) => set(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSend?.()} />
      )}
      {value.trim() && <button type="button" className="btn plain" onClick={() => setShow(!show)}>{show ? '继续写' : '预览'}</button>}
    </div>
  )
}

export function NewIssue({ repo }: { repo: Repo }) {
  const hub = useHub()
  const { go, query } = useSite()
  const [title, setTitle] = useState(query.get('title') ?? '')
  const [body, setBody] = useState(query.get('body') ?? '')
  const n = nextNo(hub, repo.path)
  useTitle('新建议题')
  usePageShot(null)
  // 标题里的词和已有的撞上了，先给人看看
  const words = title.toLowerCase().split(/[\s，。,：:]+/).filter((w) => w.length > 1)
  const like = words.length ? threadsOf(hub, repo.path).filter((t) => !t.pull && words.some((w) => t.title.toLowerCase().includes(w))).slice(0, 4) : []
  return (
    <>
      <RepoHead repo={repo} tab="issues" />
      <form className="git-form" onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return
        act('git.issue', { repo: repo.path, n, title: title.trim(), body: body.trim() })
        go(`/${repo.path}/issues/${n}`)
      }}>
        <input type="text" aria-label="标题" placeholder="标题" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
        {like.length > 0 && <div>可能有人提过：<ul>{like.map((t) => <li key={t.n}><A href={threadHref(t)} newTab>{t.title}</A> {t.state !== 'open' && <span className="soft">{stateText(t)}</span>}</li>)}</ul></div>}
        <Write repo={repo.path} value={body} set={setBody} label="做了什么，得到什么，本来以为会怎样" />
        <button className="btn" disabled={!title.trim()}>提交</button>
      </form>
    </>
  )
}

export function ThreadPage({ repo, n, pull, view }: { repo: Repo; n: number; pull: boolean; view: string }) {
  const hub = useHub()
  const w = useWorld()
  const t = hub.threads[repo.path]?.find((x) => x.n === n && x.pull === pull)
  const fresh = hub.notes.some((x) => !x.seen && x.repo === repo.path && x.n === n)
  useEffect(() => {
    if (fresh) act('git.seen', { repo: repo.path, n })
  }, [fresh, repo.path, n])
  const says = t ? [t.body, ...t.items.filter((i) => i.t === 'say').map((i) => `${i.by}：${i.text}`)] : []
  useTitle(t ? `${t.title} #${n}` : '404')
  usePageShot(t && view !== 'files' ? { title: `${repo.path} #${n} ${t.title}`, lines: says.join('\n').split('\n').filter((l) => l.trim() && !l.startsWith('```')).slice(0, 12) } : null)
  if (!t) return <p>没有 #{n}。</p>
  return (
    <>
      <RepoHead repo={repo} tab={pull ? 'pulls' : 'issues'} />
      <Top repo={repo} t={t} />
      {pull && (
        <nav className="git-tabs">
          {[['', '讨论'], ['commits', '提交'], ['files', '改动']].map(([k, label]) => <A key={k} href={threadHref(t) + (k && '/' + k)} aria-current={k === view ? 'page' : undefined}>{label}</A>)}
        </nav>
      )}
      {pull && view ? <PullBody repo={repo} t={t} view={view} /> : <Discussion key={w.acts.length ? t.items.length : 0} repo={repo} t={t} />}
    </>
  )
}

/** 标题、状态、标签、指派给谁 */
function Top({ repo, t }: { repo: Repo; t: Thread }) {
  const mine = canPush(repo.path)
  const own = mine || t.by === ME.user
  const [title, setTitle] = useState<string | null>(null)
  const labels = [...new Set([...LABELS, ...t.labels])]
  const flip = (list: string[], x: string) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])
  const people = [...new Set([ME.user, t.by, ...t.items.map((i) => i.by)])]
  return (
    <div className="git-thread">
      {title === null ? (
        <h2>{t.title} <span className="soft">#{t.n}</span> {own && t.state !== 'merged' && <button className="btn plain" onClick={() => setTitle(t.title)}>改标题</button>}</h2>
      ) : (
        <form className="git-bar" onSubmit={(e) => {
          e.preventDefault()
          if (title.trim() && title.trim() !== t.title) act('git.mark', { repo: repo.path, n: t.n, title: title.trim() })
          setTitle(null)
        }}>
          <input type="text" className="git-name" aria-label="标题" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} />
          <button className="btn">保存</button>
          <button type="button" className="btn plain" onClick={() => setTitle(null)}>取消</button>
        </form>
      )}
      <p className="git-meta">
        {stateText(t)}
        {t.pull && <>，从 {t.from && t.from !== t.repo && <>{t.from.startsWith(ME.user + '/') ? <A href={'/' + t.from}>{t.from}</A> : <User id={t.from.split('/')[0]} />} 的 </>}<span className="mono">{t.ref}</span> 合到 <span className="mono">{t.base}</span></>}
        {!mine && t.labels.length > 0 && <>，{t.labels.join('、')}</>}
        {!mine && t.who.length > 0 && <>，指派给 {t.who.map((x) => <User key={x} id={x} />)}</>}
      </p>
      {mine && (
        <div className="git-marks">
          <span>标签</span>
          {labels.map((l) => <label key={l}><input type="checkbox" checked={t.labels.includes(l)} onChange={() => act('git.mark', { repo: repo.path, n: t.n, labels: flip(t.labels, l) })} /> {l}</label>)}
          <span>指派</span>
          {people.map((p) => <label key={p}><input type="checkbox" checked={t.who.includes(p)} onChange={() => act('git.mark', { repo: repo.path, n: t.n, who: flip(t.who, p) })} /> {p}</label>)}
        </div>
      )}
    </div>
  )
}

function Discussion({ repo, t }: { repo: Repo; t: Thread }) {
  const hub = useHub()
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  const mine = canPush(repo.path)
  const own = mine || t.by === ME.user
  const send = () => {
    if (!text.trim()) return
    act('git.say', { repo: repo.path, n: t.n, text: text.trim() })
    setText('')
  }
  const line: Record<string, (i: Thread['items'][number]) => ReactNode> = {
    close: () => '关闭了',
    open: () => '重新打开',
    merge: (i) => {
      const c = repo.commits[i.text] ?? Object.values(repo.commits).find((x) => subject(x) === i.text)
      return <>合并到 {t.base}{c && <>，<A className="mono" href={`/${repo.path}/commit/${c.hash}`}>{c.hash.slice(0, 7)}</A></>}</>
    },
    label: (i) => (i.text ? `标签改为 ${i.text.split(' ').join('、')}` : '去掉了标签'),
    who: (i) => (i.text ? `指派给 ${i.text.split(' ').join('、')}` : '取消了指派'),
    title: (i) => `标题改为“${i.text}”`,
    push: (i) => {
      const [, to] = i.text.split(' ')
      return <>又推了提交 <A className="mono" href={`/${t.from}/commit/${to}`}>{to.slice(0, 7)}</A></>
    },
  }
  const source = t.from ? findRepo(hub.repos, t.from) : undefined
  const clash = useMemo(() => {
    if (!t.pull || t.state !== 'open' || !t.tip || !source || !repo.branches[t.base!]) return null
    return mergeTrees(joined(repo, source), repo.branches[t.base!], t.tip).conflicts
  }, [repo, source, t])
  return (
    <>
      <ol className="git-talk">
        <li><p className="git-by"><User id={t.by} /> <When at={t.at} /></p>{t.body ? <Talk repo={repo.path} text={t.body} /> : <p className="soft">没有写说明。</p>}</li>
        {t.items.map((i) => (i.t === 'say' ? (
          <li key={i.id}><p className="git-by"><User id={i.by} /> <When at={i.at} /></p><Talk repo={repo.path} text={i.text} /></li>
        ) : (
          <li key={i.id} className="git-did"><User id={i.by} /> {line[i.t](i)} <When at={i.at} /></li>
        )))}
      </ol>
      {clash && clash.length > 0 && <p className="git-warn">和 {t.base} 冲突：{clash.join('、')}。</p>}
      {t.state !== 'merged' && mine && t.pull && t.state === 'open' && !clash?.length && (
        <p><button className="btn" onClick={() => act('git.merge', { repo: repo.path, n: t.n })}>合并</button></p>
      )}
      <form className="git-form" onSubmit={(e) => (e.preventDefault(), text.trim() ? send() : setBad(true))}>
        <Write repo={repo.path} value={text} set={(v) => (setText(v), setBad(false))} label="回复" onSend={send} />
        {bad && <p className="git-warn">还没有写内容。</p>}
        <div className="git-btns">
          <button className="btn">回复</button>
          {own && t.state === 'open' && <button type="button" className="btn plain" onClick={() => (send(), act('git.turn', { repo: repo.path, n: t.n, open: false }))}>{text.trim() ? '回复并关闭' : '关闭'}</button>}
          {own && t.state === 'closed' && <button type="button" className="btn plain" onClick={() => (send(), act('git.turn', { repo: repo.path, n: t.n, open: true }))}>重新打开</button>}
          {t.pull && t.by === ME.user && t.state === 'open' && source && <A href={`/${t.from}/src/${t.ref}`}>去 {t.ref} 接着改</A>}
        </div>
      </form>
    </>
  )
}

/** 合并请求的提交和改动 */
function PullBody({ repo, t, view }: { repo: Repo; t: Thread; view: string }) {
  const hub = useHub()
  const source = t.from ? findRepo(hub.repos, t.from) : undefined
  const j = useMemo(() => (source ? joined(repo, source) : repo), [repo, source])
  const landed = t.landed ? (repo.commits[t.landed] ?? Object.values(repo.commits).find((c) => subject(c) === t.landed)) : undefined
  const tip = t.tip && j.commits[t.tip] ? t.tip : landed?.parents[1]
  const commits = useMemo(() => {
    if (!tip) return []
    const root = t.root ?? landed?.parents[0]
    return log(j, tip, { not: root ? [root] : [] })
  }, [j, tip, t.root, landed])
  const files = useMemo(() => (t.tip && j.commits[t.tip] ? diffTrees(j, j.commits[t.root ?? '']?.tree ?? {}, j.commits[t.tip].tree) : oldDiff(repo, t)), [j, repo, t])
  if (view === 'commits')
    return commits.length ? (
      <table className="git-commits"><tbody>
        {commits.map((c) => <tr key={c.hash}><td><A href={`/${repo.commits[c.hash] ? repo.path : t.from}/commit/${c.hash}`}>{subject(c)}</A></td><td>{c.author.name}</td><td>{minute(c)}</td></tr>)}
      </tbody></table>
    ) : <p>分支已经删掉了。</p>
  return files.length ? <Changes repo={j} files={files} shot={{ title: `${repo.path} #${t.n} ${t.title}`, lines: changedLines(files).slice(0, 12) }} linkOf={(f) => (f.to && repo.branches[t.base ?? 'main'] && repo.commits[repo.branches[t.base ?? 'main']].tree[f.path] ? `/${repo.path}/src/${t.base ?? 'main'}/${f.path}` : undefined)} /> : <p>没有改动。</p>
}
