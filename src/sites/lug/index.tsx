import { useState, type ReactNode } from 'react'
import { BOARD_LINE } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Emblem } from '@/ui/emblem'
import { Modern, type NavItem } from '@/ui/modern'
import { useGame } from '@/kernel/store'
import { act, useWorld } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { eventOf } from './data/events'
import { EXERCISES, exId } from './data/exercises'
import { LINUX101 } from './data/linux101'
import { LOG as LOGS, SURVEY_AT, SURVEY_LINES, slugOf, type Log } from './data/log'
import { NEWS, type Doc } from './data/news'
import { STAFF } from './data/staff'
import { coming, EventPage, Events, Members, Rows } from './events'
import { Md, plain } from './md'
import { Status } from './status'
import { entries, useWiki, WikiIndex, WikiPage } from './wiki'
import { done } from './world'
import './lug.css'

const under = (p: string) => (path: string) => path === p || path.startsWith(p + '/')
const NAV: NavItem[] = [
  { href: '/servers-log', label: '黑板报', match: under('/servers-log') },
  { href: '/101', label: 'Linux 101', match: under('/101') },
  { href: '/wiki', label: 'Wiki', match: under('/wiki') },
  { href: '/events', label: '活动', match: under('/events') },
  { href: '/history/staff', label: '历届负责人' },
  { href: '/about', label: '关于' },
]

export default function Lug() {
  const { path, query } = useSite()
  if (path === '/feed.xml') return <Feed />
  return (
    <div className="lug-app">
      <Modern geek name="NWLUG" nav={NAV} hero={path === '/' && <Front />} tools={<SearchBox key={query.get('q')} q={path === '/search' ? (query.get('q') ?? '') : ''} />}>
        <div className="lug">{page(path)}</div>
      </Modern>
    </div>
  )
}

function page(path: string): ReactNode {
  const [, a = '', b = '', c = '', more] = path.split('/')
  if (more !== undefined || (c && a !== 'wiki')) return <Missing />
  if (!a) return <Home />
  if (path === '/history/staff') return <Staff />
  if (path === '/about') return <About />
  if (path === '/status') return <Status />
  if (path === '/members') return <Members />
  if (path === '/search') return <Search />
  if (a === 'events') return !b ? <Events /> : eventOf(b) ? <EventPage key={b} slug={b} /> : <Missing />
  if (a === 'servers-log') return b ? <Entry key={b} slug={b} /> : <Board />
  if (a === 'wiki') return b ? <WikiAt key={path} slug={b} view={c} /> : <WikiIndex />
  if (a === '101') {
    const doc = LINUX101.find((d) => d.slug === b)
    if (!b) return <Lessons />
    return doc ? <Article key={b} doc={doc}><Practice slug={b} /><Next doc={LINUX101[LINUX101.indexOf(doc) + 1]} /></Article> : <Missing />
  }
  return a === 'news' ? <NewsPage key={b} slug={b} /> : <Missing />
}

