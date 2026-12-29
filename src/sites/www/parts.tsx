import { useState, type ReactNode } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'

export function Pager({ page, last, href }: { page: number; last: number; href: (p: number) => string }) {
  if (last < 2) return null
  return (
    <p className="www-pages num">
      {page > 1 && <A href={href(page - 1)}>上一页</A>}
      {Array.from({ length: last }, (_, i) => i + 1).map((n) => (n === page ? <b key={n}>{n}</b> : <A key={n} href={href(n)}>{n}</A>))}
      {page < last && <A href={href(page + 1)}>下一页</A>}
    </p>
  )
}

/** 左边一列栏目，右边内容。窄的时候栏目排到上面 */
export function Side({ items, children }: { items: [href: string, label: string][]; children: ReactNode }) {
  const { path } = useSite()
  // 第一栏既是 /help 也是 /help/wifi
  const known = items.some(([h]) => h === path || (h.split('/').length > 2 && path.startsWith(h + '/')))
  return (
    <div className="www-split">
      <nav>{items.map(([h, t], i) => <A key={h} href={h} aria-current={path === h || (h.split('/').length > 2 && path.startsWith(h + '/')) || (i === 0 && !known) ? 'page' : undefined}>{t}</A>)}</nav>
      <div>{children}</div>
    </div>
  )
}

export function Missing() {
  useTitle('页面不存在')
  usePageShot(null)
  return <p>您访问的页面不存在或已删除。</p>
}

/** 就地确认：先点一下，再点“确定” */
export function Sure({ label, ask, onYes, disabled }: { label: string; ask: string; onYes: () => void; disabled?: boolean }) {
  const [on, set] = useState(false)
  if (!on) return <button type="button" disabled={disabled} onClick={() => set(true)}>{label}</button>
  return (
    <span className="www-sure">
      {ask}
      <button type="button" onClick={() => (set(false), onYes())}>确定</button>
      <button type="button" onClick={() => set(false)}>不了</button>
    </span>
  )
}
