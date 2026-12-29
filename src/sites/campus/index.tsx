import { useSite, useTitle } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { CampusMap } from './map'
import { Power } from './power'
import { Repair, Ticket } from './repair'
import './campus.css'

const NAV = [
  { href: '/map', label: '校园总平图', match: (p: string) => p === '/map' || p === '/' },
  { href: '/power', label: '能耗监控' },
  { href: '/repair', label: '报修工单', match: (p: string) => p.startsWith('/repair') },
]

function Missing() {
  useTitle('找不到页面')
  return <p>您访问的页面不存在。</p>
}

export default function Campus() {
  const { path } = useSite()
  const no = /^\/repair\/(\w+)$/.exec(path)?.[1]
  return (
    <Legacy name="数字校园" nav={NAV}>
      {path === '/' || path === '/map' ? <CampusMap /> : path === '/power' ? <Power /> : path === '/repair' ? <Repair /> : no ? <Ticket no={no} /> : <Missing />}
    </Legacy>
  )
}
