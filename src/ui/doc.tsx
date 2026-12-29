import type { ReactNode } from 'react'
import '@/styles/doc.css'

export const Desk = ({ children }: { children: ReactNode }) => <div className="doc-desk">{children}</div>

/** 一页公文。head 为红头单位名。 */
export function Paper({ head, title, children, sign }: { head?: string; title?: string; children: ReactNode; sign?: ReactNode }) {
  return (
    <article className="doc">
      {head && <div className="red-head">{head}</div>}
      {title && <h1>{title}</h1>}
      {children}
      {sign && <div className="sign">{sign}</div>}
    </article>
  )
}

/** 红色圆章，盖在署名处 */
export function Seal({ text, bottom, size = 150, style }: { text: string; bottom?: string; size?: number; style?: React.CSSProperties }) {
  const id = 'arc' + text.length
  return (
    <svg width={size} height={size} viewBox="0 0 160 160" style={{ position: 'absolute', mixBlendMode: 'multiply', opacity: 0.86, ...style }} aria-label={text + '（公章）'}>
      <defs>
        <path id={id} d="M 24 98 A 60 60 0 1 1 136 98" />
      </defs>
      <circle cx="80" cy="80" r="75" fill="none" stroke="#c4201d" strokeWidth="4" />
      <path d="M80 56l5.900 18.100h19l-15.400 11.200 5.900 18.100L80 92.200l-15.400 11.200 5.900-18.100L55.100 74.100h19z" fill="#c4201d" />
      <text fill="#c4201d" fontFamily="SimSun, serif" fontWeight="700" fontSize="17">
        <textPath href={'#' + id} startOffset="50%" textAnchor="middle" textLength={Math.min(210, text.length * 19)}>
          {text}
        </textPath>
      </text>
      {bottom && (
        <text x="80" y="130" textAnchor="middle" fill="#c4201d" fontFamily="SimSun, serif" fontWeight="700" fontSize="14">
          {bottom}
        </text>
      )}
    </svg>
  )
}
