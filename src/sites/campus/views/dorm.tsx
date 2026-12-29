import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, of, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText, stamp } from '@/world/time'
import { BULLETINS } from '../bulletins'
import { FREE_POWER, FREE_WATER, LATE, payments, POWER_PRICE, powerOf, ROOM, trips, usage, waterOf, WATER_PRICE, type Away } from '../dorm'
import { claims, found, SEEK, seeking } from '../lost'
import { DAY, dayOf, dayText, short, soon, yuan } from '../util'
import { Pay } from './card'
import { Radio, Row, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/dorm', '水电'], ['/dorm/leave', '离校与晚归登记'], ['/dorm/lost', '失物招领'], ['/dorm/notice', '公寓公告']]

export function Dorm() {
  const w = useWorld()
  const u = usage(w)
  const paid = payments(w)
  const [amount, setAmount] = useState('20')
  const today = dayOf(w.clock)
  const days = Array.from({ length: 14 }, (_, i) => today - 1 - i)
  useTitle('宿舍水电')
  usePageShot({ title: `${ROOM} 水电`, lines: [`预存余额 ${yuan(u.left)} 元`, `本月用电 ${u.power.toFixed(1)} 度，用水 ${u.water.toFixed(1)} 吨`] })
  return (
    <>
      <Sub items={TABS} />
      <table className="full campus-form">
        <tbody>
          <tr><th>宿舍</th><td>东区 {ROOM}</td><th>预存余额</th><td className="num">{yuan(u.left)} 元</td></tr>
          <tr><th>本月用电</th><td className="num">{u.power.toFixed(1)} 度</td><th>本月用水</th><td className="num">{u.water.toFixed(1)} 吨</td></tr>
        </tbody>
      </table>
      <p style={{ marginTop: 10 }}>每间每月免费用电 {FREE_POWER} 度、用水 {FREE_WATER} 吨，超出部分每度 {POWER_PRICE} 元、每吨 {yuan(WATER_PRICE)} 元，从预存余额里扣。按最近一周的用量，余额还能用 {u.days} 天左右，用完自动断电。</p>
      <p className="campus-act">
        <Radio name="amount" all={['10', '20', '30', '50']} value={amount} onChange={setAmount} />元
        <Pay w={w} amount={+amount} label="从校园卡缴费" onPay={() => act('campus.dorm.pay', { amount: +amount })} />
      </p>
      <h2>缴费记录</h2>
      <table><tbody>{paid.map((p) => <tr key={p.at + p.who}><td className="num">{stamp(p.at)}</td><td>{p.who}</td><td className="r num">{yuan(p.amount)}</td></tr>)}</tbody></table>
      <h2>近两周用量</h2>
      <table>
        <thead><tr><th>日期</th><th className="r">用电（度）</th><th className="r">用水（吨）</th></tr></thead>
        <tbody>{days.map((d) => <tr key={d}><td>{dayText(d)}</td><td className="r num">{powerOf(d).toFixed(2)}</td><td className="r num">{waterOf(d).toFixed(2)}</td></tr>)}</tbody>
      </table>
    </>
  )
}

export function Leave() {
  const w = useWorld()
  const list = trips(w)
  const [kind, setKind] = useState<Away>('留校')
  const [where, setWhere] = useState('')
  const [from, setFrom] = useState('2026-09-25')
  const [to, setTo] = useState('2026-09-27')
  const [err, setErr] = useState('')
  const [why, setWhy] = useState<Record<string, string>>({})
  const said = of(w, 'campus.dorm.late')
  const today = dayOf(w.clock)
  const dates = Array.from({ length: 18 }, (_, i) => dateText((today + i) * DAY))
  useTitle('离校与晚归登记')
  usePageShot({ title: '离校登记', lines: list.length ? list.map((t) => `${t.kind}　${t.where}　${t.from && `${t.from} 至 ${t.to}`}　${t.state}`) : [`${ME.name} 尚未登记中秋假期去向`] })
  const send = () => {
    if (kind !== '留校') {
      if (where.trim().length < 2) return setErr('请写明去哪里。')
      if (to < from) return setErr('返校日期早于离校日期。')
    }
    setErr('')
    act('campus.trip.new', kind === '留校' ? { kind, where: '', from: '', to: '' } : { kind, where: where.trim(), from, to })
    setWhere('')
  }
  const open = list.find((t) => t.state !== '已撤回')
  return (
    <>
      <Sub items={TABS} />
      <h1>离校登记</h1>
      <p>中秋假期 9 月 25 日至 27 日，去向请在 9 月 24 日 18:00 前登记。当天往返的不用登记。已经回过辅导员邮件的，辅导员会代录，不必重复填。</p>
      {list.length > 0 && (
        <table className="full" style={{ marginBottom: 14 }}>
          <thead><tr><th>登记时间</th><th>类别</th><th>去向</th><th>起止</th><th>状态</th><th /></tr></thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.id}><td className="num">{short(t.at)}</td><td>{t.kind}</td><td>{t.where}</td><td className="num">{t.from && `${t.from.slice(5)} 至 ${t.to.slice(5)}`}</td><td>{t.state}{t.by !== '本人' && `，${t.by}`}</td><td>{t.by === '本人' && t.state !== '已撤回' && <Sure label="撤回" ask="" yes="确认撤回" onYes={() => act('campus.trip.undo', { trip: t.id })} />}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {!open && (
        <>
          <table className="full campus-form">
            <tbody>
              <Row label="类别"><Radio name="kind" all={['留校', '离校', '外出过夜']} value={kind} onChange={(v) => (setKind(v), setErr(''))} /></Row>
              {kind !== '留校' && (
                <>
                  <Row label="去向"><input type="text" className="wide" aria-label="去向" value={where} onChange={(e) => (setWhere(e.target.value), setErr(''))} placeholder="城市，乘什么车" /></Row>
                  <Row label="起止">
                    <select aria-label="离校日期" value={from} onChange={(e) => (setFrom(e.target.value), setErr(''))}>{dates.map((d) => <option key={d}>{d}</option>)}</select> 至{' '}
                    <select aria-label="返校日期" value={to} onChange={(e) => (setTo(e.target.value), setErr(''))}>{dates.map((d) => <option key={d}>{d}</option>)}</select>
                  </Row>
                </>
              )}
              <Row label="确认人">{ME.counselor}（辅导员）</Row>
            </tbody>
          </table>
          <p className="campus-act"><button onClick={send}>提交登记</button>{err && <span className="red">{err}</span>}</p>
        </>
      )}
      <h1 style={{ marginTop: 24 }}>晚归记录</h1>
      <p>22:30 以后刷卡进楼记一次晚归。确有原因的可以写个说明，由辅导员查看。</p>
      <table className="full">
        <thead><tr><th>进楼时间</th><th>说明</th></tr></thead>
        <tbody>
          {LATE.filter((l) => l.at <= w.clock).reverse().map((l) => {
            const s = said.find((x) => x.late === l.id)
            const text = why[l.id] ?? ''
            return (
              <tr key={l.id}>
                <td className="num" style={{ whiteSpace: 'nowrap' }}>{stamp(l.at)}</td>
                <td>{s ? <>{s.why}{soon(s.at, s.id, 30, 120) <= w.clock && '（辅导员已阅）'}</> : (
                  <span className="campus-act" style={{ margin: 0 }}>
                    <input type="text" className="wide" aria-label={`${stamp(l.at)} 晚归说明`} value={text} onChange={(e) => setWhy({ ...why, [l.id]: e.target.value })} />
                    <button disabled={text.trim().length < 2} onClick={() => act('campus.dorm.late', { late: l.id, when: l.at, why: text.trim() })}>提交说明</button>
                  </span>
                )}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

export function Lost() {
  const w = useWorld()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState('')
  const [text, setText] = useState('')
  const [post, setPost] = useState({ what: '', where: '', when: '', text: '' })
  const [err, setErr] = useState('')
  const list = found(w).filter((f) => !q || `${f.what}${f.where}${f.keep}`.includes(q))
  const mine = claims(w)
  const seek = seeking(w)
  useTitle('失物招领')
  usePageShot({ title: '失物招领', lines: list.slice(0, 7).map((f) => `${short(f.at)}　${f.what}　${f.where}`) })

  const claim = (id: string, what: string) => {
    act('campus.lost.claim', { item: id, what, text: text.trim() })
    setOpen('')
    setText('')
  }
  const F = (k: keyof typeof post, label: string, hint: string) => <Row label={label}><input type="text" className="wide" aria-label={label} value={post[k]} placeholder={hint} onChange={(e) => (setPost({ ...post, [k]: e.target.value }), setErr(''))} /></Row>
  return (
    <>
      <Sub items={TABS} />
      <div className="campus-find">
        <label>物品或地点 <input type="text" value={q} onChange={(e) => setQ(e.target.value.trim())} /></label>
      </div>
      <table className="full">
        <thead><tr><th>编号</th><th>拾获时间</th><th>物品</th><th>拾获地点</th><th>存放处</th><th /></tr></thead>
        <tbody>
          {list.map((f) => {
            const c = mine.filter((x) => x.item === f.id).at(-1)
            return (
              <tr key={f.id}>
                <td className="num">{f.id}</td><td className="num" style={{ whiteSpace: 'nowrap' }}>{short(f.at)}</td><td>{f.what}</td><td>{f.where}</td><td>{f.keep}</td>
                <td>
                  {c && !(c.state === '描述对不上') ? (
                    <>{c.state}{c.state.startsWith('描述相符') && <> <button onClick={() => act('campus.lost.take', { item: f.id, what: f.what })}>已领回</button></>}</>
                  ) : open === f.id ? (
                    <span className="campus-act" style={{ margin: 0 }}>
                      <input type="text" className="wide" aria-label="说出一个没写出来的特征" placeholder="说一个上面没写的特征" value={text} onChange={(e) => setText(e.target.value)} autoFocus />
                      <button disabled={text.trim().length < 2} onClick={() => claim(f.id, f.what)}>提交</button>
                    </span>
                  ) : (
                    <>{c && '描述对不上 '}<button onClick={() => (setOpen(f.id), setText(''))}>认领</button></>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {!list.length && <p style={{ marginTop: 10 }}>没有登记这样的物品。</p>}
      <p style={{ marginTop: 10 }}>教学楼里拾到的交一层值班室，图书馆交总服务台，保留 30 天。领取时带学生证。</p>
      <h1 style={{ marginTop: 22 }}>寻物登记</h1>
      <table className="full campus-form">
        <tbody>
          {F('what', '丢了什么', '')}
          {F('where', '在哪里丢的', '')}
          {F('when', '什么时候', '大概就行')}
          {F('text', '特征', '')}
        </tbody>
      </table>
      <p className="campus-act">
        <button onClick={() => {
          if (!post.what.trim() || !post.where.trim()) return setErr('请写明丢了什么、在哪里丢的。')
          act('campus.lost.post', { what: post.what.trim(), where: post.where.trim(), when: post.when.trim(), text: post.text.trim() })
          setPost({ what: '', where: '', when: '', text: '' })
        }}>登记</button>
        {err && <span className="red">{err}</span>}
      </p>
      <table className="full">
        <thead><tr><th>登记时间</th><th>物品</th><th>地点</th><th>登记人</th><th>进展</th></tr></thead>
        <tbody>
          {seek.map((s) => <tr key={s.id}><td className="num">{short(s.at)}</td><td>{s.what}{s.text && `，${s.text}`}</td><td>{s.where}{s.when && `，${s.when}`}</td><td>{ME.name}</td><td>{s.state}{s.like.map((f) => <div key={f.id}>{f.id} {f.what}，在{f.keep}</div>)}</td></tr>)}
          {SEEK.filter((s) => s.at <= w.clock).map((s) => <tr key={s.at}><td className="num">{short(s.at)}</td><td>{s.what}</td><td>{s.where}</td><td>{s.who}</td><td /></tr>)}
        </tbody>
      </table>
    </>
  )
}

export function Bulletins({ id }: { id?: string }) {
  const w = useWorld()
  const list = BULLETINS.filter((b) => b.date <= dateText(w.clock))
  const b = id ? list.find((x) => x.id === id) : undefined
  useTitle(b ? b.title : '公寓公告')
  usePageShot(b ? { title: b.title, lines: b.body } : { title: '公寓公告', lines: list.map((x) => `${x.date}　${x.title}`) })
  return (
    <>
      <Sub items={TABS} />
      {b ? (
        <>
          <h1>{b.title}</h1>
          {b.body.map((p) => <p key={p}>{p}</p>)}
          <p>学生工作处公寓管理科　{b.date}</p>
        </>
      ) : id ? <p>这篇公告不存在。</p> : (
        <table className="full"><tbody>{list.map((x) => <tr key={x.id}><td><A href={`/dorm/notice/${x.id}`}>{x.title}</A></td><td className="num" style={{ whiteSpace: 'nowrap' }}>{x.date}</td></tr>)}</tbody></table>
      )}
    </>
  )
}
