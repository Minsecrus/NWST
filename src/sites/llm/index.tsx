import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { uid } from '@/kernel/store'
import { Modern } from '@/ui/modern'
import { act, useWorld, worldNow } from '@/world/ledger'
import { answer, refDocs, type Reply } from './engine'
import { chats, thread, type Chat, type Turn } from './world'
import './llm.css'

const HREF = /^[a-z0-9.]+\.nwst\.edu\.cn(\/[\w./-]*)?$/
/** 行内：反引号是代码，校内网址能点；[字](址) 是链接 */
const inline = (s: string): ReactNode[] =>
  s.split(/(`[^`]+`|\[[^\]]+\]\([^)\s]+\))/).map((x, i) => {
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(x)
    if (link) return <A key={i} href={link[2]}>{link[1]}</A>
    if (x.length > 2 && x[0] === '`' && x.at(-1) === '`') return HREF.test(x.slice(1, -1)) ? <A key={i} href={x.slice(1, -1)}>{x.slice(1, -1)}</A> : <code key={i}>{x.slice(1, -1)}</code>
    return <Fragment key={i}>{x}</Fragment>
  })
function Text({ s }: { s: string }) {
  return s.split('```').map((part, i) => {
    if (i % 2) return <pre key={i}>{part.replace(/^\n|\n$/g, '')}</pre>
    return part.split(/\n{2,}/).map((p, j) => p.trim() && <p key={`${i}.${j}`}>{inline(p.trim())}</p>)
  })
}
/** 复制出去的是人看的样子，不带标记 */
const plain = (s: string) => s.replace(/```\n?/g, '').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1').replace(/`/g, '').trim()

function Copy({ text }: { text: string }) {
  const [done, set] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => set(false), 1600)
    return () => clearTimeout(t)
  }, [done])
  return <button onClick={() => navigator.clipboard.writeText(text).then(() => set(true), () => {})}>{done ? '已复制' : '复制'}</button>
}

const Refs = ({ ids, clock }: { ids: string[]; clock: number }) => {
  const list = refDocs(ids, clock)
  return list.length > 0 && (
    <details className="llm-refs">
      <summary>参考原文</summary>
      {list.map((r) => (
        <blockquote key={r.id}>
          {r.href ? <A href={r.href}>{r.from}</A> : r.from}
          <p>{r.text}</p>
        </blockquote>
      ))}
    </details>
  )
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
interface Live {
  turn: string
  text: string
  /** 正在写的是待会儿要作废的那半句 */
  draft?: boolean
  /** 一闪而过的一行 */
  blink?: string
}

function Item({ c, on }: { c: Chat; on: boolean }) {
  const { go } = useSite()
  const [mode, set] = useState<'' | 'name' | 'del'>('')
  if (mode === 'name') {
    const save = (v: string) => {
      const name = v.trim().slice(0, 40)
      if (name && name !== c.name) act('llm.name', { chat: c.id, name })
      set('')
    }
    return (
      <li>
        <input type="text" defaultValue={c.name} aria-label="对话名称" autoFocus onFocus={(e) => e.target.select()} onBlur={(e) => save(e.target.value)}
          onKeyDown={(e) => { if (e.nativeEvent.isComposing) return; if (e.key === 'Enter') save(e.currentTarget.value); if (e.key === 'Escape') set('') }} />
      </li>
    )
  }
  if (mode === 'del') return (
    <li className="ask">
      <span>删除“{c.name}”？</span>
      <span>
        <button onClick={() => { act('llm.del', { chat: c.id }); if (on) go('/') }}>删除</button>
        <button autoFocus onClick={() => set('')}>取消</button>
      </span>
    </li>
  )
  return (
    <li>
      <A href={`/c/${c.id}`} aria-current={on ? 'page' : undefined}>{c.name}</A>
      <span>
        <button onClick={() => set('name')}>改名</button>
        <button onClick={() => set('del')}>删除</button>
      </span>
    </li>
  )
}
function List({ at }: { at?: string }) {
  const w = useWorld()
  const [q, set] = useState('')
  const all = chats(w)
  const k = q.trim().toLowerCase()
  const list = k ? all.filter((c) => c.name.toLowerCase().includes(k) || thread(w, c.id).some((t) => (t.q + plain(t.a)).toLowerCase().includes(k))) : all
  return (
    <>
      {all.length > 0 && <input type="search" value={q} onChange={(e) => set(e.target.value)} placeholder="搜索对话" aria-label="搜索对话" />}
      <ul>{list.map((c) => <Item key={c.id} c={c} on={c.id === at} />)}</ul>
      {k && !list.length && <p className="soft">没有找到。</p>}
    </>
  )
}

function Row({ t, live, last, clock, busy, onEdit, onAgain }: { t: Turn; live: Live | null; last: boolean; clock: number; busy: boolean; onEdit(q: string): void; onAgain(): void }) {
  const [editing, edit] = useState<string | null>(null)
  const send = () => {
    if (editing?.trim()) onEdit(editing.trim())
    edit(null)
  }
  return (
    <section className={last ? 'last' : undefined}>
      {editing === null ? (
        <div className="llm-q">
          <p>{t.q}</p>
          {!busy && <div className="llm-act"><button onClick={() => edit(t.q)}>编辑</button><Copy text={t.q} /></div>}
        </div>
      ) : (
        <div className="llm-edit">
          <textarea value={editing} autoFocus aria-label="修改问题" onChange={(e) => edit(e.target.value)} onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send() }
            if (e.key === 'Escape') edit(null)
          }} />
          <button className="btn" disabled={!editing.trim() || busy} onClick={send}>发送</button>
          <button className="btn plain" onClick={() => edit(null)}>取消</button>
        </div>
      )}
      <div className={live ? 'llm-a writing' : 'llm-a'} aria-live={live ? 'polite' : undefined}>
        <Text s={live ? live.text : t.a} />
      </div>
      {live?.blink && <p className="llm-blink">{live.blink}</p>}
      {!live && (
        <>
          {t.cut && <p className="soft">已停止。</p>}
          {!t.cut && t.src && <p className="llm-src">数据来自<A href={t.src[1]}>{t.src[0]}</A></p>}
          {!t.cut && t.refs.length > 0 && <Refs ids={t.refs} clock={clock} />}
          {!busy && (
            <div className="llm-act">
              {t.a && <Copy text={plain(t.a)} />}
              <button onClick={onAgain}>重新生成</button>
              {t.all.length > 1 && (
                <span>
                  <button aria-label="上一份" disabled={!t.nth} onClick={() => act('llm.pick', { turn: t.all[t.nth - 1] })}>‹</button>
                  {t.nth + 1} / {t.all.length}
                  <button aria-label="下一份" disabled={t.nth === t.all.length - 1} onClick={() => act('llm.pick', { turn: t.all[t.nth + 1] })}>›</button>
                </span>
              )}
            </div>
          )}
        </>
      )}
    </section>
  )
}

