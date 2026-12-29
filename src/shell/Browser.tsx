import { useEffect, useMemo, useState } from 'react'
import { clockText } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { curUrl, game, useGame } from '@/kernel/store'
import { parseUrl } from '@/kernel/url'
import { bookmarks } from '@/world/marks'
import { Logo } from '@/ui/logo'
import { toggleSound, useSound } from '@/music'
import { onCacheCleared } from '@/story/story'
import * as Icon from '@/ui/icons'
import { Drawer } from './Drawer'
import { Context } from './Context'
import { closeTab, moveTab, shortcuts } from './keys'
import { Omnibox } from './Omnibox'
import { Page } from './Page'
import { usePrefs, zoomBy } from './prefs'
import { Safe } from './Safe'
import { Saved } from './Saved'
import { Toasts } from './Toasts'
import { ChatPanel } from './chat/ChatPanel'
import { drag, WindowButtons } from './frame'

/** 按住标签页左右拖，越过谁就和谁换位置 */
function grab(id: string, x0: number) {
  game().activate(id)
  let moving = false
  const move = (e: MouseEvent) => {
    if (!moving && Math.abs(e.clientX - x0) < 8) return
    moving = true
    const all = [...document.querySelectorAll<HTMLElement>('.tab')]
    const at = all.findIndex((el) => {
      const r = el.getBoundingClientRect()
      return e.clientX >= r.left && e.clientX < r.right
    })
    if (at >= 0 && all[at].dataset.tab !== id) moveTab(id, at)
  }
  const up = () => {
    window.removeEventListener('mousemove', move)
    window.removeEventListener('mouseup', up)
  }
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', up)
}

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
          <div key={t.id} className={t.pin ? 'tab pin' : 'tab'} role="tab" data-tab={t.id} aria-selected={t.id === active} title={t.title || curUrl(t)} onMouseDown={(e) => (e.button === 1 ? closeTab(t.id) : e.button === 0 && grab(t.id, e.clientX))}>
            <Logo host={parseUrl(curUrl(t)).host} />
            <span>{t.title || curUrl(t) || '新标签页'}</span>
            {!t.pin && (
              <button aria-label="关闭标签页" onMouseDown={(e) => e.stopPropagation()} onClick={() => closeTab(t.id)}>
                <Icon.Close />
              </button>
            )}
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
  const host = useGame((s) => parseUrl(curUrl(s.tabs.find((t) => t.id === s.active)!)).host)
  const zoom = usePrefs().zoom[host] ?? 100
  const pick = (f: () => void) => () => {
    setOpen(false)
    f()
  }
  return (
    <div className="menu" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <button className="ib" aria-label="更多" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon.More />
      </button>
      {open && (
        <div className="menu-pop">
          <button onClick={pick(() => game().open(''))}>新标签页</button>
          <button onClick={pick(() => game().open('历史记录'))}>历史记录</button>
          <button onClick={pick(() => game().open('下载内容'))}>下载内容</button>
          <button onClick={pick(() => game().open('书签'))}>管理书签</button>
          <div className="menu-zoom">
            缩放
            <button aria-label="缩小" onClick={() => zoomBy(-1)}>−</button>
            <output>{zoom}%</output>
            <button aria-label="放大" onClick={() => zoomBy(1)}>+</button>
          </div>
          <button onClick={pick(() => (game().reload(), onCacheCleared()))}>清除浏览器缓存</button>
          <button onClick={pick(() => game().open('设置'))}>设置和存档</button>
        </div>
      )}
    </div>
  )
}

function Toolbar() {
  const tab = useGame((s) => s.tabs.find((t) => t.id === s.active)!)
  const url = curUrl(tab)
  const [shotAt, setShotAt] = useState(0)
  const drawerOpen = useGame((s) => s.drawerOpen)
  const chatOpen = useGame((s) => s.chatOpen)
  const unread = useGame((s) => Object.entries(s.unread).reduce((n, [c, v]) => (s.flags['dm:quiet:' + c] ? n : n + (v ?? 0)), 0))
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
      <Omnibox key={tab.id} url={url} />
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
  const acts = useGame((s) => s.acts)
  const marks = useMemo(() => bookmarks({ acts }), [acts])
  const { bar } = usePrefs()
  useEffect(shortcuts, [])
  const soon = useGame((s) => !!s.flags.pact && !s.flags.ending)
  useEffect(() => {
    if (soon) void import('@/scenes/cam').then((m) => m.warmCam())
  }, [soon])
  return (
    <div className="browser">
      <Tabs />
      <Toolbar />
      {bar && <div className="bookmarks">
        {marks.map(({ url, title }) => (
          <button key={url} data-mark={url} onClick={() => game().go(url)} onAuxClick={(e) => e.button === 1 && game().open(url)}>
            <Logo host={parseUrl(url).host} />
            {title}
          </button>
        ))}
      </div>}
      <div className="work">
        <div className="pages">
          {tabs.map((t) => (
            <Page key={t.id} tab={t} active={t.id === active} />
          ))}
          {drawerOpen && <Drawer />}
          <Saved />
          <Safe><Toasts /></Safe>
        </div>
        {chatOpen && <Safe label="校聊"><ChatPanel /></Safe>}
      </div>
      <Context />
    </div>
  )
}
