import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { brief, stamp } from '@/world/time'
import { respond } from './chatter'
import { answered, threads, type Said, type Space, type Thread } from './spaces'
import { draftOf, Head, keep, Missing, Sure } from './ui'

/** 别的课把老师名字一起带过去，讨论区由老师自己回 */
const room = (s: Space) => (s.main ? s.code : `${s.code}|${s.teacher}`)

export function Talks({ s, id }: { s: Space; id?: string }) {
  const w = useWorld()
  const list = threads(w, s)
  if (id === 'new') return <New s={s} />
  if (id) {
    const t = list.find((x) => x.id === id)
    return t ? <One s={s} t={t} /> : <Missing />
  }
  return <List s={s} list={list} now={w.clock} />
}

function List({ s, list, now }: { s: Space; list: Thread[]; now: number }) {
  const { query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const [find, setFind] = useState(q)
  const hits = q ? list.filter((t) => (t.title + t.posts.map((p) => p.text + p.who).join('')).toLowerCase().includes(q.toLowerCase())) : list
  useTitle(`${s.name} 讨论`)
  usePageShot({ title: `${s.name} 讨论区`, lines: hits.slice(0, 8).map((t) => t.title) })
  return (
    <>
      <Head s={s} />
      <form className="learn-form" onSubmit={(e) => (e.preventDefault(), go(find.trim() ? '?q=' + encodeURIComponent(find.trim()) : `/course/${s.code}/talk`))}>
        <input type="search" aria-label="搜索帖子" placeholder="搜索" value={find} onChange={(e) => setFind(e.target.value)} />
        <A className="btn" href={`/course/${s.code}/talk/new`}>发帖</A>
      </form>
      {hits.length ? (
        <table className="learn-table learn-talks">
          <thead><tr><th>主题</th><th>发帖</th><th>最后回复</th></tr></thead>
          <tbody>
            {hits.map((t) => (
              <tr key={t.id}>
                <td><A href={`/course/${s.code}/talk/${t.id}`}>{t.title}</A></td>
                <td className="nowrap">{t.posts[0].mine ? ME.name : t.posts[0].who}</td>
                <td className="nowrap">{t.posts.at(-1)!.mine ? ME.name : t.posts.at(-1)!.who}，{brief(t.posts.at(-1)!.at, now)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : <p className="learn-note">{q ? `没有和“${q}”有关的帖子。` : '还没有人发帖。'}</p>}
    </>
  )
}

function New({ s }: { s: Space }) {
  const w = useWorld()
  const { go } = useSite()
  const key = `talk/${s.code}`
  const [d, set] = useState(() => draftOf(key)?.text ?? ['', ''])
  useTitle('发帖')
  const edit = (i: number, v: string) => {
    const next = d.map((x, k) => (k === i ? v : x))
    set(next)
    keep(key, { text: next })
  }
  const send = (e: FormEvent) => {
    e.preventDefault()
    const [title, text] = d.map((x) => x.trim())
    if (!title) return
    const a = act('learn.thread', { course: s.code, name: s.name, title, text, replies: respond({ course: room(s), title, text, at: w.clock, seen: answered(w, s.code) }) })
    keep(key, undefined)
    go(`/course/${s.code}/talk/${a.id}`)
  }
  return (
    <>
      <Head s={s} />
      <form className="learn-new" onSubmit={send}>
        <input type="text" aria-label="标题" placeholder="标题" value={d[0]} maxLength={60} onChange={(e) => edit(0, e.target.value)} autoFocus />
        <textarea aria-label="正文" value={d[1]} onChange={(e) => edit(1, e.target.value)} />
        <button className="btn" disabled={!d[0].trim()}>发帖</button>
      </form>
    </>
  )
}

function One({ s, t }: { s: Space; t: Thread }) {
  const w = useWorld()
  const { go } = useSite()
  const key = `talk/${s.code}/${t.id}`
  const [text, setText] = useState(() => draftOf(key)?.text[0] ?? '')
  useTitle(t.title)
  usePageShot({ title: t.title, lines: t.posts.slice(-8).map((p) => `${p.mine ? ME.name : p.who}：${p.text}`) })
  const send = (e: FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    act('learn.reply', { course: s.code, name: s.name, thread: t.id, title: t.title, text: body, replies: respond({ course: room(s), title: t.title, text: body, at: w.clock, thread: t.id, seen: answered(w, s.code) }) })
    setText('')
    keep(key, undefined)
  }
  const drop = (p: Said) => {
    act('learn.delete', { post: p.id })
    if (p.id === t.id) go(`/course/${s.code}/talk`)
  }
  return (
    <>
      <Head s={s} />
      <h2 className="learn-thread">{t.title}</h2>
      {t.posts.map((p) => <One1 key={p.id} p={p} whole={p.id === t.id} drop={() => drop(p)} />)}
      <form className="learn-reply" onSubmit={send}>
        <textarea aria-label="回复" value={text} onChange={(e) => (setText(e.target.value), keep(key, { text: [e.target.value] }))} />
        <button className="btn" disabled={!text.trim()}>回复</button>
      </form>
    </>
  )
}

function One1({ p, whole, drop }: { p: Said; whole: boolean; drop: () => void }) {
  const [text, setText] = useState<string | null>(null)
  const save = () => {
    if (text?.trim() && text.trim() !== p.text) act('learn.edit', { post: p.id, text: text.trim() })
    setText(null)
  }
  return (
    <div className="learn-post">
      <b>{p.mine ? ME.name : p.who}</b><time>{stamp(p.at)}{p.edited && '，编辑过'}</time>
      {p.mine && text === null && (
        <span className="learn-own">
          <button className="btn plain" onClick={() => setText(p.text)}>编辑</button>
          <Sure label="删除" ask={whole ? '整个帖子连同回复都会删掉。' : '删掉这条？'} yes="删除" go={drop} />
        </span>
      )}
      {text === null ? <p>{p.text}</p> : (
        <div className="learn-reply">
          <textarea aria-label="编辑" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
          <button className="btn" onClick={save} disabled={!text.trim()}>保存</button> <button className="btn plain" onClick={() => setText(null)}>取消</button>
        </div>
      )}
    </div>
  )
}
