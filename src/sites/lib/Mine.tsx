import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { cardOk } from '@/sites/campus/world'
import { saveFile } from '@/world/files'
import { act, of, useWorld, type World } from '@/world/ledger'
import { BOOKS, byId } from './books'
import { TOP } from './clc'
import { TALKS } from './data'
import { Rich, Sub, Sure, at, clock, date, dayText } from './parts'
import { hours } from './floors'
import { holding } from './status'
import {
  PIGEON, RULE, askAt, banned, buyNow, buying, cleared, dayOf, fees, history, holds, isLate, joined, lateDays, lists, loans, paper, paperNow, prefs, renewBar, barred, reply, rooms, seatText, sittings, stackAnswer, stackAt, stackForm, stackOff, strikes, yuan,
  type Hold, type Loan, type Prefs, type Sitting,
} from './world'

const SUB: [string, string][] = [['/mine', '借阅'], ['/mine/seat', '座位与研讨间'], ['/mine/apply', '我的申请'], ['/mine/list', '书单'], ['/mine/history', '借阅历史'], ['/mine/pref', '提醒与偏好']]

const title = (book: string, text: string) => (byId.has(book) ? <A href={`/book/${book}`}>{text}</A> : text)

function LoanRow({ l, w }: { l: Loan; w: World }) {
  const [why, setWhy] = useState('')
  const late = isLate(l, w.clock)
  const no = renewBar(l, w)
  const more = l.days === RULE.short ? RULE.short : RULE.more
  const renew = () => {
    const stop = barred(w)
    setWhy(stop ?? '')
    if (!stop) act('lib.renew', { loan: l.id, title: l.title })
  }
  return (
    <tr>
      <td>{title(l.book, l.title)}</td>
      <td className="num lib-nw">{l.call}</td>
      <td className="num lib-nw">{date(l.from)}</td>
      <td className="num lib-nw">{late ? <span className="red">{date(l.due)}　已逾期 {lateDays(l, w.clock)} 天</span> : date(l.due)}</td>
      <td>
        {no ?? <button onClick={renew}>续借 {more} 天</button>}{' '}
        <Sure label="还书" ask="还书箱在东图正门和东区 9 号楼一楼，全天可投。投入后点“已投入”，归还日期按此刻计算。" yes="已投入" onYes={() => act('lib.return', { loan: l.id, title: l.title })} />
        {why && <div className="red">{why}</div>}
      </td>
    </tr>
  )
}

function HoldRow({ h, w }: { h: Hold; w: World }) {
  const open = hours(dayOf(w.clock))
  const now = w.clock - dayOf(w.clock) * 1440
  const inside = now >= open[0] && now < open[1]
  const { a } = h
  return (
    <tr>
      <td>{title(a.book, a.title)}</td>
      <td className="num lib-nw">{a.call}</td>
      <td>
        {h.state === '已到预约架' ? `预约架 ${PIGEON}，保留到 ${at(h.keep)}` : a.way === 'fetch' ? `馆员取书中，预计 ${at(a.ready, w.clock)} 前备好` : a.way === 'ill' ? `外馆寄送中，预计 ${dayText(dayOf(a.ready))}到馆` : '排队等候，还回后通知'}
      </td>
      <td>
        {h.state === '已到预约架' &&
          (inside ? (
            <Sure label="取书并借出" ask={`请从预约架 ${PIGEON}取下图书，核对书后条码为 ${a.copy}。`} yes="条码一致，借出" onYes={() => act('lib.take', { hold: h.id, book: a.book, copy: a.copy, title: a.title, call: a.call, days: a.days })} />
          ) : (
            `${clock(open[0])} 开馆后办理`
          ))}{' '}
        <Sure label="取消" ask="确定取消吗？" yes="确定" onYes={() => act('lib.unhold', { hold: h.id })} />
      </td>
    </tr>
  )
}

