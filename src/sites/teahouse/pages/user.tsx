import { useMemo, useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { stamp } from '@/world/time'
import { whenText } from '../engine/trade'
import { profile, type Live, type Row } from '../state'
import { blocked, deals, setting } from '../world'
import { Table } from './list'
import { Body, excerpt, Face, Pager, plain, userHref } from './text'
import { Drafts } from './write'

const PER = 20

export function UserPage({ id, live, w }: { id: string; live: Live[]; w: World }) {
  const { query } = useSite()
  const me = id === ME.user
  const p = profile(w, id)!
  useTitle(id)
  const threads = useMemo(() => live.filter((l) => l.rows[0].by === id).sort((a, b) => b.rows[0].at - a.rows[0].at), [live, id])
  const replies = useMemo(() => live.flatMap((l) => l.rows.slice(1).filter((r) => r.by === id && !r.axed).map((r) => ({ l, r }))).sort((a, b) => b.r.at - a.r.at), [live, id])
  usePageShot({
    title: id,
    lines: p.closed
      ? ['该用户已注销']
      : [`${p.since} 注册`, ...(p.sign ? [p.sign] : []), ...threads.slice(0, 2).map((l) => `${stamp(l.rows[0].at)}　${l.title}`), ...replies.slice(0, 8).map(({ r }) => `${stamp(r.at)}　${excerpt(plain(r.text))}`)],
  })
  const tabs: [string, string][] = [
    ['topics', '主题'],
    ['replies', '回帖'],
    ...(me ? ([['favs', '收藏'], ['drafts', '草稿'], ['deals', '买卖'], ['set', '设置']] as [string, string][]) : []),
  ]
  const asked = query.get('tab')
  const tab = tabs.some(([t]) => t === asked) ? asked! : threads.length || me ? 'topics' : 'replies'
  const page = Math.max(1, Number(query.get('p')) || 1)
  const href = (t: string, n = 1) => `${userHref(id)}?tab=${t}${n > 1 ? '&p=' + n : ''}`
  const shut = blocked(w).has(id)

  if (p.closed)
    return (
      <div className="tea-user">
        <div className="t-card">
          <div><h1>{id}</h1><p>该用户已注销</p></div>
        </div>
      </div>
    )
  const favs = of(w, 'tea.fav').reduce<string[]>((a, f) => (f.on ? [f.no, ...a.filter((n) => n !== f.no)] : a.filter((n) => n !== f.no)), [])
  return (
    <div className="tea-user">
      <div className="t-card">
        <Face id={id} />
        <div>
          <h1>{id}</h1>
          <p className="soft">{p.since} 注册</p>
          {p.sign && <p>{p.sign}</p>}
        </div>
        {!me && (
          <div className="t-do">
            <A className="btn" href={'/pm/' + id}>私信</A>
            <button className="btn plain" onClick={() => act('tea.block', { user: id, on: !shut })}>{shut ? '取消屏蔽' : '屏蔽'}</button>
          </div>
        )}
      </div>
      <div className="tea-bar">
        <nav>{tabs.map(([t, label]) => <A key={t} href={href(t)} aria-current={tab === t ? 'page' : undefined}>{label}</A>)}</nav>
      </div>
      {shut && tab !== 'set' ? (
        <p>你屏蔽了这个人，他说的话都不会显示。</p>
      ) : tab === 'topics' ? (
        <>
          {threads.length ? <Table solo rows={threads.slice((page - 1) * PER, page * PER)} /> : <p>{me ? '还没有发过主题。' : '没有发过主题。'}</p>}
          <Pager page={page} pages={Math.ceil(threads.length / PER)} href={(n) => href(tab, n)} />
        </>
      ) : tab === 'replies' ? (
        <>
          {replies.length ? <Said rows={replies.slice((page - 1) * PER, page * PER)} /> : <p>{me ? '还没有回过帖。' : '没有回过帖。'}</p>}
          <Pager page={page} pages={Math.ceil(replies.length / PER)} href={(n) => href(tab, n)} />
        </>
      ) : tab === 'favs' ? (
        favs.length ? <Table rows={favs.flatMap((no) => live.find((l) => l.no === no) ?? [])} /> : <p>没有收藏。</p>
      ) : tab === 'drafts' ? (
        <Drafts w={w} />
      ) : tab === 'deals' ? (
        <Deals w={w} />
      ) : (
        <Settings w={w} />
      )}
    </div>
  )
}

function Said({ rows }: { rows: { l: Live; r: Row }[] }) {
  // 连着在同一帖里说的话并到一起，标题只写一次
  const groups: { l: Live; rs: Row[] }[] = []
  for (const { l, r } of rows) {
    if (groups.at(-1)?.l === l) groups.at(-1)!.rs.push(r)
    else groups.push({ l, rs: [r] })
  }
  return (
    <ul className="rows">
      {groups.map(({ l, rs }) => (
        <li key={l.no + rs[0].key}>
          <A href={`/t/${l.no}#${rs[0].key}`}>{l.title}</A>
          {rs.map((r) => (
            <div key={r.key} className="t-said">
              <div><Body text={r.text} /></div>
              <time>{stamp(r.at)}</time>
            </div>
          ))}
        </li>
      ))}
    </ul>
  )
}

const STATE = { wait: '等对方答复', no: '没谈成', set: '约好了', done: '已成交', off: '已取消' }
function Deals({ w }: { w: World }) {
  const all = deals(w).sort((a, b) => b.act.at - a.act.at)
  if (!all.length) return <p>还没有和人约过买卖。</p>
  return (
    <table className="tea-deals">
      <thead><tr><th>东西</th><th>对方</th><th>价钱</th><th>时间地点</th><th>状态</th></tr></thead>
      <tbody>
        {all.map((d) => (
          <tr key={d.id}>
            <td><A href={'/t/' + d.no}>{d.side === 'buy' ? '买' : '卖'} {d.item}</A></td>
            <td><A href={'/pm/' + d.with}>{d.with}</A></td>
            <td>{d.price} 元，{d.pay === 'card' ? '校园卡' : '现金'}</td>
            <td>{whenText(d.when, w.clock)} {d.place}</td>
            <td>{STATE[d.state]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Settings({ w }: { w: World }) {
  const sign = setting(w, 'sign') ?? ''
  const mail = setting(w, 'mail') !== false
  const [v, setV] = useState(sign)
  const list = [...blocked(w)]
  return (
    <div className="tea-set">
      <h2>签名</h2>
      <form onSubmit={(e) => (e.preventDefault(), act('tea.set', { sign: v.trim() }))}>
        <input type="text" aria-label="签名" maxLength={40} value={v} onChange={(e) => setV(e.target.value)} />
        <button className="btn" disabled={v.trim() === sign}>保存</button>
      </form>
      <h2>邮件</h2>
      <label>
        <input type="checkbox" checked={mail} onChange={(e) => act('tea.set', { mail: e.target.checked })} />
        有人回复我的时候发邮件到 {ME.mail}
      </label>
      <h2>屏蔽的人</h2>
      {list.length ? (
        <ul>
          {list.map((id) => (
            <li key={id}><A href={userHref(id)}>{id}</A><button className="btn plain" onClick={() => act('tea.block', { user: id, on: false })}>取消屏蔽</button></li>
          ))}
        </ul>
      ) : <p>没有。</p>}
    </div>
  )
}
