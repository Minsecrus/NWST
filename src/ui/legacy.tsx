import type { ReactNode } from 'react'
import { A, useSite } from '@/kernel/site'
import { Emblem } from './emblem'
import type { NavItem } from './modern'
import '@/styles/legacy.css'

/** 老行政系统的统一骨架：校徽页头、导航条、居中版心 */
export function Legacy({ name, nav = [], user, tools, children }: { name: string; nav?: NavItem[]; user?: string; tools?: ReactNode; children: ReactNode }) {
  const { path } = useSite()
  return (
    <div className="l">
      <div className="l-head">
        <div>
          <A href="www.nwst.edu.cn" aria-label="学校主页"><Emblem size={52} /></A>
          <span className="l-name">{name}</span>
          {user && <span className="l-user">{user}</span>}
        </div>
      </div>
      {nav.length > 0 && (
        <div className="l-nav">
          <div>
            {nav.map((n) => (
              <A key={n.href} href={n.href} aria-current={(n.match ? n.match(path) : path === n.href) ? 'page' : undefined}>
                {n.label}
              </A>
            ))}
            {tools && <div className="l-tools">{tools}</div>}
          </div>
        </div>
      )}
      <div className="l-body">{children}</div>
    </div>
  )
}
