import { useEffect, useMemo, useRef, useState } from 'react'
import letter from '@/data/override_letter.asc?raw'
import { JOB, LAB } from '@/kernel/facts'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { tagsOf } from '@/story/lab/tags'
import { Modern } from '@/ui/modern'
import { Terminal } from '@/ui/Terminal'
import { HOST, USER, attach, session, type Seen } from './machine'
import './freeshell.css'

const LETTER = '.override_letter.asc'
const CIPHER = letter.split('\n').find((l) => l.length > 40)!
const MAX = 40

/** 输出里有没有剧情要认的东西；at 是它所在的行，截屏时要保证截到 */
function spot(output: string): { tags: string[]; at: number } {
  const lines = output.split('\n')
  const find = (f: (l: string) => boolean) => lines.findIndex(f)
  const hits: [string, number][] = [
    ['memo', find((l) => l.includes(LAB.opsKey))],
    // 报错里提到文件名不算看见
    ['letter', find((l) => l.includes(CIPHER) || (l.includes(LETTER) && !/cannot|can't|no such|not found|error|fatal|did not match/i.test(l)))],
    ['job', find((l) => l.includes(String(JOB.id)) && l.includes(JOB.name))],
  ]
  const seen = hits.filter(([, i]) => i >= 0)
  return { tags: [...seen.map(([t]) => t), ...tagsOf(output).split(' ').filter(Boolean)], at: seen[0]?.[1] ?? 0 }
}

function Shell() {
  const [where, setWhere] = useState('~')
  const [last, setLast] = useState<Seen | null>(null)
  useTitle(`${USER}@${HOST}: ${where}`)
  useEffect(attach, [])

  const box = useRef<HTMLDivElement>(null)
  // 14px 等宽字每格 8.4px，减去两侧留白和滚动条
  const program = useMemo(() => session({ report: setLast, moved: setWhere, cols: () => Math.max(40, Math.floor(((box.current?.clientWidth ?? 800) - 54) / 8.4)) }), [])
  const { tags, at } = spot(last?.output ?? '')
  useEffect(() => tags.forEach((t) => game().clue(t)), [tags.join(' ')])

  const lines = last?.output.trimEnd().split('\n') ?? []
  const from = at < MAX ? 0 : Math.min(at - 12, lines.length - MAX)
  usePageShot(last ? { title: last.title.split('\n')[0], lines: lines.slice(from, from + MAX), ...(tags.length ? { tag: tags.join(' ') } : {}) } : null)

  return (
    <div className="fs" ref={box}>
      <h1>Freeshell</h1>
      <Terminal era="2026" program={program} />
    </div>
  )
}

function Missing() {
  useTitle('404 - Freeshell')
  return (
    <Modern name="Freeshell" geek>
      <p>没有这个页面。</p>
    </Modern>
  )
}

export default function Site() {
  const { path } = useSite()
  return path === '/' ? <Shell /> : <Missing />
}
