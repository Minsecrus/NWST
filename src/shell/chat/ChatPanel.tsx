import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { clockText } from '@/kernel/clock'
import { typingStore } from '@/kernel/runner'
import { game, useGame } from '@/kernel/store'
import type { ChatId, Msg, Shot } from '@/kernel/types'
import { SCENES } from '@/scenes/registry'
import { squareMembers, type Member } from '@/story/members'
import { groupCount, sendShot, sendText } from '@/story/story'
import * as Icon from '@/ui/icons'
import { Lightbox, ShotCard } from '../Drawer'
import { CHATS, NAMES, ORDER, TINT } from './people'
import './chat.css'

const nameOf = (id: string) => NAMES[id] ?? id
const Avatar = ({ id }: { id: string }) => (
  <i className="ava" style={{ background: TINT[id] ?? '#7b8782' }} aria-hidden>
    {nameOf(id).slice(-1)}
  </i>
)

export function Scene({ id }: { id: string }) {
  const s = SCENES[id]
  if (!s) return null
  return (
    <div role="img" aria-label={s.alt} style={{ aspectRatio: s.ratio }}>
      <Suspense fallback={null}>
        <s.C />
      </Suspense>
    </div>
  )
}

function List() {
  const chats = useGame((s) => s.chats)
  const unread = useGame((s) => s.unread)
  const rows = ORDER.filter((c) => chats[c].length)
    .map((c) => ({ c, last: chats[c][chats[c].length - 1] }))
    .sort((a, b) => b.last.at - a.last.at)
  return (
    <ul className="chat-list">
      {rows.map(({ c, last }) => (
        <li key={c}>
          <button onClick={() => game().openChat(c)}>
            <span>
              <b>{CHATS[c]}</b>
              <em>{preview(last)}</em>
            </span>
            {!!unread[c] && <b className="dot">{unread[c]}</b>}
          </button>
        </li>
      ))}
    </ul>
  )
}
const preview = (m: Msg) => m.text ?? (m.shot ? '[截屏]' : '[图片]')

function Members({ chat }: { chat: ChatId }) {
  const [q, setQ] = useState('')
  const list = useMemo<Member[]>(() => (chat === 'square' ? squareMembers : []), [chat])
  const hit = q ? list.filter((m) => m.card.toLowerCase().includes(q.trim().toLowerCase())) : list
  return (
    <div className="members">
      <input type="search" placeholder="搜索群成员" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <ul>
        {hit.map((m) => (
          <li key={m.card}>{m.card}</li>
        ))}
      </ul>
    </div>
  )
}

function Bubble({ m, prev, group, read }: { m: Msg; prev?: Msg; group: boolean; read?: boolean }) {
  const [big, setBig] = useState(false)
  const gap = !prev || m.at - prev.at > 25
  const head = group && m.from !== 'me' && (gap || prev?.from !== m.from)
  return (
    <>
      {gap && <time className="sep">{clockText(m.at)}</time>}
      {m.from === 'sys' ? (
        <p className="sys">{m.text}</p>
      ) : (
        <div className={m.from === 'me' ? 'msg me' : 'msg'}>
          {group && m.from !== 'me' && (head ? <Avatar id={m.from} /> : <i className="ava none" />)}
          <div>
            {head && <span className="who">{nameOf(m.from)}</span>}
            {m.text && <p className="bub">{m.text}</p>}
            {(m.shot || m.scene) && (
              <button className="pic" onClick={() => setBig(true)}>
                {m.shot ? <ShotCard shot={m.shot} max={9} /> : <Scene id={m.scene!} />}
              </button>
            )}
            {read && <span className="read">已读</span>}
          </div>
        </div>
      )}
      {big && (
        <Lightbox onClose={() => setBig(false)}>
          {m.shot ? <ShotCard shot={m.shot} /> : <div className="scene-big"><Scene id={m.scene!} /></div>}
        </Lightbox>
      )}
    </>
  )
}

function Picker({ onPick }: { onPick(s: Shot): void }) {
  const shots = useGame((s) => s.shots)
  return (
    <div className="picker">
      {shots.length === 0 && <p>还没有截屏。用工具栏上的相机截下当前页面。</p>}
      {shots.map((s) => (
        <button key={s.id} onClick={() => onPick(s)}>
          <ShotCard shot={s} max={3} />
        </button>
      ))}
    </div>
  )
}

function Room({ chat }: { chat: ChatId }) {
  const msgs = useGame((s) => s.chats[chat])
  const net = useGame((s) => s.net)
  const closed = useGame((s) => !!s.flags['closed:' + chat])
  const typing = useSyncExternalStore(typingStore.subscribe, typingStore.get)
  const count = useGame((s) => groupCount(s, chat))
  const seen = useGame((s) => chat === 'qinghe' && !!s.flags.lastRead)
  const mine = seen ? msgs.findLast((m) => m.from === 'me')?.id : undefined
  const others = useGame((s) => Object.entries(s.unread).reduce((n, [c, v]) => (c === chat ? n : n + (v ?? 0)), 0))
  const [text, setText] = useState('')
  const [picking, setPicking] = useState(false)
  const [members, setMembers] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length, members])
  useEffect(() => {
    setText('')
    setPicking(false)
    setMembers(false)
    input.current?.focus({ preventScroll: true })
  }, [chat])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    sendText(chat, text.trim())
    setText('')
  }
  const busy = typing?.chat === chat
  return (
    <>
      <header>
        <button className="ib" aria-label="返回会话列表" onClick={() => game().openChat(null)}><Icon.Back />{others > 0 && <b className="dot">{others}</b>}</button>
        <h2>{busy ? '对方正在输入…' : CHATS[chat] + (count ? ` (${count})` : '')}</h2>
        {chat === 'square' && (
          <button className="ib" aria-label="群成员" title="群成员" aria-pressed={members} onClick={() => setMembers(!members)}><Icon.People /></button>
        )}
      </header>
      {members ? (
        <Members chat={chat} />
      ) : (
        <div className="log">
          {msgs.map((m, i) => (
            <Bubble key={m.id} m={m} read={m.id === mine} prev={msgs[i - 1]} group={chat === 'group' || chat === 'three' || chat === 'square'} />
          ))}
          <div ref={end} />
        </div>
      )}
      {picking && (
        <Picker
          onPick={(s) => {
            sendShot(chat, s)
            setPicking(false)
          }}
        />
      )}
      {net === 'lab' ? (
        <p className="offline">网络未连接</p>
      ) : (
        !closed && (
          <form onSubmit={submit}>
            <button type="button" className="ib" aria-label="发送截屏" title="发送截屏" aria-pressed={picking} onClick={() => setPicking(!picking)}><Icon.Clip /></button>
            <input ref={input} value={text} onChange={(e) => setText(e.target.value)} aria-label="输入消息" />
            <button disabled={!text.trim()}>发送</button>
          </form>
        )
      )}
    </>
  )
}

/** 照片是现算的，要几秒。队列里排到的先在后台算好，发出来时就不用等。 */
function Develop() {
  const queue = useGame((s) => s.queue)
  const next = [...new Set(queue.flatMap((q) => (q.t === 'msg' && q.msg.scene ? [q.msg.scene] : [])))]
  return (
    <div hidden>
      {next.map((id) => (
        <Scene key={id} id={id} />
      ))}
    </div>
  )
}

export function ChatPanel() {
  const chat = useGame((s) => s.chat)
  return <aside className="chat" aria-label="校聊"><Develop />{chat ? <Room chat={chat} /> : <><header><h2>校聊</h2></header><List /></>}</aside>
}
