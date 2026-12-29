import { use, useCallback, useMemo, useState, type ReactNode } from 'react'
import { CHENYU } from '@/kernel/facts'
import { blame, bodyOf, changesOf, findRepo, lastTouched, loadRepos, log, resolveRef, short, subject, type Commit, type Repo } from '@/kernel/git'
import { parts } from '@/kernel/git/format'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { highlight } from './highlight'
import { Markdown } from './markdown'
import { Clone, Code, day, FileChange, href, Message, minute, RefPicker, useScroll, useSpot } from './parts'
import './git.css'

const OWNERS: Record<string, string> = { [CHENYU.user]: CHENYU.name, nwlug: '开物开源协会', cs1001a: '计算机程序设计 A 助教组' }

export default function Git() {
  const { path, query } = useSite()
  const repos = use(loadRepos())
  const root = useScroll()
  const [, owner = '', name = '', kind = '', ref = '', ...rest] = path.split('/')
  const file = rest.join('/')
  const repo = findRepo(repos, `${owner}/${name}`)
  const hash = repo && resolveRef(repo, ref || repo.head)

  if (kind === 'raw' && repo && hash && repo.commits[hash].tree[file]) return <Raw key={path} repo={repo} at={hash} path={file} />

  let page: ReactNode = <Missing />
  if (!owner) page = <Home repos={repos} q={query.get('q') ?? ''} />
  else if (!name && OWNERS[owner]) page = <Owner id={owner} repos={repos} />
  else if (repo && hash) {
    const { tree } = repo.commits[hash]
    const isFile = !!tree[file]
    const isDir = !file || Object.keys(tree).some((f) => f.startsWith(file + '/'))
    const p = { repo, at: ref || repo.head, hash, path: file }
    if (kind === '' || (kind === 'src' && isDir)) page = <Dir key={path} {...p} />
    else if (kind === 'src' && isFile) page = <File key={path} {...p} source={query.get('display') === 'source'} />
    else if (kind === 'blame' && isFile) page = <Blame key={path} {...p} />
    else if (kind === 'commits' && (isFile || isDir)) page = <Commits key={path} {...p} />
    else if (kind === 'commit' && ref && !file) page = <CommitPage key={path} repo={repo} commit={repo.commits[hash]} />
  }
  return (
    <Modern name="CourseGit" geek tools={<Search key={query.get('q')} q={query.get('q') ?? ''} />}>
      <div className="git" ref={root}>{page}</div>
    </Modern>
  )
}

