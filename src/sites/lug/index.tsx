import { useState } from 'react'
import { BOARD_LINE } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Emblem } from '@/ui/emblem'
import { Modern, type NavItem } from '@/ui/modern'
import { LINUX101 } from './data/linux101'
import { LOG, SURVEY_AT, SURVEY_LINES, slugOf, type Log } from './data/log'
import { NEWS, type Doc } from './data/news'
import { STAFF } from './data/staff'
import { WIKI } from './data/wiki'
import { Md, plain } from './md'
import './lug.css'

const under = (p: string) => (path: string) => path === p || path.startsWith(p + '/')
const NAV: NavItem[] = [
  { href: '/servers-log', label: '黑板报', match: under('/servers-log') },
  { href: '/101', label: 'Linux 101', match: under('/101') },
  { href: '/wiki', label: 'Wiki', match: under('/wiki') },
  { href: '/history/staff', label: '历届负责人' },
  { href: '/about', label: '关于' },
]

export default function Lug() {
  const { path } = useSite()
  return (
    <Modern geek name="NWLUG" nav={NAV} hero={path === '/' && <Front />}>
      <div className="lug">{page(path)}</div>
    </Modern>
  )
}

function page(path: string) {
  const [, a = '', b = '', c] = path.split('/')
  const one = (docs: Doc[]) => docs.find((d) => d.slug === b)
  if (c !== undefined) return <Missing />
  if (!a) return <Home />
  if (path === '/history/staff') return <Staff />
  if (path === '/about') return <About />
  if (a === 'servers-log') {
    if (!b) return <Board />
    const log = LOG.find((l) => slugOf(l) === b)
    return log ? <Entry key={b} log={log} /> : <Missing />
  }
  if (a === '101' || a === 'wiki') {
    const docs = a === '101' ? LINUX101 : WIKI
    const doc = one(docs)
    if (!b) return <Toc title={a === '101' ? 'Linux 101' : 'Wiki'} base={'/' + a} docs={docs} num={a === '101'} />
    return doc ? <Article key={b} doc={doc} next={a === '101' ? docs[docs.indexOf(doc) + 1] : undefined} /> : <Missing />
  }
  const news = a === 'news' && one(NEWS)
  return news ? <Article key={b} doc={news} /> : <Missing />
}

function Missing() {
  useTitle('404')
  return <p>没有这个页面。可能是我们删了，也可能是它从来没有存在过。</p>
}

function Home() {
  useTitle('开物开源协会 NWLUG')
  usePageShot({ title: '开物开源协会', lines: NEWS.map((n) => `${n.date}  ${n.title}`) })
  return (
    <ul className="lug-news">
      {NEWS.map((n) => (
        <li key={n.slug}>
          <time>{n.date}</time>
          <A href={'/news/' + n.slug}>{n.title}</A>
        </li>
      ))}
    </ul>
  )
}

const SERVICES: [string, string][] = [
  ['CourseGit', 'git.lug.nwst.edu.cn'],
  ['Freeshell', 'shell.lug.nwst.edu.cn'],
  ['工具箱', 'tools.lug.nwst.edu.cn'],
  ['镜像站', 'mirrors.lug.nwst.edu.cn'],
]

function Front() {
  return (
    <div className="lug-front">
      <div>
        <strong>开物开源协会</strong>
        <ul>
          {SERVICES.map(([n, u]) => (
            <li key={u}><A href={u}>{n}</A></li>
          ))}
        </ul>
      </div>
      <Emblem size={250} ring={false} />
    </div>
  )
}

function Article({ doc, next }: { doc: Doc; next?: Doc }) {
  useTitle(doc.title)
  usePageShot({ title: doc.title, lines: plain(doc.body).slice(0, 8) })
  return (
    <article>
      <h1>{doc.title}</h1>
      {doc.date && <p className="lug-by"><time>{doc.date}</time></p>}
      <Md>{doc.body}</Md>
      {next && <p className="lug-next">下一节 <A href={'/101/' + next.slug}>{next.title}</A></p>}
    </article>
  )
}

function Toc({ title, base, docs, num }: { title: string; base: string; docs: Doc[]; num: boolean }) {
  useTitle(title)
  usePageShot({ title, lines: docs.map((d, i) => (num ? `${i + 1}  ${d.title}` : d.title)) })
  return (
    <ol className={num ? 'lug-toc num' : 'lug-toc'}>
      {docs.map((d) => <li key={d.slug}><A href={`${base}/${d.slug}`}>{d.title}</A></li>)}
    </ol>
  )
}

const YEARS = [...new Set(LOG.map((l) => l.at.slice(0, 4)))]

