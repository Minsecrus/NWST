import { use, useMemo, useState, type ReactNode } from 'react'
import { loadRepos } from '@/kernel/git'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { repos as hosted } from '@/sites/git/state'
import { Modern, type NavItem } from '@/ui/modern'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { hm, stamp } from '@/world/time'
import { Md, plain } from '../lug/md'
import { lastSync, LAZY, MIRRORS, runs, URL, type Mirror, type Run } from './data'
import { ISOS } from './iso'
import { fetchFile, isDir, list, sumOf, walk } from './tree'
import './mirrors.css'

const LOCKED = 'b4-archive'
const NAV: NavItem[] = [
  { href: '/iso', label: '安装镜像' },
  { href: '/status', label: '同步状态', match: (p) => p === '/status' || p.startsWith('/log/') },
]

export default function Mirrors() {
  const { path, query } = useSite()
  const w = useWorld()
  const repos = hosted(w, use(loadRepos()))
  const [, name = '', sub = ''] = path.split('/')
  // 目录名里的冒号之类的，地址栏里会被转义
  const at = decodeURIComponent(path)
  if (name === LOCKED) return <Nginx text="403 Forbidden" />
  const page = (): ReactNode => {
    if (!name) return <Home />
    if (path === '/status') return <Status />
    if (path === '/iso') return <Isos />
    if (path === '/search') return <Search q={(query.get('q') ?? '').trim()} />
    if (name === 'log') {
      const m = MIRRORS.find((x) => x.name === sub)
      return m && !LAZY.includes(sub) ? <Log m={m} /> : null
    }
    if (isDir(at, repos)) return <Dir key={at} path={at} rows={list(at, w.clock, repos)!} />
    const got = fetchFile(at, w.clock, repos)
    return got && <FilePage key={at} path={at} got={got} />
  }
  const body = page()
  if (!body) return <Nginx text="404 Not Found" />
  return (
    <div className="mirrors-app">
      <Modern geek name="NWLUG 镜像站" nav={NAV} tools={<SearchBox key={query.get('q')} q={query.get('q') ?? ''} />}>{body}</Modern>
    </div>
  )
}

function SearchBox({ q }: { q: string }) {
  const { go } = useSite()
  const [v, setV] = useState(q)
  return (
    <form onSubmit={(e) => (e.preventDefault(), v.trim() && go('/search?' + new URLSearchParams({ q: v.trim() })))}>
      <input type="search" aria-label="找文件" placeholder="找目录或文件" value={v} onChange={(e) => setV(e.target.value)} />
    </form>
  )
}

const human = (n: number) => (n < 1024 ? `${n} B` : n < 1024 ** 2 ? `${(n / 1024).toFixed(1)} K` : n < 1024 ** 3 ? `${(n / 1024 ** 2).toFixed(1)} M` : `${(n / 1024 ** 3).toFixed(1)} G`)

function Home() {
  const clock = useGame((s) => s.clock)
  useTitle('NWLUG 镜像站')
  usePageShot({ title: 'NWLUG 镜像站', lines: [...MIRRORS.slice(0, 8), ...MIRRORS.slice(-3)].map((m) => `${(m.name + '/').padEnd(20)}${stamp(lastSync(m, clock))}`).concat(LOCKED + '/') })
  return (
    <table className="mirrors">
      <thead>
        <tr><th>目录</th><th>上次同步</th></tr>
      </thead>
      <tbody>
        {MIRRORS.map((m) => (
          <tr key={m.name}>
            <td><A href={'/' + m.name}>{m.name}/</A></td>
            <td>{stamp(lastSync(m, clock))}</td>
          </tr>
        ))}
        <tr>
          <td><A href={'/' + LOCKED} className="mirrors-dim">{LOCKED}/</A></td>
          <td />
        </tr>
      </tbody>
    </table>
  )
}

function Path({ path, dir }: { path: string; dir?: boolean }) {
  const seg = path.split('/').filter(Boolean)
  return (
    <h1>
      {seg.map((s, i) => (
        <span key={i}>{i < seg.length - 1 ? <><A href={'/' + seg.slice(0, i + 1).join('/')}>{s}</A>/</> : s + (dir ? '/' : '')}</span>
      ))}
    </h1>
  )
}

