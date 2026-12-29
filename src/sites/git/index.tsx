import { useState, type ReactNode } from 'react'
import { findRepo, resolveRef } from '@/kernel/git'
import { useSite, useTitle } from '@/kernel/site'
import { Modern, type NavItem } from '@/ui/modern'
import { Blame, CommitPage, Commits, Dir, Empty, File, Raw } from './code'
import { Compare } from './compare'
import { Editor, Fork, NewRepo } from './edit'
import { Activity, Find, Home, MyThreads, Notices, Owner, RepoSettings, Search, Settings } from './home'
import { HubProvider, ME, useHub, visible } from './hub'
import { ORGS, PEOPLE } from './people'
import { useScroll } from './parts'
import { GraphPage, Refs } from './refs'
import { canPush } from './state'
import { NewIssue, ThreadPage, Threads } from './talk'
import './git.css'

export default function Git() {
  return <HubProvider><Site /></HubProvider>
}

function Site() {
  const { path, query } = useSite()
  const hub = useHub()
  const root = useScroll()
  const [, owner = '', name = '', kind = '', ...tail] = path.split('/')
  const full = hub.moved[`${owner}/${name}`] ?? `${owner}/${name}`
  const repo = findRepo(hub.repos, full)

  // 分支名里可能有斜杠，从长的开始试
  const cut = (() => {
    if (!repo || !tail.length) return { ref: repo?.head ?? '', file: '' }
    for (let i = tail.length; i > 0; i--) {
      const ref = tail.slice(0, i).join('/')
      if (ref in repo.branches || ref in repo.tags) return { ref, file: tail.slice(i).join('/') }
    }
    return { ref: tail[0], file: tail.slice(1).join('/') }
  })()
  const { ref, file } = cut
  const hash = repo ? resolveRef(repo, ref) : null
  if (kind === 'raw' && repo && hash && visible(hub, repo) && repo.commits[hash].tree[file]) return <Raw key={path} repo={repo} at={hash} path={file} />

  const page = (): ReactNode => {
    if (!owner) return query.has('q') ? <Search /> : <Home />
    if (!name) {
      if (owner === 'activity') return <Activity />
      if (owner === 'issues' || owner === 'pulls') return <MyThreads key={owner} pull={owner === 'pulls'} />
      if (owner === 'notifications') return <Notices />
      if (owner === 'search') return <Search />
      if (owner === 'new') return <NewRepo />
    }
    if (owner === 'settings' && !kind) return <Settings key={name} tab={name} />
    if (!name) return owner in PEOPLE || owner in ORGS ? <Owner key={owner} id={owner} /> : <Missing />
    if (!repo || !visible(hub, repo)) return <Missing />
    const mine = canPush(repo.path)
    const n = Number(tail[0])
    switch (kind) {
      case 'issues':
        if (!tail.length) return <Threads key={path + query} repo={repo} pull={false} />
        if (tail[0] === 'new') return <NewIssue repo={repo} />
        return tail.length === 1 && n ? <ThreadPage key={path} repo={repo} n={n} pull={false} view="" /> : <Missing />
      case 'pulls':
        return tail.length ? <Missing /> : <Threads key={path + query} repo={repo} pull />
      case 'pull':
        return n && tail.length < 3 && ['', 'commits', 'files'].includes(tail[1] ?? '') ? <ThreadPage key={repo.path + n} repo={repo} n={n} pull view={tail[1] ?? ''} /> : <Missing />
      case 'settings':
        return mine ? <RepoSettings key={path} repo={repo} /> : <Missing />
      case 'fork':
        return mine ? <Missing /> : <Fork repo={repo} />
      case 'new':
        return (!hash && ref === 'main') || ref in repo.branches || !tail.length ? <Editor key={path} repo={repo} at={ref || repo.head} path={file} mode="new" /> : <Missing />
    }
    if (kind === 'compare' && repo.branches[repo.head]) return <Compare repo={repo} spec={tail.join('/') || `${repo.head}...`} />
    if (!hash) return kind === '' || kind === 'commits' || kind === 'branches' ? <Empty repo={repo} /> : <Missing />
    const { tree } = repo.commits[hash]
    const isFile = !!tree[file]
    const isDir = !file || Object.keys(tree).some((f) => f.startsWith(file + '/'))
    const p = { repo, at: ref, hash, path: file }
    switch (kind) {
      case '':
        return <Dir key={path} {...p} />
      case 'src':
        return isFile ? <File key={path} {...p} source={query.get('display') === 'source'} /> : isDir ? <Dir key={path} {...p} /> : <Missing />
      case 'blame':
        return isFile ? <Blame key={path} {...p} /> : <Missing />
      case 'commits':
        return isFile || isDir ? <Commits key={path} {...p} /> : <Missing />
      case 'commit':
        return tail.length === 1 ? <CommitPage key={path} repo={repo} commit={repo.commits[hash]} /> : <Missing />
      case 'edit':
      case 'delete':
        return isFile && ref in repo.branches ? <Editor key={path} {...p} mode={kind} /> : <Missing />
      case 'branches':
        return <Refs repo={repo} />
      case 'graph':
        return <GraphPage repo={repo} />
      case 'find':
        return <Find key={path} repo={repo} at={ref} />
    }
    return <Missing />
  }

  const unread = hub.notes.filter((x) => !x.seen).length
  const nav: NavItem[] = [
    { href: '/activity', label: '动态' },
    { href: '/issues', label: '议题' },
    { href: '/pulls', label: '合并请求' },
    { href: '/notifications', label: unread ? `通知（${unread}）` : '通知' },
    { href: '/' + ME.user, label: ME.user },
  ]
  return (
    <div className="git-app">
      <Modern name="CourseGit" geek nav={nav} tools={<SearchBox key={query.get('q')} q={query.get('q') ?? ''} />}>
        <div className="git" ref={root}>{page()}</div>
      </Modern>
    </div>
  )
}

function SearchBox({ q }: { q: string }) {
  const { go, path, query } = useSite()
  const [v, setV] = useState(q)
  const keep = path === '/search' ? (query.get('in') ?? 'repos') : 'repos'
  return (
    <form onSubmit={(e) => (e.preventDefault(), v.trim() && go('/search?' + new URLSearchParams({ q: v.trim(), in: keep })))}>
      <input type="search" aria-label="搜索" placeholder="搜索" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

function Missing() {
  useTitle('404')
  return <p>没有这个页面。</p>
}
