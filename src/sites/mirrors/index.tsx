import { dateText, hm } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { Modern } from '@/ui/modern'
import { Md, plain } from '../lug/md'
import { MIRRORS, type Mirror } from './data'
import './mirrors.css'

const LOCKED = 'b4-archive'

export default function Mirrors() {
  const { path } = useSite()
  const [, name = '', sub, more] = path.split('/')
  if (!name) return <Home />
  if (name === LOCKED) return <Nginx text="403 Forbidden" />
  const m = MIRRORS.find((x) => x.name === name)
  const list = sub ? m?.tree[sub + '/'] : m && Object.keys(m.tree).sort((a, b) => Number(b.endsWith('/')) - Number(a.endsWith('/')) || (a < b ? -1 : 1))
  if (!m || !list || more !== undefined) return <Nginx text="404 Not Found" />
  return <Dir m={m} sub={sub} list={list} />
}

/** 最近一次同步，跟着游戏内时钟走 */
const synced = (clock: number, m: Mirror) => {
  const c = Math.floor((clock - m.at) / m.every) * m.every + m.at
  return `${dateText(c)} ${hm(((c % 1440) + 1440) % 1440)}`
}

function Home() {
  const clock = useGame((s) => s.clock)
  useTitle('NWLUG 镜像站')
  usePageShot({ title: 'NWLUG 镜像站', lines: [...MIRRORS.slice(0, 8), ...MIRRORS.slice(-3)].map((m) => `${(m.name + '/').padEnd(20)}${synced(clock, m)}`).concat(LOCKED + '/') })
  return (
    <Modern geek narrow name="NWLUG 镜像站">
      <table className="mirrors">
        <thead>
          <tr><th>目录</th><th>上次同步</th></tr>
        </thead>
        <tbody>
          {MIRRORS.map((m) => (
            <tr key={m.name}>
              <td><A href={'/' + m.name}>{m.name}/</A></td>
              <td>{synced(clock, m)}</td>
            </tr>
          ))}
          <tr>
            <td><A href={'/' + LOCKED} className="mirrors-dim">{LOCKED}/</A></td>
            <td />
          </tr>
        </tbody>
      </table>
    </Modern>
  )
}

function Dir({ m, sub, list }: { m: Mirror; sub?: string; list: string[] }) {
  const at = '/' + m.name + (sub ? '/' + sub : '')
  const help = sub ? undefined : m.help
  useTitle(at.slice(1) + '/')
  usePageShot({ title: at.slice(1) + '/', lines: help ? plain(help) : list })
  return (
    <Modern geek name="NWLUG 镜像站">
      <h1>{sub ? <><A href={'/' + m.name}>{m.name}</A>/{sub}/</> : m.name + '/'}</h1>
      {help && <Md>{help}</Md>}
      {list.length > 0 && (
        <ul className="mirrors-dir">
          {list.map((f) => <li key={f}>{!sub && m.tree[f] ? <A href={at + '/' + f.slice(0, -1)}>{f}</A> : f}</li>)}
        </ul>
      )}
    </Modern>
  )
}

function Nginx({ text }: { text: string }) {
  useTitle(text)
  usePageShot({ title: text, lines: [text, 'nginx'] })
  return (
    <div className="mirrors-nginx">
      <h1>{text}</h1>
      <hr />
      <p>nginx</p>
    </div>
  )
}
