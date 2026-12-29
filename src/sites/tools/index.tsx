import type { ReactNode } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Modern } from '@/ui/modern'
import { Bits } from './bitstool'
import { Contrast } from './contrasttool'
import { Coverage } from './coverage'
import { DiffTool } from './diff'
import { Encode } from './encode'
import { Gpa } from './gpa'
import { Group } from './group'
import { Hash } from './hash'
import { Json } from './json'
import { QrTool } from './qrtool'
import { Regex } from './regex'
import { Stats } from './stats'
import { Table } from './table'
import { Time } from './time'
import './tools.css'

const TOOLS = [
  { href: '/hash', label: '哈希', Tool: Hash },
  { href: '/diff', label: '文本对比', Tool: DiffTool },
  { href: '/time', label: '时区换算', Tool: Time },
  { href: '/coverage', label: '无线覆盖', Tool: Coverage },
  { href: '/bits', label: '进制与位运算', Tool: Bits },
  { href: '/encode', label: '编码转换', Tool: Encode },
  { href: '/regex', label: '正则测试', Tool: Regex },
  { href: '/json', label: 'JSON', Tool: Json },
  { href: '/table', label: 'LaTeX 表格', Tool: Table },
  { href: '/stats', label: '文本统计', Tool: Stats },
  { href: '/qr', label: '二维码', Tool: QrTool },
  { href: '/group', label: '随机分组', Tool: Group },
  { href: '/gpa', label: '绩点计算', Tool: Gpa },
  { href: '/contrast', label: '颜色对比', Tool: Contrast },
]

export default function Tools() {
  const { path } = useSite()
  const hit = TOOLS.find((t) => t.href === path)
  return (
    <div className="tools-app">
      <Modern geek name="开物工具箱" bare={path === '/'}>
        {hit ? (
          <div className="tools-page">
            <nav>{TOOLS.map((t) => <A key={t.href} href={t.href} aria-current={t === hit ? 'page' : undefined}>{t.label}</A>)}</nav>
            <div className="tools-body"><hit.Tool /></div>
          </div>
        ) : path === '/' ? <Home /> : <Missing />}
      </Modern>
    </div>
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
const ART: Record<string, ReactNode> = {
  '/hash': <pre>{'d5c4f67a138cbcbc\nf840e8f78ce5280f\nc4f07beaf61c725e'}</pre>,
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
        <circle cx="54" cy="52" r="40" />
        <circle cx="98" cy="40" r="24" />
        <circle cx="92" cy="72" r="17" />
      </g>
      <g fill="currentColor"><circle cx="54" cy="52" r="3" /><circle cx="98" cy="40" r="3" /><circle cx="92" cy="72" r="3" /></g>
    </svg>
  ),
  '/bits': <pre>{'  0110 0100\n+ 0110 0100\n= 1100 1000'}</pre>,
  '/encode': <pre>{'5Y2X5qKn\n%E5%8D%97\n南梧'}</pre>,
  '/regex': <pre><span>\d&#123;4&#125;-\d&#123;2&#125;</span><span>开学 <mark>2026-09</mark>-07</span></pre>,
  '/json': <pre>{'{\n  "ok": true\n}'}</pre>,
  '/table': <pre>{'\\toprule\n1 & 2.001 \\\\\n\\bottomrule'}</pre>,
  '/stats': <pre className="big">{'800 字\n还差 212'}</pre>,
  '/qr': (
    <svg viewBox="0 0 21 21" aria-hidden shapeRendering="crispEdges">
      <path fill="currentColor" d="M0 0h7v7h-7zM14 0h7v7h-7zM0 14h7v7h-7zM8 0h2v1h1v2h-2v2h3v1h-4zM8 8h1v2h2v-2h2v1h1v3h-2v1h-3v-1h-1zM0 8h3v1h2v2h-1v1h-3v-2h-1zM15 8h2v2h3v2h-2v1h-3v-2h1v-1h-1zM8 14h2v2h1v3h-3zM12 15h3v1h2v2h-1v3h-2v-2h-2zM18 14h3v2h-1v3h-2v-2h1v-1h-1z" />
      <path fill="#fff" d="M1 1h5v5h-5zM15 1h5v5h-5zM1 15h5v5h-5z" />
      <path fill="currentColor" d="M2 2h3v3h-3zM16 2h3v3h-3zM2 16h3v3h-3z" />
    </svg>
  ),
  '/group': <pre>{'一 华子墨 祝嘉豪\n二 谭可欣 车以安\n三 贾一帆 丁语桐'}</pre>,
  '/gpa': <pre className="big">{'92 → 4.0\n84 → 3.3'}</pre>,
  '/contrast': (
    <svg viewBox="0 0 220 104" aria-hidden>
      <rect x="4" y="12" width="84" height="80" fill="#21604a" /><rect x="88" y="12" width="84" height="80" fill="#dcf1e3" />
      <text x="46" y="63" textAnchor="middle" fill="#dcf1e3" fontSize="30" fontWeight="700">Aa</text><text x="130" y="63" textAnchor="middle" fill="#9fc9b0" fontSize="30" fontWeight="700">Aa</text>
    </svg>
  ),
}

function Missing() {
  useTitle('404')
  return <p>没有这个工具。<A href="/">有的都在这里</A>。</p>
}
