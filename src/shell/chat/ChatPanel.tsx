import { Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { clockText } from '@/kernel/clock'
import { typingStore } from '@/kernel/runner'
import { game, useGame } from '@/kernel/store'
import type { ChatId, Msg, Shot } from '@/kernel/types'
import { SCENES } from '@/scenes/registry'
import { squareMembers } from '@/story/members'
import { addFriend, asked, classmate, friendship, mates, thread } from '@/story/friends'
import { groupCount, recall, sendFile, sendShot, sendText } from '@/story/story'
import * as Icon from '@/ui/icons'
import { files, saveFile } from '@/world/files'
import { fresh, moments, post, type Moment } from '@/story/moments'
import { act, useWorld, worldNow } from '@/world/ledger'
import { brief, hm } from '@/world/time'
import { Lightbox, ShotCard } from '../Drawer'
import { Safe } from '../Safe'
import { ABOUT, cardOf, CHATS, FACE, GROUPS, membersOf, NAMES, ORDER, tintOf } from './people'
import './chat.css'

const nameOf = (id: string) => NAMES[id] ?? id
const Avatar = ({ id, onClick }: { id: string; onClick?(): void }) => {
  const face = <i className="ava" style={{ background: tintOf(id) }} aria-hidden>{FACE[id] ?? nameOf(id).slice(-1)}</i>
  return onClick ? <button className="face" aria-label={`${nameOf(id)}的资料`} onClick={onClick}>{face}</button> : face
}
const isGroup = (c: ChatId) => GROUPS.includes(c)
const preview = (m: Msg) => (m.gone ? '撤回了一条消息' : m.text ?? (m.shot ? '[截屏]' : m.file ? `[文件] ${m.file.name}` : '[图片]'))

export function Scene({ id }: { id: string }) {
  const s = SCENES[id]
  if (!s) return null
  return (
    <div role="img" aria-label={s.alt} style={{ aspectRatio: s.ratio }}>
      <Safe fallback={<p className="alt">{s.alt}</p>}>
        <Suspense fallback={null}>
          <s.C />
        </Suspense>
      </Safe>
    </div>
  )
}

/** 会话列表，上面能搜人、搜聊天记录 */
function List() {
  const chats = useGame((s) => s.chats)
  const unread = useGame((s) => s.unread)
  const clock = useGame((s) => s.clock)
  const flags = useGame((s) => s.flags)
  const [q, setQ] = useState('')
  const k = q.trim().toLowerCase()
  const rows = ORDER.filter((c) => chats[c].length)
    .map((c) => ({ c, last: chats[c][chats[c].length - 1] }))
    .sort((a, b) => b.last.at - a.last.at)
  const found = k
    ? ORDER.flatMap((c) => chats[c].filter((m) => m.text?.toLowerCase().includes(k) || m.shot?.title.toLowerCase().includes(k)).map((m) => ({ c, m }))).sort((a, b) => b.m.at - a.m.at)
    : []
  const people = k ? rows.filter(({ c }) => CHATS[c].toLowerCase().includes(k)) : rows
  const w = useWorld()
  const pals = mates(w).filter((n) => !k || n.includes(k)).map((n) => ({ n, last: thread(w, n).at(-1)! }))
  return (
    <div className="chat-list">
      <input type="search" placeholder="搜索" aria-label="搜索聊天" value={q} onChange={(e) => setQ(e.target.value)} />
      <ul>
        {pals.map(({ n, last }) => (
          <li key={n} style={{ order: -last.at }}>
            <button onClick={() => openMate(n)}>
              <Avatar id={n} />
              <span><b>{n}</b><em>{preview(last)}</em></span>
              <span className="side"><time>{brief(last.at, clock)}</time></span>
            </button>
          </li>
        ))}
        {people.map(({ c, last }) => {
          const quiet = !!flags['dm:quiet:' + c]
          return (
            <li key={c} style={{ order: -last.at }}>
              <button onClick={() => game().openChat(c)}>
                <Avatar id={isGroup(c) ? CHATS[c] : c} />
                <span>
                  <b>{CHATS[c]}</b>
                  <em>{isGroup(c) && last.from !== 'me' && last.from !== 'sys' ? nameOf(last.from) + '：' : ''}{preview(last)}</em>
                </span>
                <span className="side">
                  <time>{brief(last.at, clock)}</time>
                  {!!unread[c] && <b className={quiet ? 'dot quiet' : 'dot'}>{unread[c]}</b>}
                </span>
              </button>
            </li>
          )
        })}
        {found.map(({ c, m }) => (
          <li key={m.id}>
            <button onClick={() => (game().openChat(c), setTimeout(() => document.getElementById('msg-' + m.id)?.scrollIntoView({ block: 'center' }), 60))}>
              <Avatar id={m.from} />
              <span>
                <b>{CHATS[c]}</b>
                <em>{nameOf(m.from)}：{preview(m)}</em>
              </span>
              <span className="side"><time>{brief(m.at, clock)}</time></span>
            </button>
          </li>
        ))}
      </ul>
      {k && !people.length && !pals.length && !found.length && <p>没有找到“{q.trim()}”。</p>}
    </div>
  )
}

/** 群名片换成资料页的键：剧情里那几位有自己的会话 */
const who = (card: string) => {
  const name = card.split('-')[0]
  return Object.keys(NAMES).find((k) => NAMES[k] === name) ?? name
}
/** 正在和哪位新加的同学说话。不进存档，关掉就回到列表 */
let mateOpen: string | null = null
const mateListeners = new Set<() => void>()
const openMate = (n: string | null) => {
  mateOpen = n
  if (n) game().openChat(null)
  mateListeners.forEach((f) => f())
}
const useMate = () => useSyncExternalStore((f) => (mateListeners.add(f), () => void mateListeners.delete(f)), () => mateOpen)

/** 名片 */
function Profile({ id, onClose }: { id: string; onClose(): void }) {
  const flags = useGame((s) => s.flags)
  const w = useWorld()
  const known = cardOf(id, { flags })
  const c = known.rows.length ? known : { ...known, rows: classmate(id) }
  const state = friendship(w, id)
  return (
    <div className="card" role="dialog" aria-label={`${c.name}的资料`} onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()}>
        <header><Avatar id={id} /><b>{c.name}</b></header>
        <dl>{c.rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {c.chat ? (
          <button className="go" onClick={() => (onClose(), game().openChat(c.chat!))}>发消息</button>
        ) : id === 'me' || id.endsWith('老师') ? null : state === 'friend' ? (
          <button className="go" onClick={() => (onClose(), openMate(id))}>发消息</button>
        ) : (
          <button className="go" disabled={state === 'asked'} onClick={() => addFriend(id)}>{state === 'asked' ? '等待对方通过' : '加好友'}</button>
        )}
      </div>
    </div>
  )
}

/** 群资料或个人资料：公告、免打扰、聊天文件、成员 */
function About({ chat, onCard }: { chat: ChatId; onCard(id: string): void }) {
  const flags = useGame((s) => s.flags)
  const [media, setMedia] = useState(false)
  const [q, setQ] = useState('')
  const quiet = !!flags['dm:quiet:' + chat]
  const list = useMemo(() => (chat === 'square' ? squareMembers(flags.ending === 'HALT' && !!flags.done) : []), [chat, flags.ending, flags.done])
  const hit = q ? list.filter((m) => m.card.toLowerCase().includes(q.trim().toLowerCase())) : list
  return (
    <div className="about">
      <dl>{(isGroup(chat) ? ABOUT[chat] : cardOf(chat, { flags }).rows)?.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      <label><input type="checkbox" checked={quiet} onChange={(e) => game().flag('dm:quiet:' + chat, e.target.checked)} />消息免打扰</label>
      <button className="link" aria-expanded={media} onClick={() => setMedia(!media)}>图片和文件</button>
      {media && <Media chat={chat} />}
      {!isGroup(chat) ? null : chat === 'square' ? (
        <>
          <input type="search" placeholder="搜索群成员" aria-label="搜索群成员" value={q} onChange={(e) => setQ(e.target.value)} />
          <ul className="cards">{hit.map((m) => <li key={m.card}><button onClick={() => onCard(who(m.card))}>{m.card}</button></li>)}</ul>
        </>
      ) : (
        <ul>{membersOf(chat, { flags }).map((id) => <li key={id}><button onClick={() => onCard(id)}><Avatar id={id} />{nameOf(id)}</button></li>)}</ul>
      )}
    </div>
  )
}

function Bubble({ m, prev, chat, read, onCard, onMenu }: { m: Msg; prev?: Msg; chat: ChatId; read?: boolean; onCard(id: string): void; onMenu?(m: Msg, x: number, y: number): void }) {
  const [big, setBig] = useState(false)
  const group = isGroup(chat)
  const gap = !prev || m.at - prev.at > 25 || m.at < prev.at
  const head = group && m.from !== 'me' && (gap || prev?.from !== m.from || !!prev?.gone)
  let body: ReactNode
  if (m.from === 'sys') body = <p className="sys">{m.text}</p>
  else if (m.gone) body = <p className="sys">你撤回了一条消息</p>
  else
    body = (
      <div
        id={'msg-' + m.id}
        className={m.from === 'me' ? 'msg me' : 'msg'}
        onContextMenu={onMenu && ((e) => {
          e.preventDefault()
          onMenu(m, e.clientX, e.clientY)
        })}
      >
        {group && m.from !== 'me' && (head ? <Avatar id={m.from} onClick={() => onCard(m.from)} /> : <i className="ava none" />)}
        <div>
          {head && <span className="who">{nameOf(m.from)}</span>}
          {m.quote && <p className="quote">{nameOf(m.quote.from)}：{m.quote.text}</p>}
          {m.text && <p className="bub">{m.text}</p>}
          {m.file && (
            <button className="bub file" onClick={() => saveFile(worldNow(), m.file!.name, m.file!.text, '校聊')}>
              {m.file.name}
            </button>
          )}
          {(m.shot || m.scene) && (
            <button className="pic" onClick={() => setBig(true)}>
              {m.shot ? <ShotCard shot={m.shot} max={9} /> : <Scene id={m.scene!} />}
            </button>
          )}
          {read && <span className="read">已读</span>}
        </div>
        {onMenu && <button className="more" aria-label="更多操作" onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); onMenu(m, r.left, r.bottom) }}><Icon.More /></button>}
      </div>
    )
  return (
    <>
      {gap && <time className="sep">{clockText(m.at)}</time>}
      {body}
      {big && (
        <Lightbox onClose={() => setBig(false)}>
          {m.shot ? <ShotCard shot={m.shot} /> : <div className="scene-big"><Scene id={m.scene!} /></div>}
        </Lightbox>
      )}
    </>
  )
}

