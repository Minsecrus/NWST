import { useState, type FormEvent, type ReactNode } from 'react'
import { A } from '@/kernel/site'
import { act, worldNow, type World } from '@/world/ledger'
import { stamp } from '@/world/time'
import { planComment } from '../engine'
import { GRADE, LOAD, talk, votes, type Course, type Item, type Score } from '../model'

export const RECO = ['', '不推荐', '不太推荐', '一般', '推荐', '很推荐']
export const scoreText = (s: Score) => `${RECO[s[0]]}，${GRADE[s[1]]}，${LOAD[s[2]]}`
export const dayText = (at: number) => stamp(at).slice(0, 10)
export const courseHref = (code: string, q = '') => `/course/${code}${q}`
export const teacherHref = (name: string) => '/teacher/' + name

/** 问一句再做，不弹窗 */
export function Sure({ label, ask, onYes }: { label: string; ask: string; onYes(): void }) {
  const [open, setOpen] = useState(false)
  if (!open) return <button type="button" onClick={() => setOpen(true)}>{label}</button>
  return <span className="rate-sure">{ask}<button type="button" onClick={onYes}>{label}</button><button type="button" onClick={() => setOpen(false)}>取消</button></span>
}

export function Line({ placeholder, button, onSend }: { placeholder: string; button: string; onSend(text: string): void }) {
  const [v, setV] = useState('')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!v.trim()) return
    onSend(v.trim())
    setV('')
  }
  return (
    <form className="rate-line" onSubmit={submit}>
      <input type="text" aria-label={placeholder} placeholder={placeholder} value={v} onChange={(e) => setV(e.target.value)} />
      <button className="btn" disabled={!v.trim()}>{button}</button>
    </form>
  )
}

/** 一条点评。head 放在别的页面里时用，写是哪门课 */
export function ReviewItem({ r, c, w, head, onEdit, solo }: { r: Item; c: Course; w: World; head?: ReactNode; onEdit?(): void; solo?: boolean }) {
  const [open, setOpen] = useState(false)
  const words = talk(w, r)
  const v = votes(w, r)
  const vote = (to: 1 | -1) => act('rate.vote', { review: r.id, v: v.mine === to ? 0 : to })
  return (
    <li className="rate-review">
      {head}
      <p>{r.text}</p>
      <p className="rate-by">
        <span>{r.who}</span>
        <span>{r.old ? dayText(r.at) : r.term}</span>
        {!solo && r.teacher && c.teachers.length > 1 && <A href={teacherHref(r.teacher)}>{r.teacher}</A>}
        {r.score && <span>{scoreText(r.score)}</span>}
        {r.edited !== undefined && <span>改过</span>}
      </p>
      <p className="rate-acts">
        {r.mine ? (
          <>
            {v.up > 0 && <span>有用 {v.up}</span>}
            {onEdit && <button type="button" onClick={onEdit}>修改</button>}
            <Sure label="删除" ask="删掉这条点评？" onYes={() => act('rate.delete', { item: r.id })} />
          </>
        ) : (
          <>
            <button type="button" aria-pressed={v.mine === 1} onClick={() => vote(1)}>有用{v.up > 0 && ` ${v.up}`}</button>
            <button type="button" aria-pressed={v.mine === -1} onClick={() => vote(-1)}>没用</button>
          </>
        )}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>评论{words.length > 0 && ` ${words.length}`}</button>
      </p>
      {open && (
        <div className="rate-talk">
          {words.map((x) => (
            <p key={x.id}>
              <b>{x.who}</b>{x.text}
              {x.mine && <Sure label="删除" ask="删掉？" onYes={() => act('rate.delete', { item: x.id })} />}
            </p>
          ))}
          <Line placeholder="说点什么" button="评论" onSend={(text) => { const now = worldNow(); act('rate.comment', { review: r.id, code: c.code, name: c.name, text, words: planComment(now, c, r, text) }) }} />
        </div>
      )}
    </li>
  )
}
