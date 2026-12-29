import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { Coverage } from './coverage'
import { DiffTool } from './diff'
import { Hash } from './hash'
import { Time } from './time'
import './tools.css'

const TOOLS = [
  { href: '/hash', label: '哈希', Tool: Hash },
  { href: '/diff', label: '文本对比', Tool: DiffTool },
  { href: '/time', label: '时区换算', Tool: Time },
  { href: '/coverage', label: '无线覆盖', Tool: Coverage },
]

export default function Tools() {
  const { path } = useSite()
  const hit = TOOLS.find((t) => t.href === path)
  return (
    <Modern geek name="开物工具箱" nav={path === '/' ? [] : TOOLS} bare={path === '/'}>
      {hit ? <hit.Tool /> : path === '/' ? <Home /> : <Missing />}
    </Modern>
  )
}

function Home() {
  useTitle('开物工具箱')
  usePageShot({ title: '开物工具箱', lines: TOOLS.map((t) => t.label) })
  return (
    <ul className="tools-home">
      {TOOLS.map((t) => (
        <li key={t.href}>
          <A href={t.href}>
            {ART[t.href]}
            <b>{t.label}</b>
          </A>
        </li>
      ))}
    </ul>
  )
}

/** 每个工具画一件它自己做的事 */
const ART: Record<string, React.ReactNode> = {
  '/hash': <pre>{'d5c4f67a138cbcbc\nf840e8f78ce5280f\nc4f07beaf61c725e\nf109c8da727c3fd4'}</pre>,
  '/diff': (
    <pre>
      <del>- lab3 | 待定</del>
      <ins>+ lab3 | 11 月 23 日</ins>
      <span>{'  lab4 | 待定'}</span>
    </pre>
  ),
  '/time': <pre className="big">{'08:00 UTC\n16:00 CST'}</pre>,
  '/coverage': (
    <svg viewBox="0 0 220 104" aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="84" cy="52" r="40" />
        <circle cx="128" cy="40" r="24" />
        <circle cx="122" cy="72" r="17" />
      </g>
      <g fill="currentColor"><circle cx="84" cy="52" r="3" /><circle cx="128" cy="40" r="3" /><circle cx="122" cy="72" r="3" /></g>
    </svg>
  ),
}

function Missing() {
  useTitle('404')
  return <p>没有这个工具。</p>
}