function Borrowed() {
  const w = useWorld()
  const list = loans(w)
  const hold = holds(w).filter((h) => h.live)
  const owe = fees(w).filter((x) => !x.paid)
  const paid = fees(w).filter((x) => x.paid)
  const box = of(w, 'lib.return').filter((a) => a.at <= w.clock && w.clock < cleared(a.at))
  const sum = owe.reduce((s, x) => s + x.amount, 0)
  useTitle('我的图书馆')
  usePageShot({ title: '我的图书馆　在借图书', lines: list.slice(0, 5).map((l) => `${l.title}　${l.call}　应还 ${date(l.due)}`) })
  return (
    <>
      {owe.length > 0 && (
        <>
          <h1>待缴费用</h1>
          <table className="lib-list">
            <tbody>{owe.map((x) => <tr key={x.id}><td>{x.what}</td><td className="num">{yuan(x.amount)} 元</td></tr>)}</tbody>
          </table>
          {cardOk(w) ? (
            <p className="lib-act"><Sure label={`从校园卡缴纳 ${yuan(sum)} 元`} ask={`将从校园卡扣款 ${yuan(sum)} 元。`} yes="确认缴纳" onYes={() => act('lib.pay', { fees: owe.map((x) => x.id), amount: Number(yuan(sum)) })} /></p>
          ) : (
            <p>校园卡已停用，不能扣款。<A href="campus.nwst.edu.cn/card">去办理</A></p>
          )}
        </>
      )}
      <h1>在借图书</h1>
      {list.length ? (
        <table className="full">
          <thead><tr><th>题名</th><th>索书号</th><th>借出</th><th>应还</th><th>办理</th></tr></thead>
          <tbody>{list.map((l) => <LoanRow key={l.id} l={l} w={w} />)}</tbody>
        </table>
      ) : (
        <p>没有在借的图书。</p>
      )}
      {box.map((a) => <p key={a.id}>《{a.title}》已投入还书箱，{at(cleared(a.at), w.clock)} 开箱清点后归还入账。</p>)}
      {hold.length > 0 && (
        <>
          <h1 className="lib-next">委托取书与预约</h1>
          <table className="full">
            <thead><tr><th>题名</th><th>索书号</th><th>状态</th><th>办理</th></tr></thead>
            <tbody>{hold.map((h) => <HoldRow key={h.id} h={h} w={w} />)}</tbody>
          </table>
        </>
      )}
      {paid.length > 0 && (
        <>
          <h1 className="lib-next">缴费记录</h1>
          <table className="lib-list">
            <tbody>{paid.map((x) => <tr key={x.id}><td className="num">{date(x.paid!)}</td><td>{x.what}</td><td className="num">{yuan(x.amount)} 元</td></tr>)}</tbody>
          </table>
        </>
      )}
    </>
  )
}

function SeatOps({ s, w }: { s: Sitting; w: World }) {
  const go = (what: 'in' | 'away' | 'back' | 'off') => () => act('lib.seat.do', { ref: s.id, what })
  if (s.state === '已预约')
    return (
      <>
        {w.clock >= s.from - 15 ? <Sure label="签到" ask="请在到达座位后签到。" yes="已到座位" onYes={go('in')} /> : `${at(s.from - 15, w.clock)} 起可以签到`}{' '}
        <Sure label="取消预约" ask="确定取消吗？" yes="确定" onYes={go('off')} />
      </>
    )
  return (
    <>
      {s.state === '使用中' ? <button onClick={go('away')}>暂离</button> : <button onClick={go('back')}>回到座位</button>}{' '}
      <Sure label="离馆释放" ask="座位将释放给其他读者。" yes="确定" onYes={go('off')} />
    </>
  )
}
const span = (from: number, to: number) => `${at(from)}–${clock(to)}`