function Dir({ path, rows }: { path: string; rows: ReturnType<typeof list> & object }) {
  const name = path.slice(1)
  const help = MIRRORS.find((m) => m.name === name)?.help
  useTitle(name + '/')
  usePageShot({ title: name + '/', lines: help ? plain(help) : rows.map((r) => r.name + (r.dir ? '/' : '')) })
  return (
    <>
      <Path path={path} dir />
      {help && <Md>{help}</Md>}
      {rows.length > 0 && (
        <table className="mirrors mirrors-dir">
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td><A href={`${path}/${encodeURIComponent(r.name)}`}>{r.name}{r.dir && '/'}</A></td>
                <td>{stamp(r.at)}</td>
                <td>{r.dir ? '' : human(r.size)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

function FilePage({ path, got }: { path: string; got: NonNullable<ReturnType<typeof fetchFile>> }) {
  const w = useWorld()
  const [saved, setSaved] = useState(false)
  const name = path.split('/').pop()!
  const url = URL + path
  const big = got.size > 200 * 1024 ** 2
  // 校园网里大概多久：按千兆口的八成算
  const secs = Math.ceil(got.size / (100 * 1024 ** 2))
  useTitle(name)
  usePageShot({ title: path.slice(1), lines: got.text === null ? [human(got.size), sumOf(path)] : got.text.split('\n').slice(0, 14) })
  return (
    <>
      <Path path={path} />
      <p className="mirrors-of">{human(got.size)}，{stamp(got.at)}</p>
      {got.text !== null ? (
        <>
          <p>{saved ? <>已经在<A href="下载内容">下载内容</A>里了。</> : <button className="btn" onClick={() => (saveFile(w, name, got.text!, 'mirrors.lug.nwst.edu.cn'), setSaved(true))}>下载</button>}</p>
          {name.endsWith('.tar') ? null : <pre className="mirrors-text">{got.text.length > 20000 ? got.text.slice(0, 20000) + '\n…' : got.text}</pre>}
        </>
      ) : (
        <>
          {big ? <p>文件大，用命令行下，断了再敲一遍会接着来。插网线大约 {secs < 90 ? `${secs} 秒` : `${Math.round(secs / 60)} 分钟`}。</p> : <p>用命令行下：</p>}
          <pre className="mirrors-text">wget -c {url}</pre>
          <p>下完核对一遍 SHA-256：</p>
          <pre className="mirrors-text">{`echo "${sumOf(path)}  ${name}" | sha256sum -c`}</pre>
        </>
      )}
    </>
  )
}

// ————— 同步状态

const word = (r: Run) => ({ ok: '正常', fail: '失败', running: '同步中' })[r.state]
const every = (n: number) => (n < 60 ? `${n} 分钟` : n < 1440 ? `${n / 60} 小时` : n === 1440 ? '每天' : `${n / 1440} 天`)

function Status() {
  const clock = useGame((s) => s.clock)
  const { query } = useSite()
  const bad = query.get('show') === 'bad'
  const all = MIRRORS.map((m) => ({ m, now: runs(m, clock, 1)[0], last: lastSync(m, clock) }))
  const rows = bad ? all.filter((r) => r.now.state === 'fail') : all
  useTitle('同步状态')
  usePageShot({ title: '镜像站同步状态', lines: rows.slice(0, 14).map((r) => `${r.m.name.padEnd(20)}${stamp(r.last)}  ${word(r.now)}`) })
  return (
    <>
      <p className="mirrors-tabs"><A href="/status" aria-current={!bad ? 'page' : undefined}>全部</A><A href="?show=bad" aria-current={bad ? 'page' : undefined}>同步失败的</A></p>
      {rows.length ? (
        <table className="mirrors mirrors-status">
          <thead><tr><th>目录</th><th>现在</th><th>上次成功</th><th>间隔</th><th>上游</th><th>大小</th></tr></thead>
          <tbody>
            {rows.map(({ m, now, last }) => (
              <tr key={m.name}>
                <td><A href={LAZY.includes(m.name) ? '/' + m.name : '/log/' + m.name}>{m.name}</A></td>
                <td>{LAZY.includes(m.name) ? '按需' : word(now)}</td>
                <td>{LAZY.includes(m.name) ? '' : stamp(last)}</td>
                <td>{LAZY.includes(m.name) ? '' : every(m.every)}</td>
                <td>{m.from}</td>
                <td>{m.size >= 1024 ? `${(m.size / 1024).toFixed(1)} T` : m.size >= 1 ? `${m.size} G` : m.size ? `${Math.round(m.size * 1024)} M` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p>没有。</p>}
    </>
  )
}

const long = (r: Run) => (r.end - r.start === 1 ? '不到 1 分钟' : `${r.end - r.start} 分钟`)
function Log({ m }: { m: Mirror }) {
  const clock = useGame((s) => s.clock)
  const list = runs(m, clock)
  const last = list.find((r) => r.state !== 'running')!
  const at = (c: number, s: number) => `${stamp(c).replace(/-/g, '/')}:${String(s).padStart(2, '0')}`
  const pid = 20000 + (last.start & 8191)
  const text = last.state === 'fail'
    ? `${at(last.start, 3)} [${pid}] receiving file list
${at(last.start, 41)} [${pid}] 准备删除的文件占 41%，超过 10% 的上限，没有动手
${at(last.start, 41)} [${pid}] rsync error: the --max-delete limit stopped deletions (code 25)`
    : `${at(last.start, 3)} [${pid}] receiving file list
${last.files ? '' : `${at(last.end, 7)} [${pid}] 上游没有变化\n`}${at(last.end, 9)} [${pid}] sent ${(last.files * 97 + 812).toLocaleString('en')} bytes  received ${(last.mb * 1048576 + last.files * 61 + 40211).toLocaleString('en')} bytes
${at(last.end, 9)} [${pid}] touch .lastsync`
  useTitle(`同步日志 ${m.name}`)
  usePageShot({ title: `${m.name} 同步日志`, lines: list.slice(0, 10).map((r) => `${stamp(r.start)}  ${word(r)}  ${r.files} 个文件`) })
  return (
    <>
      <h1><A href={'/' + m.name}>{m.name}</A></h1>
      <p className="mirrors-of">从 {m.from} 同步，每{m.every === 1440 ? '天' : ' ' + every(m.every)}一次。</p>
      <table className="mirrors mirrors-status mirrors-log">
        <thead><tr><th>开始</th><th>结果</th><th>用时</th><th>更新的文件</th><th>传了</th></tr></thead>
        <tbody>
          {list.map((r) => (
            <tr key={r.start}>
              <td>{stamp(r.start)}</td>
              <td>{word(r)}</td>
              <td>{r.state === 'running' ? `已经 ${clock - r.start} 分钟` : long(r)}</td>
              <td>{r.state === 'ok' ? r.files || '没有' : ''}</td>
              <td>{r.state === 'ok' && r.mb ? human(r.mb * 1024 ** 2) : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <pre>{text}</pre>
      <p>下一次 {stamp(list[0].state === 'running' ? list[0].start + m.every : nextOf(m, clock))}。更新得不对，<A href={'git.lug.nwst.edu.cn/nwlug/services/issues/new?' + new URLSearchParams({ title: `[镜像站] ${m.name} ` })}>说一声</A>。</p>
    </>
  )
}
const nextOf = (m: Mirror, clock: number) => (Math.floor((clock - m.at) / m.every) + 1) * m.every + m.at

// ————— 装系统用的

function Isos() {
  const { query, go } = useSite()
  const names = Object.keys(ISOS)
  const pick = names.includes(query.get('os') ?? '') ? query.get('os')! : names[0]
  const os = ISOS[pick]
  const clock = useGame((s) => s.clock)
  const [n, setN] = useState(0)
  const [label, path] = os.files[Math.min(n, os.files.length - 1)]
  const got = fetchFile(path, clock)!
  const file = path.split('/').pop()!
  useTitle(`${pick} 安装镜像`)
  usePageShot({ title: `${pick} ${label}`, lines: [file, human(got.size), sumOf(path)] })
  return (
    <div className="mirrors-iso">
      <ul>{names.map((x) => <li key={x}><A href={'?os=' + encodeURIComponent(x)} aria-current={x === pick ? 'page' : undefined} onClick={() => setN(0)}>{x}</A></li>)}</ul>
      <div>
        <p>{os.note}</p>
        {os.files.length > 1 && <p>{os.files.map(([l], i) => <label key={l}><input type="radio" name="iso" checked={i === n} onChange={() => (setN(i), go('?os=' + encodeURIComponent(pick)))} /> {l}</label>)}</p>}
        <p><A className="mono" href={path}>{file}</A>　{human(got.size)}</p>
        <pre>wget -c {URL + path}</pre>
        <p>写进 U 盘之前先核对，下坏了的装到一半才会报错：</p>
        <pre>{`echo "${sumOf(path)}  ${file}" | sha256sum -c`}</pre>
        {pick !== 'TeX Live' && <p>双系统的话先看<A href="lug.nwst.edu.cn/wiki/bitlocker">装双系统之前</A>。</p>}
      </div>
    </div>
  )
}

// ————— 搜索

const MAX = 80
function Search({ q }: { q: string }) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const all = useMemo(() => walk(), [])
  const hit = (s: string) => words.every((w) => s.toLowerCase().includes(w))
  const tops = words.length ? MIRRORS.filter((m) => hit(m.name + ' ' + plain(m.help ?? '').join(' '))) : []
  const found = words.length ? all.filter((p) => hit(p)) : []
  // 路径短的、最后一段就写着这个词的在前面
  const rank = (p: string) => (words.every((w) => p.split('/').pop()!.toLowerCase().includes(w)) ? 0 : 1000) + p.length
  const files = found.sort((a, b) => rank(a) - rank(b)).slice(0, MAX)
  useTitle(q ? `${q} - 找文件` : '找文件')
  usePageShot(q ? { title: `镜像站搜索 ${q}`, lines: [...tops.map((m) => m.name + '/'), ...files].slice(0, 12) } : null)
  if (!q) return <p>在右上角写目录名或文件名。</p>
  if (!tops.length && !files.length) return <p>没有“{q}”。这里没有的源，<A href={'git.lug.nwst.edu.cn/nwlug/services/issues/new?' + new URLSearchParams({ title: `[镜像站] 希望加 ${q}`, body: '上游地址：\n有多大：\n除了我还有谁用：' })}>提一个议题</A>。</p>
  return (
    <>
      {tops.length > 0 && <ul className="mirrors-tops">{tops.map((m) => <li key={m.name}><A href={'/' + m.name}>{m.name}/</A></li>)}</ul>}
      <ul className="mirrors-found">{files.map((p) => <li key={p}><A href={p.split('/').map(encodeURIComponent).join('/')}>{p.slice(1)}</A></li>)}</ul>
      {found.length > MAX && <p>还有很多，再写一个词。</p>}
    </>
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