/** 回形针：截屏，或者下载过的文件 */
function Picker({ onShot, onFile }: { onShot(s: Shot): void; onFile(f: { name: string; text: string }): void }) {
  const shots = useGame((s) => s.shots)
  const acts = useGame((s) => s.acts)
  const mine = files({ acts })
  return (
    <div className="picker">
      {shots.length === 0 && mine.length === 0 && <p>还没有截屏。用工具栏上的相机截下当前页面。</p>}
      {shots.map((s) => (
        <button key={s.id} onClick={() => onShot(s)}>
          <ShotCard shot={s} max={3} />
        </button>
      ))}
      {mine.map((f) => <button key={f.id} className="doc" onClick={() => onFile({ name: f.name, text: f.text })}>{f.name}</button>)}
    </div>
  )
}

/** 写到一半的话，各会话各留一份，关掉就没了 */
const drafts: Partial<Record<ChatId, string>> = {}

function Room({ chat }: { chat: ChatId }) {
  const msgs = useGame((s) => s.chats[chat])
  const net = useGame((s) => s.net)
  const clock = useGame((s) => s.clock)
  const closed = useGame((s) => !!s.flags['closed:' + chat])
  const typing = useSyncExternalStore(typingStore.subscribe, typingStore.get)
  const count = useGame((s) => groupCount(s, chat))
  const seen = useGame((s) => chat === 'qinghe' && !!s.flags.lastRead)
  const mine = seen ? msgs.findLast((m) => m.from === 'me')?.id : undefined
  const others = useGame((s) => Object.entries(s.unread).reduce((n, [c, v]) => (c === chat || s.flags['dm:quiet:' + c] ? n : n + (v ?? 0)), 0))
  const [text, setText] = useState(drafts[chat] ?? '')
  const [picking, setPicking] = useState(false)
  const [about, setAbout] = useState(false)
  const [card, setCard] = useState<string | null>(null)
  const [menu, setMenu] = useState<{ m: Msg; x: number; y: number } | null>(null)
  const [fwd, setFwd] = useState<Msg | null>(null)
  const [quote, setQuote] = useState<Msg | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' })
  }, [msgs.length, about])
  useEffect(() => {
    input.current?.focus({ preventScroll: true })
  }, [])
  const write = (t: string) => {
    setText(t)
    drafts[chat] = t
  }
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim()) return
    sendText(chat, text.trim(), quote ? { from: quote.from, text: preview(quote).slice(0, 60) } : undefined)
    write('')
    setQuote(null)
  }
  const busy = typing?.chat === chat
  const open = net === 'wlan' && !closed
  const relay = (to: ChatId, m: Msg) => {
    if (m.shot) sendShot(to, m.shot)
    else if (m.file) sendFile(to, m.file)
    else if (m.text) sendText(to, m.text)
    setFwd(null)
    game().openChat(to)
  }
  return (
    <>
      <header>
        <button className="ib" aria-label="返回会话列表" onClick={() => game().openChat(null)}><Icon.Back />{others > 0 && <b className="dot">{others}</b>}</button>
        <h2>{busy ? (isGroup(chat) ? nameOf(typing.from) : '对方') + '正在输入…' : CHATS[chat] + (count ? ` (${count})` : '')}</h2>
        <button className="ib" aria-label={isGroup(chat) ? '群资料' : '资料'} title={isGroup(chat) ? '群资料' : '资料'} aria-pressed={about} onClick={() => setAbout(!about)}><Icon.People /></button>
      </header>
      {about ? (
        <About chat={chat} onCard={setCard} />
      ) : (
        <div className="log">
          {msgs.map((m, i) => (
            <Bubble key={m.id} m={m} read={m.id === mine} prev={msgs[i - 1]} chat={chat} onCard={setCard} onMenu={(x, l, t) => setMenu({ m: x, x: l, y: t })} />
          ))}
          <div ref={end} />
        </div>
      )}
      {picking && open && (
        <Picker
          onShot={(s) => (sendShot(chat, s), setPicking(false))}
          onFile={(f) => (sendFile(chat, f), setPicking(false))}
        />
      )}
      {net === 'lab' ? (
        <p className="offline">网络未连接</p>
      ) : (
        !closed && (
          <form onSubmit={submit}>
            {quote && <p className="quoting">{nameOf(quote.from)}：{preview(quote)}<button type="button" aria-label="取消引用" onClick={() => setQuote(null)}><Icon.Close /></button></p>}
            <div>
              <button type="button" className="ib" aria-label="发送截屏或文件" title="发送截屏或文件" aria-pressed={picking} onClick={() => setPicking(!picking)}><Icon.Clip /></button>
              <input ref={input} value={text} onChange={(e) => write(e.target.value)} aria-label="输入消息" />
              <button disabled={!text.trim()}>发送</button>
            </div>
          </form>
        )
      )}
      {card && <Profile id={card} onClose={() => setCard(null)} />}
      {menu && (
        <div className="ctx" onClick={() => setMenu(null)} onContextMenu={(e) => (e.preventDefault(), setMenu(null))}>
          <div style={{ left: Math.min(menu.x, innerWidth - 130), top: Math.min(menu.y, innerHeight - 170) }}>
            {menu.m.text && <button onClick={() => void navigator.clipboard?.writeText(menu.m.text!)}>复制</button>}
            {open && <button onClick={() => (setQuote(menu.m), input.current?.focus())}>引用</button>}
            {net === 'wlan' && !menu.m.scene && <button onClick={() => setFwd(menu.m)}>转发</button>}
            {menu.m.file && <button onClick={() => saveFile(worldNow(), menu.m.file!.name, menu.m.file!.text, '校聊')}>保存</button>}
            {open && menu.m.from === 'me' && clock - menu.m.at <= 2 && <button onClick={() => recall(chat, menu.m.id)}>撤回</button>}
          </div>
        </div>
      )}
      {fwd && (
        <div className="card" role="dialog" aria-label="转发到" onClick={() => setFwd(null)}>
          <div onClick={(e) => e.stopPropagation()}>
            <header><b>转发到</b></header>
            <Targets now={chat} onPick={(c) => relay(c, fwd)} />
          </div>
        </div>
      )}
    </>
  )
}

