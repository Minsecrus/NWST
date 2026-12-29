import { useState } from 'react'
import { LAB } from '@/kernel/facts'
import { useGame } from '@/kernel/store'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Pager, Side } from '@/sites/www/parts'
import { Blocks, Rich, plain, textOf } from '@/sites/www/rich'
import { Legacy } from '@/ui/legacy'
import { ME } from '@/world/me'
import { clockOf } from '@/world/time'
import { APS_GONE, APS_MID, APS_REST, subnetOf, SUBNETS } from './data'
import { Diag } from './diag'
import { HELP, type Help } from './help'
import { NOTICES } from './notices'
import { Self } from './self'
import { EVENTS, nowOf, PLANS, SERVICES } from './status'
import '@/sites/www/www.css'
import './nic.css'

const NAV = [
  { href: '/notice', label: '通知公告', match: (p: string) => p === '/' || p.startsWith('/notice') },
  { href: '/self', label: '自助服务', match: (p: string) => p.startsWith('/self') },
  { href: '/status', label: '服务状态' },
  { href: '/diag', label: '在线诊断' },
  { href: '/subnets', label: '校内子网' },
  { href: '/ap', label: '室外 AP' },
  { href: '/help', label: '使用帮助', match: (p: string) => p.startsWith('/help') },
]