function About() {
  useTitle('使用须知 - 南梧大模型')
  return (
    <article className="llm-doc">
      <h1>大模型公共平台使用须知</h1>
      <p>平台由网络信息中心部署，面向在校师生免费开放。</p>
      <h2>回答从哪里来</h2>
      <p>回答由模型根据检索到的校内文档生成。文档过期或检索有误时，回答可能通顺但不正确。涉及学籍、考试、缴费的事项以主管部门公布为准。</p>
      <h2>能看到什么</h2>
      <p>可以读取你本人在各系统里的记录：课表、待交的作业、借阅和座位、校园卡、学生邮箱、快递、一〇八的作业。只在你提问时读取，看不到别人的，也看不到校聊里说过的话。</p>
      <p>不能代办业务。退课、选课、请假、报修都要本人到对应的系统里办理。</p>
      <h2>对话记录</h2>
      <p>对话存在你自己的账号下，删除后不能恢复。</p>
      <h2>用在作业里</h2>
      <p>使用生成式工具完成作业的，应在作业中注明用途和范围。任课教师明确禁止的，从其规定。</p>
    </article>
  )
}

export default function Site() {
  const { path, go } = useSite()
  const w = useWorld()
  const [draft, setDraft] = useState('')
  const [live, setLive] = useState<Live | null>(null)
  /** 换一个数，正在写的那一条就停下 */
  const job = useRef(0)
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  const [, head = '', id = ''] = path.split('/')
  const log = head === 'c' ? thread(w, id) : []
  const all = chats(w)
  const chat = all.find((c) => c.id === id)
  const talk = head === '' || (head === 'c' && !!chat)

  useTitle(chat ? `${chat.name} - 南梧大模型` : '南梧大模型')
  const last = log.at(-1)
  const clip = (s: string) => { const x = plain(s).replace(/\s*\n+\s*/g, ' '); return x.length > 160 ? x.slice(0, 160) + '…' : x }
  usePageShot(last && !live && !last.cut ? { title: '南梧大模型', lines: [`问：${clip(last.q)}`, `答：${clip(last.a)}`] } : null)

  useEffect(() => () => void job.current++, [])
  useEffect(() => { if (talk) box.current?.focus() }, [talk, id])
  // 跟着输出往下滚；自己往上翻的时候不抢
  const seen = useRef('')
  const mark = id + log.length
  useLayoutEffect(() => {
    const page = end.current?.closest('.page')
    if (!page) return
    const near = page.scrollHeight - page.scrollTop - page.clientHeight < 160
    if (near || seen.current !== mark) page.scrollTop = page.scrollHeight
    seen.current = mark
  }, [mark, live])
  useLayoutEffect(() => {
    const t = box.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = Math.min(t.scrollHeight + 2, 220) + 'px'
  }, [draft, talk])

  const write = async (turn: string, r: Reply) => {
    const n = ++job.current
    const stop = () => n !== job.current
    const type = async (s: string, more: Partial<Live> = {}) => {
      const step = s.length > 260 ? 3 : 2
      for (let i = step; i < s.length + step && !stop(); i += step) {
        setLive({ turn, text: s.slice(0, i), ...more })
        await sleep(/[。！？\n]/.test(s[i - 1]) ? 120 : 26 + Math.random() * 34)
      }
    }
    setLive({ turn, text: '', draft: true })
    await sleep(450 + Math.random() * 500)
    if (r.stall && !stop()) {
      await type(r.stall, { draft: true })
      await sleep(2400)
      if (stop()) return
      setLive({ turn, text: r.stall, draft: true, blink: '[upstream latency spike: legacy-mid-02]' })
      await sleep(3200)
      if (stop()) return
      setLive({ turn, text: r.stall, draft: true })
      await sleep(900)
      if (stop()) return
      setLive({ turn, text: '', draft: true })
      await sleep(1100)
    }
    if (!stop()) await type(r.text)
    if (stop()) return
    setLive(null)
    box.current?.focus()
  }
  /** 接在 log 的前 n 条后面问 */
  const ask = async (q: string, n = log.length, again = 0) => {
    if (live) return
    const before = log.slice(0, n)
    const chat = id && head === 'c' ? id : uid()
    setDraft('')
    const r = await answer(q, { w: worldNow(), log: before, again })
    // 先把完整回答存下，输出到一半刷新也不会丢
    const a = act('llm.ask', { chat, prev: before.at(-1)?.id ?? '', q, a: r.text, refs: r.refs, ...(r.src ? { src: r.src } : {}), ...(r.topic ? { topic: r.topic } : {}) })
    if (chat !== id) go(`/c/${chat}`)
    void write(a.id, r)
  }
  const stop = () => {
    if (!live) return
    job.current++
    act('llm.cut', { turn: live.turn, n: live.draft ? 0 : live.text.length })
    setLive(null)
    box.current?.focus()
  }
  const submit = (e?: FormEvent) => {
    e?.preventDefault()
    if (draft.trim()) void ask(draft.trim())
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    }
    if (e.key === 'Escape') stop()
  }

  return (
    <Modern name="南梧大模型" accent="#5b3f86" bare tools={all.length > 0 && <A className="llm-menu" href="/chats" aria-current={head === 'chats' ? 'page' : undefined}>全部对话</A>}>
      <div className={all.length ? 'llm-page' : 'llm-page alone'}>
        {all.length > 0 && (
          <aside className="llm-side">
            <A className="new" href="/" aria-current={path === '/' ? 'page' : undefined}>新对话</A>
            <List at={id} />
            <A className="foot" href="/about" aria-current={head === 'about' ? 'page' : undefined}>使用须知</A>
          </aside>
        )}
        {head === 'about' ? <About /> : head === 'chats' ? (
          <div className="llm-side all"><A className="new" href="/">新对话</A><List /><A className="foot" href="/about">使用须知</A></div>
        ) : !talk ? <p>{head === 'c' ? '这个对话已经删除，或者不存在。' : '没有这个页面。'}</p> : (
          <div className={log.length ? 'llm' : 'llm empty'}>
            {log.map((t, i) => (
              <Row key={t.id} t={t} live={live?.turn === t.id ? live : null} last={i === log.length - 1} busy={!!live} clock={w.clock}
                onEdit={(q) => void ask(q, i)} onAgain={() => void ask(t.q, i, t.all.length)} />
            ))}
            <form onSubmit={submit}>
              <textarea ref={box} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={key} aria-label="输入问题" />
              {live ? (
                <button type="button" className="btn" aria-label="停止" onClick={stop}><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden><rect width="14" height="14" rx="2.5" fill="currentColor" /></svg></button>
              ) : (
                <button className="btn" aria-label="发送" disabled={!draft.trim()}>
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
                </button>
              )}
            </form>
            <div ref={end} />
          </div>
        )}
      </div>
    </Modern>
  )
}
