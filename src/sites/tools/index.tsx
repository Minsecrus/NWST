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
    <Modern geek name="开物工具箱" nav={path === '/' ? [] : TOOLS}>
      {hit ? <hit.Tool /> : path === '/' ? <Home /> : <Missing />}
    </Modern>
  )
}

function Home() {
  useTitle('开物工具箱')
  usePageShot({ title: '开物工具箱', lines: TOOLS.map((t) => t.label) })
  return (
    <ul className="tools-home">
      {TOOLS.map((t) => <li key={t.href}><A href={t.href}>{t.label}</A></li>)}
    </ul>
  )
}

function Missing() {
  useTitle('404')
  return <p>没有这个工具。</p>
}
