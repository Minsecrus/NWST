import { useState } from 'react'
import { game, useGame } from '@/kernel/store'
import type { Shot } from '@/kernel/types'
import { sendShot } from '@/story/story'
import * as Icon from '@/ui/icons'
import { CHATS } from './chat/people'

/** 截屏卡片：抽屉、校聊、大图共用 */
export function ShotCard({ shot, max }: { shot: Shot; max?: number }) {
  const lines = max ? shot.lines.slice(0, max) : shot.lines
  // 表格和终端输出靠空格对齐，折行就看不懂了
  const grid = lines.some((l) => /\S {3,}\S|\t/.test(l))
  return (
    <figure className="shot">
      <figcaption>
        <b>{shot.title}</b>
        {shot.student && <span>{shot.student}</span>}
      </figcaption>
      {lines.length > 0 && <pre className={grid ? 'grid' : undefined}>{lines.join('\n')}</pre>}
    </figure>
  )
}

export function Drawer() {
  const shots = useGame((s) => s.shots)
  const chat = useGame((s) => s.chat)
  const net = useGame((s) => s.net)
  const closed = useGame((s) => !!s.flags['closed:' + s.chat])
  const [big, setBig] = useState<Shot | null>(null)
  return (
    <aside className="drawer" aria-label="截屏记录">
      <header>
        <h2>截屏</h2>
        <button className="ib" aria-label="关闭" onClick={() => game().set({ drawerOpen: false })}><Icon.Close size={16} /></button>
      </header>
      {shots.length === 0 && <p className="drawer-empty">工具栏上的相机会截下当前页面。</p>}
      <ul>
        {shots.map((s) => (
          <li key={s.id}>
            <button className="drawer-view" onClick={() => setBig(s)} aria-label={'查看 ' + s.title}>
              <ShotCard shot={s} max={5} />
            </button>
            <div>
              <button onClick={() => (game().go(s.url), game().set({ drawerOpen: false }))}>打开原页</button>
              {chat && net === 'wlan' && !closed && <button onClick={() => (sendShot(chat, s), game().set({ chatOpen: true }))}>{'发给' + CHATS[chat].replace(/（.*/, '')}</button>}
            </div>
          </li>
        ))}
      </ul>
      {big && <Lightbox onClose={() => setBig(null)}><ShotCard shot={big} /></Lightbox>}
    </aside>
  )
}

export function Lightbox({ children, onClose }: { children: React.ReactNode; onClose(): void }) {
  return (
    <div className="lightbox" role="dialog" onClick={onClose} onKeyDown={(e) => e.key === 'Escape' && onClose()} tabIndex={-1} ref={(el) => el?.focus()}>
      <div onClick={(e) => e.stopPropagation()}>{children}</div>
    </div>
  )
}
