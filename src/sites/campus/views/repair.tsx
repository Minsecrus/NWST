import { useEffect, useRef, useState, type FormEvent } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { act, useWorld, worldNow, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText } from '@/world/time'
import { guess, joined, KINDS, mine, same, urgent, WANTS, wantText, type Kind, type Mine, type Request } from '../repair'
import { VENT_TICKET, type Shown } from '../ticket'
import { board } from '../tickets'
import { DAY, dayOf, minOf, workday } from '../util'
import { Radio, Row, Sub, Sure } from './ui'

const TABS: [string, string][] = [['/repair', '全部工单'], ['/repair/new', '我要报修'], ['/repair/mine', '我的报修']]
/** 别人的单和我的单，新的在前 */
const everything = (w: World): (Shown & Partial<Mine>)[] => [...mine(w), ...joined(board(w), w)].sort((a, b) => (a.steps[0][0] < b.steps[0][0] ? 1 : -1))

const ventLines = (t: Shown) => [
  `${t.no}　${t.title}`,
  `报修时间：${t.steps[0][0]}`,
  `状态：${t.state}`,
  `处理意见：${t.reply}`,
]

function List({ list, vent, row }: { list: Shown[]; vent?: Shown; row?: React.RefObject<HTMLTableRowElement | null> }) {
  return (
    <table className="full campus-tickets">
      <thead>
        <tr><th>报修时间</th><th>地点</th><th>故障</th><th>状态</th><th>处理意见</th></tr>
      </thead>
      <tbody>
        {list.map((t) => (
          <tr key={t.no} ref={t === vent ? row : undefined}>
            <td className="num">{t.steps[0][0].slice(5)}</td>
            <td>{t.place}</td>
            <td><A href={`/repair/${t.no}`}>{t.title}</A></td>
            <td>{t.state}</td>
            <td>{t.reply}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function Repair() {
  const { query, go } = useSite()
  const w = useWorld()
  const q = (query.get('q') ?? '').trim()
  const key = q.replace(/\s+/g, '').toLowerCase()
  const all = everything(w)
  const list = key ? all.filter((t) => `${t.no}${t.place}${t.title}${t.text}${t.by}`.replace(/\s+/g, '').toLowerCase().includes(key)) : all
  const vent = list.find((t) => t.no === VENT_TICKET)
  const row = useRef<HTMLTableRowElement>(null)
  const [saw, setSaw] = useState(false)
  useEffect(() => {
    if (!row.current) return setSaw(false)
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setSaw(true), { threshold: 0.6 })
    io.observe(row.current)
    return () => io.disconnect()
  }, [q])
  useTitle('报修工单')
  useSeen('ticket', saw && !!vent)
  usePageShot(
    saw && vent
      ? { title: '报修工单', lines: ventLines(vent), tag: 'ticket' }
      : { title: '报修工单', lines: list.slice(0, 5).map((t) => `${t.steps[0][0].slice(5)}　${t.place}　${t.title}　${t.state}`) },
  )
  const find = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const v = String(new FormData(e.currentTarget).get('q')).trim()
    const no = v.replace(/\s/g, '').toUpperCase()
    if (all.some((t) => t.no === no)) return go('/repair/' + no)
    go(v ? '?q=' + encodeURIComponent(v) : '/repair')
  }
  return (
    <>
      <Sub items={TABS} />
      <form className="campus-find" onSubmit={find} key={q}>
        <label>工单号、地点或故障 <input type="text" name="q" defaultValue={q} spellCheck={false} /></label>
        <button>查询</button>
        {q && <A href="/repair">全部工单</A>}
      </form>
      {list.length ? <List list={list} vent={vent} row={row} /> : <p>没有符合“{q}”的工单。{/^wx/i.test(q) ? '工单号是 WX 加十一位数字。' : ''}</p>}
    </>
  )
}

export function MyRepairs() {
  const w = useWorld()
  const list = mine(w)
  useTitle('我的报修')
  usePageShot({ title: '我的报修', lines: list.slice(0, 6).map((t) => `${t.no}　${t.place}　${t.title}　${t.state}`) })
  return (
    <>
      <Sub items={TABS} />
      {list.length ? <List list={list} /> : <p>您还没有提交过报修。<A href="/repair/new">我要报修</A></p>}
    </>
  )
}

/** 报修能选的地方。教学楼、公寓最常见，放前面 */
const PLACES: [string, string[]][] = [
  ['东区', ['东区学生公寓 9 号楼', ...[1, 2, 3, 4, 5, 6, 7, 8, 10].map((n) => `东区学生公寓 ${n} 号楼`), '第一教学楼', '第二教学楼', '第五教学楼', '东区图书馆', '东区食堂', '东区行政楼', '东区浴室', '东区田径场', '游泳馆', '校医院', '东区道路和绿地']],
  ['中区', [1, 2, 3, 4].map((n) => `中区本科生公寓 ${n} 号楼`).concat('体育馆', '生活服务楼', '中区中心绿地', '中区球场', '中区停车场')],
  ['西区', ['第三教学楼', '物理实验楼', '工科实验楼', '信息楼', '工程训练中心', '西区食堂', '西区田径场', ...Array.from({ length: 12 }, (_, i) => `西区学生公寓 ${i + 1} 号楼`), '西区道路和绿地']],
]
/** 往后三个能上门的日子 */
function slots(clock: number, dorm: boolean) {
  const out: string[] = []
  for (let d = dayOf(clock); out.length < 7 && d < dayOf(clock) + 8; d++) {
    if (!workday(d)) continue
    for (const [name, [a]] of Object.entries(WANTS)) if (d * DAY + a - 40 > clock && (dorm || name !== '晚上')) out.push(`${dateText(d * DAY)} ${name}`)
  }
  return out
}

export function NewRepair() {
  const { query, go } = useSite()
  const w = useWorld()
  const shots = useGame((s) => s.shots)
  const [place, setPlace] = useState(PLACES.flatMap(([, x]) => x).find((x) => x === query.get('place')) ?? '东区学生公寓 9 号楼')
  const [spot, setSpot] = useState(place === '东区学生公寓 9 号楼' ? '412' : '')
  const [kind, setKind] = useState<Kind | ''>('')
  const [text, setText] = useState('')
  const [want, setWant] = useState('尽快')
  const [shot, setShot] = useState('')
  const [err, setErr] = useState('')
  const [dup, setDup] = useState<Shown>()
  useTitle('我要报修')
  usePageShot(null)
  const real = kind || (text ? guess(text) : '')
  const send = (force: boolean) => {
    if (!text.trim()) return setErr('请写明故障现象。')
    if (text.trim().length < 4) return setErr('现象写得太简单，师傅不知道带什么工具。')
    if (!spot.trim() && !/绿地|球场|停车场|田径场/.test(place)) return setErr('请写明具体位置，比如房间号、第几排。')
    const r: Request = { place, spot: spot.trim(), kind: (real || '其他') as Kind, text: text.trim(), want, ...(shot ? { shot } : {}) }
    const hit = same(r, everything(worldNow()))
    if (hit && (!force || hit.no === VENT_TICKET)) return setDup(hit)
    act('campus.repair.new', r)
    go('/repair/' + mine(worldNow())[0].no)
  }
  if (dup) return <Duplicate t={dup} text={text.trim()} onBack={() => setDup(undefined)} onForce={dup.no === VENT_TICKET ? undefined : () => send(true)} />
  return (
    <>
      <Sub items={TABS} />
      <form onSubmit={(e) => (e.preventDefault(), send(false))} onChange={() => setErr('')}>
        <table className="full campus-form">
          <tbody>
            <Row label="地点">
              <select value={place} aria-label="楼宇或场地" onChange={(e) => (setPlace(e.target.value), setSpot(e.target.value === '东区学生公寓 9 号楼' ? '412' : ''), setWant('尽快'))}>
                {PLACES.map(([zone, all]) => <optgroup key={zone} label={zone}>{all.map((x) => <option key={x}>{x}</option>)}</optgroup>)}
              </select>
            </Row>
            <Row label="具体位置"><input type="text" className="wide" value={spot} aria-label="具体位置" onChange={(e) => setSpot(e.target.value)} placeholder="房间号，或者哪一层哪个位置" /></Row>
            <Row label="故障现象"><textarea rows={4} value={text} aria-label="故障现象" onChange={(e) => setText(e.target.value)} /></Row>
            <Row label="分类">
              <select value={real} aria-label="分类" onChange={(e) => setKind(e.target.value as Kind)}>
                <option value="">请选择</option>
                {KINDS.map((k) => <option key={k}>{k}</option>)}
              </select>
              {real === '网络' && <span>　网络故障转网络信息中心受理，也可以直接到<A href="nic.nwst.edu.cn">网信中心</A>报障。</span>}
            </Row>
            {real !== '网络' && (
              <Row label="上门时间">
                {urgent({ kind: (real || '其他') as Kind, text }) ? '漏水、断电一类按急修处理，值班师傅半小时左右到。' : (
                  <select value={want} aria-label="期望上门时间" onChange={(e) => setWant(e.target.value)}>
                    <option>尽快</option>
                    {slots(w.clock, /公寓/.test(place)).map((x) => <option key={x} value={x}>{wantText(x)}</option>)}
                  </select>
                )}
              </Row>
            )}
            {shots.length > 0 && (
              <Row label="附截屏">
                <select value={shot} aria-label="附截屏" onChange={(e) => setShot(e.target.value)}>
                  <option value="">不附</option>
                  {shots.slice(0, 20).map((s) => <option key={s.id} value={s.title}>{s.title}</option>)}
                </select>
              </Row>
            )}
            <Row label="报修人">{ME.name}，{ME.mail}</Row>
          </tbody>
        </table>
        <p className="campus-act"><button>提交</button>{err && <span className="red">{err}</span>}</p>
      </form>
    </>
  )
}

function Duplicate({ t, text, onBack, onForce }: { t: Shown; text: string; onBack: () => void; onForce?: () => void }) {
  const { go } = useSite()
  const [note, setNote] = useState(text)
  return (
    <>
      <Sub items={TABS} />
      <p>该位置已有工单 <A href={`/repair/${t.no}`}>{t.no}</A>，不需要重复提交。</p>
      <table className="full campus-form">
        <tbody>
          <Row label="地点">{t.place}</Row>
          <Row label="故障">{t.title}</Row>
          <Row label="报修时间">{t.steps[0][0]}</Row>
          <Row label="状态">{t.state}{t.reply && `，${t.reply}`}</Row>
          <Row label="补充说明"><textarea rows={3} value={note} aria-label="补充说明" onChange={(e) => setNote(e.target.value)} /></Row>
        </tbody>
      </table>
      <p className="campus-act">
        <button disabled={!note.trim()} onClick={() => (act('campus.repair.join', { no: t.no, title: t.title, text: note.trim() }), go('/repair/' + t.no))}>补充到这张工单</button>
        {onForce && <button onClick={onForce}>不是同一处，另外提交</button>}
        <button onClick={onBack}>返回修改</button>
      </p>
    </>
  )
}

export function Ticket({ no }: { no: string }) {
  const w = useWorld()
  const t = everything(w).find((x) => x.no === no.toUpperCase())
  const vent = t?.no === VENT_TICKET
  useTitle(t ? t.title : '工单不存在')
  useSeen('ticket', vent)
  usePageShot(t ? { title: `报修工单 ${t.no}`, lines: vent ? [...ventLines(t), ...t.steps.slice(1).map((s) => `${s[0]}　${s[1]}：${s[2]}`)] : [t.title, `状态：${t.state}`, `处理意见：${t.reply}`], tag: vent ? 'ticket' : undefined } : null)
  if (!t) return <><Sub items={TABS} /><p>没有这张工单，请核对工单号。</p></>
  return (
    <>
      <Sub items={TABS} />
      <h1>{t.title}</h1>
      <table className="full campus-form">
        <tbody>
          <tr><th>工单号</th><td className="num">{t.no}</td><th>状态</th><td>{t.state}</td></tr>
          <tr><th>地点</th><td>{t.place}</td><th>报修人</th><td>{t.by}</td></tr>
          <tr><th>故障描述</th><td colSpan={3}>{t.text}</td></tr>
          {t.id && t.want && t.want !== '尽快' && <tr><th>上门时间</th><td colSpan={3}>{wantText(t.want)}</td></tr>}
          {t.shot && <tr><th>附件</th><td colSpan={3}>截屏：{t.shot}</td></tr>}
          {t.reply && <tr><th>处理意见</th><td colSpan={3}>{t.reply}</td></tr>}
        </tbody>
      </table>
      {t.id && <Handle t={t as Mine} w={w} />}
      <h2>流转记录</h2>
      <table className="full">
        <tbody>
          {t.steps.map((s, i) => (
            <tr key={i}><td className="num" style={{ whiteSpace: 'nowrap' }}>{s[0]}</td><td style={{ whiteSpace: 'nowrap' }}>{s[1]}</td><td>{s[2]}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

/** 我自己的单子能做的事：催、撤、评 */
function Handle({ t, w }: { t: Mine; w: World }) {
  const [text, setText] = useState('')
  const [score, setScore] = useState<'满意' | '基本满意' | '不满意'>('满意')
  const urged = w.acts.filter((a) => a.k === 'campus.repair.urge' && a.no === t.no)
  const recent = urged.some((a) => w.clock - a.at < 120)
  if (t.state === '已完成' && !t.rated)
    return (
      <form className="campus-act" onSubmit={(e) => (e.preventDefault(), act('campus.repair.rate', { no: t.no, score, text: text.trim() }), setText(''))}>
        <Radio name="score" all={['满意', '基本满意', '不满意']} value={score} onChange={setScore} />
        <input type="text" className="wide" aria-label="评价" value={text} onChange={(e) => setText(e.target.value)} placeholder={score === '不满意' ? '哪里没修好' : '想说的话'} />
        <button disabled={score === '不满意' && !text.trim()}>提交评价</button>
      </form>
    )
  if (t.state === '已完成' || t.state === '已撤销' || t.state === '已转出') return null
  const late = minOf(w.clock) >= 1050 || minOf(w.clock) < 480
  return (
    <p className="campus-act">
      <button disabled={recent} onClick={() => act('campus.repair.urge', { no: t.no })}>催单</button>
      {(t.visit === undefined || w.clock < t.visit) && <Sure label="撤销" ask="撤销后需要重新提交。" yes="撤销" onYes={() => act('campus.repair.cancel', { no: t.no })} />}
      {recent && <span>已经催过。{late ? '值班室早上八点上班后处理。' : ''}</span>}
    </p>
  )
}

