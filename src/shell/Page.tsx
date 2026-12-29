import { Component, lazy, Suspense, type ReactNode } from 'react'
import { SiteProvider } from '@/kernel/site'
import { curUrl, useGame } from '@/kernel/store'
import type { Tab } from '@/kernel/types'
import { parseUrl } from '@/kernel/url'
import { SITES } from '@/sites/registry'
import { NetError } from './NetError'

const LabHost = lazy(() => import('@/story/lab/LabHost'))

class Guard extends Component<{ children: ReactNode; host: string }, { bad: boolean }> {
  state = { bad: false }
  static getDerivedStateFromError = () => ({ bad: true })
  componentDidCatch(e: unknown) {
    console.error(e)
  }
  render() {
    return this.state.bad ? <NetError kind="refused" host={this.props.host} /> : this.props.children
  }
}

function route(url: string, net: 'wlan' | 'lab', ending: unknown) {
  if (!url) return <div className="blank" />
  const { host, port } = parseUrl(url)
  const isLab = host === '10.4.0.2'
  if (net === 'lab' && !isLab) return <NetError kind="timeout" host={host} />
  if (isLab && ending === 'HALT') return <NetError kind="timeout" host={host} />
  if (isLab) return port === '4102' ? <LabHost /> : <NetError kind="refused" host={host} />
  if (/^10\./.test(host)) return <NetError kind="timeout" host={host} />
  const S = Object.hasOwn(SITES, host) && !port ? SITES[host] : null
  return S ? <S /> : <NetError kind="dns" host={host} />
}

export function Page({ tab, active }: { tab: Tab; active: boolean }) {
  const net = useGame((s) => s.net)
  const ending = useGame((s) => s.flags.ending)
  const url = curUrl(tab)
  const host = parseUrl(url).host
  return (
    <div className="page" hidden={!active} data-host={host}>
      <SiteProvider tabId={tab.id} url={url}>
        <Guard key={host + tab.rev + net} host={host}>
          <Suspense fallback={null}>{route(url, net, ending)}</Suspense>
        </Guard>
      </SiteProvider>
    </div>
  )
}
