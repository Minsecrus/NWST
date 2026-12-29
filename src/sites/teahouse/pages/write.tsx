import { useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, worldNow, type World } from '@/world/ledger'
import { brief } from '@/world/time'
import { BOARDS, type Board } from '../data'
import { drafts, keepDraft, newDraftId } from '../drafts'
import { planThread } from '../engine'
import { muted, nextNo } from '../state'
import { Body, Editor, excerpt, plain } from './text'
import { Muted } from './thread'

const HINT: Partial<Record<Board, string>> = { flea: '东西、成色、价钱、在哪儿交', lost: '什么东西、时间、地点。捡到的留一样特征别写' }

export function Write({ w }: { w: World }) {
  const { query, go } = useSite()
  const from = query.get('d') ?? ''
  const old = drafts(w)[from]
  const [id] = useState(() => (old ? from : newDraftId()))
  const [d, setD] = useState({ board: old?.board ?? BOARDS.find(([b]) => b === query.get('b'))?.[0] ?? ('new' as Board), title: old?.title ?? '', text: old?.text ?? '' })
  const [show, setShow] = useState(false)
  useTitle('发帖')
  usePageShot(null)
  const change = (x: Partial<typeof d>) => {
    const next = { ...d, ...x }
    setD(next)
    keepDraft(id, next)
  }
  const others = Object.keys(drafts(w)).filter((k) => k !== id && k.startsWith('n')).length
  if (muted(w)) return <Muted w={w} />
  return (
    <form
      className="tea-form tea-write"
      onSubmit={(e) => {
        e.preventDefault()
        const now = worldNow()
        const t = { no: nextNo(now), board: d.board, title: d.title.trim(), text: d.text.trim() }
        act('tea.thread', { ...t, plan: planThread(now, t) })
        keepDraft(id, undefined)
        go('/t/' + t.no)
      }}
    >
      <div className="t-line">
        <select aria-label="版块" value={d.board} onChange={(e) => change({ board: e.target.value as Board })}>
          {BOARDS.map(([b, label]) => <option key={b} value={b}>{label}</option>)}
        </select>
        <input type="text" aria-label="标题" placeholder="标题" maxLength={60} value={d.title} onChange={(e) => change({ title: e.target.value })} autoFocus={!old} />
      </div>
      {show ? <div className="tea-preview t-tx"><Body text={d.text} /></div> : <Editor tall label="正文" placeholder={HINT[d.board]} value={d.text} onChange={(text) => change({ text })} />}
      <button className="btn" disabled={!d.title.trim()}>发布</button>
      <button type="button" className="btn plain" disabled={!d.text.trim()} onClick={() => setShow(!show)}>{show ? '继续写' : '预览'}</button>
      <button type="button" className="btn plain" disabled={!d.title.trim() && !d.text.trim()} onClick={() => go('/u/xz_lu?tab=drafts')}>存草稿</button>
      {others > 0 && <A className="btn plain" href="/u/xz_lu?tab=drafts">以前的草稿 {others}</A>}
    </form>
  )
}

export function Drafts({ w }: { w: World }) {
  const all = Object.entries(drafts(w)).sort((a, b) => b[1].at - a[1].at)
  if (!all.length) return <p>没有草稿。</p>
  return (
    <ul className="rows tea-plain">
      {all.map(([id, d]) => (
        <li key={id}>
          <div>
            <A href={id.startsWith('n') ? '/post?d=' + id : '/t/' + id}>{d.title || '（没有标题）'}</A>
            <p>{excerpt(plain(d.text))}</p>
          </div>
          <time>{brief(d.at, w.clock)}</time>
          <button type="button" className="btn plain" onClick={() => keepDraft(id, undefined)}>删除</button>
        </li>
      ))}
    </ul>
  )
}
