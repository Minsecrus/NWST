import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, of, useWorld, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { dayName, hm, monthDay } from '@/world/time'
import { endOf, eventOf, EVENTS, MOTIONS, startOf, TEAMS, type Event, type Team } from './data/events'
import { Md, plain } from './md'
import { squad } from './squad'
import { isMember, joined, teamReplyAt, visits } from './world'

export const whenText = (e: Event) => {
  const [a, b] = [startOf(e), endOf(e)]
  const far = Math.floor(a / 1440) !== Math.floor(b / 1440)
  return `${monthDay(a)} ${dayName(((a % 10080) + 10080) % 10080)} ${hm(((a % 1440) + 1440) % 1440)}–${far ? `${monthDay(b)} ` : ''}${hm(((b % 1440) + 1440) % 1440)}`
}
/** 还没结束的，按先后 */
export const coming = (w: Pick<World, 'clock'>) => EVENTS.filter((e) => endOf(e) > w.clock).sort((a, b) => startOf(a) - startOf(b))

export function Rows({ list }: { list: Event[] }) {
  const w = useWorld()
  const mine = joined(w)
  return (
    <ul className="lug-events">
      {list.map((e) => (
        <li key={e.slug}>
          <time>{whenText(e)}</time>
          <A href={'/events/' + e.slug}>{e.title}</A>
          <span>{mine.has(e.slug) ? '你说过要来' : e.place}</span>
        </li>
      ))}
    </ul>
  )
}

export function Events() {
  const w = useWorld()
  const next = coming(w)
  const past = EVENTS.filter((e) => endOf(e) <= w.clock).sort((a, b) => startOf(b) - startOf(a))
  useTitle('活动')
  usePageShot({ title: 'NWLUG 活动', lines: next.map((e) => `${whenText(e)}  ${e.title}  ${e.place}`) })
  return (
    <>
      <Rows list={next} />
      <h2>过去的</h2>
      <Rows list={past} />
    </>
  )
}

export function EventPage({ slug }: { slug: string }) {
  const w = useWorld()
  const e = eventOf(slug)!
  const a = joined(w).get(slug)
  const [note, setNote] = useState('')
  const over = endOf(e) <= w.clock
  const going = (on: boolean) => act('lug.join', { event: slug, title: e.title, on, from: e.from, to: e.to, place: e.place, ...(note.trim() ? { note: note.trim() } : {}) })
  useTitle(e.title)
  usePageShot({ title: e.title, lines: [`${whenText(e)}  ${e.place}`, ...plain(e.body)] })
  return (
    <article>
      <h1>{e.title}</h1>
      <p className="lug-by">{whenText(e)}<span>{e.place}</span></p>
      <Md>{e.body}</Md>
      {e.join && !over && (a ? (
        <p className="lug-join">记下了{a.note ? `，你会带${a.note}` : ''}。<button className="btn plain" onClick={() => going(false)}>不去了</button></p>
      ) : (
        <form className="lug-join" onSubmit={(x) => (x.preventDefault(), going(true))}>
          <input type="text" aria-label="会带什么" placeholder="会带什么（可以不写）" maxLength={20} value={note} onChange={(x) => setNote(x.target.value)} />
          <button className="btn">我要来</button>
        </form>
      ))}
      {over && a && <p className="lug-join">签到本上有你。</p>}
      {slug === 'ctf' && <Teams />}
    </article>
  )
}

// ————— 信安赛找队友

function Teams() {
  const w = useWorld()
  const [name, setName] = useState('')
  const [want, setWant] = useState('')
  const { own, inside, askers } = squad(w)
  return (
    <section className="lug-teams">
      <h2>找队友</h2>
      {own && (
        <div>
          <h3>{own.name}</h3>
          <p>{own.people.join('、')}</p>
          <p>{own.want}</p>
          {askers.map(([who, text]) => (
            <p key={who} className="lug-asker"><A href={'git.lug.nwst.edu.cn/' + who}>{who}</A>：{text} <button className="btn plain" onClick={() => act('lug.take', { who, ok: true })}>一起吧</button> <button className="btn plain" onClick={() => act('lug.take', { who, ok: false })}>不了，谢谢</button></p>
          ))}
          <button className="btn plain" onClick={() => act('lug.leave', { team: 'own' })}>解散</button>
        </div>
      )}
      {TEAMS.map((t) => <TeamRow key={t.id} t={t} w={w} busy={own ? '你已经有自己的队了。' : inside && inside !== t.id ? '你已经在别的队里了。' : ''} inside={inside === t.id} />)}
      {!own && !inside && (
        <form className="lug-form" onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim() || !want.trim()) return
          act('lug.team', { name: name.trim(), want: want.trim() })
          setName('')
          setWant('')
        }}>
          <h3>自己建一队</h3>
          <input type="text" aria-label="队名" placeholder="队名" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
          <textarea aria-label="想找什么样的人" placeholder="你会什么，想找什么样的人" value={want} onChange={(e) => setWant(e.target.value)} />
          <button className="btn" disabled={!name.trim() || !want.trim()}>建队</button>
        </form>
      )}
    </section>
  )
}

