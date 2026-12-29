import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, useWorld, type World } from '@/world/ledger'
import { brief, office, stamp } from '@/world/time'
import { reply } from './desk'
import { THREADS, type Thread as T } from './guide'
import { USER } from './world'

/** 自己问过的，连同已经等到的回复 */
function own(w: World): T[] {
  const all = of(w, 'hpc.ask')
  return all.filter((a) => !a.topic).map((a) => {
    const more = all.filter((x) => x.topic === a.id)
    const answers = [a, ...more].flatMap((x) => {
      const r = reply(x.title, x.body)
      return [...(x === a ? [] : [{ at: x.at, who: USER, text: x.body }]), { at: office(x.at, r.mins), who: '平台', text: r.text }]
    })
    return { id: a.id, at: a.at, who: USER, title: a.title, body: a.body, answers: answers.filter((x) => x.at <= w.clock).sort((x, y) => x.at - y.at) }
  })
}
const threads = (w: World) => [...own(w), ...THREADS.filter((t) => t.at <= w.clock).map((t) => ({ ...t, answers: t.answers.filter((a) => a.at <= w.clock) }))].sort((a, b) => b.at - a.at)

export function Ask() {
  const { query, go } = useSite()
  const w = useWorld()
  const about = query.get('about') ?? ''
  const [open, setOpen] = useState(!!about)
  const [title, setTitle] = useState(about === '机时' ? '想加一些机时' : '')
  const [body, setBody] = useState('')
  const list = threads(w)
  useTitle('答疑 - 一〇八')
  usePageShot({ title: '一〇八答疑', lines: list.slice(0, 8).map((t) => `${t.title}　${t.who}`) })
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (title.trim()) go(`/ask/${act('hpc.ask', { title: title.trim(), body: body.trim() }).id}`)
  }
  return (
    <>
      {open ? (
        <form className="hpc-apply" onSubmit={send}>
          <label>标题<input type="text" value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></label>
          <label>说明<textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="作业号，期望是什么，实际是什么" /></label>
          <button className="btn" disabled={!title.trim()}>提交</button>
        </form>
      ) : <p><button className="btn" onClick={() => setOpen(true)}>提问</button></p>}
      <table className="hpc-list">
        <tbody>
          {list.map((t) => (
            <tr key={t.id}>
              <td><A href={`/ask/${t.id}`}>{t.title}</A></td>
              <td>{t.who}</td>
              <td>{t.answers.length ? '' : '未回复'}</td>
              <td className="t">{brief(t.at, w.clock)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function Thread({ id }: { id: string }) {
  const w = useWorld()
  const t = threads(w).find((x) => x.id === id)
  const [text, setText] = useState('')
  useTitle(t ? `${t.title} - 一〇八` : '一〇八')
  usePageShot(t ? { title: t.title, lines: [`${t.who}：${t.body}`, ...t.answers.map((a) => `${a.who}：${a.text}`)] } : null)
  if (!t) return <p>没有这个问题。</p>
  return (
    <>
      <h1>{t.title}</h1>
      <div className="rows hpc-thread">
        {[{ at: t.at, who: t.who, text: t.body }, ...t.answers].map((a, i) => (
          <article key={i}>
            <p className="hpc-by"><b>{a.who}</b><time>{stamp(a.at)}</time></p>
            {a.text.split('\n\n').map((p, k) => <p key={k}>{link(p)}</p>)}
          </article>
        ))}
      </div>
      {t.who === USER && (
        <form className="hpc-apply" onSubmit={(e) => { e.preventDefault(); if (!text.trim()) return; act('hpc.ask', { title: t.title, body: text.trim(), topic: t.id }); setText('') }}>
          <textarea aria-label="补充" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={!text.trim()}>补充</button>
        </form>
      )}
    </>
  )
}
const link = (s: string) => s.split(/(\[[^\]]+\]\([^)]+\))/).map((x, i) => { const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(x); return m ? <A key={i} href={m[2]}>{m[1]}</A> : x })
