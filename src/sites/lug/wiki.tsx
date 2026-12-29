import { use, useMemo } from 'react'
import { findRepo, loadRepos, log, subject, type Commit, type Repo } from '@/kernel/git'
import { diffText } from '@/kernel/git/diff'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { Markdown } from '@/sites/git/markdown'
import { day, Hunks, minute } from '@/sites/git/parts'
import { repos } from '@/sites/git/state'
import { useWorld } from '@/world/ledger'
import { plain } from './md'
import '@/sites/git/git.css'

const REPO = 'nwlug/wiki'
const GIT = 'git.lug.nwst.edu.cn/' + REPO

/** Wiki 的源文件在 CourseGit 上，那边合进 main，这里就变 */
export function useWiki(): Repo {
  const w = useWorld()
  return findRepo(repos(w, use(loadRepos())), REPO)!
}
const titleOf = (text: string) => text.split('\n')[0].replace(/^# */, '')
const bodyOf = (text: string) => text.split('\n').slice(1).join('\n').trim()

export interface Entry {
  slug: string
  title: string
  body: string
}
/** 全部文章，order.txt 里写了顺序，没写的排在后面 */
export function entries(r: Repo): Entry[] {
  const { tree } = r.commits[r.branches[r.head]]
  const text = (p: string) => r.blobs[tree[p]] ?? ''
  const order = text('order.txt').split('\n').map((s) => s.trim()).filter(Boolean)
  const all = Object.keys(tree).filter((p) => /^[^/]+\.md$/.test(p) && p !== 'README.md').map((p) => p.slice(0, -3))
  return [...order.filter((s) => all.includes(s)), ...all.filter((s) => !order.includes(s)).sort()].map((slug) => ({ slug, title: titleOf(text(slug + '.md')), body: bodyOf(text(slug + '.md')) }))
}

export function WikiIndex() {
  const list = entries(useWiki())
  useTitle('Wiki')
  usePageShot({ title: 'Wiki', lines: list.map((e) => e.title) })
  return (
    <>
      <ol className="lug-toc">{list.map((e) => <li key={e.slug}><A href={'/wiki/' + e.slug}>{e.title}</A></li>)}</ol>
      <p className="lug-tail"><A href={`${GIT}/new/main`}>写一篇</A></p>
    </>
  )
}

const link = (to: string) => (/^[\w-]+\.md$/.test(to) ? '/wiki/' + to.slice(0, -3) : to)

export function WikiPage({ slug, view }: { slug: string; view: string }) {
  const r = useWiki()
  const path = slug + '.md'
  const tip = r.commits[r.branches[r.head]]
  const list = useMemo(() => log(r, tip.hash, { paths: [path] }), [r, tip, path])
  const now = r.blobs[tip.tree[path]]
  const old = view && view !== 'history' ? list.find((c) => c.hash.startsWith(view)) : undefined
  if (now === undefined || (view && view !== 'history' && !old)) return null
  if (view === 'history') return <History slug={slug} title={titleOf(now)} list={list} />
  return <Article r={r} slug={slug} text={old ? r.blobs[old.tree[path]] : now} now={now} old={old} last={list[0]} />
}

function Article({ slug, text, now, old, last }: { r: Repo; slug: string; text: string; now: string; old?: Commit; last: Commit }) {
  const title = titleOf(text)
  const hunks = useMemo(() => (old ? diffText(text, now) : []), [old, text, now])
  useTitle(title)
  usePageShot({ title: old ? `${title}（${day(old)}）` : title, lines: plain(bodyOf(text)).slice(0, 8) })
  return (
    <article className="lug-wiki">
      <h1>{title}</h1>
      {old && <p className="lug-by">{day(old)} 的版本。<A href={'/wiki/' + slug}>看现在的</A></p>}
      <Markdown text={bodyOf(text)} link={link} />
      <p className="lug-tail">
        {!old && <A href={`${GIT}/edit/main/${slug}.md`}>修改</A>}
        <A href={`/wiki/${slug}/history`}>历史版本</A>
        {!old && <time>{last.author.name} {day(last)}</time>}
      </p>
      {hunks.length > 0 && (
        <>
          <h2>和现在的差别</h2>
          <Hunks hunks={hunks} />
        </>
      )}
    </article>
  )
}

function History({ slug, title, list }: { slug: string; title: string; list: Commit[] }) {
  useTitle(`历史版本 - ${title}`)
  usePageShot({ title: `${title} 历史版本`, lines: list.map((c) => `${minute(c)}  ${c.author.name}  ${subject(c)}`) })
  return (
    <>
      <h1><A href={'/wiki/' + slug}>{title}</A></h1>
      <ul className="lug-log lug-past">
        {list.map((c, i) => (
          <li key={c.hash}>
            <time>{day(c)}</time>
            <A href={i ? `/wiki/${slug}/${c.hash.slice(0, 10)}` : '/wiki/' + slug}>{subject(c)}</A>
            <span>{c.author.name}</span>
          </li>
        ))}
      </ul>
    </>
  )
}