/** 和新加的同学说话。话是对方当场回的，稍等一下才出来 */
function Direct({ name }: { name: string }) {
  const w = useWorld()
  const net = useGame((s) => s.net)
  const all = thread(w, name)
  const [hold, setHold] = useState(0)
  const [text, setText] = useState('')
  const [picking, setPicking] = useState(false)
  const [card, setCard] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const list = hold ? all.slice(0, all.length - hold) : all
  useEffect(() => {
    if (!hold) return
    const t = setTimeout(() => setHold(hold - 1), 900 + (all[all.length - hold]?.text?.length ?? 0) * 55)
    return () => clearTimeout(t)
  }, [hold])
  useEffect(() => {
    // 新版 Chrome 的 scrollIntoView 返回 Promise，不能当清理函数交回去
    void end.current?.scrollIntoView({ block: 'end' })
  }, [list.length])
  const send = (m: { text?: string; shot?: Shot; file?: { name: string; text: string } }) => {
    act('chat.dm', { who: name, ...m })
    const after = thread(worldNow(), name)
    setHold(after.length - 1 - after.findLastIndex((x) => x.from === 'me'))
    setPicking(false)
  }
  return (
    <>
      <header>
        <button className="ib" aria-label="返回会话列表" onClick={() => openMate(null)}><Icon.Back /></button>
        <h2>{hold ? '对方正在输入…' : name}</h2>
        <button className="ib" aria-label="资料" title="资料" onClick={() => setCard(true)}><Icon.People /></button>
      </header>
      <div className="log">
        {list.map((m, i) => <Bubble key={m.id} m={m} prev={list[i - 1]} chat="mingche" onCard={() => setCard(true)} />)}
        <div ref={end} />
      </div>
      {picking && <Picker onShot={(shot) => send({ shot })} onFile={(file) => send({ file })} />}
      {net === 'lab' ? (
        <p className="offline">网络未连接</p>
      ) : (
        <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) (send({ text: text.trim() }), setText('')) }}>
          <div>
            <button type="button" className="ib" aria-label="发送截屏或文件" title="发送截屏或文件" aria-pressed={picking} onClick={() => setPicking(!picking)}><Icon.Clip /></button>
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="输入消息" autoFocus />
            <button disabled={!text.trim()}>发送</button>
          </div>
        </form>
      )}
      {card && <Profile id={name} onClose={() => setCard(false)} />}
    </>
  )
}

