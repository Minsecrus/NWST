import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { fullStore, game, useGame } from '@/kernel/store'
import type { ChatId, Msg } from '@/kernel/types'
import { CHATS, FACE, GROUPS, NAMES, tintOf } from './chat/people'
import { usePrefs } from './prefs'

interface Pop {
  c: ChatId
  m: Msg
}
/** 有人说话而你没在看那个会话，右下角弹一下。广场群只记未读；断了网自然收不到 */
export function Toasts() {
  const chats = useGame((s) => s.chats)
  const online = useGame((s) => s.net === 'wlan')
  const { toast } = usePrefs()
  const full = useSyncExternalStore(fullStore.subscribe, fullStore.get)
  const seen = useRef<Partial<Record<ChatId, number>> | null>(null)
  const [pops, setPops] = useState<Pop[]>([])
  useEffect(() => {
    const now = Object.fromEntries(Object.entries(chats).map(([c, l]) => [c, l.length])) as Record<ChatId, number>
    const was = seen.current
    seen.current = now
    if (!was || !toast || !online) return
    const s = game()
    const fresh = (Object.keys(now) as ChatId[]).flatMap((c) =>
      c === 'room' || c === 'square' || (s.chatOpen && (!s.chat || s.chat === c)) || s.flags['dm:quiet:' + c] ? [] : chats[c].slice(was[c] ?? 0).filter((m) => m.from !== 'me' && m.from !== 'sys' && s.clock - m.at < 30).map((m) => ({ c, m })),
    )
    if (!fresh.length) return
    // 同一个会话只留最新一条
    setPops((p) => [...p.filter((x) => !fresh.some((f) => f.c === x.c)), ...fresh.filter((f, i) => !fresh.slice(i + 1).some((g) => g.c === f.c))].slice(-3))
  }, [chats, toast])
  useEffect(() => {
    if (!pops.length) return
    if (!online) return setPops([])
    const t = setTimeout(() => setPops((p) => p.slice(1)), 5500)
    return () => clearTimeout(t)
  }, [pops, online])
  if (full)
    return (
      <div className="toasts" role="alert">
        <button onClick={() => game().open('下载内容')}>
          <span><b>存不下了</b>浏览器给的空间已满，之后的进度不会保存。删掉一些下载内容，或 Freeshell 家目录里的大文件，就能继续。</span>
        </button>
      </div>
    )
  if (!online || !pops.length) return null
  return (
    <div className="toasts" aria-live="polite">
      {pops.map(({ c, m }) => (
        <button key={m.id} onClick={() => (setPops((p) => p.filter((x) => x.c !== c)), game().openChat(c))}>
          <i className="ava" style={{ background: tintOf(m.from) }} aria-hidden>{FACE[m.from] ?? (NAMES[m.from] ?? m.from).slice(-1)}</i>
          <span>
            <b>{NAMES[m.from] ?? m.from}{GROUPS.includes(c) && <em>{CHATS[c]}</em>}</b>
            {m.text ?? (m.shot ? '[截屏]' : m.file ? `[文件] ${m.file.name}` : '[图片]')}
          </span>
        </button>
      ))}
    </div>
  )
}
