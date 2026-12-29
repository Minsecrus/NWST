import { Fragment, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { A, useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { dateText, dayName, hm } from '@/kernel/clock'
import { Modern } from '@/ui/modern'
import { answer, refDocs } from './engine'
import './llm.css'

interface Turn {
  q: string
  a: string
  refs: string[]
}
const KEY = 'llm.log'
const NONE: Turn[] = []
// 聊天不算剧情进展，直接写存档，不走 flag()，以免推迟卡关提示
const save = (log: Turn[]) => game().set({ flags: { ...game().flags, [KEY]: log.slice(-80) } })

const today = (clock: number) => {
  const [y, m, d] = dateText(clock).split('-').map(Number)
  return `今天是 ${y} 年 ${m} 月 ${d} 日，${dayName(clock)}，第 ${3 + Math.floor(clock / 10080)} 周。现在 ${hm(clock)}。`
}

/** 段落、代码块和行内代码；行内代码如果是校内域名就能点 */
function Text({ s }: { s: string }) {
  return s.split('```').map((part, i) => {
    if (i % 2) return <pre key={i}>{part.replace(/^\n|\n$/g, '')}</pre>
    return part.split(/\n{2,}/).map((p, j) => p.trim() && <p key={`${i}.${j}`}>{p.trim().split('`').map((x, k): ReactNode => {
      if (k % 2 === 0) return <Fragment key={k}>{x}</Fragment>
      return /^[a-z0-9.]+\.nwst\.edu\.cn$/.test(x) ? <A key={k} href={x}>{x}</A> : <code key={k}>{x}</code>
    })}</p>)
  })
}

const Refs = ({ ids }: { ids: string[] }) => (
  <details className="llm-refs">
    <summary>参考原文</summary>
    {refDocs(ids).map((r) => (
      <blockquote key={r.id}>
        {r.href ? <A href={r.href}>{r.from}</A> : r.from}
        <p>{r.text}</p>
      </blockquote>
    ))}
  </details>
)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

export default function Site() {
  const { path } = useSite()
  const log = useFlag<Turn[]>(KEY) ?? NONE
  const [draft, setDraft] = useState('')
  /** 正在输出的那一条，已经写出来的部分 */
  const [live, setLive] = useState<string | null>(null)
  const alive = useRef(true)
  const end = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLTextAreaElement>(null)

  useTitle('南梧大模型')
  const last = log.at(-1)
  const clip = (s: string) => (s.length > 160 ? s.slice(0, 160) + '…' : s).replace(/\s*\n+\s*/g, ' ').replace(/`/g, '')
  usePageShot(last && live === null ? { title: '南梧大模型', lines: [`问：${clip(last.q)}`, `答：${clip(last.a)}`] } : null)

  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  // 跟着输出往下滚；自己往上翻的时候不抢
  const count = useRef(0)
  useLayoutEffect(() => {
    const page = end.current?.closest('.page')
    if (!page) return
    const near = page.scrollHeight - page.scrollTop - page.clientHeight < 140
    if (near || count.current !== log.length) page.scrollTop = page.scrollHeight
    count.current = log.length
  }, [log.length, live])
  useLayoutEffect(() => {
    const t = box.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = Math.min(t.scrollHeight + 2, 220) + 'px'
  }, [draft])

  const stream = async (s: string) => {
    const step = s.length > 260 ? 3 : 2
    for (let i = step; i < s.length; i += step) {
      if (!alive.current) return
      setLive(s.slice(0, i))
      await sleep(/[。！？\n]/.test(s[i - 1]) ? 120 : 26 + Math.random() * 34)
    }
    setLive(s)
  }

  const ask = async (e?: FormEvent) => {
    e?.preventDefault()
    const q = draft.trim()
    if (!q || live !== null) return
    const { flags, clock } = game()
    const log = (flags[KEY] as Turn[] | undefined) ?? NONE
    const r = answer(q, { ops: !!flags.ops, ending: flags.ending as string | undefined, clock, today: today(clock), log })
    setDraft('')
    setLive('')
    // 先把完整回答存下，输出到一半刷新也不会丢
    save([...log, { q, a: r.text, refs: r.refs }])
    await sleep(450 + Math.random() * 500)
    if (r.stall) {
      await stream(r.stall)
      await sleep(6200)
      if (!alive.current) return
      setLive('')
      await sleep(1100)
    }
    await stream(r.text)
    if (!alive.current) return
    setLive(null)
    box.current?.focus()
  }
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void ask()
    }
  }

  const tools = log.length > 0 && (
    <button className="btn plain" disabled={live !== null} onClick={() => save([])}>新对话</button>
  )
  return (
    <Modern name="南梧大模型" accent="#5b3f86" narrow bare={path === '/'} tools={path === '/' && tools}>
      {path !== '/' ? (
        <p>没有这个页面。</p>
      ) : (
        <div className={log.length ? 'llm' : 'llm empty'}>
          {log.map((t, i) => {
            const writing = live !== null && i === log.length - 1
            return (
              <section key={i}>
                <p className="llm-q">{t.q}</p>
                <div className={writing ? 'llm-a writing' : 'llm-a'} aria-live={writing ? 'polite' : undefined}>
                  <Text s={writing ? live : t.a} />
                </div>
                {!writing && t.refs.length > 0 && <Refs ids={t.refs} />}
              </section>
            )
          })}
          <form onSubmit={ask}>
            <textarea ref={box} rows={1} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={key} autoFocus aria-label="输入问题" />
            <button className="btn" aria-label="发送" disabled={!draft.trim() || live !== null}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M12 19V5M6 11l6-6 6 6" /></svg>
            </button>
          </form>
          <div ref={end} />
        </div>
      )}
    </Modern>
  )
}