function SearchBox({ q }: { q: string }) {
  const { go } = useSite()
  const [v, setV] = useState(q)
  return (
    <form onSubmit={(e) => (e.preventDefault(), v.trim() && go('/search?' + new URLSearchParams({ q: v.trim() })))}>
      <input type="search" aria-label="搜索" placeholder="搜索" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

/** 到了那个时刻才贴出来 */
const useNews = () => {
  const clock = useGame((s) => s.clock)
  return NEWS.filter((n) => clockOf(n.date!) <= clock)
}
const useLog = () => {
  const clock = useGame((s) => s.clock)
  return LOGS.filter((l) => clockOf(l.at) <= clock)
}

function Missing() {
  useTitle('404')
  return <p>没有这个页面。可能是我们删了，也可能是它从来没有存在过。</p>
}

function WikiAt({ slug, view }: { slug: string; view: string }) {
  const known = entries(useWiki()).some((e) => e.slug === slug)
  return (known && <WikiPage slug={slug} view={view} />) || <Missing />
}

function Home() {
  const w = useWorld()
  const next = coming(w).slice(0, 3)
  // 上面已经列着的活动，公告就不再说一遍
  const news = useNews().filter((n) => !next.some((e) => e.title === n.title))
  useTitle('开物开源协会 NWLUG')
  usePageShot({ title: '开物开源协会', lines: news.map((n) => `${n.date!.slice(0, 10)}  ${n.title}`) })
  return (
    <>
      <Rows list={next} />
      <ul className="lug-news">
        {news.map((n) => (
          <li key={n.slug}>
            <time>{n.date!.slice(0, 10)}</time>
            <A href={'/news/' + n.slug}>{n.title}</A>
          </li>
        ))}
      </ul>
    </>
  )
}

function NewsPage({ slug }: { slug: string }) {
  const doc = useNews().find((d) => d.slug === slug)
  return doc ? <Article doc={doc} /> : <Missing />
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

function Article({ doc, children }: { doc: Doc; children?: ReactNode }) {
  useTitle(doc.title)
  usePageShot({ title: doc.title, lines: plain(doc.body).slice(0, 8) })
  return (
    <article>
      <h1>{doc.title}</h1>
      {doc.date && <p className="lug-by"><time>{doc.date.slice(0, 10)}</time></p>}
      <Md>{doc.body}</Md>
      {children}
    </article>
  )
}
const Next = ({ doc }: { doc?: Doc }) => (doc ? <p className="lug-next">下一节 <A href={'/101/' + doc.slug}>{doc.title}</A></p> : null)

/** 每节后面的练习，做完自己打勾 */
function Practice({ slug }: { slug: string }) {
  const w = useWorld()
  const ok = done(w)
  const [open, setOpen] = useState<number[]>([])
  return (
    <section className="lug-ex">
      <h2>练习</h2>
      <p>在 <A href="shell.lug.nwst.edu.cn">Freeshell</A> 里做，做完自己打勾。</p>
      <ol>
        {EXERCISES[slug].map((x, i) => {
          const id = exId(slug, i)
          const show = open.includes(i)
          return (
            <li key={id}>
              <label><input type="checkbox" checked={ok.has(id)} onChange={(e) => act('lug.done', { ex: id, on: e.target.checked })} /> <Md>{x.ask}</Md></label>
              <button className="btn plain" onClick={() => setOpen(show ? open.filter((n) => n !== i) : [...open, i])}>{show ? '收起' : '一种做法'}</button>
              {show && <pre>{x.try.join('\n')}{x.keys && (slug === 'help' ? '\n\n/offset 回车，n 下一处，q 退出' : '\n\nCtrl+C')}</pre>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function Lessons() {
  const w = useWorld()
  const ok = done(w)
  useTitle('Linux 101')
  usePageShot({ title: 'Linux 101', lines: LINUX101.map((d, i) => `${i + 1}  ${d.title}`) })
  return (
    <ol className="lug-toc num">
      {LINUX101.map((d) => {
        const all = EXERCISES[d.slug].length
        const n = EXERCISES[d.slug].filter((_, i) => ok.has(exId(d.slug, i))).length
        return <li key={d.slug}><A href={`/101/${d.slug}`}>{d.title}</A>{n > 0 && <span className="soft">{n === all ? '练习做完了' : `练习 ${n} / ${all}`}</span>}</li>
      })}
    </ol>
  )
}

const YEARS = [...new Set(LOGS.map((l) => l.at.slice(0, 4)))]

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
  const list = useLog().filter((l) => {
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
        <A href="/status">服务状态</A>
        <A href="/feed.xml">RSS</A>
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

function Entry({ slug }: { slug: string }) {
  const log = useLog().find((l) => slugOf(l) === slug)
  return log ? <EntryOf log={log} /> : <Missing />
}
function EntryOf({ log }: { log: Log }) {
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

每周三晚七点，东图三楼活动室，推门进来就行。没有报名表，没有面试，没有会费。来过三次，你就算会员了，可以在秋天的全员大会上投票，也可以被投票。帮我们改好一处 Wiki 或者讲义也算来过一次，都记在[签到本](/members)上。最近有哪些事，看[活动](/events)。

不会写代码没有关系。写讲义、搬机器、画海报、记账，每一样都缺人，尤其是记账。

想管服务器的，先跟着值一个月班，坐在旁边看。学会的第一件事通常是动手之前先备份。

## 东西坏了

先看[服务状态](/status)，再到 [nwlug/services](git.lug.nwst.edu.cn/nwlug/services/issues) 开个议题。不方便开的，写信到 lug@nwst.edu.cn，回得慢一点。

## 赞助

收过退役的服务器、硬盘、一台显示器、两箱橘子。不收钱，收了要做账。
`

function About() {
  useTitle('关于 NWLUG')
  usePageShot({ title: '关于 NWLUG', lines: plain(ABOUT).slice(0, 5) })
  return <Md>{ABOUT}</Md>
}

const cut = (s: string, words: string[]) => {
  const low = s.toLowerCase()
  const at = Math.max(0, Math.min(...words.map((w) => low.indexOf(w)).filter((i) => i >= 0), s.length) - 24)
  return (at ? '…' : '') + s.slice(at, at + 110) + (s.length > at + 110 ? '…' : '')
}
/** 整站的文章一起搜 */
function Search() {
  const { query } = useSite()
  const q = (query.get('q') ?? '').trim()
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const wiki = entries(useWiki())
  const news = useNews()
  const log = useLog()
  const docs = [
    ...wiki.map((d) => ({ kind: 'Wiki', title: d.title, href: '/wiki/' + d.slug, body: d.body })),
    ...LINUX101.map((d) => ({ kind: 'Linux 101', title: d.title, href: '/101/' + d.slug, body: d.body })),
    ...news.map((d) => ({ kind: d.date!.slice(0, 10), title: d.title, href: '/news/' + d.slug, body: d.body })),
    ...log.map((l) => ({ kind: `黑板报 ${l.at.slice(0, 10)}`, title: l.title, href: '/servers-log/' + slugOf(l), body: l.body })),
  ]
  const hits = words.length ? docs.map((d) => {
    const text = plain(d.body).join(' ')
    const [t, x] = [d.title.toLowerCase(), text.toLowerCase()]
    const n = words.every((w) => t.includes(w) || x.includes(w)) ? words.reduce((s, w) => s + (t.includes(w) ? 10 : 0) + Math.min(4, x.split(w).length - 1), 1) : 0
    return { ...d, text, n }
  }).filter((d) => d.n).sort((a, b) => b.n - a.n) : []
  useTitle(q ? `${q} - 搜索` : '搜索')
  usePageShot(q ? { title: `NWLUG 搜索 ${q}`, lines: hits.slice(0, 10).map((h) => `${h.kind}  ${h.title}`) } : null)
  if (!hits.length) return <p>{q ? `没有写到“${q}”的文章。` : '在右上角写要找的词。'}{q && <>要是觉得该有，<A href="git.lug.nwst.edu.cn/nwlug/wiki/new/main">写一篇</A>。</>}</p>
  return (
    <ul className="rows lug-found">
      {hits.map((h) => (
        <li key={h.href}>
          <A href={h.href}>{h.title}</A> <span className="soft">{h.kind}</span>
          <p>{cut(h.text, words)}</p>
        </li>
      ))}
    </ul>
  )
}

const xml = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** RSS 要的 RFC 822 时间 */
const rfc = (at: string) => {
  const [d, t = '00:00'] = at.split(' ')
  const [y, m, day] = d.split('-').map(Number)
  return `${DAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()]}, ${String(day).padStart(2, '0')} ${MONTHS[m - 1]} ${y} ${t}:00 +0800`
}
function Feed() {
  const news = useNews().map((n) => ({ at: n.date!, title: n.title, path: `news/${n.slug}`, body: n.body }))
  const log = useLog().map((l) => ({ at: l.at, title: l.title, path: `servers-log/${slugOf(l)}`, body: l.body }))
  const items = [...news, ...log].sort((a, b) => clockOf(b.at) - clockOf(a.at)).slice(0, 15)
  const text = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>开物开源协会 NWLUG</title>
    <link>https://lug.nwst.edu.cn/</link>
    <description>公告和运维黑板报</description>
    <language>zh-CN</language>
${items.map((i) => `    <item>
      <title>${xml(i.title)}</title>
      <link>https://lug.nwst.edu.cn/${i.path}</link>
      <guid>https://lug.nwst.edu.cn/${i.path}</guid>
      <pubDate>${rfc(i.at)}</pubDate>
      <description>${xml(plain(i.body).join(' ').slice(0, 160))}</description>
    </item>`).join('\n')}
  </channel>
</rss>`
  useTitle('lug.nwst.edu.cn/feed.xml')
  usePageShot({ title: 'feed.xml', lines: text.split('\n').slice(0, 12) })
  return <pre className="lug-feed">{text}</pre>
}
