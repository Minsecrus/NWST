import { useEffect, useMemo, useState } from 'react'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { LAB } from '@/kernel/facts'
import { curUrl, game, useGame } from '@/kernel/store'
import type { Tab } from '@/kernel/types'
import { parseUrl } from '@/kernel/url'
import type { VfsTree } from '@/kernel/sh/types'
import { Terminal } from '@/ui/Terminal'
import { Desk, Paper, Seal } from '@/ui/doc'
import { archive } from './archive'
import { ConsoleRoom } from './ConsoleRoom'
import { FILES, openFiles, session } from './host'
import { Letter } from './Letter'
import { markSeen, tagsOf } from './tags'
import './lab.css'

/** 10.4.0.2:4102 */
export default function LabHost() {
  const { path } = useSite()
  const net = useGame((s) => s.net)
  if (path === '/letter') return <Letter />
  if (path === '/files' || path.startsWith('/files/')) return <Files path={path.slice(6) || '/'} />
  if (net === 'lab') return <Seat />
  if (path === '/') return <Remote />
  return <Missing />
}

const isConsole = (t: Tab) => {
  const { host, path } = parseUrl(curUrl(t))
  return host === LAB.host && path !== '/letter' && !/^\/files(\/|$)/.test(path)
}
/** 坐在键盘前面的那个标签页。关掉它，别的才接得上 */
let held = ''

/** 现场控制台只有一份。开了两个标签页的话，后一个只指路，免得点名、离场都来两遍 */
function Seat() {
  const { tabId } = useSite()
  const seat = useGame((s) => {
    const ids = s.tabs.filter(isConsole).map((t) => t.id)
    if (!ids.includes(held)) held = ids.includes(s.active) ? s.active : ids[0]
    return held
  })
  if (seat === tabId) return <ConsoleRoom />
  return (
    <div className="b4 b4-page">
      控制台在另一个标签页里。 <button onClick={() => game().activate(seat)}>切换过去</button>
    </div>
  )
}

const Missing = () => <div className="b4 b4-page">404 Not Found</div>

function Remote() {
  useTitle('10.4.0.2')
  const [last, setLast] = useState<{ line: string; out: string } | null>(null)
  const tags = last ? tagsOf(last.out) : ''
  usePageShot(last?.out ? { title: 'b4$ ' + last.line, lines: last.out.trimEnd().split('\n').slice(0, 48), ...(tags ? { tag: tags } : {}) } : null)
  const program = useMemo(() => {
    const seen = (line: string, out: string) => {
      setLast({ line, out })
      markSeen(tagsOf(out), game().clue)
    }
    return session(seen, seen)
  }, [])
  return <Terminal era="2014" program={program} links={LINKS} />
}
const LINKS = { re: FILES, open: openFiles }

/** 老式目录列表。公文类文件按纸面样式显示。 */
function Files({ path }: { path: string }) {
  const { go } = useSite()
  const [tree, setTree] = useState<VfsTree | null | undefined>(undefined)
  const ops = useGame((s) => !!s.flags.ops)
  useEffect(() => {
    void archive().then((a) => setTree(a?.tree ?? null))
  }, [ops])
  const file = tree?.[path]
  const text = typeof file === 'string' ? file : file?.content
  const binary = !!text && /^(\0BIG|\x7fELF)/.test(text)
  const readable = !!file && !(typeof file === 'object' && file.mode === 0o600)
  const tags = readable && text && !binary ? tagsOf(text) : ''
  useTitle(path)
  useEffect(() => markSeen(tags, game().clue), [tags])
  usePageShot(readable && text && !binary ? { title: path, lines: text.trimEnd().split('\n').slice(0, 48), ...(tags ? { tag: tags } : {}) } : null)

  if (tree === undefined) return <div className="b4" />
  if (tree === null) return <div className="b4 b4-page">403 Forbidden</div>
  if (text !== undefined) {
    if (!readable) return <div className="b4 b4-page">403 Forbidden</div>
    if (binary) return <div className="b4 b4-page">Binary file</div>
    if (/seal-order|protocol|report-/.test(path)) return <DocView path={path} text={text} />
    return <pre className="b4 b4-page">{text}</pre>
  }
  const base = path === '/' ? '/' : path + '/'
  const names = new Map<string, boolean>()
  for (const p of Object.keys(tree)) {
    if (!p.startsWith(base) || p.endsWith('/.keep')) continue
    const rest = p.slice(base.length)
    const [head, ...more] = rest.split('/')
    if (path === '/' && !['srv', 'var'].includes(head)) continue
    names.set(head, more.length > 0)
  }
  if (!names.size) return <Missing />
  const up = path === '/' ? null : path.replace(/\/[^/]+$/, '') || ''
  return (
    <div className="b4 b4-page">
      <h1>Index of {path}</h1>
      <ul>
        {up !== null && (
          <li>
            <button onClick={() => go('/files' + up)}>../</button>
          </li>
        )}
        {[...names].sort((a, b) => Number(b[1]) - Number(a[1]) || a[0].localeCompare(b[0])).map(([n, dir]) => (
          <li key={n}>
            <button onClick={() => go('/files' + base + n)}>{n + (dir ? '/' : '')}</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

function DocView({ path, text }: { path: string; text: string }) {
  const blocks = text.trim().split(/\n\n+/)
  const [title, ...rest] = blocks
  if (path.includes('report-')) {
    const cells = rest.flatMap((b) => b.split('\n')).map((l) => /^(\S+)\s{2,}(.+)$/.exec(l)).filter((m) => !!m)
    return (
      <Desk>
        <Paper title={title}>
          <table>
            <tbody>
              {cells.map((m) => (
                <tr key={m[1]}>
                  <td style={{ width: 120 }}>{m[1]}</td>
                  <td>{m[2]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Paper>
      </Desk>
    )
  }
  const seal = path.includes('seal-order')
  const sign = seal ? rest.pop()!.split('\n') : null
  return (
    <Desk>
      <Paper
        head={seal ? '信息与系统联合实验中心' : undefined}
        title={title}
        sign={
          sign && (
            <>
              {sign.map((l) => (
                <p key={l}>{l}</p>
              ))}
              <Seal text="信息与系统联合实验中心" style={{ right: 84, bottom: 48 }} />
            </>
          )
        }
      >
        {rest.map((b, i) =>
          b.split('\n').map((l, j) =>
            /^[一二三四五]、\S{2,14}$/.test(l) || (j === 0 && /^[一二三四五]、.{2,16}$/.test(l) && !l.includes('。')) ? <h2 key={`${i}.${j}`}>{l}</h2> : <p key={`${i}.${j}`}>{l}</p>,
          ),
        )}
      </Paper>
    </Desk>
  )
}
