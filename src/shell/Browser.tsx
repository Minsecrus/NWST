import { useEffect, useRef, useState, type FormEvent } from 'react'
import { clockText } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { curUrl, game, useGame } from '@/kernel/store'
import { parseUrl } from '@/kernel/url'
import { BOOKMARKS } from '@/sites/registry'
import { Logo } from '@/ui/logo'
import { toggleSound, useSound } from '@/music'
import { onCacheCleared } from '@/story/story'
import * as Icon from '@/ui/icons'
import { Drawer } from './Drawer'
import { Page } from './Page'
import { ChatPanel } from './chat/ChatPanel'
import { drag, WindowButtons } from './frame'

function Tabs() {
  const tabs = useGame((s) => s.tabs)
  const active = useGame((s) => s.active)
  const clock = useGame((s) => s.clock)
  const net = useGame((s) => s.net)
  const sound = useSound()
  return (
    <div className="tabs" {...drag}>
      <div className="tabs-strip" role="tablist" {...drag}>
        {tabs.map((t) => (
          <div key={t.id} className="tab" role="tab" aria-selected={t.id === active} onMouseDown={(e) => (e.button === 1 ? game().closeTab(t.id) : game().activate(t.id))}>
            <Logo host={parseUrl(curUrl(t)).host} />
            <span>{t.title || curUrl(t) || '新标签页'}</span>
            <button aria-label="关闭标签页" onMouseDown={(e) => e.stopPropagation()} onClick={() => game().closeTab(t.id)}>
              <Icon.Close />
            </button>
          </div>
        ))}
        <button className="tab-new" aria-label="新标签页" onClick={() => game().open('')}>
          <Icon.Plus />
        </button>
      </div>
      <div className="sysbar" {...drag}>
        {net === 'lab' ? (
          <>
            <Icon.Cable />
            {LAB.oldIp}
          </>
        ) : (
          <Icon.Wifi />
        )}
        <button aria-label={sound ? '静音' : '打开声音'} title={sound ? '静音' : '打开声音'} onClick={toggleSound}>{sound ? <Icon.Sound /> : <Icon.Muted />}</button>
        <time>{clockText(clock)}</time>
      </div>
      <WindowButtons />
    </div>
  )
}

function Menu() {
  const [open, setOpen] = useState(false)
  const file = useRef<HTMLInputElement>(null)
  const pick = (f: () => void) => () => {
    setOpen(false)
    f()
  }
  const save = () => {
    const blob = new Blob([localStorage.getItem('nwst-save') ?? ''], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'nwst-save.json'
    a.click()
    URL.revokeObjectURL(a.href)
  }
  const load = async (f?: File) => {
    if (!f) return
    const text = await f.text()
    try {
      if (!JSON.parse(text).state?.tabs) return
    } catch {
      return
    }
    localStorage.setItem('nwst-save', text)
    location.reload()
  }
  return (
    <div className="menu" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button className="ib" aria-label="更多" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon.More />
      </button>
      {open && (
        <div className="menu-pop">
          <button onClick={pick(() => (game().reload(), onCacheCleared()))}>清除浏览器缓存</button>
          <button onClick={pick(save)}>导出存档</button>
          <button onClick={() => file.current?.click()}>导入存档</button>
          <button onClick={pick(() => confirm('重新开始会清空当前进度。') && game().reset())}>重新开始</button>
          <input ref={file} type="file" accept="application/json" hidden onChange={(e) => load(e.target.files?.[0])} />
        </div>
      )}
    </div>
  )
}

function Toolbar() {
  const tab = useGame((s) => s.tabs.find((t) => t.id === s.active)!)
  const url = curUrl(tab)
  const [text, setText] = useState(url)
  const [shotAt, setShotAt] = useState(0)
  const input = useRef<HTMLInputElement>(null)
  const drawerOpen = useGame((s) => s.drawerOpen)
  const chatOpen = useGame((s) => s.chatOpen)
  const unread = useGame((s) => Object.values(s.unread).reduce((a, b) => a! + b!, 0))
  useEffect(() => setText(url), [url, tab.id])
  useEffect(() => {
    if (!url) input.current?.focus()
  }, [url, tab.id])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) game().go(text.trim())
    input.current?.blur()
  }
  const shoot = () => {
    if (!url) return
    game().takeShot()
    setShotAt(Date.now())
    // 头一次打开抽屉给玩家看截到了哪里，之后只闪一下，不挡页面
    if (game().shots.length === 1) game().set({ drawerOpen: true })
  }
  return (
    <div className="toolbar">
      <button className="ib" aria-label="后退" disabled={tab.pos === 0} onClick={() => game().back()}><Icon.Back /></button>
      <button className="ib" aria-label="前进" disabled={tab.pos === tab.hist.length - 1} onClick={() => game().forward()}><Icon.Forward /></button>
      <button className="ib" aria-label="重新加载" onClick={() => game().reload()}><Icon.Reload /></button>
      <form onSubmit={submit}>
        <input ref={input} className="addr" value={text} onChange={(e) => setText(e.target.value)} onFocus={(e) => e.target.select()} spellCheck={false} aria-label="地址" />
      </form>
      <button className="ib" aria-label="截屏" title="截屏" onClick={shoot}><Icon.Camera /></button>
      <button className="ib" aria-label="截屏记录" title="截屏记录" aria-pressed={drawerOpen} onClick={() => game().set({ drawerOpen: !drawerOpen })}><Icon.Clips /></button>
      <button className="ib" aria-label="校聊" title="校聊" aria-pressed={chatOpen} onClick={() => game().set({ chatOpen: !chatOpen })}>
        <Icon.Chat />
        {!!unread && !chatOpen && <b className="dot">{unread}</b>}
      </button>
      <Menu />
      {!!shotAt && <div key={shotAt} className="flash" />}
    </div>
  )
}

export function Browser() {
  const tabs = useGame((s) => s.tabs)
  const active = useGame((s) => s.active)
  const chatOpen = useGame((s) => s.chatOpen)
  const drawerOpen = useGame((s) => s.drawerOpen)
  const soon = useGame((s) => !!s.flags.pact && !s.flags.ending)
  useEffect(() => {
    if (soon) void import('@/scenes/cam').then((m) => m.warmCam())
  }, [soon])
  return (
    <div className="browser">
      <Tabs />
      <Toolbar />
      <div className="bookmarks">
        {BOOKMARKS.map(([name, url]) => (
          <button key={url} onClick={() => game().go(url)} onAuxClick={(e) => e.button === 1 && game().open(url)}>
            <Logo host={parseUrl(url).host} />
            {name}
          </button>
        ))}
      </div>
      <div className="work">
        <div className="pages">
          {tabs.map((t) => (
            <Page key={t.id} tab={t} active={t.id === active} />
          ))}
          {drawerOpen && <Drawer />}
        </div>
        {chatOpen && <ChatPanel />}
      </div>
    </div>
  )
}
