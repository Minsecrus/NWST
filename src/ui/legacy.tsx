import type { ReactNode } from 'react'
import { A, useSite } from '@/kernel/site'
import type { NavItem } from './modern'
import '@/styles/legacy.css'

/** 老行政系统的统一骨架 */
export function Legacy({ name, nav = [], user, children }: { name: string; nav?: NavItem[]; user?: string; children: ReactNode }) {
  const { path } = useSite()
  return (
    <div className="l">
      <div className="l-head">
        {name}
        {user && <span className="l-user">{user}</span>}
      </div>
      {nav.length > 0 && (
        <div className="l-nav">
          {nav.map((n) => (
            <A key={n.href} href={n.href} aria-current={(n.match ? n.match(path) : path === n.href) ? 'page' : undefined}>
              {n.label}
            </A>
          ))}
        </div>
      )}
      <div className="l-body">{children}</div>
    </div>
  )
}
