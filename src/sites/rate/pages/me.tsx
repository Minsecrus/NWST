import { useEffect, useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, worldNow, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { brief } from '@/world/time'
import { courseOf, follows, news, questions, reviews, unread } from '../model'
import { mailing } from '../world'
import { Courses } from './browse'
import { courseHref, ReviewItem } from './parts'

const TABS = [['', '动态'], ['reviews', '点评'], ['asks', '提问'], ['follow', '关注'], ['set', '设置']] as const

export function MePage({ w }: { w: World }) {
  const { query } = useSite()
  const tab = query.get('tab') ?? ''
  useTitle('我的主页')
  const list = news(w)
  const codes = [...new Set([...of(w, 'rate.review'), ...of(w, 'rate.ask')].map((a) => a.code))].flatMap((c) => courseOf(c) ?? [])
  const mine = codes.flatMap((c) => reviews(w, c).filter((r) => r.mine).map((r) => ({ c, r })))
  const asks = codes.flatMap((c) => questions(w, c.code).filter((q) => q.mine).map((q) => ({ c, q }))).sort((a, b) => b.q.at - a.q.at)
  const liked = follows(w).flatMap((c) => courseOf(c) ?? [])
  usePageShot({ title: `${ME.user} 的主页`, lines: [...mine.map((x) => `${x.c.name}：${x.r.text}`), ...asks.map((x) => `${x.c.name}：${x.q.text}`)].slice(0, 6) })
  const [since] = useState(() => of(w, 'rate.seen').at(-1)?.at ?? -Infinity)
  useEffect(() => {
    if (!tab && unread(worldNow()) > 0) act('rate.seen', { what: 'me' })
  }, [tab, list.length])
  return (
    <>
      <h1>{ME.user}</h1>
      <div className="rate-tabs">
        <nav>{TABS.map(([k, t]) => <A key={k} href={'/me' + (k && '?tab=' + k)} aria-current={tab === k ? 'page' : undefined}>{t}</A>)}</nav>
      </div>
      {tab === 'reviews' ? (
        mine.length ? <ul className="rows rate-list">{mine.map(({ c, r }) => <ReviewItem key={r.id} r={r} c={c} w={w} head={<A className="rate-in" href={courseHref(c.code)}>{c.name}</A>} />)}</ul> : <p>还没有写过点评。</p>
      ) : tab === 'asks' ? (
        asks.length ? (
          <ul className="rows rate-list">
            {asks.map(({ c, q }) => (
              <li key={q.id}>
                <A className="rate-in" href={courseHref(c.code, '?tab=ask')}>{c.name}</A>
                <p>{q.text}</p>
                <p className="rate-by"><span>{q.answers.length ? `${q.answers.length} 个回答` : '还没有人回答'}</span></p>
              </li>
            ))}
          </ul>
        ) : <p>还没有提过问。</p>
      ) : tab === 'follow' ? (
        liked.length ? <Courses list={liked} w={w} dept /> : <p>还没有关注课程。</p>
      ) : tab === 'set' ? (
        <p>
          <label><input type="checkbox" checked={mailing(w)} onChange={(e) => act('rate.set', { mail: e.target.checked })} /> 有人回答我的提问、回复我的点评时，发邮件到 {ME.mail}</label>
        </p>
      ) : list.length ? (
        <ul className="rows rate-list">
          {list.map((n) => (
            <li key={n.id} className={n.at > since ? 'new' : undefined}>
              <p>{n.who} {n.kind === 'ask' ? '回答了你的提问' : n.kind === 'word' ? '回复了你' : n.kind === 'new' ? '写了新点评' : '删除了你的点评'}　<A href={courseHref(n.code, n.kind === 'ask' ? '?tab=ask' : '')}>{n.name}</A></p>
              <p>{n.text}</p>
              <p className="rate-by">{brief(n.at, w.clock)}</p>
            </li>
          ))}
        </ul>
      ) : <p>还没有人回复你。</p>}
    </>
  )
}