function Targets({ now, onPick }: { now: ChatId; onPick(c: ChatId): void }) {
  const chats = useGame((s) => s.chats)
  const flags = useGame((s) => s.flags)
  return (
    <ul className="targets">
      {ORDER.filter((c) => c !== now && chats[c].length && !flags['closed:' + c]).map((c) => (
        <li key={c}><button onClick={() => onPick(c)}><Avatar id={isGroup(c) ? CHATS[c] : c} />{CHATS[c]}</button></li>
      ))}
    </ul>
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

/** 通讯录：好友和群 */
function Contacts({ onCard }: { onCard(id: string): void }) {
  const flags = useGame((s) => s.flags)
  const chats = useGame((s) => s.chats)
  const friends = ['mingche', 'shennian', 'qinghe', 'counselor', 'office'].filter((id) => (id === 'shennian' ? flags.nian : id === 'counselor' || id === 'office' || flags.joined))
  const groups = GROUPS.filter((c) => chats[c].length)
  const w = useWorld()
  const waiting = asked(w)
  return (
    <div className="about">
      <h3>群聊</h3>
      <ul>{groups.map((c) => <li key={c}><button onClick={() => game().openChat(c)}><Avatar id={CHATS[c]} />{CHATS[c]}</button></li>)}</ul>
      <h3>好友</h3>
      <ul>{[...friends, ...mates(w)].map((id) => <li key={id}><button onClick={() => onCard(id)}><Avatar id={id} />{cardOf(id, { flags }).name}</button></li>)}</ul>
      {waiting.length > 0 && (
        <>
          <h3>等待通过</h3>
          <ul>{waiting.map((id) => <li key={id}><button onClick={() => onCard(id)}><Avatar id={id} />{id}</button></li>)}</ul>
        </>
      )}
    </div>
  )
}

/** 动态 */
function Feed({ onCard }: { onCard(id: string): void }) {
  const w = useWorld()
  const list = moments(w)
  const shots = useGame((s) => s.shots)
  const [text, setText] = useState('')
  const [shot, setShot] = useState<Shot | null>(null)
  const [picking, setPicking] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const [say, setSay] = useState('')
  const [big, setBig] = useState<Moment | null>(null)
  useEffect(() => {
    if ((game().flags['dm:moments'] ?? 0) !== w.clock) game().set({ flags: { ...game().flags, 'dm:moments': w.clock } })
  }, [w.clock])
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!text.trim() && !shot) return
    post(text.trim(), shot ?? undefined)
    setText('')
    setShot(null)
    setPicking(false)
  }
  return (
    <div className="feed">
      <form onSubmit={send}>
        <textarea rows={2} aria-label="发动态" value={text} onChange={(e) => setText(e.target.value)} />
        {shot && <div className="pick"><ShotCard shot={shot} max={3} /><button type="button" onClick={() => setShot(null)}>移除</button></div>}
        {picking && !shot && <div className="picker">{shots.length ? shots.map((s) => <button type="button" key={s.id} onClick={() => setShot(s)}><ShotCard shot={s} max={2} /></button>) : <p>还没有截屏。</p>}</div>}
        <div>
          <button type="button" className="ib" aria-label="添加截屏" title="添加截屏" aria-pressed={picking} onClick={() => setPicking(!picking)}><Icon.Clip /></button>
          <button disabled={!text.trim() && !shot}>发布</button>
        </div>
      </form>
      {list.map((m) => {
        const liked = m.likes.includes('me')
        return (
          <article key={m.id}>
            <Avatar id={m.by} onClick={() => onCard(m.by)} />
            <div>
              <b>{nameOf(m.by)}</b>
              <p>{m.text}</p>
              {(m.shot || m.scene) && <button className="pic" onClick={() => setBig(m)}>{m.shot ? <ShotCard shot={m.shot} max={5} /> : <Scene id={m.scene!} />}</button>}
              <footer>
                <time>{brief(m.at, w.clock)}{m.at < w.clock - 1440 ? ' ' + hm(((m.at % 1440) + 1440) % 1440) : ''}</time>
                <button aria-pressed={liked} onClick={() => act('chat.like', { post: m.id, on: !liked })}>{liked ? '取消赞' : '赞'}</button>
                <button onClick={() => (setOpen(open === m.id ? null : m.id), setSay(''))}>评论</button>
                {m.by === 'me' && <button onClick={() => act('chat.unpost', { post: m.id })}>删除</button>}
              </footer>
              {(m.likes.length > 0 || m.comments.length > 0) && (
                <div className="said">
                  {m.likes.length > 0 && <p className="likes">{m.likes.map(nameOf).join('、')} 赞过</p>}
                  {m.comments.map((c, i) => <p key={i}><b>{nameOf(c.by)}</b>{c.to && <> 回复 <b>{nameOf(c.to)}</b></>}：{c.text}</p>)}
                </div>
              )}
              {open === m.id && (
                <form onSubmit={(e) => { e.preventDefault(); if (say.trim()) act('chat.comment', { post: m.id, text: say.trim() }); setOpen(null) }}>
                  <div><input aria-label="评论" value={say} onChange={(e) => setSay(e.target.value)} autoFocus /><button disabled={!say.trim()}>发送</button></div>
                </form>
              )}
            </div>
          </article>
        )
      })}
      {big && <Lightbox onClose={() => setBig(null)}>{big.shot ? <ShotCard shot={big.shot} /> : <div className="scene-big"><Scene id={big.scene!} /></div>}</Lightbox>}
    </div>
  )
}

