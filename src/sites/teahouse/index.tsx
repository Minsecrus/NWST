import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { dateText, hm } from '@/kernel/clock'
import { CHENYU, COURSE } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import { emit } from '@/story/events'
import { Modern } from '@/ui/modern'
import { BOARDS, findThread, noOf, THREADS, USERS, type Board, type Thread } from './data'
import { KEYAN, KEYAN_VIEW, LOU228 } from './data/dust'
import './teahouse.css'

const ME = 'xz_lu'
const ME_SINCE = '2026-08-30'
const PER_PAGE = 30

/** 玩家的回帖，存在 flag 'tea.posts' */
interface Mine {
  thread: string
  at: string
  text: string
  to?: string
}
/** 页面上的一楼。key 不变，楼层号按时间现排 */
interface Row {
  key: string
  by: string
  at: string
  text: string
  to?: string
}
interface Live {
  t: Thread
  no: string
  rows: Row[]
}

const NONE: Mine[] = []

/** 此刻能看到的全部帖子，最近有人说话的在前 */
function useLive(): Live[] {
  const now = useGame((s) => `${dateText(s.clock)} ${hm(s.clock)}`)
  const mine = useFlag<Mine[]>('tea.posts') ?? NONE
  return useMemo(() => {
    const out: Live[] = []
    for (const t of THREADS) {
      if (t.posts[0].at > now) continue
      const rows: Row[] = t.posts
        .filter((p) => p.at <= now)
        .map((p) => ({ key: String(p.floor), by: p.by, at: p.at, text: p.text, to: p.to ? String(p.to) : undefined }))
      mine.forEach((m, i) => m.thread === t.id && rows.push({ key: 'm' + i, by: ME, at: m.at, text: m.text, to: m.to }))
      rows.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0))
      out.push({ t, no: noOf(t), rows })
    }
    return out.sort((a, b) => (a.rows.at(-1)!.at < b.rows.at(-1)!.at ? 1 : -1))
  }, [now, mine])
}

