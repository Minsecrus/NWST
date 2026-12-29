import type { CSSProperties, ReactNode } from 'react'
import { A, useSite } from '@/kernel/site'
import '@/styles/modern.css'

export interface NavItem {
  href: string
  label: string
  /** 哪些路径算当前页，缺省精确匹配 href */
  match?(path: string): boolean
}

/** 2026 年学生平台的统一骨架。geek 用于社团技术站。 */
export function Modern({ name, accent, nav = [], tools, geek, narrow, children }: {
  name: string
  accent?: string
  nav?: NavItem[]
  /** 顶栏右侧，通常只放一个搜索框 */
  tools?: ReactNode
  geek?: boolean
  narrow?: boolean
  children: ReactNode
}) {
  const { path } = useSite()
  return (
    <div className={geek ? 'm geek' : 'm'} style={accent ? ({ '--accent': accent } as CSSProperties) : undefined}>
      <header className="m-top">
        <div>
          <A className="m-name" href="/">{name}</A>
          <nav>
            {nav.map((n) => (
              <A key={n.href} href={n.href} aria-current={(n.match ? n.match(path) : path === n.href) ? 'page' : undefined}>
                {n.label}
              </A>
            ))}
          </nav>
          {tools}
        </div>
      </header>
      <main className={narrow ? 'm-main narrow' : 'm-main'}>{children}</main>
    </div>
  )
}
