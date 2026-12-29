import { useRef, useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game, replaceSave, useGame } from '@/kernel/store'
import { setVolume, toggleSound, useSound, useVolume } from '@/music'
import { parseUrl } from '@/kernel/url'
import { Logo } from '@/ui/logo'
import { files, removeFile, sizeText } from '@/world/files'
import { act, useWorld } from '@/world/ledger'
import { bookmarks } from '@/world/marks'
import { dateText, dayName, hm, stamp } from '@/world/time'
import { closed } from './keys'
import { setPrefs, usePrefs } from './prefs'

/** 历史记录 */
export function History() {
  const visits = useGame((s) => s.visits)
  const [q, setQ] = useState('')
  useTitle('历史记录')
  usePageShot(null)
  const k = q.trim().toLowerCase()
  const list = visits.filter((v) => !k || (v.title + v.url).toLowerCase().includes(k))
  const days = [...new Set(list.map((v) => Math.floor(v.at / 1440)))]
  return (
    <div className="inner">
      <header>
        <h1>历史记录</h1>
        <input type="search" placeholder="搜索历史记录" aria-label="搜索历史记录" value={q} onChange={(e) => setQ(e.target.value)} />
        {visits.length > 0 && <button onClick={() => game().set({ visits: [] })}>全部清除</button>}
      </header>
      {days.map((d) => (
        <section key={d}>
          <h2>{dayName(d * 1440)} {dateText(d * 1440)}</h2>
          <ul>
            {list.filter((v) => Math.floor(v.at / 1440) === d).map((v) => (
              <li key={v.url}>
                <time>{hm(v.at)}</time>
                <Logo host={parseUrl(v.url).host} />
                <A href={v.url}>{v.title}</A>
                <span>{parseUrl(v.url).host}</span>
                <button aria-label={`删除 ${v.title}`} onClick={() => game().set({ visits: visits.filter((x) => x !== v) })}>删除</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!list.length && <p>{k ? `没有和“${q.trim()}”有关的记录。` : '还没有记录。'}</p>}
    </div>
  )
}

/** 下载内容，点开能看 */
export function Downloads() {
  const w = useWorld()
  const { path } = useSite()
  const list = files(w)
  const open = list.find((f) => f.id === path.slice(1))
  useTitle(open?.name ?? '下载内容')
  usePageShot(open ? { title: open.name, lines: open.text.split('\n').slice(0, 14) } : null)
  if (open) return <pre className="inner-file">{open.text}</pre>
  return (
    <div className="inner">
      <header><h1>下载内容</h1></header>
      <ul>
        {list.map((f) => (
          <li key={f.id}>
            <time>{stamp(f.at).slice(5)}</time>
            <A href={'/' + f.id}>{f.name}</A>
            <span>{sizeText(f.text)}，来自 {f.from}</span>
            <button aria-label={`删除 ${f.name}`} onClick={() => removeFile(f.id)}>删除</button>
          </li>
        ))}
      </ul>
      {!list.length && <p>还没有下载过文件。</p>}
    </div>
  )
}

/** 管理书签 */
export function Marks() {
  const w = useWorld()
  useTitle('书签')
  usePageShot(null)
  return (
    <div className="inner">
      <header><h1>书签</h1></header>
      <ul>
        {bookmarks(w).map((m) => (
          <li key={m.url}>
            <Logo host={parseUrl(m.url).host} />
            <A href={m.url}>{m.title}</A>
            <span>{m.url}</span>
            <button aria-label={`删除 ${m.title}`} onClick={() => act('mark.remove', { url: m.url })}>删除</button>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 新标签页：常去的站，和刚关掉的 */
export function NewTab() {
  const visits = useGame((s) => s.visits)
  const w = useWorld()
  const { often } = usePrefs()
  if (!often) return <div className="blank" />
  const marks = bookmarks(w)
  const count = new Map<string, number>()
  for (const v of visits) count.set(parseUrl(v.url).host, (count.get(parseUrl(v.url).host) ?? 0) + 1)
  const name = (host: string) => marks.find((m) => parseUrl(m.url).host === host)?.title ?? visits.find((v) => v.url === host)?.title ?? host.replace('.nwst.edu.cn', '')
  const tiles = [...count].filter(([h]) => h.includes('.')).sort((a, b) => b[1] - a[1]).slice(0, 8)
  const list = tiles.length >= 4 ? tiles.map(([h]) => h) : marks.slice(0, 8).map((m) => parseUrl(m.url).host)
  return (
    <div className="newtab">
      <ul>
        {list.map((h) => (
          <li key={h}><button onClick={() => game().go(h)}><Logo host={h} />{name(h)}</button></li>
        ))}
      </ul>
      {closed.length > 0 && <p>刚关掉的 <button onClick={() => game().go(closed.pop()!)}>{visits.find((v) => v.url === closed.at(-1))?.title ?? closed.at(-1)}</button></p>}
    </div>
  )
}

const KEYS: [string, string][] = [
  ['Ctrl+T', '新标签页'], ['Ctrl+W', '关闭标签页'], ['Ctrl+Shift+T', '重新打开关闭的标签页'], ['Ctrl+Tab', '下一个标签页'], ['Ctrl+1 到 9', '第几个标签页'],
  ['Ctrl+L', '地址栏'], ['Alt+←、Alt+→', '后退、前进'], ['Ctrl+D', '收藏此页'], ['Ctrl+H', '历史记录'], ['Ctrl+J', '下载内容'], ['Ctrl+加号、减号、0', '放大、缩小、还原'],
]

/** 设置和存档 */
export function Settings() {
  const p = usePrefs()
  const sound = useSound()
  const volume = useVolume()
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState('')
  const [sure, setSure] = useState(false)
  useTitle('设置')
  usePageShot(null)
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([localStorage.getItem('nwst-save') ?? ''], { type: 'application/json' }))
    a.download = `nwst-${stamp(game().clock).replace(/[: ]/g, '-')}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const load = async (f?: File) => {
    if (!f) return
    if (!replaceSave(await f.text())) setMsg(`${f.name} 不是这个游戏的存档。`)
  }
  return (
    <div className="inner settings">
      <header><h1>设置</h1></header>
      <section>
        <h2>浏览器</h2>
        <label><input type="checkbox" checked={p.bar} onChange={(e) => setPrefs({ bar: e.target.checked })} />显示书签栏</label>
        <label><input type="checkbox" checked={p.often} onChange={(e) => setPrefs({ often: e.target.checked })} />新标签页列出常去的网站</label>
        <label><input type="checkbox" checked={p.toast} onChange={(e) => setPrefs({ toast: e.target.checked })} />校聊有新消息时弹出提醒</label>
        {Object.keys(p.zoom).length > 0 && <p>{Object.entries(p.zoom).map(([h, z]) => `${h} ${z}%`).join('，')} <button onClick={() => setPrefs({ zoom: {} })}>缩放全部还原</button></p>}
      </section>
      <section>
        <h2>音乐</h2>
        <label><input type="checkbox" checked={sound} onChange={toggleSound} />播放</label>
        <label>音量 <input type="range" min="0" max="1" step="0.05" value={volume} disabled={!sound} onChange={(e) => setVolume(+e.target.value)} /></label>
      </section>
      <section>
        <h2>存档</h2>
        <p>进度自动保存在这台电脑上。换电脑，或者在网页版和桌面版之间搬，用导出和导入。</p>
        <p className="row">
          <button onClick={save}>导出存档</button>
          <button onClick={() => file.current?.click()}>导入存档</button>
          {sure ? (
            <>
              <button className="danger" onClick={() => game().reset()}>确定，清空当前进度</button>
              <button onClick={() => setSure(false)}>取消</button>
            </>
          ) : (
            <button onClick={() => setSure(true)}>重新开始</button>
          )}
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => void load(e.target.files?.[0])} />
        </p>
        {msg && <p role="alert">{msg}</p>}
      </section>
      <section>
        <h2>快捷键</h2>
        <dl>{KEYS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
    </div>
  )
}