export function SeatsNow() {
  const w = useWorld()
  const live = sittings(w, w.clock).filter((s) => s.live)
  if (!live.length) return null
  return (
    <table className="full">
      <thead><tr><th>座位</th><th>时段</th><th>状态</th><th>办理</th></tr></thead>
      <tbody>
        {live.map((s) => (
          <tr key={s.id}>
            <td><A href={`/seat?s=${s.seat}&from=${s.from}&to=${s.to}`}>{seatText(s.seat)}</A></td>
            <td className="num lib-nw">{span(s.from, s.to)}</td>
            <td>{s.state === '暂离' ? `暂离，请在 ${clock(s.until!)} 前回来` : s.state === '已预约' ? `已预约，${clock(s.from + RULE.checkin)} 前签到` : s.state}</td>
            <td><SeatOps s={s} w={w} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function RoomsNow() {
  const w = useWorld()
  const live = rooms(w, w.clock).filter((r) => r.live)
  if (!live.length) return null
  return (
    <table className="full">
      <thead><tr><th>研讨间</th><th>时段</th><th>同伴</th><th>状态</th><th>办理</th></tr></thead>
      <tbody>
        {live.map(({ id, a, state }) => (
          <tr key={id}>
            <td className="num">{a.room}</td>
            <td className="num lib-nw">{span(a.from, a.to)}</td>
            <td>{a.mates.map((m) => `${m.name}${m.ok !== null && m.ok <= w.clock ? '' : '（未确认）'}`).join('、')}</td>
            <td>{state === '待同伴确认' ? `待同伴确认，${at(a.from - 30, w.clock)} 截止` : state}</td>
            <td>
              {state === '已成团' && w.clock >= a.from - 15 && <Sure label="签到" ask="请在到达研讨间后签到。" yes="已到" onYes={() => act('lib.room.do', { ref: id, what: 'in' })} />}{' '}
              <Sure label={state === '使用中' ? '提前结束' : '取消预约'} ask="确定吗？" yes="确定" onYes={() => act('lib.room.do', { ref: id, what: 'off' })} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Places() {
  const w = useWorld()
  const seats = sittings(w, w.clock)
  const past = [
    ...seats.filter((s) => !s.live).map((s) => ({ id: s.id, from: s.from, where: seatText(s.seat), when: span(s.from, s.to), state: s.state })),
    ...rooms(w, w.clock).filter((r) => !r.live).map((r) => ({ id: r.id, from: r.a.from, where: `研讨间 ${r.a.room}`, when: span(r.a.from, r.a.to), state: r.state })),
  ].sort((a, b) => b.from - a.from)
  const bad = strikes(w).filter((s) => s.at > w.clock - 30 * 1440)
  const till = banned(w)
  const none = !seats.some((s) => s.live) && !rooms(w, w.clock).some((r) => r.live)
  useTitle('座位与研讨间 - 我的图书馆')
  usePageShot({ title: '我的座位与研讨间', lines: [...seats.filter((s) => s.live).map((s) => `${seatText(s.seat)}　${span(s.from, s.to)}　${s.state}`), ...past.slice(0, 4).map((p) => `${p.where}　${p.when}　${p.state}`)] })
  return (
    <>
      <h1>当前预约</h1>
      {none ? <p>没有正在进行的预约。<A href="/seat">预约座位</A>　<A href="/room">预约研讨间</A></p> : <><SeatsNow /><RoomsNow /></>}
      {bad.length > 0 && (
        <>
          <h1 className="lib-next">近 30 天违约</h1>
          {till && <p className="red">已满 {RULE.strikes} 次，{at(till)} 前暂停预约。</p>}
          <table className="lib-list"><tbody>{bad.map((s) => <tr key={s.id}><td className="num">{at(s.at)}</td><td>{s.what}</td></tr>)}</tbody></table>
        </>
      )}
      {past.length > 0 && (
        <>
          <h1 className="lib-next">以往预约</h1>
          <table className="lib-list"><tbody>{past.map((p) => <tr key={p.id}><td>{p.where}</td><td className="num">{p.when}</td><td>{p.state}</td></tr>)}</tbody></table>
        </>
      )}
    </>
  )
}

function Applied() {
  const w = useWorld()
  const buys = of(w, 'lib.buy').reverse()
  const papers = of(w, 'lib.paper').reverse()
  const stacks = of(w, 'lib.stack').reverse()
  const asks = of(w, 'lib.ask').reverse()
  const talks = joined(w)
  useTitle('我的申请 - 我的图书馆')
  usePageShot({ title: '我的申请', lines: [...stacks.map((a) => `调阅　${a.title}　${stackOff(w, a) ? '已撤回' : w.clock < stackAt(a) ? '待答复' : '待教师签字'}`), ...buys.map((a) => `荐购　${a.title}　${buyNow(a, w.clock)?.state ?? '已提交'}`)].slice(0, 6) })
  if (![buys, papers, stacks, asks, talks].some((x) => x.length)) return <><h1>我的申请</h1><p>没有申请记录。可以<A href="/service/buy">荐购图书</A>、<A href="/service/ill">从外馆借书</A>、<A href="/service/talk">报名讲座</A>，或者<A href="/service/ask">咨询馆员</A>。</p></>
  return (
    <>
      {stacks.length > 0 && <h1>密集书库调阅</h1>}
      {stacks.map((a) => {
        const off = stackOff(w, a)
        const told = w.clock >= stackAt(a)
        return (
          <section key={a.id} className="lib-case">
            <p>{title(a.book, a.title)}　{a.call}　{at(a.at)} 提交　{off ? '已撤回' : told ? '待教师签字' : '已提交，待典藏部答复'}</p>
            {told && !off && stackAnswer(a).split('\n\n').map((p) => <p key={p}>{p}</p>)}
            {!off && (
              <p className="lib-act">
                {told && <button onClick={() => saveFile(w, `调阅单-${a.title}.txt`, stackForm(a), 'lib.nwst.edu.cn')}>下载调阅单</button>}
                <Sure label="撤回" ask="确定撤回吗？" yes="确定" onYes={() => act('lib.stack.off', { ref: a.id })} />
              </p>
            )}
          </section>
        )
      })}
      {talks.length > 0 && (
        <>
          <h1 className="lib-next">讲座报名</h1>
          <table className="lib-list">
            <tbody>
              {talks.map(({ a, in: ok }) => (
                <tr key={a.id}><td><A href={`/service/talk/${a.talk}`}>{a.title}</A></td><td>{at(a.when)}</td><td>{ok <= w.clock ? (w.clock > a.when + 60 * (TALKS.find((t) => t.id === a.talk)?.hours ?? 1) ? '已结束' : '已报名') : `候补第 ${a.wait} 位`}</td></tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      {buys.length > 0 && (
        <>
          <h1 className="lib-next">荐购</h1>
          <table className="full">
            <thead><tr><th>题名</th><th>提交</th><th>状态</th><th>答复</th></tr></thead>
            <tbody>
              {buys.map((a) => {
                const s = buyNow(a, w.clock)
                return <tr key={a.id}><td>{a.title}</td><td className="num lib-nw">{date(a.at)}</td><td className="lib-nw">{s?.state ?? '已提交'}</td><td>{s?.text ?? `采编部将在 ${at(buying(a)[0].at, w.clock)} 前受理。`}</td></tr>
              })}
            </tbody>
          </table>
        </>
      )}
      {papers.length > 0 && (
        <>
          <h1 className="lib-next">文献传递</h1>
          <table className="full">
            <thead><tr><th>篇名</th><th>提交</th><th>状态</th><th>答复</th></tr></thead>
            <tbody>
              {papers.map((a) => {
                const s = paperNow(w, a)
                return (
                  <tr key={a.id}>
                    <td>{a.title}</td>
                    <td className="num lib-nw">{date(a.at)}</td>
                    <td className="lib-nw">{s?.state ?? '已提交'}</td>
                    <td>{s?.text ?? `馆员将在 ${at(paper(a)[0].at, w.clock)} 前受理。`}{s?.state === '可领取' && <> <Sure label="领取" ask="请到总服务台报篇名领取复印件。" yes="已领取" onYes={() => act('lib.paper.take', { ref: a.id })} /></>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}
      {asks.length > 0 && <h1 className="lib-next">咨询</h1>}
      {asks.map((a) => (
        <section key={a.id} className="lib-case">
          <p>{at(a.at)}　{a.topic}：{a.text}</p>
          {w.clock >= askAt(a) ? reply(`${a.topic} ${a.text}`).body.split('\n\n').map((p) => <p key={p}><Rich text={p} /></p>) : <p>待答复。咨询台工作日 8:00–12:00、14:00–17:30 回复。</p>}
        </section>
      ))}
    </>
  )
}

function Lists() {
  const w = useWorld()
  const all = [...lists(w)]
  useTitle('书单 - 我的图书馆')
  usePageShot({ title: '我的书单', lines: all.flatMap(([n, rows]) => [n, ...rows.map((x) => `${x.title}　${x.call}`)]).slice(0, 7) })
  if (!all.length) return <><h1>书单</h1><p>还没有书单。在图书页面点“加入书单”。</p></>
  return all.map(([name, rows]) => (
    <section key={name} className="lib-case">
      <h1>{name}</h1>
      {rows.length > 0 ? (
        <table className="full">
          <thead><tr><th>题名</th><th>作者</th><th>索书号</th><th>馆藏状态</th><th>办理</th></tr></thead>
          <tbody>
            {rows.map((x) => {
              const b = byId.get(x.book)
              return (
                <tr key={x.book}>
                  <td>{title(x.book, x.title)}</td><td>{x.by}</td><td className="num lib-nw">{x.call}</td><td className="lib-nw">{b && holding(b, w)}</td>
                  <td><button onClick={() => act('lib.list', { list: name, book: x.book, title: x.title, by: x.by, call: x.call, on: false })}>移出</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ) : (
        <p>空的。</p>
      )}
      <p className="lib-act">
        {rows.length > 0 && <button onClick={() => saveFile(w, `${name}.txt`, [...rows].sort((a, b) => (a.call < b.call ? -1 : 1)).map((x) => `${x.call.padEnd(26)}${x.title}　${x.by}`).join('\n') + '\n', 'lib.nwst.edu.cn')}>按索书号导出</button>}
        <Sure label="删除书单" ask={`删除“${name}”？`} yes="删除" onYes={() => act('lib.unlist', { list: name })} />
      </p>
    </section>
  ))
}

function Past() {
  const w = useWorld()
  const on = prefs(w).keepHistory
  const rows = on ? history(w) : []
  useTitle('借阅历史 - 我的图书馆')
  usePageShot({ title: '借阅历史', lines: rows.slice(0, 6).map((l) => `${l.title}　${date(l.from)} 至 ${date(l.back!)}`) })
  return (
    <>
      <h1>借阅历史</h1>
      {!on ? <p>您已选择不保留借阅历史，可在<A href="/mine/pref">提醒与偏好</A>中修改。</p> : (
        <table className="full">
          <thead><tr><th>题名</th><th>索书号</th><th>借出</th><th>归还</th></tr></thead>
          <tbody>{rows.map((l) => <tr key={l.id}><td>{title(l.book, l.title)}</td><td className="num lib-nw">{l.call}</td><td className="num lib-nw">{date(l.from)}</td><td className="num lib-nw">{date(l.back!)}</td></tr>)}</tbody>
        </table>
      )}
    </>
  )
}

export const newsOf = (classes: string[]) => BOOKS.filter((b) => b.added && classes.includes(b.clc[0])).map((b) => `${b.title}　${b.author}　${b.publisher}　${b.call}`)

function Pref() {
  const w = useWorld()
  const now = prefs(w)
  const [p, set] = useState<Prefs>(now)
  const [saved, setSaved] = useState(false)
  useTitle('提醒与偏好 - 我的图书馆')
  usePageShot(null)
  const edit = (x: Partial<Prefs>) => (set({ ...p, ...x }), setSaved(false))
  const letters = TOP.filter((t) => BOOKS.some((b) => b.clc.startsWith(t.code)))
  return (
    <form onSubmit={(e) => (e.preventDefault(), act('lib.pref', { ...p, news: newsOf(p.classes) }), setSaved(true))}>
      <h1>提醒与偏好</h1>
      <table className="lib-fill">
        <tbody>
          <tr><th>到期提醒</th><td><select aria-label="到期提醒" value={p.remind} onChange={(e) => edit({ remind: Number(e.target.value) as Prefs['remind'] })}><option value={1}>提前 1 天</option><option value={3}>提前 3 天</option><option value={7}>提前 7 天</option></select>　到期当天和逾期后仍会各提醒一次，发到校内邮箱。</td></tr>
          <tr><th>借阅历史</th><td><label><input type="checkbox" checked={p.keepHistory} onChange={(e) => edit({ keepHistory: e.target.checked })} /> 保留。取消后，已有的历史一并清除</label></td></tr>
          <tr><th>新书通报</th><td className="lib-ticks">{letters.map((t) => <label key={t.code}><input type="checkbox" checked={p.classes.includes(t.code)} onChange={(e) => edit({ classes: e.target.checked ? [...p.classes, t.code] : p.classes.filter((c) => c !== t.code) })} /> {t.code} {t.name.split(/[、（]/)[0]}</label>)}</td></tr>
        </tbody>
      </table>
      <p className="lib-act"><button>保存</button>{saved && <span>已保存。</span>}</p>
    </form>
  )
}

export function Mine({ page }: { page: string }) {
  const Body = { '': Borrowed, seat: Places, apply: Applied, list: Lists, history: Past, pref: Pref }[page]
  return <><Sub items={SUB} />{Body ? <Body /> : <p>您访问的页面不存在。</p>}</>
}
