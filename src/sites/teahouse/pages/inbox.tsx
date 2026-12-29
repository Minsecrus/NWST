import { useEffect, useMemo, useRef, useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, of, worldNow, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { brief, stamp } from '@/world/time'
import { GOODS } from '../data/goods'
import { answerDeal, planLetter, planOff } from '../engine'
import { HOURS, PLACES, slots, whenText } from '../engine/trade'
import { dealWith, forum, goodOf, notices, profile, seenAt, shunned, silent, talks, type Note, type Talk } from '../state'
import { deals, type Offer, type Pay } from '../world'
import { Body, excerpt, Face, Pager, plain, Sure, userHref } from './text'

export function Notices({ w }: { w: World }) {
  const { query } = useSite()
  useTitle('通知')
  const all = useMemo(() => notices(w), [w.acts, w.clock])
  // 进来的这一刻哪些是没看过的，看完以后仍然标着
  const [since] = useState(() => seenAt(w, 'notice'))
  useEffect(() => {
    if (all.some((n) => n.at > seenAt(worldNow(), 'notice'))) act('tea.seen', { what: 'notice' })
  }, [all])
  const page = Math.max(1, Number(query.get('p')) || 1)
  usePageShot({ title: '通知', lines: all.slice(0, 8).map((n) => `${n.by[0]} ${VERB[n.kind]} ${n.title}`) })
  if (!all.length) return <p>还没有通知。</p>
  return (
    <>
      <ul className="rows tea-plain">
        {all.slice((page - 1) * 30, page * 30).map((n) => (
          <li key={n.id} className={n.at > since ? 'new' : undefined}>
            <div>
              <p>
                {n.by.slice(0, 2).map((id, i) => <span key={id}>{i > 0 && '、'}<A href={userHref(id)}>{id}</A></span>)}
                {n.by.length > 2 && ` 等 ${n.by.length} 人`} {VERB[n.kind]} {n.no ? <A href={`/t/${n.no}${n.key ? '#' + n.key : ''}`}>{n.title}</A> : n.title}
              </p>
              <p className="soft">{excerpt(plain(n.text), [], ['remove', 'move', 'report'].includes(n.kind) ? 200 : 90)}</p>
            </div>
            <time>{brief(n.at, w.clock)}</time>
          </li>
        ))}
      </ul>
      <Pager page={page} pages={Math.ceil(all.length / 30)} href={(p) => '/notice' + (p > 1 ? '?p=' + p : '')} />
    </>
  )
}
const VERB = { reply: '回复了你', at: '提到了你', like: '赞了你', remove: '删除了', move: '移动了', report: '处理了你的举报' }

export function Letters({ who, w }: { who: string; w: World }) {
  const { go } = useSite()
  const all = useMemo(() => talks(w), [w.acts, w.clock])
  const cur = all.find((t) => t.who === who)
  const [name, setName] = useState('')
  useTitle(who ? `和 ${who} 的私信` : '私信')
  return (
    <div className={who ? 'tea-pm open' : 'tea-pm'}>
      <aside>
        <form onSubmit={(e) => (e.preventDefault(), name.trim() && go('/pm/' + name.trim()))}>
          <input type="text" aria-label="用户名" placeholder="写给谁" value={name} onChange={(e) => setName(e.target.value)} />
        </form>
        <ul>
          {all.map((t) => (
            <li key={t.who}>
              <A href={'/pm/' + t.who} aria-current={t.who === who ? 'page' : undefined}>
                <Face id={t.who} />
                <span>
                  <b>{t.who}</b>
                  <time>{brief(t.notes.at(-1)!.at, w.clock)}</time>
                  <i>{excerpt(plain(t.notes.at(-1)!.text || '约个时间'), [], 24)}</i>
                </span>
                {t.unread > 0 && <em>{t.unread}</em>}
              </A>
            </li>
          ))}
        </ul>
      </aside>
      <section>{who ? <Thread key={who} who={who} t={cur} w={w} /> : !all.length && <p>还没有私信。</p>}</section>
    </div>
  )
}

const offerText = (o: Offer, now: number, pay?: Pay) => `${o.item}，${o.price ? o.price + ' 元' : '不要钱'}，${whenText(o.when, now)}，${o.place}${pay ? (pay === 'card' ? '，校园卡' : '，现金') : ''}`

function Thread({ who, t, w }: { who: string; t?: Talk; w: World }) {
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  const notes = t?.notes ?? []
  const p = profile(w, who)
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'nearest' })
    if (t?.unread) act('tea.seen', { what: 'pm:' + who })
  }, [notes.length])
  usePageShot({ title: `和 ${who} 的私信`, lines: notes.slice(-8).map((n) => `${n.mine ? ME.user : who}：${n.text ? plain(n.text) : n.offer ? offerText(n.offer, n.at) : ''}`) })
  if (!p) return <p>没有这个用户。</p>
  if (who === ME.user) return <p>不能给自己发私信。</p>
  const send = () => {
    const body = text.trim()
    if (!body) return
    const now = worldNow()
    act('tea.pm', { with: who, text: body, plan: planLetter(now, who, body, notes) })
    setText('')
  }
  const closed = p.closed ? '该用户已注销，不能再收到私信。' : who === 'qinghe_26' && w.flags.ending ? '对方不再接收私信。' : shunned(w, who) ? '对方把你拉黑了，发不出去。' : ''
  return (
    <>
      <div className="tea-bar"><A className="t-back" href="/pm">全部私信</A><h1><A href={userHref(who)}>{who}</A></h1></div>
      <div className="tea-notes">
        {notes.map((n, i) => (
          <div key={n.id} className={n.mine ? 'mine' : undefined}>
            {(i === 0 || n.at - notes[i - 1].at > 30) && <time>{stamp(n.at).slice(5)}</time>}
            <div>{n.text ? <Body text={n.text} /> : n.offer && <p>{offerText(n.offer, n.at, (n.offer as Offer & { pay?: Pay }).pay)}</p>}</div>
          </div>
        ))}
        <div ref={end} />
      </div>
      <Dealing who={who} notes={notes} w={w} />
      {closed ? (
        <p className="tea-muted">{closed}</p>
      ) : (
        <form className="tea-send" onSubmit={(e) => (e.preventDefault(), send())}>
          <textarea
            aria-label="私信"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && (e.preventDefault(), send())}
          />
          <button className="btn" disabled={!text.trim()}>发送</button>
        </form>
      )}
    </>
  )
}

