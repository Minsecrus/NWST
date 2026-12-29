import { useState } from 'react'
import { dateText } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, useWorld, type World } from '@/world/ledger'
import { clockOf, stamp } from '@/world/time'
import { LETTERS, type Public } from './letters'
import { Missing } from './parts'
import { Rich } from './rich'
import { letterNo, replyTo, type Letter } from './world'

const KINDS = ['意见建议', '求助', '咨询', '信息公开申请']
/** 公开的来信，含我同意公开并且已经答复的 */
function open(w: World): Public[] {
  const own = of(w, 'www.letter').filter((a) => a.open && a.kind !== '信息公开申请').flatMap((a): Public[] => {
    const r = replyTo(w, a)
    return r.at <= w.clock ? [{ no: a.no, at: stamp(a.at), re: stamp(r.at), from: '2026级本科生', dept: r.dept, title: a.title, body: a.body.split(/\n+/), reply: r.text.split(/\n+/) }] : []
  })
  return [...own, ...LETTERS.filter((l) => clockOf(l.re) <= w.clock)].sort((a, b) => (a.re < b.re ? 1 : -1))
}
const Tabs = () => {
  const { path } = useSite()
  return (
    <nav className="www-kinds">
      <A href="/letters" aria-current={path === '/letters' ? 'true' : undefined}>公开来信</A>
      <A href="/letters/mine" aria-current={path === '/letters/mine' ? 'true' : undefined}>我的来信</A>
      <A href="/letters/write" aria-current={path === '/letters/write' ? 'true' : undefined}>写信</A>
    </nav>
  )
}

export function Letters({ page }: { page: string }) {
  if (page === '') return <><Tabs /><List /></>
  if (page === 'write') return <><Tabs /><Write /></>
  if (page === 'mine') return <><Tabs /><Mine /></>
  return <One no={page} />
}

function List() {
  const list = open(useWorld())
  useTitle('校长信箱')
  usePageShot({ title: '校长信箱', lines: list.slice(0, 8).map((l) => `${l.re.slice(0, 10)} ${l.title}`) })
  return (
    <table className="full www-list">
      <tbody>{list.map((l) => <tr key={l.no}><td><A href={`/letters/${l.no}`}>{l.title}</A></td><td>{l.dept}答复</td><td className="num">{l.re.slice(0, 10)}</td></tr>)}</tbody>
    </table>
  )
}

function One({ no }: { no: string }) {
  const l = open(useWorld()).find((x) => x.no === no)
  useTitle(l?.title ?? '页面不存在')
  usePageShot(l ? { title: l.title, lines: [...l.body, `${l.dept}答复：`, ...l.reply] } : null)
  if (!l) return <Missing />
  return (
    <div className="www-doc">
      <h1>{l.title}</h1>
      <p className="www-by">{l.from}　{l.at}</p>
      {l.body.map((p, i) => <p key={i}>{p}</p>)}
      <h2>{l.dept}答复</h2>
      {l.reply.map((p, i) => <p key={i}><Rich text={p} /></p>)}
      <p className="www-by">{l.re}</p>
      <p className="www-back"><A href="/letters">校长信箱</A></p>
    </div>
  )
}

function Write() {
  const { go } = useSite()
  const w = useWorld()
  const [d, set] = useState({ kind: KINDS[0], title: '', body: '', open: false })
  const [err, setErr] = useState('')
  useTitle('写信')
  usePageShot(null)
  const send = () => {
    const title = d.title.trim()
    const body = d.body.trim()
    if (!title) return setErr('请写标题。')
    if ([...body].length < 10) return setErr('正文太短了，请把时间、地点和经过写清楚。')
    act('www.letter', { no: letterNo(w, dateText(w.clock), d.kind === '信息公开申请' ? 'GK' : 'XZ'), kind: d.kind, title, body, open: d.open })
    go('/letters/mine')
  }
  return (
    <form onSubmit={(e) => (e.preventDefault(), send())}>
      <table className="www-form">
        <tbody>
          <tr><th>类别</th><td>{KINDS.map((k) => <label key={k}><input type="radio" name="kind" checked={d.kind === k} onChange={() => set({ ...d, kind: k })} />{k}</label>)}</td></tr>
          <tr><th>标题</th><td><input type="text" className="www-long" value={d.title} maxLength={60} onChange={(e) => (set({ ...d, title: e.target.value }), setErr(''))} aria-label="标题" /></td></tr>
          <tr><th>{d.kind === '信息公开申请' ? '申请公开的内容' : '正文'}</th><td><textarea rows={9} className="www-long" value={d.body} onChange={(e) => (set({ ...d, body: e.target.value }), setErr(''))} aria-label="正文" /></td></tr>
          {d.kind !== '信息公开申请' && <tr><th>公开</th><td><label><input type="checkbox" checked={d.open} onChange={(e) => set({ ...d, open: e.target.checked })} />答复后可以匿名公开</label></td></tr>}
        </tbody>
      </table>
      <div className="www-act"><button>提交</button>{err && <span className="red">{err}</span>}</div>
    </form>
  )
}

/** 办到哪一步 */
function steps(w: World, a: Letter): [number, string][] {
  const r = replyTo(w, a)
  return ([[a.at, '信箱收到'], [r.passed, `转${r.dept}办理`], [r.at, `${r.dept}答复`]] as [number, string][]).filter(([t]) => t <= w.clock)
}
function Mine() {
  const w = useWorld()
  const list = of(w, 'www.letter').slice().reverse()
  useTitle('我的来信')
  usePageShot(list.length ? { title: '我的来信', lines: list.flatMap((a) => [`${a.no} ${a.title}`, ...steps(w, a).map(([t, s]) => `${stamp(t)} ${s}`)]).slice(0, 10) } : null)
  if (!list.length) return <p>还没有写过信。</p>
  return list.map((a) => {
    const r = replyTo(w, a)
    return (
      <div key={a.id} className="www-doc www-mine">
        <h1>{a.title}</h1>
        <p className="www-by">{a.no}　{a.kind}</p>
        {a.body.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}
        <table className="www-form"><tbody>{steps(w, a).map(([t, s]) => <tr key={s}><th className="num">{stamp(t)}</th><td>{s}</td></tr>)}</tbody></table>
        {r.at <= w.clock && r.text.split(/\n+/).map((p, i) => <p key={i}><Rich text={p} /></p>)}
      </div>
    )
  })
}