const PAGE = 12
function List() {
  const { query } = useSite()
  const clock = useGame((s) => s.clock)
  const all = NOTICES.filter((n) => clockOf(n.at) <= clock)
  const last = Math.max(1, Math.ceil(all.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = all.slice((page - 1) * PAGE, page * PAGE)
  useTitle('通知公告')
  usePageShot({ title: '网络信息中心 通知公告', lines: rows.slice(0, 8).map((n) => `${n.at.slice(0, 10)}　${n.title}`) })
  return (
    <>
      <ul className="nic-list">
        {rows.map((n) => <li key={n.id}><A href={`/notice/${n.id}`}>{n.title}</A><time>{n.at.slice(0, 10)}</time></li>)}
      </ul>
      <Pager page={page} last={last} href={(p) => (p > 1 ? `/notice?p=${p}` : '/notice')} />
    </>
  )
}

function Article({ id }: { id: string }) {
  const clock = useGame((s) => s.clock)
  const n = NOTICES.find((x) => x.id === id && clockOf(x.at) <= clock)
  useTitle(n?.title ?? '找不到页面')
  usePageShot(n ? { title: n.title, lines: [n.at.slice(0, 10), ...n.body.map(plain)] } : null)
  if (!n) return <p>该公告不存在或已撤下。</p>
  return (
    <article className="nic-article">
      <h1>{n.title}</h1>
      <time>{n.at.slice(0, 10)}</time>
      {n.body.map((p) => <p key={p}><Rich text={p} /></p>)}
    </article>
  )
}

function Status() {
  const clock = useGame((s) => s.clock)
  const past = EVENTS.filter((e) => clockOf(e.from) <= clock)
  const plans = PLANS.filter((p) => clockOf(p.to) > clock)
  useTitle('服务状态')
  usePageShot({ title: '服务状态', lines: SERVICES.map((s) => `${s}　${nowOf(s, clock)?.state ?? '正常'}`) })
  return (
    <>
      <h1>服务状态</h1>
      <table className="nic-state">
        <tbody>
          {SERVICES.map((s) => {
            const e = nowOf(s, clock)
            return <tr key={s}><th>{s}</th><td className={e ? 'red' : undefined}>{e?.state ?? '正常'}</td></tr>
          })}
        </tbody>
      </table>
      <h1 className="www-next">维护计划</h1>
      <table className="full nic-devs">
        <tbody>{plans.map((p) => <tr key={p.from}><td className="num">{p.from.slice(5)} 至 {p.to.slice(p.to.slice(0, 10) === p.from.slice(0, 10) ? 11 : 5)}</td><td>{p.service}</td><td className="nic-wrap">{p.text}</td></tr>)}</tbody>
      </table>
      <h1 className="www-next">近期故障</h1>
      <table className="full nic-devs">
        <tbody>
          {past.map((e) => (
            <tr key={e.from}><td className="num">{e.from.slice(5)} 至 {clockOf(e.to) <= clock ? e.to.slice(e.to.slice(0, 10) === e.from.slice(0, 10) ? 11 : 5) : ''}</td><td>{e.service}</td><td>{e.state}</td><td className="nic-wrap">{clockOf(e.to) <= clock ? e.text : '正在处理'}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function Subnets() {
  const { query, go } = useSite()
  const ip = (query.get('ip') ?? '').trim()
  const [text, setText] = useState(ip)
  const ok = /^\d+(\.\d+){3}$/.test(ip) && ip.split('.').every((x) => +x < 256)
  const hit = ok ? subnetOf(ip) : undefined
  const old = SUBNETS.filter((s) => s.vlan === LAB.vlan)
  useTitle('校内子网登记表')
  useSeen('subnet')
  usePageShot({ title: '校内子网登记表', lines: [...(hit && !old.includes(hit) ? [`${ip}　${hit.use}，${hit.vlan}`] : []), ...old.map((s) => `${s.cidr}　${s.use}，${s.vlan}，${s.note}`)], tag: 'subnet' })
  return (
    <>
      <form className="nic-diag" onSubmit={(e) => (e.preventDefault(), go(text.trim() ? '/subnets?ip=' + encodeURIComponent(text.trim()) : '/subnets'))}>
        <label>地址 <input type="text" size={18} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} /></label>
        <button>查询</button>
        {ip && <span role="status">{hit ? `${ip} 属于 ${hit.cidr}，${hit.use}。` : ok ? `${ip} 不在登记的网段里。` : '请输入完整的 IP 地址，例如 10.1.2.8。'}</span>}
      </form>
      <table className="full">
        <thead>
          <tr><th>网段</th><th>VLAN</th><th>用途</th><th>备注</th></tr>
        </thead>
        <tbody>
          {SUBNETS.map((s) => (
            <tr key={s.cidr} aria-selected={s === hit} className={s === hit ? 'nic-hit' : undefined}>
              <td className="num">{s.cidr}</td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{s.vlan}</td>
              <td>{s.use}</td>
              <td>{s.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

const Spot = ({ x, y }: { x: number; y: number }) => (
  <td className="num"><A href={`campus.nwst.edu.cn/map?x=${x}&y=${y}`}>({x}, {y})</A></td>
)

function Aps() {
  useTitle('室外 AP 登记')
  usePageShot({ title: '室外 AP 登记', lines: ['2014 年拆除（中区分幅图坐标，米）', ...APS_GONE.map((a) => `${a.name}　(${a.x}, ${a.y})`)] })
  return (
    <div className="nic-aps">
      <section>
        <h2>中区</h2>
        <table>
          <thead><tr><th>编号</th><th>安装位置</th><th>中区分幅图坐标（米）</th></tr></thead>
          <tbody>{APS_MID.map((a) => <tr key={a.name}><td className="num">{a.name}</td><td>{a.place}</td><Spot {...a} /></tr>)}</tbody>
        </table>
        <h2>2014 年 12 月拆除</h2>
        <table>
          <thead><tr><th>编号</th><th>中区分幅图坐标（米）</th></tr></thead>
          <tbody>{APS_GONE.map((a) => <tr key={a.name}><td className="num">{a.name}</td><Spot x={a.x} y={a.y} /></tr>)}</tbody>
        </table>
      </section>
      <section>
        <h2>东区、西区</h2>
        <table>
          <thead><tr><th>编号</th><th>安装位置</th></tr></thead>
          <tbody>{APS_REST.map((a) => <tr key={a.name}><td className="num">{a.name}</td><td>{a.place}</td></tr>)}</tbody>
        </table>
      </section>
    </div>
  )
}

function HelpPage({ slug }: { slug: string }) {
  const h = slug ? HELP.find((x) => x.slug === slug) : HELP[0]
  return h ? <Side items={HELP.map((x, i) => [i ? `/help/${x.slug}` : '/help', x.title])}><Sheet key={h.slug} h={h} /></Side> : <Missing />
}
function Sheet({ h }: { h: Help }) {
  useTitle(h.title)
  usePageShot({ title: h.title, lines: textOf(h.body).join('\n').split('\n').slice(0, 7) })
  return <div className="www-doc"><h1>{h.title}</h1><Blocks body={h.body} /></div>
}

function Missing() {
  useTitle('找不到页面')
  usePageShot(null)
  return <p>您访问的页面不存在。</p>
}

function Route() {
  const { path } = useSite()
  const [, a = '', b = '', c] = path.split('/')
  if (a === 'self') return <Self key={path} page={b} id={c} />
  if (c !== undefined) return <Missing />
  if (a === '' || (a === 'notice' && !b)) return <List />
  if (a === 'notice') return <Article id={b} />
  if (a === 'help') return <HelpPage slug={b === HELP[0].slug ? '' : b} />
  if (b) return <Missing />
  return a === 'status' ? <Status /> : a === 'subnets' ? <Subnets /> : a === 'ap' ? <Aps /> : a === 'diag' ? <Diag /> : <Missing />
}

export default function Nic() {
  return (
    <div className="www nic">
      <Legacy name="网络信息中心" user={ME.name} nav={NAV}>
        <Route />
      </Legacy>
    </div>
  )
}
