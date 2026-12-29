import { useMemo, useState, type ReactNode } from 'react'
import { blame, bodyOf, changesOf, lastTouched, log, resolveRef, short, subject, type Commit, type Repo } from '@/kernel/git'
import { parts } from '@/kernel/git/format'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { highlight } from './highlight'
import { RepoActions, useHub, User } from './hub'
import { Markdown } from './markdown'
import { changedLines, Changes, Clone, Code, day, href, Message, minute, RefPicker, useSpot } from './parts'
import { userOf } from './people'
import { canPush } from './state'
import { archive } from './tar'

export interface At {
  repo: Repo
  /** 地址里写的引用名 */
  at: string
  hash: string
  path: string
}

const TABS = [['', '文件'], ['commits', '提交'], ['branches', '分支'], ['issues', '议题'], ['pulls', '合并请求']] as const

/** 仓库各页共用的头：路径本身就是标题 */
export function RepoHead({ repo, tab }: { repo: Repo; tab: string }) {
  const hub = useHub()
  const [owner, name] = repo.path.split('/')
  const meta = hub.meta[repo.path]
  const mine = canPush(repo.path)
  const origin = meta?.from
  return (
    <header className="git-head">
      <div className="git-title">
        <h1><A href={'/' + owner}>{owner}</A> / {tab === '' ? name : <A href={'/' + repo.path}>{name}</A>}</h1>
        <RepoActions repo={repo} />
      </div>
      {(origin || meta?.vis === 'private') && (
        <p className="soft">{[meta?.vis === 'private' && '私有'].filter(Boolean).join('')}{origin && <>{meta?.vis === 'private' && '，'}派生自 <A href={'/' + origin}>{origin}</A></>}</p>
      )}
      <nav className="git-tabs">
        {TABS.map(([k, label]) => <A key={k} href={`/${repo.path}${k && '/' + k}`} aria-current={k === tab ? 'page' : undefined}>{label}</A>)}
        {mine && <A href={`/${repo.path}/settings`} aria-current={tab === 'settings' ? 'page' : undefined}>设置</A>}
      </nav>
    </header>
  )
}

/** 某个文件或目录的头：路径写全，后面是能对它做的事 */
function Head({ repo, at, path, kind, children }: Omit<At, 'hash'> & { kind: string; children?: ReactNode }) {
  const [owner, name] = repo.path.split('/')
  const seg = path.split('/')
  const file = !!repo.commits[resolveRef(repo, at)!].tree[path]
  const views: [string, string][] = file ? [['src', '文件'], ['blame', '追溯'], ['commits', '提交']] : [['src', '文件'], ['commits', '提交']]
  return (
    <header className="git-head">
      <h1>
        <A href={'/' + owner}>{owner}</A> / <A href={href(repo, 'src', at)}>{name}</A>
        {seg.map((s, i) => (
          <span key={i}> / {i < seg.length - 1 ? <A href={href(repo, 'src', at, seg.slice(0, i + 1).join('/'))}>{s}</A> : s}</span>
        ))}
      </h1>
      <div className="git-bar">
        <RefPicker repo={repo} at={at} path={path} kind={kind} />
        <nav>
          {views.map(([k, label]) => <A key={k} href={href(repo, k, at, path)} aria-current={k === kind ? 'page' : undefined}>{label}</A>)}
          {file && <A href={href(repo, 'raw', at, path)}>原始文件</A>}
        </nav>
        {children}
      </div>
    </header>
  )
}

/** 还没有推过的仓库 */
export function Empty({ repo }: { repo: Repo }) {
  useTitle(repo.path)
  usePageShot(null)
  const url = `https://git.lug.nwst.edu.cn/${repo.path}.git`
  return (
    <>
      <RepoHead repo={repo} tab="" />
      <p>仓库还是空的。<A href={`/${repo.path}/new/main`}>在网页上新建一个文件</A>，或者从命令行推上来：</p>
      <pre>{`git init -b main\ngit add README.md\ngit commit -m "第一次提交"\ngit remote add origin ${url}\ngit push -u origin main`}</pre>
    </>
  )
}

