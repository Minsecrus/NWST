import { useLayoutEffect, useMemo, useRef, type ReactNode } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { Modern } from '@/ui/modern'
import { useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { BOARDS } from './data'
import { Letters, Notices } from './pages/inbox'
import { List, Results, Search } from './pages/list'
import { Rules } from './pages/rules'
import { ThreadPage } from './pages/thread'
import { userHref } from './pages/text'
import { UserPage } from './pages/user'
import { Write } from './pages/write'
import { forum, fresh, profile, talks } from './state'
import './teahouse.css'

export default function Site() {
  const { path, query } = useSite()
  const w = useWorld()
  // 草稿也存在 flags 里，每打一个字都会变，只盯着和帖子有关的两项
  const deps = [w.acts, w.clock, w.flags.ending, w.flags['tea.posts']]
  const live = useMemo(() => forum(w), deps)
  const root = useRef<HTMLDivElement>(null)
  useScroll(root)

  const [, head, ...tail] = path.split('/')
  const arg = safeDecode(tail.join('/'))
  const q = query.get('q')?.trim() ?? ''
  const cur = head === 't' ? live.find((l) => l.no === arg || l.id === arg) : undefined
  const board = head === 'b' ? BOARDS.find(([b]) => b === arg) : undefined
  const [news, letters] = useMemo(() => [fresh(w), talks(w).reduce((s, t) => s + t.unread, 0)], deps)

  let body: ReactNode
  if (path === '/') body = q || query.get('by') ? <Results live={live} w={w} /> : <List title="南梧茶馆" live={live} w={w} />
  else if (board) body = <List key={board[0]} title={board[1]} board={board[0]} live={live.filter((l) => l.board === board[0])} w={w} />
  else if (cur) body = <ThreadPage key={cur.no} cur={cur} w={w} />
  else if (path === '/post') body = <Write key={query.toString()} w={w} />
  else if (path === '/notice') body = <Notices w={w} />
  else if (head === 'pm') body = <Letters who={arg} w={w} />
  else if (path === '/rules') body = <Rules />
  else if (head === 'u' && profile(w, arg)) body = <UserPage key={arg} id={arg} live={live} w={w} />
  else body = <Missing text={head === 'u' ? '没有这个用户。' : head === 't' ? '没有这个帖子，可能已被作者删除。' : '没有这个页面。'} />

  return (
    <div className="tea" ref={root}>
      <Modern
        name="南梧茶馆"
        accent="#7a4b2a"
        nav={BOARDS.map(([b, label]) => ({ href: '/b/' + b, label, match: (p) => p === '/b/' + b || cur?.board === b }))}
        tools={
          <div className="tea-tools">
            <Search key={q} q={q} />
            <A href="/notice">通知{news > 0 && <b>{news}</b>}</A>
            <A href="/pm">私信{letters > 0 && <b>{letters}</b>}</A>
            <A href={userHref(ME.user)}>{ME.user}</A>
          </div>
        }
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

function Missing({ text }: { text: string }) {
  useTitle('南梧茶馆')
  usePageShot(null)
  return <p>{text}</p>
}