function TeamRow({ t, w, busy, inside }: { t: Team; w: World; busy: string; inside: boolean }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const asks = of(w, 'lug.ask').filter((a) => a.team === t.id)
  const last = asks.at(-1)
  const waiting = last && teamReplyAt(last) > w.clock
  const full = t.people.length >= 3
  return (
    <div>
      <h3>{t.name}</h3>
      <p>{[...t.people, ...(inside ? [ME.user] : [])].map((p, i) => <span key={p}>{i > 0 && '、'}<A href={'git.lug.nwst.edu.cn/' + p}>{p}</A></span>)}</p>
      {!full && <p>{t.want}</p>}
      {last && !waiting && !(last.ok && !inside) && <p>{last.captain}：{last.reply}</p>}
      {waiting ? <p className="soft">已经问过 {t.people[0]}，等回话。</p>
        : inside ? <button className="btn plain" onClick={() => act('lug.leave', { team: t.id })}>退出</button>
        : full ? null
        : busy ? null
        : open ? (
          <form className="lug-form" onSubmit={(e) => {
            e.preventDefault()
            if (!text.trim()) return
            const ok = t.care.test(text) || (asks.length > 0 && text.trim().length > 6)
            act('lug.ask', { team: t.id, name: t.name, captain: t.people[0], text: text.trim(), ok, reply: ok ? t.yes : t.no })
            setText('')
            setOpen(false)
          }}>
            <textarea aria-label={`对${t.name}说`} placeholder="说说你会什么、为什么想来" autoFocus value={text} onChange={(e) => setText(e.target.value)} />
            <button className="btn" disabled={!text.trim()}>发给 {t.people[0]}</button>
          </form>
        ) : <button className="btn plain" onClick={() => setOpen(true)}>我想加入</button>}
    </div>
  )
}

// ————— 会员

export function Members() {
  const w = useWorld()
  const v = visits(w)
  const ok = isMember(w)
  const votes = new Map(of(w, 'lug.vote').map((a) => [a.motion, a.option]))
  useTitle('签到本')
  usePageShot({ title: '签到本', lines: [...v.map((x) => `${monthDay(x.at)}  ${x.what}`), ...(ok ? ['会员'] : [])] })
  return (
    <>
      <h1>签到本</h1>
      <p>每周三小聚和每次活动，来了就在门口的本子上签个名；帮我们改好一处 Wiki、讲义或者脚本，合进去了也算来过一次。签到第三次，就是会员了。</p>
      {v.length ? (
        <ul className="lug-log lug-past lug-visits">
          {v.map((x, i) => <li key={x.at + x.what}><time>{monthDay(x.at)}</time><A href={x.href}>{x.what}</A><span>{i === 2 ? '第三次，会员' : ''}</span></li>)}
        </ul>
      ) : <p>本子上还没有你的名字。最近的一次是 <A href={'/events/' + (coming(w)[0]?.slug ?? '')}>{coming(w)[0]?.title}</A>。</p>}
      <h2>11 月 15 日要表决的事</h2>
      {!ok && <p>会员可以先投，也可以当天来投。</p>}
      {MOTIONS.map((m) => {
        const mine = votes.get(m.id)
        return (
          <section key={m.id} className="lug-motion">
            <h3>{m.title}</h3>
            <p>{m.body}　<span className="soft">{m.by}</span></p>
            {m.options.map((o, i) => (
              <label key={o}>
                {ok && <input type="radio" name={m.id} checked={mine === i} onChange={() => act('lug.vote', { motion: m.id, option: i })} />} {o} <span className="soft">{m.votes[i] + (mine === i ? 1 : 0)} 票</span>
              </label>
            ))}
          </section>
        )
      })}
    </>
  )
}
