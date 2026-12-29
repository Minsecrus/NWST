import { useState, type ReactNode } from 'react'
import { A, useSite } from '@/kernel/site'

/** 同一类业务里的几页 */
export function Sub({ items }: { items: [href: string, label: string][] }) {
  const { path } = useSite()
  return (
    <p className="campus-sub">
      {items.map(([href, label]) => <A key={href} href={href} aria-current={path === href ? 'page' : undefined}>{label}</A>)}
    </p>
  )
}

/** 要再点一次才算数的操作 */
export function Sure({ label, ask, yes = '确定', onYes, disabled }: { label: string; ask: string; yes?: string; onYes: () => void; disabled?: boolean }) {
  const [on, set] = useState(false)
  if (!on) return <button type="button" disabled={disabled} onClick={() => set(true)}>{label}</button>
  return (
    <span className="campus-sure">
      {ask}
      <button type="button" onClick={() => (set(false), onYes())}>{yes}</button>
      <button type="button" onClick={() => set(false)}>取消</button>
    </span>
  )
}

export const Row = ({ label, children }: { label: string; children: ReactNode }) => <tr><th>{label}</th><td>{children}</td></tr>
export function Radio<T extends string>({ name, all, value, onChange }: { name: string; all: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <span className="campus-radio">
      {all.map((x) => <label key={x}><input type="radio" name={name} checked={x === value} onChange={() => onChange(x)} />{x}</label>)}
    </span>
  )
}
