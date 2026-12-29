import type { ReactNode } from 'react'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { ME } from '@/world/me'
import { Legacy } from '@/ui/legacy'
import { CampusMap } from './map/map'
import { Canteen, Reviews } from './views/canteen'
import { Card, CardDispute, CardLimit, CardLoss, CardStat, CardTop } from './views/card'
import { Checkup, Clinic, Visits } from './views/clinic'
import { Bulletins, Dorm, Leave, Lost } from './views/dorm'
import { Express, Send } from './views/express'
import { Power } from './views/power'
import { MyRepairs, NewRepair, Repair, Ticket } from './views/repair'
import { Phones, Services } from './views/services'
import { Bike, Bus } from './views/travel'
import { MyVenue, Venue } from './views/venue'
import './campus.css'

const under = (...heads: string[]) => (p: string) => heads.some((h) => p === h || p.startsWith(h + '/'))
const NAV = [
  { href: '/map', label: '校园总平图', match: (p: string) => p === '/' || under('/map')(p) },
  { href: '/services', label: '服务事项', match: under('/services', '/venue', '/clinic', '/express', '/phones') },
  { href: '/card', label: '校园卡', match: under('/card') },
  { href: '/dorm', label: '公寓', match: under('/dorm') },
  { href: '/canteen', label: '餐饮', match: under('/canteen') },
  { href: '/travel', label: '出行', match: under('/travel') },
  { href: '/repair', label: '报修工单', match: under('/repair') },
  { href: '/power', label: '能耗监控' },
]

// 三幅图用同一个组件，切换分幅时图层透明度才留得住
const SHEET: Record<string, 'm' | 'e' | 'w'> = { '/': 'm', '/map': 'm', '/map/east': 'e', '/map/west': 'w' }
const PAGES: Record<string, () => ReactNode> = {
  '/services': () => <Services />,
  '/phones': () => <Phones />,
  '/card': () => <Card />,
  '/card/stat': () => <CardStat />,
  '/card/top': () => <CardTop />,
  '/card/loss': () => <CardLoss />,
  '/card/limit': () => <CardLimit />,
  '/card/dispute': () => <CardDispute />,
  '/dorm': () => <Dorm />,
  '/dorm/leave': () => <Leave />,
  '/dorm/lost': () => <Lost />,
  '/dorm/notice': () => <Bulletins />,
  '/canteen': () => <Canteen />,
  '/canteen/review': () => <Reviews />,
  '/travel': () => <Bus />,
  '/travel/bike': () => <Bike />,
  '/repair': () => <Repair />,
  '/repair/new': () => <NewRepair />,
  '/repair/mine': () => <MyRepairs />,
  '/venue': () => <Venue />,
  '/venue/mine': () => <MyVenue />,
  '/clinic': () => <Clinic />,
  '/clinic/mine': () => <Visits />,
  '/clinic/checkup': () => <Checkup />,
  '/express': () => <Express />,
  '/express/send': () => <Send />,
  '/power': () => <Power />,
}

function Missing() {
  useTitle('找不到页面')
  usePageShot(null)
  return <p>您访问的页面不存在。</p>
}

export default function Campus() {
  const { path } = useSite()
  const no = /^\/repair\/(wx\w+)$/i.exec(path)?.[1]
  const notice = /^\/dorm\/notice\/(\w+)$/.exec(path)?.[1]
  const sheet = Object.hasOwn(SHEET, path) ? SHEET[path] : undefined
  return (
    <div className="campus">
      <Legacy name="数字校园" user={ME.name} nav={NAV}>
        {sheet ? <CampusMap sheet={sheet} /> : Object.hasOwn(PAGES, path) ? PAGES[path]() : no ? <Ticket no={no} /> : notice ? <Bulletins id={notice} /> : <Missing />}
      </Legacy>
    </div>
  )
}