/** 这个会话里发过的图片、截屏和文件 */
function Media({ chat }: { chat: ChatId }) {
  const msgs = useGame((s) => s.chats[chat])
  const [big, setBig] = useState<Msg | null>(null)
  const list = msgs.filter((m) => m.shot || m.scene || m.file).reverse()
  if (!list.length) return <p className="none">还没有发过图片和文件。</p>
  return (
    <div className="media">
      {list.map((m) =>
        m.file ? (
          <button key={m.id} className="doc" onClick={() => saveFile(worldNow(), m.file!.name, m.file!.text, '校聊')}>{m.file.name}</button>
        ) : (
          <button key={m.id} onClick={() => setBig(m)}>{m.shot ? <ShotCard shot={m.shot} max={4} /> : <Scene id={m.scene!} />}</button>
        ),
      )}
      {big && <Lightbox onClose={() => setBig(null)}>{big.shot ? <ShotCard shot={big.shot} /> : <div className="scene-big"><Scene id={big.scene!} /></div>}</Lightbox>}
    </div>
  )
}

type Tab = 'list' | 'people' | 'feed'
const TABS: [Tab, string][] = [['list', '消息'], ['people', '通讯录'], ['feed', '动态']]
/** 换会话再回来，还停在原来那一栏 */
let kept: Tab = 'list'

