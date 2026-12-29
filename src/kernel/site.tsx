import { createContext, useContext, useEffect, useMemo, type AnchorHTMLAttributes, type MouseEvent } from 'react'
import { game, pageShots, useGame } from './store'
import type { PageShot } from './types'
import { parseUrl, resolveUrl, type Loc } from './url'

export interface SiteCtx extends Loc {
  tabId: string
  url: string
}
const Ctx = createContext<SiteCtx | null>(null)

export function SiteProvider({ tabId, url, children }: { tabId: string; url: string; children: React.ReactNode }) {
  const v = useMemo(() => ({ ...parseUrl(url), tabId, url }), [tabId, url])
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}

/** 当前页面的地址信息，以及在本标签页内跳转的 go */
export function useSite() {
  const c = useContext(Ctx)
  if (!c) throw new Error('useSite 只能在站点里用')
  return { ...c, go: (url: string) => game().go(url, c.tabId), open: (url: string) => game().open(resolveUrl(c.url, url)) }
}

export function useTitle(title: string) {
  const { tabId, url } = useSite()
  useEffect(() => game().setTitle(tabId, title), [tabId, title, url])
}

/** 登记“此刻截屏会截到什么”。传 null 表示这一页没有特别内容。 */
export function usePageShot(shot: PageShot | null) {
  const { tabId } = useSite()
  const key = shot ? JSON.stringify(shot) : ''
  useEffect(() => {
    if (!key) return
    pageShots.set(tabId, JSON.parse(key))
    return () => {
      pageShots.delete(tabId)
    }
  }, [tabId, key])
}

/** 玩家真的看到某样东西时标记线索 */
export function useSeen(clue: string, when = true) {
  useEffect(() => {
    if (when) game().clue(clue)
  }, [clue, when])
}

export const useClue = (id: string) => useGame((s) => !!s.clues[id])
export const useFlag = <V,>(k: string) => useGame((s) => s.flags[k] as V | undefined)

type AProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & { href: string; newTab?: boolean }

/** 模拟浏览器内的链接。支持相对路径、完整域名、Ctrl/中键新标签。 */
export function A({ href, newTab, onClick, children, ...rest }: AProps) {
  const { go, open } = useSite()
  const hit = (e: MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault()
    onClick?.(e)
    if (newTab || e.ctrlKey || e.metaKey || e.button === 1) open(href)
    else go(href)
  }
  return (
    <a {...rest} href={'#' + href} onClick={hit} onAuxClick={(e) => e.button === 1 && hit(e)} draggable={false}>
      {children}
    </a>
  )
}
