import { useSite } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { byId } from './books'
import { Classes } from './Classes'
import { Detail, StackForm } from './Detail'
import { Mine } from './Mine'
import { Notices } from './notice'
import { Missing } from './parts'
import { Advanced, Search } from './Search'
import { FloorPage, RoomPage, SeatPage } from './Seats'
import { Hot, Hours, News, Rules, Service } from './Service'
import './lib.css'

const under = (...roots: string[]) => (p: string) => roots.some((r) => p === r || p.startsWith(r + '/'))
const NAV = [
  { href: '/', label: '书目检索', match: (p: string) => p === '/' || under('/adv', '/book', '/stack')(p) },
  { href: '/clc', label: '分类浏览', match: under('/clc') },
  { href: '/seat', label: '座位预约', match: under('/seat', '/room') },
  { href: '/service', label: '读者服务', match: under('/service', '/hours', '/rules', '/new', '/hot', '/floor') },
  { href: '/notice', label: '公告', match: under('/notice') },
  { href: '/mine', label: '我的图书馆', match: under('/mine') },
]

function route(path: string) {
  const [, a = '', b, c, more] = path.split('/')
  const book = byId.get(b ?? '')
  if (more !== undefined) return
  if (a === 'service') return <Service page={b} id={c} />
  if (c !== undefined) return
  if (a === 'book') return book ? <Detail key={b} b={book} /> : <Missing text="没有这条书目记录。" />
  if (a === 'stack' && book?.stack) return <StackForm key={b} b={book} />
  if (a === 'clc') return <Classes code={b ?? ''} />
  if (a === 'notice') return <Notices id={b} />
  if (a === 'mine') return <Mine page={b ?? ''} />
  if (a === 'floor') return <FloorPage floor={Number(b)} />
  if (b !== undefined) return
  return { '': <Search />, adv: <Advanced />, seat: <SeatPage />, room: <RoomPage />, hours: <Hours />, rules: <Rules />, new: <News />, hot: <Hot /> }[a]
}

export default function Site() {
  const { path } = useSite()
  return (
    <Legacy name="南梧科学技术大学图书馆" nav={NAV}>
      <div className="lib">{route(path) ?? <Missing text="您访问的页面不存在。" />}</div>
    </Legacy>
  )
}