function Search({ q }: { q: string }) {
  const { go } = useSite()
  const [v, setV] = useState(q)
  return (
    <form onSubmit={(e) => (e.preventDefault(), go(v.trim() ? '/?q=' + encodeURIComponent(v.trim()) : '/'))}>
      <input type="search" aria-label="搜索仓库" placeholder="搜索仓库" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

function Missing() {
  useTitle('404')
  return <p>没有这个页面。</p>
}

/** 任何分支上最近一次提交 */
const latest = (r: Repo) => Object.values(r.commits).reduce((a, b) => (Date.parse(a.date) > Date.parse(b.date) ? a : b))

function List({ repos, owner }: { repos: Repo[]; owner?: boolean }) {
  return (
    <ul className="rows git-repos">
      {[...repos].sort((a, b) => Date.parse(latest(b).date) - Date.parse(latest(a).date)).map((r) => {
        const [o, n] = r.path.split('/')
        return (
          <li key={r.path}>
            <div className="mono">
              {owner && <><A href={'/' + o}>{o}</A> / </>}
              <A href={'/' + r.path}><b>{n}</b></A>
            </div>
            <time>{day(latest(r))}</time>
            <p>{r.desc}</p>
          </li>
        )
      })}
    </ul>
  )
}
const listLines = (repos: Repo[]) => repos.map((r) => `${r.path}  ${r.desc}`)

function Home({ repos, q }: { repos: Repo[]; q: string }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const hit = repos.filter((r) => words.every((w) => `${r.path} ${r.desc} ${OWNERS[r.path.split('/')[0]]}`.toLowerCase().includes(w)))
  useTitle(q ? `${q} - CourseGit` : 'CourseGit')
  usePageShot(hit.length ? { title: 'CourseGit', lines: listLines(hit) } : null)
  return hit.length ? <List repos={hit} owner /> : <p>没有叫“{q}”的仓库。</p>
}

function Owner({ id, repos }: { id: string; repos: Repo[] }) {
  const mine = repos.filter((r) => r.path.startsWith(id + '/'))
  useTitle(id)
  usePageShot({ title: `${OWNERS[id]} ${id}`, lines: listLines(mine) })
  return (
    <>
      <h1>{OWNERS[id]} <span className="soft">{id}</span></h1>
      <List repos={mine} />
    </>
  )
}

interface At {
  repo: Repo
  /** 地址里写的引用名 */
  at: string
  hash: string
  path: string
}

/** 仓库各页共用的头：路径本身就是标题 */
function Head({ repo, at, path, kind, children }: Omit<At, 'hash'> & { kind: string; children?: ReactNode }) {
  const [owner, name] = repo.path.split('/')
  const seg = path ? path.split('/') : []
  const file = !!repo.commits[resolveRef(repo, at)!].tree[path]
  const views: [string, string][] = file ? [['src', '文件'], ['blame', '追溯'], ['commits', '提交']] : [['src', '文件'], ['commits', '提交']]
  return (
    <header className="git-head">
      <h1>
        <A href={'/' + owner}>{owner}</A> / {seg.length || kind === 'commit' ? <A href={href(repo, 'src', kind === 'commit' ? repo.head : at)}>{name}</A> : name}
        {seg.map((s, i) => (
          <span key={i}> / {i < seg.length - 1 ? <A href={href(repo, 'src', at, seg.slice(0, i + 1).join('/'))}>{s}</A> : s}</span>
        ))}
      </h1>
      {kind !== 'commit' && (
        <div className="git-bar">
          <RefPicker repo={repo} at={at} path={path} kind={kind} />
          <nav>
            {views.map(([k, label]) => <A key={k} href={href(repo, k, at, path)} aria-current={k === kind ? 'page' : undefined}>{label}</A>)}
            {file && <A href={href(repo, 'raw', at, path)}>原始文件</A>}
          </nav>
          {children}
        </div>
      )}
    </header>
  )
}

function Dir({ repo, at, hash, path }: At) {
  const { tree } = repo.commits[hash]
  const items = useMemo(() => {
    const pre = path && path + '/'
    const names = Object.keys(tree).filter((f) => f.startsWith(pre)).map((f) => f.slice(pre.length))
    const dirs = [...new Set(names.filter((n) => n.includes('/')).map((n) => n.split('/')[0]))].sort()
    const files = names.filter((n) => !n.includes('/')).sort()
    const touched = lastTouched(repo, hash, [...dirs, ...files].map((n) => pre + n))
    return [...dirs, ...files].map((n, i) => ({ name: n, dir: i < dirs.length, full: pre + n, commit: touched[pre + n] }))
  }, [repo, hash, tree, path])
  const readme = items.find((x) => x.name === 'README.md')
  useTitle(path ? `${path} - ${repo.path}` : repo.path)
  usePageShot({ title: [repo.path, path].filter(Boolean).join('/') + (at === repo.head ? '' : ` (${at})`), lines: items.map((x) => `${(x.name + (x.dir ? '/' : '')).padEnd(24)}${day(x.commit)}`) })
  return (
    <>
      <Head {...{ repo, at, path }} kind="src">{!path && <Clone repo={repo} />}</Head>
      <table className="git-files">
        <tbody>
          {items.map((x) => (
            <tr key={x.name}>
              <td><A href={href(repo, 'src', at, x.full)}>{x.name}{x.dir && '/'}</A></td>
              <td><A href={`/${repo.path}/commit/${x.commit.hash}`}>{subject(x.commit)}</A></td>
              <td>{day(x.commit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {readme && <Doc {...{ repo, at }} path={readme.full} text={repo.blobs[tree[readme.full]]} />}
    </>
  )
}

function Doc({ repo, at, path, text }: { repo: Repo; at: string; path: string; text: string }) {
  const dir = path.split('/').slice(0, -1)
  const link = (to: string) => {
    if (/^https?:|^[\w-]+(\.[\w-]+)*\.(cn|edu|org|com)\b/.test(to)) return to
    const out = [...dir]
    for (const s of to.split('/')) s === '..' ? out.pop() : s !== '.' && out.push(s)
    return href(repo, 'src', at, out.join('/'))
  }
  return <Markdown text={text} link={link} />
}

const topLines = (text: string) => text.split('\n').filter((l) => l.trim()).slice(0, 10)

function File({ repo, at, hash, path, source }: At & { source: boolean }) {
  const text = repo.blobs[repo.commits[hash].tree[path]]
  const md = path.endsWith('.md')
  useTitle(`${path} - ${repo.path}`)
  usePageShot(useSpot(repo, path, text, { title: `${repo.path}/${path}`, lines: topLines(text) }))
  return (
    <>
      <Head {...{ repo, at, path }} kind="src">
        {md && <A className="git-side" href={source ? href(repo, 'src', at, path) : '?display=source'}>{source ? '正文' : '源码'}</A>}
      </Head>
      {md && !source ? <Doc {...{ repo, at, path, text }} /> : <Code text={text} path={path} />}
    </>
  )
}

function Raw({ repo, at, path }: { repo: Repo; at: string; path: string }) {
  const text = repo.blobs[repo.commits[at].tree[path]]
  useTitle(path.split('/').pop()!)
  usePageShot(useSpot(repo, path, text, { title: path, lines: topLines(text) }))
  return <pre className="git-raw">{text}</pre>
}

function Blame({ repo, at, hash, path }: At) {
  const rows = useMemo(() => blame(repo, hash, path), [repo, hash, path])
  const text = repo.blobs[repo.commits[hash].tree[path]]
  const code = useMemo(() => highlight(text, path), [text, path])
  useTitle(`追溯 ${path}`)
  usePageShot(useSpot(repo, path, text, { title: `${repo.path}/${path}`, lines: rows.slice(0, 10).map((r) => `${short(r.commit.hash)} ${r.commit.author.name} ${day(r.commit)}  ${r.text}`) }))
  return (
    <>
      <Head {...{ repo, at, path }} kind="blame" />
      <table className="git-code git-blame wrap">
        <tbody>
          {rows.map((r, i) => {
            const first = rows[i - 1]?.commit !== r.commit
            return (
              <tr key={i} className={first && i ? 'git-cut' : undefined}>
                <td>{first && <div><A href={`/${repo.path}/commit/${r.commit.hash}`} title={subject(r.commit)}>{subject(r.commit)}</A><time>{day(r.commit)}</time></div>}</td>
                <td className="git-n">{i + 1}</td>
                <td>{code[i]}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

function Commits({ repo, at, hash, path }: At) {
  const list = useMemo(() => log(repo, hash, path ? { paths: [path] } : {}), [repo, hash, path])
  useTitle(`提交 - ${[repo.path, path].filter(Boolean).join('/')}`)
  usePageShot({ title: `${repo.path} 提交`, lines: list.slice(0, 12).map((c) => `${minute(c)}  ${c.author.name}  ${subject(c)}`) })
  return (
    <>
      <Head {...{ repo, at, path }} kind="commits" />
      <table className="git-commits">
        <tbody>
          {list.map((c) => (
            <tr key={c.hash}>
              <td><A href={`/${repo.path}/commit/${c.hash}`}>{subject(c)}</A></td>
              <td>{c.author.name}</td>
              <td>{minute(c)}</td>
              <td className="mono">{short(c.hash)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function CommitPage({ repo, commit: c }: { repo: Repo; commit: Commit }) {
  const files = useMemo(() => changesOf(repo, c), [repo, c])
  const [spot, setSpot] = useState<string | null>(null)
  const onView = useCallback((p: string) => setSpot(p), [])
  const text = files.find((f) => f.path === spot)
  const added = files.flatMap((f) => [f.path, ...f.hunks.flatMap((h) => h.lines.filter((l) => l.op !== ' ' && l.text.trim()).map((l) => l.op + l.text))])
  useTitle(`${short(c.hash)} ${subject(c)}`)
  usePageShot(useSpot(repo, spot, text ? repo.blobs[text.to || text.from] : '', { title: `${short(c.hash)} ${subject(c)}`, lines: [`${c.author.name}  ${minute(c)}`, ...added.slice(0, 10)], ...(files.some((f) => f.path === 'ops/b4-notes.md') ? { tag: 'memo-near' } : {}) }))
  const { ymd, hms, tz } = parts(c.date)
  const user = c.author.email.split('@')[0]
  const body = bodyOf(c)
  return (
    <>
      <Head repo={repo} at={c.hash} path="" kind="commit" />
      <h2>{subject(c)}</h2>
      {body && <Message repo={repo} text={body} />}
      <div className="git-meta">
        {OWNERS[user] ? <A href={'/' + user}>{c.author.name}</A> : c.author.name} &lt;{c.author.email}&gt;
        <time>{ymd} {hms} {tz}</time>
        <div className="mono">{c.hash}</div>
      </div>
      <p><A href={href(repo, 'src', c.hash)}>浏览文件</A></p>
      {files.length > 1 && (
        <ul className="git-changed mono">
          {files.map((f) => <li key={f.path}><A href={'#' + f.path}>{f.path}</A> {f.add > 0 && <ins>+{f.add}</ins>} {f.del > 0 && <del>−{f.del}</del>}</li>)}
        </ul>
      )}
      {files.map((f) => <FileChange key={f.path} repo={repo} commit={c} file={f} onView={onView} />)}
    </>
  )
}
