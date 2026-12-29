import { useEffect, useState } from 'react'
import { useSite } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { ME } from '@/world/me'
import { About } from './about'
import { BookPage } from './book'
import { Buildings } from './buildings'
import { Calendar } from './calendar'
import { GuidePage } from './guide'
import { Home } from './home'
import { LecturePage, Lectures } from './lecture'
import { Letters } from './letterbox'
import { OpenPage } from './opens'
import { Org, OrgPage } from './orgs'
import { Missing } from './parts'
import { PostDoc, PostList } from './posts'
import { Proof } from './proof'
import { Search } from './search'
import './www.css'

const under = (...p: string[]) => (path: string) => p.some((x) => path === x || path.startsWith(x + '/'))
const NAV = [
  { href: '/', label: '首页', match: (p: string) => p === '/' },
  { href: '/about', label: '学校概况', match: under('/about', '/buildings', '/calendar') },
  { href: '/org', label: '机构设置', match: under('/org') },
  { href: '/news', label: '新闻', match: under('/news') },
  { href: '/notice', label: '通知公告', match: under('/notice') },
  { href: '/lectures', label: '讲座活动', match: under('/lectures') },
  { href: '/freshman', label: '新生专栏', match: under('/freshman') },
  { href: '/guide', label: '办事指南', match: under('/guide', '/book', '/proof') },
  { href: '/open', label: '信息公开', match: under('/open', '/letters') },
]

function Route() {
  const { path } = useSite()
  const [, a = '', b = '', more] = path.split('/')
  if (more !== undefined) return <Missing />
  switch (a) {
    case '': return <Home />
    case 'news': return b ? <PostDoc key={b} set="news" id={b} /> : <PostList set="news" />
    case 'notice': return b ? <PostDoc key={b} set="notice" id={b} /> : <PostList set="notice" />
    case 'lectures': return b ? <LecturePage id={b} /> : <Lectures />
    case 'about': return <About key={b} page={b} />
    case 'org': return b ? <OrgPage key={b} slug={b} /> : <Org />
    case 'freshman': return <GuidePage key={b} set="freshman" slug={b} />
    case 'guide': return <GuidePage key={b} set="guide" slug={b} />
    case 'open': return <OpenPage key={b} slug={b} />
    case 'letters': return <Letters page={b} />
  }
  if (b) return <Missing />
  switch (a) {
    case 'buildings': return <Buildings />
    case 'calendar': return <Calendar />
    case 'book': return <BookPage />
    case 'proof': return <Proof />
    case 'search': return <Search />
  }
  return <Missing />
}

function Find() {
  const { path, query, go } = useSite()
  const q = path === '/search' ? query.get('q') ?? '' : ''
  const [text, setText] = useState(q)
  useEffect(() => setText(q), [q])
  return (
    <form className="www-find" onSubmit={(e) => (e.preventDefault(), text.trim() && go('/search?q=' + encodeURIComponent(text.trim())))}>
      <input type="text" aria-label="站内搜索" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
      <button>搜索</button>
    </form>
  )
}

export default function Site() {
  return (
    <div className="www">
      <Legacy name="南梧科学技术大学" user={ME.name} nav={NAV} tools={<Find />}>
        <Route />
      </Legacy>
    </div>
  )
}