const shortDate = (at: string) => (at.startsWith('2026') ? at.slice(5) : at.slice(0, 10))
const userHref = (id: string) => '/u/' + id
const searchHref = (q: string) => '/?q=' + q.replace(/[%&+#]/g, encodeURIComponent)
const plain = (s: string) => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/^## /gm, '').replace(/\n?\{join\}/g, '')

export default function Site() {
  const { path, query } = useSite()
  const live = useLive()
  const root = useRef<HTMLDivElement>(null)
  useScroll(root)

  const [, head, arg = ''] = path.split('/')
  const q = query.get('q')?.trim() ?? ''
  const page = Math.max(1, Number(query.get('p')) || 1)
  const thread = head === 't' ? findThread(arg) : undefined
  const cur = thread && live.find((l) => l.t === thread)
  const board = head === 'b' ? BOARDS.find(([b]) => b === arg) : undefined
  const user = head === 'u' ? safeDecode(arg) : ''

  let body: ReactNode
  if (path === '/') body = q ? <Results q={q} live={live} /> : <List key={page} title="南梧茶馆" live={live} page={page} />
  else if (board) body = <List key={board[0] + page} title={board[1]} live={live.filter((l) => l.t.board === board[0])} page={page} />
  else if (cur) body = <ThreadPage key={cur.no} cur={cur} />
  else if (user === ME || Object.hasOwn(USERS, user)) body = <UserPage key={user} id={user} live={live} />
  else body = <Missing text={head === 'u' ? '没有这个用户。' : '没有这个帖子，可能已被作者删除。'} />

  return (
    <div className="tea" ref={root}>
      <Modern
        name="南梧茶馆"
        accent="#7a4b2a"
        nav={BOARDS.map(([b, label]) => ({ href: '/b/' + b, label, match: (p) => p === '/b/' + b || cur?.t.board === b }))}
        tools={<Search key={q} q={q} />}
      >
        {body}
      </Modern>
    </div>
  )
}

function safeDecode(s: string) {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** 换页回到顶部，带 # 的跳到那一楼，后退时回到原来的位置 */
const places = new Map<string, { pos: number; tops: number[] }>()
function useScroll(root: React.RefObject<HTMLDivElement | null>) {
  const { tabId, url, hash } = useSite()
  const pos = useGame((s) => s.tabs.find((t) => t.id === tabId)?.pos ?? 0)
  useLayoutEffect(() => {
    const box = root.current?.closest<HTMLElement>('.page')
    if (!box) return
    const was = places.get(tabId) ?? { pos: -1, tops: [] }
    places.set(tabId, was)
    const target = hash ? document.getElementById(`${tabId}-${hash}`) : null
    if (pos < was.pos) box.scrollTop = was.tops[pos] ?? 0
    else if (target) target.scrollIntoView({ block: 'center' })
    else box.scrollTop = 0
    was.pos = pos
    const keep = () => void (was.tops[pos] = box.scrollTop)
    keep()
    box.addEventListener('scroll', keep, { passive: true })
    return () => box.removeEventListener('scroll', keep)
  }, [root, tabId, url, hash, pos])
}

function Search({ q }: { q: string }) {
  const { go } = useSite()
  const [v, setV] = useState(q)
  return (
    <form
      className="tea-search"
      onSubmit={(e) => {
        e.preventDefault()
        if (v.trim()) go(searchHref(v.trim()))
      }}
    >
      <input type="search" placeholder="搜索" aria-label="搜索帖子" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

function Missing({ text }: { text: string }) {
  useTitle('南梧茶馆')
  return <p>{text}</p>
}

function List({ title, live, page }: { title: string; live: Live[]; page: number }) {
  const { path } = useSite()
  useTitle(title)
  const pages = Math.ceil(live.length / PER_PAGE)
  const rows = live.slice((page - 1) * PER_PAGE, page * PER_PAGE)
  usePageShot({ title, lines: rows.slice(0, 6).map((l) => `${l.t.title}　${l.t.posts[0].by}`) })
  return (
    <>
      <table className="tea-list">
        <thead>
          <tr>
            <th>主题</th>
            <th>作者</th>
            <th className="t-num">回复</th>
            <th className="t-when">最后回复</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => (
            <tr key={l.no}>
              <td>
                <A href={'/t/' + l.no}>{l.t.title}</A>
              </td>
              <td className="t-who">
                <A href={userHref(l.t.posts[0].by)}>{l.t.posts[0].by}</A>
              </td>
              <td className="t-num">{l.rows.length - 1}</td>
              <td className="t-when">{shortDate(l.rows.at(-1)!.at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pages > 1 && (
        <nav className="tea-pages" aria-label="翻页">
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <A key={n} href={n === 1 ? path : `${path}?p=${n}`} aria-current={n === page ? 'page' : undefined}>
              {n}
            </A>
          ))}
        </nav>
      )}
    </>
  )
}

function Results({ q, live }: { q: string; live: Live[] }) {
  useTitle(`搜索 ${q}`)
  const terms = useMemo(() => q.toLowerCase().split(/\s+/).filter(Boolean), [q])
  const found = useMemo(() => {
    const has = (s: string, w: string) => s.toLowerCase().includes(w)
    return live
      .map((l) => {
        const text = (r: Row) => `${r.by}\n${plain(r.text)}`
        if (!terms.every((w) => has(l.t.title, w) || l.rows.some((r) => has(text(r), w)))) return null
        const rows = l.rows.filter((r) => terms.some((w) => has(text(r), w)))
        return { l, rows, score: terms.filter((w) => has(l.t.title, w)).length }
      })
      .filter((x) => x !== null)
      .sort((a, b) => b.score - a.score)
  }, [live, terms])
  const people = Object.keys(USERS).filter((id) => terms.some((w) => id.toLowerCase().includes(w)))
  usePageShot({ title: `搜索 ${q}`, lines: found.slice(0, 6).map((f) => f.l.t.title) })
  if (!found.length && !people.length) return <p>没有找到和“{q}”有关的帖子。</p>
  return (
    <>
      {people.length > 0 && (
        <p className="tea-people">
          用户　
          {people.map((id) => (
            <A key={id} href={userHref(id)}>{id}</A>
          ))}
        </p>
      )}
      <ul className="rows">
        {found.map(({ l, rows }) => (
          <li key={l.no}>
            <A className="tea-hit" href={'/t/' + l.no}>
              <Mark text={l.t.title} terms={terms} />
            </A>
            {rows.slice(0, 3).map((r) => (
              <A key={r.key} className="tea-snip" href={`/t/${l.no}#${r.key}`}>
                <Mark text={`${r.by}：${excerpt(plain(r.text), terms)}`} terms={terms} />
              </A>
            ))}
          </li>
        ))}
      </ul>
    </>
  )
}

function excerpt(text: string, terms: string[]) {
  const s = text.replace(/\s*\n\s*/g, ' ')
  const at = Math.min(...terms.map((w) => s.toLowerCase().indexOf(w)).filter((i) => i >= 0))
  const from = Number.isFinite(at) ? Math.max(0, at - 24) : 0
  return (from ? '…' : '') + s.slice(from, from + 90) + (s.length > from + 90 ? '…' : '')
}

function Mark({ text, terms }: { text: string; terms: string[] }) {
  const re = new RegExp(`(${terms.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return text.split(re).map((s, i) => (i % 2 ? <mark key={i}>{s}</mark> : s))
}

/** 正文：空行分段，[文字](地址) 是链接，## 是小标题 */
function Body({ text }: { text: string }) {
  return text.split(/\n{2,}/).flatMap((para, i) => {
    const m = /^## (.+)\n?([\s\S]*)$/.exec(para)
    return m ? [<h2 key={i}>{m[1]}</h2>, <p key={i + 'p'}>{inline(m[2])}</p>] : [<p key={i}>{inline(para)}</p>]
  })
}
function inline(s: string): ReactNode[] {
  return s.split(/(\[[^\]]+\]\([^)]+\)|\{join\})/).map((x, i) => {
    if (x === '{join}') return <Join key={i} />
    const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x)
    if (!m) return x
    const t = m[2].startsWith('/t/') ? findThread(m[2].slice(3)) : undefined
    return <A key={i} href={t ? '/t/' + noOf(t) : m[2]}>{m[1]}</A>
  })
}

function Join() {
  const joined = useFlag<boolean>('joined')
  return (
    <button className="btn plain tea-join" onClick={() => (joined ? game().openChat('group') : emit('teahouse:join'))}>
      {joined ? '打开群聊' : '加入群聊'}
    </button>
  )
}

/** 有几帖截屏时要截到指定的句子 */
const SHOTS: Record<string, { tag?: string; lines: string[] }> = {
  yeban: {
    tag: 'zeroindex',
    lines: [
      `${CHENYU.bbs}　2014-10-22 23:52`,
      `${COURSE.oldDept} 有台老机器，脾气特别大，重不重启看它心情。`,
      'BMC 比人靠谱，起码喊它它会应。',
      '（讲义）都放 CourseGit 上了，自己去 clone。',
      '控制论那门实验课……反馈回路设计得挺妙……但总觉得哪里不对',
    ],
  },
  tujian: { tag: 'lou228', lines: [`东区 228 号宿舍楼：${LOU228}`, `东区新科研楼：${KEYAN}${KEYAN_VIEW}`] },
}
const oneLine = (r: Row) => `${r.by}　${r.at}　${excerpt(plain(r.text), [])}`

function ThreadPage({ cur }: { cur: Live }) {
  const { t, rows } = cur
  const { hash, tabId } = useSite()
  const [to, setTo] = useState<Row | null>(null)
  const form = useRef<HTMLTextAreaElement>(null)
  useTitle(t.title)
  const [op, ...rest] = rows
  const picked = rows.find((r) => r.key === hash && r !== op)
  usePageShot({ title: t.title, ...(SHOTS[t.id] ?? { lines: [op, ...(picked ? [picked] : rest.slice(0, 3))].map(oneLine) }) })
  useSeen('zeroindex', t.id === 'yeban')
  const floorOf = (key: string) => rows.findIndex((r) => r.key === key) + 1

  return (
    <div className="tea-thread">
      <h1>{t.title}</h1>
      {rows.map((r, i) => {
        const ref = r.to ? rows.find((x) => x.key === r.to) : undefined
        return (
          <article key={r.key} id={`${tabId}-${r.key}`} className={i ? undefined : 't-op'}>
            <header>
              <A href={userHref(r.by)}>{r.by}</A>
              <time>{r.at}</time>
              <button
                className="tea-re"
                onClick={() => {
                  setTo(i ? r : null)
                  form.current?.focus()
                }}
              >
                回复
              </button>
              <span className="t-fl">{i + 1} 楼</span>
            </header>
            <div className="t-tx">
              {ref && ref !== op && (
                <A className="t-to" href={'#' + ref.key}>
                  回 {floorOf(ref.key)} 楼 {ref.by}
                </A>
              )}
              <Body text={r.text} />
            </div>
            {t.id === 'tujian' && (r.text.includes(LOU228) || r.text.includes(KEYAN)) && <SeenHere clue="lou228" />}
          </article>
        )
      })}
      <Reply thread={t.id} no={cur.no} to={to} floor={to ? floorOf(to.key) : 0} clear={() => setTo(null)} box={form} />
    </div>
  )
}

/** 滚动到这里才算看到 */
function SeenHere({ clue }: { clue: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const ob = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && game().clue(clue))
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [clue])
  return <span ref={ref} className="tea-seen" />
}

function Reply({ thread, no, to, floor, clear, box }: {
  thread: string
  no: string
  to: Row | null
  floor: number
  clear(): void
  box: React.RefObject<HTMLTextAreaElement | null>
}) {
  const { go } = useSite()
  const [text, setText] = useState('')
  return (
    <form
      className="tea-form"
      onSubmit={(e) => {
        e.preventDefault()
        const body = text.trim()
        if (!body) return
        const { flags, clock, flag } = game()
        const old = (flags['tea.posts'] as Mine[] | undefined) ?? []
        flag('tea.posts', [...old, { thread, at: `${dateText(clock)} ${hm(clock)}`, text: body, to: to?.key }])
        setText('')
        clear()
        go(`/t/${no}#m${old.length}`)
      }}
    >
      {to && (
        <p>
          回 {floor} 楼 {to.by}
          <button type="button" className="btn plain" onClick={clear}>
            取消
          </button>
        </p>
      )}
      <textarea ref={box} aria-label="回帖" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn" disabled={!text.trim()}>
        回帖
      </button>
    </form>
  )
}

function UserPage({ id, live }: { id: string; live: Live[] }) {
  useTitle(id)
  const { since, sign } = id === ME ? { since: ME_SINCE, sign: '' } : USERS[id]
  const threads = live.filter((l) => l.t.posts[0].by === id).sort((a, b) => (a.t.posts[0].at < b.t.posts[0].at ? 1 : -1))
  const replies = live
    .flatMap((l) => l.rows.slice(1).filter((r) => r.by === id).map((r) => ({ l, r })))
    .sort((a, b) => (a.r.at < b.r.at ? 1 : -1))
  // 连着在同一帖里说的话并到一起，标题只写一次
  const groups: { l: Live; rs: Row[] }[] = []
  for (const { l, r } of replies) {
    if (groups.at(-1)?.l === l) groups.at(-1)!.rs.push(r)
    else groups.push({ l, rs: [r] })
  }
  usePageShot({
    title: id,
    lines: [
      `${since} 注册`,
      ...(sign ? [sign] : []),
      ...threads.slice(0, 2).map((l) => `${l.t.posts[0].at}　${l.t.title}`),
      ...replies.slice(0, 8).map(({ r }) => `${r.at}　${excerpt(plain(r.text), [])}`),
    ],
  })
  return (
    <div className="tea-user">
      <h1>{id}</h1>
      <p className="soft">{since} 注册</p>
      {sign && <p>{sign}</p>}
      {threads.length > 0 && (
        <>
          <h2>主题</h2>
          <ul>
            {threads.map((l) => (
              <li key={l.no}>
                <A href={'/t/' + l.no}>{l.t.title}</A>
                <time>{l.t.posts[0].at}</time>
              </li>
            ))}
          </ul>
        </>
      )}
      {replies.length > 0 && (
        <>
          <h2>回帖</h2>
          <ul className="rows">
            {groups.map(({ l, rs }) => (
              <li key={l.no + rs[0].key}>
                <A href={`/t/${l.no}#${rs[0].key}`}>{l.t.title}</A>
                {rs.map((r) => (
                  <div key={r.key} className="t-said">
                    <div>
                      <Body text={r.text} />
                    </div>
                    <time>{r.at}</time>
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