function Board() {
  const { query, go } = useSite()
  const year = query.get('year') ?? ''
  const q = query.get('q') ?? ''
  const [draft, setDraft] = useState(q)
  const [from, setFrom] = useState(q)
  if (from !== q) {
    setFrom(q)
    setDraft(q)
  }
  const url = (y: string, k: string) => {
    const p = new URLSearchParams()
    if (y) p.set('year', y)
    if (k) p.set('q', k)
    return '/servers-log' + (p.size ? '?' + p : '')
  }
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const list = LOG.filter((l) => {
    const text = [l.at, l.who, l.title, ...plain(l.body)].join('\n').toLowerCase()
    return l.at.startsWith(year) && words.every((w) => text.includes(w))
  })
  useTitle('运维黑板报')
  usePageShot({ title: '运维黑板报', lines: list.slice(0, 14).map((l) => `${l.at.slice(0, 10)}  ${l.title}  ${l.who}`) })
  return (
    <>
      <form className="lug-find" onSubmit={(e) => (e.preventDefault(), go(url(year, draft.trim())))}>
        <select aria-label="年份" value={year} onChange={(e) => go(url(e.target.value, q))}>
          <option value="">全部年份</option>
          {YEARS.map((y) => <option key={y}>{y}</option>)}
        </select>
        <input type="search" aria-label="搜索黑板报" placeholder="搜索" value={draft} onChange={(e) => setDraft(e.target.value)} />
      </form>
      {list.length ? (
        <ul className="lug-log">
          {list.map((l) => (
            <li key={l.at}>
              <time>{l.at.slice(0, 10)}</time>
              <A href={'/servers-log/' + slugOf(l)}>{l.title}</A>
              <span>{l.who}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p>{year && `${year} 年`}没有写到“{q}”的记录。</p>
      )}
    </>
  )
}

function Entry({ log }: { log: Log }) {
  const survey = log.at === SURVEY_AT
  const board = log.at === BOARD_LINE.at
  const head = `${log.at}  ${log.who}`
  useTitle(log.title)
  useSeen('survey', survey)
  useSeen('board0110', board)
  usePageShot(
    survey ? { title: log.title, lines: SURVEY_LINES, tag: 'survey' }
    : board ? { title: '运维黑板报', lines: [head, BOARD_LINE.text], tag: 'board0110', file: BOARD_LINE.file }
    : { title: log.title, lines: [head, ...plain(log.body).slice(0, 10)] },
  )
  return (
    <article>
      <h1>{log.title}</h1>
      <p className="lug-by"><time>{log.at}</time><span className="mono">{log.who}</span></p>
      <Md>{log.body}</Md>
    </article>
  )
}

function Staff() {
  useTitle('历届负责人')
  useSeen('staff')
  const i = STAFF.findIndex(([, posts]) => posts.some((p) => p.id === BOARD_LINE.who))
  usePageShot({
    title: '历届负责人',
    lines: STAFF.slice(i - 1, i + 2).flatMap(([term, posts]) => [term, ...posts.map((p) => `  ${p.role}  ${p.name} (${p.id})${p.note ? '  ' + p.note : ''}`)]),
    tag: 'staff',
  })
  return (
    <div className="lug-staff">
      {STAFF.map(([term, posts]) => (
        <section key={term}>
          <h2>{term}</h2>
          <ul>
            {posts.map((p) => (
              <li key={p.role + p.id}>
                <span>{p.role}</span>
                <span>{p.name}</span>
                <span className="mono">{p.id}</span>
                <span>{p.note}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

const ABOUT = `
开物开源协会是一群喜欢折腾电脑的南梧学生，2010 年秋天开始的。名字取自《天工开物》。

我们维护 CourseGit、Freeshell、镜像站和工具箱，每年秋天讲四次 Linux 101，十月底办一场信息安全赛。这些东西全校都在用，值班的是五六个人，出了故障先道歉，再修，然后写进[黑板报](/servers-log)。

## 参加

每周三晚七点，东图三楼活动室，推门进来就行。没有报名表，没有面试，没有会费。来过三次，你就算会员了，可以在秋天的全员大会上投票，也可以被投票。

不会写代码没有关系。写讲义、搬机器、画海报、记账，每一样都缺人，尤其是记账。

想管服务器的，先跟着值一个月班，坐在旁边看。学会的第一件事通常是动手之前先备份。

## 赞助

收过退役的服务器、硬盘、一台显示器、两箱橘子。不收钱，收了要做账。
`

function About() {
  useTitle('关于 NWLUG')
  usePageShot({ title: '关于 NWLUG', lines: plain(ABOUT).slice(0, 5) })
  return <Md>{ABOUT}</Md>
}