/** 谈买卖的那一块：对方开的条件、约好了没有、改条件 */
function Dealing({ who, notes, w }: { who: string; notes: Note[]; w: World }) {
  // 谈的是哪一件：最近一次提到的，或者他正挂着的
  const good = goodOfSeller(w, who)
  const last = notes.findLast((n) => n.offer)
  const base: Offer | undefined = last?.offer ?? good
  const [form, setForm] = useState(false)
  if (!base) return null
  const deal = dealWith(w, base.no, who)
  const state = deal?.state ?? 'none'
  const mineThread = of(w, 'tea.thread').find((a) => a.no === base.no)
  const side: 'buy' | 'sell' = goodOf(base.no)?.by === who || !mineThread ? 'buy' : /求购|^收|想收|想买|^求/.test(mineThread.title) ? 'buy' : 'sell'
  const taken = deals(w).find((d) => d.no === base.no && d.with !== who && (d.state === 'set' || d.state === 'done'))
  const propose = (o: Offer, pay: Pay) => {
    const now = worldNow()
    const x = { ...o, with: who, side, pay }
    act('tea.deal', { ...x, answer: answerDeal(now, x) })
    setForm(false)
  }
  if (state === 'set' || state === 'wait')
    return (
      <div className="tea-deal">
        <p>{state === 'set' ? '约好了：' : '等对方答复：'}{offerText(deal!, w.clock, deal!.pay)}</p>
        <Sure label="不约了" ask="取消这次约定？" yes="取消约定" onYes={() => act('tea.dealoff', { no: base.no, with: who, plan: planOff(worldNow(), { no: base.no, with: who }) })} />
      </div>
    )
  if (state === 'done') return <div className="tea-deal"><p>已成交：{deal!.item}，{deal!.price} 元，{deal!.pay === 'card' ? '校园卡' : '现金'}</p></div>
  if (taken) return <div className="tea-deal"><p>{base.item}已经约给 {taken.with} 了。</p></div>
  if (silent(w, who) || shunned(w, who)) return null
  // 对方最后一次开的条件还能不能直接答应
  const open = last && !last.mine && last.offer!.when > w.clock + 10 ? last.offer! : undefined
  if (form || !open) return form ? <Terms base={base} w={w} done={() => setForm(false)} onSend={propose} side={side} /> : <div className="tea-deal"><button className="btn plain" onClick={() => setForm(true)}>约时间{side === 'buy' ? '拿' : '交'}{base.item}</button></div>
  return (
    <div className="tea-deal">
      <p>{offerText(open, w.clock)}</p>
      <button className="btn" onClick={() => propose(open, 'card')}>校园卡{side === 'buy' ? '付' : '收'}</button>
      <button className="btn" onClick={() => propose(open, 'cash')}>现金</button>
      <button className="btn plain" onClick={() => setForm(true)}>改一下</button>
    </div>
  )
}
function goodOfSeller(w: World, who: string): Offer | undefined {
  const g = goodsBy(w, who)
  const first = g && slots(w.clock, g.free)[0]
  return g && first ? { no: g.no, title: g.title, item: g.item, price: g.price, when: first, place: g.place } : undefined
}
const goodsBy = (w: World, who: string) => {
  for (const g of GOODS) {
    if (g.by !== who) continue
    const l = forum(w).find((x) => x.id === g.slug)
    if (l && !l.sold) return { ...g, no: l.no, title: l.title }
  }
}

function Terms({ base, w, side, done, onSend }: { base: Offer; w: World; side: 'buy' | 'sell'; done(): void; onSend(o: Offer, pay: Pay): void }) {
  const times = slots(w.clock, HOURS)
  const [price, setPrice] = useState(String(base.price))
  const [when, setWhen] = useState(times.includes(base.when) ? base.when : times[0])
  const [place, setPlace] = useState(base.place)
  const [pay, setPay] = useState<Pay>('card')
  const ok = /^\d{1,5}$/.test(price.trim()) && place.trim()
  return (
    <form className="tea-deal tea-terms" onSubmit={(e) => (e.preventDefault(), ok && onSend({ ...base, price: Number(price), when, place: place.trim() }, pay))}>
      <label>价钱 <input type="text" inputMode="numeric" value={price} onChange={(e) => setPrice(e.target.value)} /> 元</label>
      <label>时间 <select value={when} onChange={(e) => setWhen(Number(e.target.value))}>{times.map((t) => <option key={t} value={t}>{whenText(t, w.clock)}</option>)}</select></label>
      <label>地点 <input type="text" list="tea-places" value={place} onChange={(e) => setPlace(e.target.value)} /></label>
      <datalist id="tea-places">{PLACES.map(([p]) => <option key={p} value={p} />)}</datalist>
      <label>{side === 'buy' ? '付' : '收'}款 <select value={pay} onChange={(e) => setPay(e.target.value as Pay)}><option value="card">校园卡</option><option value="cash">现金</option></select></label>
      <button className="btn" disabled={!ok}>发给对方</button>
      <button type="button" className="btn plain" onClick={done}>取消</button>
    </form>
  )
}
