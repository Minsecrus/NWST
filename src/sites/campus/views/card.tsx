import { useMemo, useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { act, of, useWorld, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText, stamp } from '@/world/time'
import { account, cannotPay, DOUBLE, limits, SORTS, type Row as Txn } from '../card'
import { card, disputes, REISSUE_FEE } from '../world'
import { DAY, dayNo, dayOf, short, yuan } from '../util'
import { Radio, Row, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/card', '余额与流水'], ['/card/stat', '按月统计'], ['/card/top', '充值'], ['/card/loss', '挂失与补办'], ['/card/limit', '限额'], ['/card/dispute', '交易异议']]
const signed = (n: number) => (n > 0 ? '+' : '') + yuan(n)
const PAGE = 25
const monthOf = (at: number) => dateText(at).slice(0, 7)
const monthName = (m: string) => `${+m.slice(5)} 月`

export function Card() {
  const { query } = useSite()
  const w = useWorld()
  const a = account(w)
  const c = card(w)
  const month = query.get('m') ?? ''
  const sort = query.get('k') ?? ''
  const rows = a.rows.filter((r) => (!month || monthOf(r.at) === month) && (!sort || (sort === '收入' ? r.amount > 0 : r.sort === sort)))
  const page = Math.min(Math.max(1, Number(query.get('n')) || 1), Math.max(1, Math.ceil(rows.length / PAGE)))
  const to = (p: Record<string, string | number>) => {
    const q = new URLSearchParams({ m: month, k: sort, ...Object.fromEntries(Object.entries(p).map(([k, v]) => [k, String(v)])) })
    for (const k of [...q.keys()]) if (!q.get(k)) q.delete(k)
    return '/card' + (q.size ? '?' + q : '')
  }
  const { go } = useSite()
  const [saved, setSaved] = useState(false)
  useTitle('校园卡')
  usePageShot({ title: '校园卡流水', lines: [`卡内余额 ${yuan(a.balance)} 元`, ...rows.slice((page - 1) * PAGE).slice(0, 7).map((r) => `${short(r.at)}　${r.where}　${signed(r.amount)}`)] })
  const months = [...new Set(a.rows.map((r) => monthOf(r.at)))]
  return (
    <>
      <Sub items={TABS} />
      <table className="full campus-form">
        <tbody>
          <tr><th>持卡人</th><td>{ME.name}　{ME.id}</td><th>卡状态</th><td>{c.state}{c.state === '正常' ? '' : <>，<A href="/card/loss">办理</A></>}</td></tr>
          <tr><th>卡内余额</th><td className="num">{yuan(a.balance)} 元</td><th>电子账户</th><td className="num">{yuan(a.deposit)} 元　<A href="/card/top">转入卡内</A></td></tr>
        </tbody>
      </table>
      <div className="campus-find" style={{ marginTop: 14 }}>
        <select value={month} aria-label="月份" onChange={(e) => go(to({ m: e.target.value, n: '' }))}>
          <option value="">全部月份</option>
          {months.map((m) => <option key={m} value={m}>{monthName(m)}</option>)}
        </select>
        <select value={sort} aria-label="类别" onChange={(e) => go(to({ k: e.target.value, n: '' }))}>
          <option value="">全部类别</option>
          {[...SORTS, '收入'].map((s) => <option key={s}>{s}</option>)}
        </select>
        <button onClick={() => (saveFile(w, `校园卡流水_${ME.id}.csv`, ['时间,地点,类别,金额,余额', ...rows.map((r) => [stamp(r.at), r.where, r.sort, yuan(r.amount), yuan(r.balance)].join(','))].join('\n') + '\n', 'campus.nwst.edu.cn'), setSaved(true))}>导出</button>
        {saved && <span>已保存到<A href="下载内容">下载内容</A>。</span>}
      </div>
      <table className="full">
        <thead><tr><th>时间</th><th>地点</th><th>类别</th><th className="r">金额</th><th className="r">余额</th><th /></tr></thead>
        <tbody>
          {rows.slice((page - 1) * PAGE, page * PAGE).map((r) => (
            <tr key={r.id}>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{short(r.at)}</td><td>{r.where}</td><td>{r.sort}</td><td className="r num">{signed(r.amount)}</td><td className="r num">{yuan(r.balance)}</td>
              <td>{r.amount < 0 && (/单车/.test(r.where) ? <A href="/travel/bike">申诉</A> : w.clock - r.at < 30 * DAY && <A href={`/card/dispute?t=${encodeURIComponent(r.id)}`}>异议</A>)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length > PAGE && (
        <p className="campus-act">
          {page > 1 && <A href={to({ n: page - 1 })}>上一页</A>}
          <span>第 {page} 页</span>
          {page * PAGE < rows.length && <A href={to({ n: page + 1 })}>下一页</A>}
        </p>
      )}
      {a.missed.length > 0 && !month && !sort && page === 1 && (
        <>
          <h2>未成功的刷卡</h2>
          <table className="full">
            <tbody>
              {a.missed.slice(0, 12).map((m) => <tr key={m.id}><td className="num" style={{ whiteSpace: 'nowrap' }}>{short(m.at)}</td><td>{m.where}</td><td className="r num">{yuan(-m.amount)}</td><td>{m.why}</td></tr>)}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}

export function CardStat() {
  const w = useWorld()
  const { rows } = account(w)
  const months = [...new Set(rows.map((r) => monthOf(r.at)))].reverse()
  const [month, setMonth] = useState(months.at(-1)!)
  const [hover, setHover] = useState<number>()
  const out = rows.filter((r) => r.amount < 0)
  const sum = (m: string, k?: string) => out.filter((r) => monthOf(r.at) === m && (!k || r.sort === k)).reduce((n, r) => n - r.amount, 0)
  const used = SORTS.filter((k) => months.some((m) => sum(m, k) > 0))
  const first = dayNo(month + '-01')
  const n = month === '2026-08' ? 31 : 30
  const days = Array.from({ length: n }, (_, i) => out.filter((r) => dayOf(r.at) === first + i).reduce((t, r) => t - r.amount, 0))
  const max = Math.max(...days, 1)
  const live = days.filter((d) => d > 0)
  useTitle('按月统计')
  usePageShot({ title: '校园卡按月统计', lines: used.map((k) => `${k}　${months.map((m) => `${monthName(m)} ${yuan(sum(m, k))}`).join('　')}`) })
  return (
    <>
      <Sub items={TABS} />
      <table>
        <thead><tr><th>类别</th>{months.map((m) => <th key={m} className="r">{monthName(m)}</th>)}</tr></thead>
        <tbody>
          {used.map((k) => <tr key={k}><td>{k}</td>{months.map((m) => <td key={m} className="r num">{yuan(sum(m, k))}</td>)}</tr>)}
          <tr><td>合计</td>{months.map((m) => <td key={m} className="r num"><b>{yuan(sum(m))}</b></td>)}</tr>
        </tbody>
      </table>
      <h2>
        {months.length > 1 ? <Radio name="m" all={months.map(monthName)} value={monthName(month)} onChange={(v) => setMonth(months.find((m) => monthName(m) === v)!)} /> : monthName(month)}
        　每天支出，平均 {yuan(live.reduce((a, b) => a + b, 0) / Math.max(1, live.length))} 元
      </h2>
      <svg className="campus-chart campus-days" viewBox="0 0 760 210" role="img" aria-label={`${monthName(month)}每天支出`} onPointerLeave={() => setHover(undefined)}>
        {[0, 0.5, 1].map((k) => <g key={k}><line className={k ? 'g' : 'ax'} x1="34" x2="760" y1={180 - k * 150} y2={180 - k * 150} /><text x="28" y={184 - k * 150} textAnchor="end">{Math.round(max * k)}</text></g>)}
        {days.map((d, i) => (
          <g key={i} onPointerEnter={() => setHover(i)}>
            <rect x={36 + i * 24} y="20" width="23" height="160" fill="transparent" />
            <rect x={40 + i * 24} y={180 - (d / max) * 150} width="15" height={(d / max) * 150} fill={hover === i ? '#c7500a' : '#4b7fb8'} />
            {(i === 0 || (i + 1) % 5 === 0) && <text x={47.5 + i * 24} y="198" textAnchor="middle">{i + 1}</text>}
          </g>
        ))}
        {hover !== undefined && <text x={Math.min(Math.max(47 + hover * 24, 90), 700)} y="13" textAnchor="middle">{`${monthName(month)} ${hover + 1} 日　${yuan(days[hover])} 元`}</text>}
      </svg>
    </>
  )
}

export function CardTop() {
  const w = useWorld()
  const a = account(w)
  const [amount, setAmount] = useState('100')
  const [err, setErr] = useState('')
  const c = card(w)
  useTitle('校园卡充值')
  usePageShot({ title: '校园卡充值', lines: [`卡内余额 ${yuan(a.balance)} 元`, `电子账户 ${yuan(a.deposit)} 元`] })
  const go = () => {
    const n = Number(amount)
    if (!Number.isInteger(n) || n < 10) return setErr('请填 10 元以上的整数。')
    if (n > 500) return setErr('一次最多转入 500 元。')
    if (n > a.deposit) return setErr('电子账户余额不足。')
    setErr('')
    act('campus.card.top', { amount: n })
  }
  const tops = a.rows.filter((r) => r.sort === '充值')
  return (
    <>
      <Sub items={TABS} />
      <p>电子账户是入学时预存的生活费，可以随时转进校园卡，转入后立即可用，不能转回。</p>
      <table className="full campus-form">
        <tbody>
          <Row label="电子账户"><span className="num">{yuan(a.deposit)} 元</span></Row>
          <Row label="卡内余额"><span className="num">{yuan(a.balance)} 元</span></Row>
          <Row label="转入金额">
            <Radio name="amount" all={['50', '100', '200']} value={amount} onChange={(v) => (setAmount(v), setErr(''))} />　
            <input type="text" size={6} aria-label="转入金额" value={amount} inputMode="numeric" onChange={(e) => (setAmount(e.target.value.trim()), setErr(''))} /> 元
          </Row>
        </tbody>
      </table>
      <p className="campus-act"><button disabled={c.state !== '正常'} onClick={go}>转入卡内</button>{c.state !== '正常' && <span>校园卡{c.state}，启用后再充值。</span>}{err && <span className="red">{err}</span>}</p>
      <h2>充值记录</h2>
      <table>
        <tbody>{tops.map((r) => <tr key={r.id}><td className="num">{stamp(r.at)}</td><td>{r.where}</td><td className="r num">{signed(r.amount)}</td></tr>)}</tbody>
      </table>
    </>
  )
}

export function CardLoss() {
  const w = useWorld()
  const c = card(w)
  const a = account(w)
  const [way, setWay] = useState<'到 3 号窗口领取' | '送到公寓值班室'>('到 3 号窗口领取')
  const NAMES: Record<string, string> = { 'campus.card.lose': '挂失', 'campus.card.found': '解除挂失', 'campus.card.reissue': '申请补办', 'campus.card.use': '启用新卡' }
  const log = of(w, 'campus.card.lose', 'campus.card.found', 'campus.card.reissue', 'campus.card.use').reverse()
  useTitle('挂失与补办')
  usePageShot({ title: '校园卡挂失与补办', lines: [`${ME.name}　${ME.id}`, `卡状态：${c.state}`] })
  return (
    <>
      <Sub items={TABS} />
      <table className="full campus-form">
        <tbody>
          <Row label="卡号"><span className="num">{ME.id.slice(2)}{String(c.serial).padStart(2, '0')}</span></Row>
          <Row label="卡状态">{c.state}{c.since !== undefined && c.state === '已挂失' ? `，${stamp(c.since)} 起停用` : ''}</Row>
          <Row label="卡内余额"><span className="num">{yuan(a.balance)} 元</span></Row>
        </tbody>
      </table>
      {c.state === '正常' && (
        <>
          <p style={{ marginTop: 12 }}>挂失后立即停用，刷卡消费、门禁、图书馆借书和场馆预约都用不了。挂失前被刷走的钱不能追回。找到了可以自己解除。</p>
          <Sure label="挂失" ask="挂失后这张卡马上停用。" yes="确认挂失" onYes={() => act('campus.card.lose', { note: '' })} />
        </>
      )}
      {c.state === '已挂失' && (
        <>
          <p style={{ marginTop: 12 }}>找到卡的，解除挂失就能继续用。找不到的办补卡，工本费 {REISSUE_FEE} 元从卡内余额扣，办公时间内大约四十分钟制好，旧卡作废，余额转入新卡。</p>
          <p className="campus-act"><button onClick={() => act('campus.card.found', { note: '' })}>解除挂失</button></p>
          <p className="campus-act">
            <Radio name="way" all={['到 3 号窗口领取', '送到公寓值班室']} value={way} onChange={setWay} />
            {a.balance < REISSUE_FEE ? <span className="red">余额不足 {REISSUE_FEE} 元，请到学生事务大厅 3 号窗口办理。</span> : <Sure label="申请补办" ask={`扣工本费 ${REISSUE_FEE} 元，旧卡作废，不能再解除挂失。`} yes="确认补办" onYes={() => act('campus.card.reissue', { way })} />}
          </p>
        </>
      )}
      {c.state === '制卡中' && <p style={{ marginTop: 12 }}>补办申请已受理，新卡预计 {stamp(c.ready!)} 制好，{c.way === '送到公寓值班室' ? '会送到东区 9 号楼值班室' : '到东区行政楼一层学生事务大厅 3 号窗口领取'}。制好以后发邮件通知。</p>}
      {c.state === '待启用' && (
        <>
          <p style={{ marginTop: 12 }}>新卡已制好，在{c.way === '送到公寓值班室' ? '东区 9 号楼值班室' : '学生事务大厅 3 号窗口'}。拿到以后点启用。</p>
          <button onClick={() => act('campus.card.use', { note: '' })}>启用新卡</button>
        </>
      )}
      {log.length > 0 && (
        <>
          <h2>办理记录</h2>
          <table><tbody>{log.map((x) => <tr key={x.id}><td className="num">{stamp(x.at)}</td><td>{NAMES[x.k]}</td></tr>)}</tbody></table>
        </>
      )}
    </>
  )
}

export function CardLimit() {
  const w = useWorld()
  const now = limits(w)
  const [once, setOnce] = useState(String(now.once))
  const [day, setDay] = useState(String(now.day))
  const [msg, setMsg] = useState('')
  useTitle('消费限额')
  usePageShot({ title: '校园卡消费限额', lines: [`单笔 ${now.once} 元`, `每日 ${now.day} 元`] })
  const save = () => {
    const [a, b] = [Number(once), Number(day)]
    if (![a, b].every((x) => Number.isInteger(x) && x >= 1)) return setMsg('请填整数。')
    if (a > 500 || b > 1000) return setMsg('单笔不超过 500 元，每日不超过 1000 元。')
    if (a > b) return setMsg('单笔限额不能大于每日限额。')
    act('campus.card.limit', { once: a, day: b })
    setMsg('已生效。')
  }
  return (
    <>
      <Sub items={TABS} />
      <p>超出限额的刷卡会被终端拒绝。卡丢了还没来得及挂失的时候，限额能少损失一些。</p>
      <form onSubmit={(e) => (e.preventDefault(), save())}>
        <table className="full campus-form">
          <tbody>
            <Row label="单笔限额"><input type="text" size={6} aria-label="单笔限额" value={once} inputMode="numeric" onChange={(e) => (setOnce(e.target.value.trim()), setMsg(''))} /> 元</Row>
            <Row label="每日限额"><input type="text" size={6} aria-label="每日限额" value={day} inputMode="numeric" onChange={(e) => (setDay(e.target.value.trim()), setMsg(''))} /> 元</Row>
          </tbody>
        </table>
        <p className="campus-act"><button>保存</button>{msg && <span className={msg === '已生效。' ? undefined : 'red'}>{msg}</span>}</p>
      </form>
    </>
  )
}

export function CardDispute() {
  const { query, go } = useSite()
  const w = useWorld()
  const { rows } = account(w)
  const done = disputes(w)
  const t: Txn | undefined = rows.find((r) => r.id === query.get('t'))
  const old = t && done.find((d) => d.txn === t.id)
  const [why, setWhy] = useState('重复扣款')
  const [text, setText] = useState('')
  useTitle('交易异议')
  usePageShot({ title: '校园卡交易异议', lines: done.length ? done.map((d) => `${stamp(d.when)}　${d.where}　${yuan(Math.abs(d.amount))}　${d.open ? '核对中' : d.reply}`) : ['没有异议记录'] })
  return (
    <>
      <Sub items={TABS} />
      {t && !old && (
        <>
          <table className="full campus-form">
            <tbody>
              <Row label="交易时间"><span className="num">{stamp(t.at)}</span></Row>
              <Row label="地点">{t.where}</Row>
              <Row label="金额"><span className="num">{yuan(-t.amount)} 元</span></Row>
              <Row label="异议原因"><Radio name="why" all={['重复扣款', '金额不对', '不是本人刷卡']} value={why} onChange={setWhy} /></Row>
              <Row label="说明"><textarea rows={3} aria-label="说明" value={text} onChange={(e) => setText(e.target.value)} /></Row>
            </tbody>
          </table>
          <p className="campus-act">
            <button onClick={() => (act('campus.card.dispute', { txn: t.id, when: t.at, where: t.where, amount: -t.amount, why: why + (text.trim() ? '。' + text.trim() : ''), good: t.id === DOUBLE || rows.find((r) => r.id === DOUBLE)?.at === t.at + 1 }), go('/card/dispute'))}>提交</button>
            {why === '不是本人刷卡' && <span>怀疑卡丢了的，请先<A href="/card/loss">挂失</A>。</span>}
          </p>
        </>
      )}
      {old && <p>这笔交易已经提交过异议。</p>}
      {!t && !done.length && <p>在<A href="/card">流水</A>里找到有疑问的那一笔，点“异议”。30 天以内的交易可以提交，工作日半天左右有结果，多扣的钱退回卡内。</p>}
      {done.length > 0 && (
        <table className="full" style={{ marginTop: t && !old ? 20 : 0 }}>
          <thead><tr><th>交易</th><th>原因</th><th>处理结果</th></tr></thead>
          <tbody>
            {[...done].reverse().map((d) => <tr key={d.id}><td>{stamp(d.when)}<br />{d.where}　{yuan(Math.abs(d.amount))} 元</td><td>{d.why}</td><td>{d.open ? `核对中，预计 ${short(d.done)} 前答复` : d.reply}</td></tr>)}
          </tbody>
        </table>
      )}
    </>
  )
}

/** 付款按钮：先查余额、限额和挂失 */
export function Pay({ w, amount, label, onPay, disabled }: { w: World; amount: number; label: string; onPay: () => void; disabled?: boolean }) {
  const bad = useMemo(() => cannotPay(w, amount), [w, amount])
  return (
    <>
      <button type="button" disabled={disabled || !!bad} onClick={onPay}>{label}</button>
      {bad && <span className="red">{bad}{/余额/.test(bad) ? <> <A href="/card/top">充值</A></> : /挂失/.test(bad) ? <> <A href="/card/loss">挂失与补办</A></> : <> <A href="/card/limit">限额</A></>}</span>}
    </>
  )
}