export function Dir({ repo, at, hash, path }: At) {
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
  const w = useWorld()
  const [got, setGot] = useState(false)
  const name = repo.path.split('/')[1]
  const onBranch = at in repo.branches
  const save = () => {
    const dir = `${name}-${/^[0-9a-f]{40}$/.test(at) ? short(at) : at.replace(/\//g, '-')}`
    saveFile(w, dir + '.tar', archive(repo, hash, dir), 'git.lug.nwst.edu.cn')
    setGot(true)
  }
  const tools = (
    <span className="git-side">
      <A href={`/${repo.path}/find/${at}`}>查找文件</A>
      {onBranch && <A href={`/${repo.path}/new/${at}${path && '/' + path}`}>新建文件</A>}
      {!path && (got ? <A href="下载内容">已下载</A> : <button className="btn plain" onClick={save}>下载 tar</button>)}
    </span>
  )
  return (
    <>
      {path ? <Head {...{ repo, at, path }} kind="src">{tools}</Head> : (
        <>
          <RepoHead repo={repo} tab="" />
          <div className="git-bar">
            <RefPicker repo={repo} at={at} path="" kind="src" />
            <Clone repo={repo} />
            {tools}
          </div>
          {!readme && repo.desc && <p className="git-desc">{repo.desc}</p>}
        </>
      )}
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

export function File({ repo, at, hash, path, source }: At & { source: boolean }) {
  const w = useWorld()
  const [got, setGot] = useState(false)
  const text = repo.blobs[repo.commits[hash].tree[path]]
  const md = path.endsWith('.md')
  useTitle(`${path} - ${repo.path}`)
  usePageShot(useSpot(repo, path, text, { title: `${repo.path}/${path}`, lines: topLines(text) }))
  return (
    <>
      <Head {...{ repo, at, path }} kind="src">
        <span className="git-side">
          {md && <A href={source ? href(repo, 'src', at, path) : '?display=source'}>{source ? '正文' : '源码'}</A>}
          {got ? <A href="下载内容">已下载</A> : <button className="btn plain" onClick={() => (saveFile(w, path.split('/').pop()!, text, 'git.lug.nwst.edu.cn'), setGot(true))}>下载</button>}
          {at in repo.branches && <><A href={`/${repo.path}/edit/${at}/${path}`}>修改</A><A href={`/${repo.path}/delete/${at}/${path}`}>删除</A></>}
        </span>
      </Head>
      {md && !source ? <Doc {...{ repo, at, path, text }} /> : <Code text={text} path={path} />}
    </>
  )
}

export function Raw({ repo, at, path }: { repo: Repo; at: string; path: string }) {
  const text = repo.blobs[repo.commits[at].tree[path]]
  useTitle(path.split('/').pop()!)
  usePageShot(useSpot(repo, path, text, { title: path, lines: topLines(text) }))
  return <pre className="git-raw">{text}</pre>
}

export function Blame({ repo, at, hash, path }: At) {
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

export function Commits({ repo, at, hash, path }: At) {
  const list = useMemo(() => log(repo, hash, path ? { paths: [path] } : {}), [repo, hash, path])
  useTitle(`提交 - ${[repo.path, path].filter(Boolean).join('/')}`)
  usePageShot({ title: `${repo.path} 提交`, lines: list.slice(0, 12).map((c) => `${minute(c)}  ${c.author.name}  ${subject(c)}`) })
  return (
    <>
      {path ? <Head {...{ repo, at, path }} kind="commits" /> : (
        <>
          <RepoHead repo={repo} tab="commits" />
          <div className="git-bar">
            <RefPicker repo={repo} at={at} path="" kind="commits" />
            <span className="git-side"><A href={`/${repo.path}/graph`}>提交图</A><A href={`/${repo.path}/compare`}>比较</A></span>
          </div>
        </>
      )}
      <table className="git-commits">
        <tbody>
          {list.map((c) => (
            <tr key={c.hash}>
              <td><A href={`/${repo.path}/commit/${c.hash}`}>{subject(c)}</A></td>
              <td><User id={userOf(c.author)} /></td>
              <td>{minute(c)}</td>
              <td className="mono">{short(c.hash)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function CommitPage({ repo, commit: c }: { repo: Repo; commit: Commit }) {
  const files = useMemo(() => changesOf(repo, c), [repo, c])
  const near = files.some((f) => f.path === 'ops/b4-notes.md')
  const { ymd, hms, tz } = parts(c.date)
  const user = userOf(c.author)
  const body = bodyOf(c)
  useTitle(`${short(c.hash)} ${subject(c)}`)
  return (
    <>
      <RepoHead repo={repo} tab="commit" />
      <h2>{subject(c)}</h2>
      {body && <Message repo={repo} text={body} />}
      <div className="git-meta">
        <A href={'/' + user}>{c.author.name}</A> &lt;{c.author.email}&gt;
        <time>{ymd} {hms} {tz}</time>
        <div className="mono">{c.hash}</div>
      </div>
      <p className="git-links">
        <A href={href(repo, 'src', c.hash)}>浏览文件</A>
        {c.parents.map((p) => <A key={p} href={`/${repo.path}/commit/${p}`}>父提交 {short(p)}</A>)}
      </p>
      <Changes
        repo={repo}
        files={files}
        shot={{ title: `${short(c.hash)} ${subject(c)}`, lines: [`${c.author.name}  ${minute(c)}`, ...changedLines(files).slice(0, 10)], ...(near ? { tag: 'memo-near' } : {}) }}
        linkOf={(f) => href(repo, 'src', f.status === 'D' ? c.parents[0] : c.hash, f.path)}
      />
    </>
  )
}
