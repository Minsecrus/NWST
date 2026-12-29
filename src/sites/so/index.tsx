import { useEffect, useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { Logo } from '@/ui/logo'
import { parseUrl } from '@/kernel/url'
import { BOOKMARKS } from '@/sites/registry'
import { parts, type Page } from '@/world/parts'
import './so.css'

const FRONT: Page[] = [
  ...BOOKMARKS.map(([title, url]) => ({ title, url, text: '' })),
  { title: '南梧科学技术大学', url: 'www.nwst.edu.cn', text: '学校主页 通知公告 机构设置' },
  { title: 'NWLUG 镜像站', url: 'mirrors.lug.nwst.edu.cn', text: '开源软件镜像' },
  { title: 'Freeshell', url: 'shell.lug.nwst.edu.cn', text: '网页终端 Linux' },
  { title: '开物工具箱', url: 'tools.lug.nwst.edu.cn', text: '哈希 文本对比 时区换算 无线覆盖' },
  { title: 'CourseGit', url: 'git.lug.nwst.edu.cn', text: '代码仓库 课程仓库' },
]
/** 每次搜都重新收一遍，新发的通知才搜得到。某个站收不上来就少它一个 */
const load = () => Promise.all(parts.map((p) => p.pages?.().catch(() => []) ?? [])).then((all) => [...FRONT, ...all.flat()])

/** 标题里有的在前，网站首页在前 */
export function rank(pages: Page[], q: string): Page[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  return pages
    .map((p) => {
      const t = p.title.toLowerCase()
      const x = p.text.toLowerCase()
      if (!words.every((w) => t.includes(w) || x.includes(w))) return { p, n: 0 }
      return { p, n: words.reduce((s, w) => s + (t === w ? 60 : t.startsWith(w) ? 30 : t.includes(w) ? 20 : 0) + Math.min(5, x.split(w).length - 1), 1) + (parseUrl(p.url).path === '/' ? 15 : 0) }
    })
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n)
    .map((x) => x.p)
}

function Snip({ text, q }: { text: string; q: string }) {
  const words = q.split(/\s+/).filter(Boolean)
  const low = text.toLowerCase()
  const hits = words.map((w) => low.indexOf(w.toLowerCase())).filter((i) => i >= 0)
  const from = Math.max(0, Math.min(...hits, text.length) - 30)
  const s = (from ? '…' : '') + text.slice(from, from + 130) + (text.length > from + 130 ? '…' : '')
  const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return <p>{s.split(re).map((x, i) => (i % 2 ? <mark key={i}>{x}</mark> : x))}</p>
}

export default function So() {
  const { query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const [text, setText] = useState(q)
  const [pages, setPages] = useState<Page[] | null>(null)
  const [more, setMore] = useState(20)
  useEffect(() => (setText(q), setMore(20)), [q])
  useEffect(() => void load().then(setPages), [q])
  const hits = q && pages ? rank(pages, q) : []
  useTitle(q || '校内搜索')
  usePageShot(q ? { title: `校内搜索 ${q}`, lines: hits.slice(0, 6).map((h) => `${h.title}  ${h.url}`) } : null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) go('/?q=' + encodeURIComponent(text.trim()))
  }
  return (
    <Modern
      name="校内搜索"
      accent="#2f6a4f"
      bare
      hero={
        <form className="so-form" onSubmit={submit}>
          <input type="search" aria-label="搜索" value={text} onChange={(e) => setText(e.target.value)} autoFocus={!q} />
          <button className="btn">搜索</button>
        </form>
      }
    >
      {q && pages && (hits.length ? (
        <ul className="so-list">
          {hits.slice(0, more).map((h) => (
            <li key={h.url + h.title}>
              <A href={h.url}><Logo host={parseUrl(h.url).host} />{h.title}</A>
              <cite>{h.url}</cite>
              {h.text && <Snip text={h.text} q={q} />}
            </li>
          ))}
          {hits.length > more && <li><button className="btn plain" onClick={() => setMore(more + 20)}>更多结果</button></li>}
        </ul>
      ) : (
        <p className="so-none">没有找到和“{q}”有关的网页。学生社团网站和已下线的旧系统没有全部收录，可以到各站里再搜一次。</p>
      ))}
    </Modern>
  )
}