export function ChatPanel() {
  const chat = useGame((s) => s.chat)
  const [tab, setTab] = useState<Tab>(kept)
  const [card, setCard] = useState<string | null>(null)
  const mate = useMate()
  const w = useWorld()
  useEffect(() => {
    if (chat) openMate(null)
  }, [chat])
  const news = tab === 'feed' ? 0 : fresh(w)
  const unread = useGame((s) => tab !== 'list' && Object.entries(s.unread).some(([c, n]) => n && !s.flags['dm:quiet:' + c]))
  const go = (t: Tab) => {
    kept = t
    setTab(t)
  }
  return (
    <aside className="chat" aria-label="校聊">
      <Develop />
      {chat ? (
        <Room key={chat} chat={chat} />
      ) : mate ? (
        <Direct key={mate} name={mate} />
      ) : (
        <>
          <header><h2>{TABS.find(([t]) => t === tab)![1]}</h2></header>
          {tab === 'list' ? <List /> : tab === 'people' ? <Contacts onCard={setCard} /> : <Feed onCard={setCard} />}
          <nav className="chat-nav">
            {TABS.map(([t, label]) => <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>{label}{t === 'feed' && news > 0 && <i aria-label="有新动态" />}{t === 'list' && unread && <i aria-label="有未读消息" />}</button>)}
          </nav>
          {card && <Profile id={card} onClose={() => setCard(null)} />}
        </>
      )}
    </aside>
  )
}
