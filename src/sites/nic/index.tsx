import { LAB } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { APS_GONE, APS_MID, APS_REST, NOTICES, SUBNETS } from './data'
import { Diag } from './diag'
import './nic.css'

const isNotice = (p: string) => p === '/' || p.startsWith('/notice')
const NAV = [
  { href: '/notice', label: '通知公告', match: isNotice },
  { href: '/subnets', label: '校内子网' },
  { href: '/ap', label: '室外 AP' },
  { href: '/diag', label: '在线诊断' },
]

function List() {
  useTitle('通知公告')
  usePageShot({ title: '网络信息中心 通知公告', lines: NOTICES.map((n) => `${n.date}　${n.title}`) })
  return (
    <ul className="nic-list">
      {NOTICES.map((n) => <li key={n.id}><A href={`/notice/${n.id}`}>{n.title}</A><time>{n.date}</time></li>)}
    </ul>
  )
}

function Article({ id }: { id: string }) {
  const n = NOTICES.find((x) => x.id === id)
  useTitle(n?.title ?? '找不到页面')
  usePageShot(n ? { title: n.title, lines: [n.date, ...n.body] } : null)
  if (!n) return <p>该公告不存在或已撤下。</p>
  return (
    <article className="nic-article">
      <h1>{n.title}</h1>
      <time>{n.date}</time>
      {n.body.map((p) => <p key={p}>{p}</p>)}
    </article>
  )
}

function Subnets() {
  const old = SUBNETS.filter((s) => s.vlan === LAB.vlan)
  useTitle('校内子网登记表')
  useSeen('subnet')
  usePageShot({ title: '校内子网登记表', lines: old.map((s) => `${s.cidr}　${s.use}，${s.vlan}，${s.note}`), tag: 'subnet' })
  return (
    <table className="full">
      <thead>
        <tr><th>网段</th><th>VLAN</th><th>用途</th><th>备注</th></tr>
      </thead>
      <tbody>
        {SUBNETS.map((s) => (
          <tr key={s.cidr}>
            <td className="num">{s.cidr}</td>
            <td className="num" style={{ whiteSpace: 'nowrap' }}>{s.vlan}</td>
            <td>{s.use}</td>
            <td>{s.note}</td>
          </tr>
        ))}
      </tbody>
    </table>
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

function Missing() {
  useTitle('找不到页面')
  return <p>您访问的页面不存在。</p>
}

export default function Nic() {
  const { path } = useSite()
  const id = /^\/notice\/(\w+)$/.exec(path)?.[1]
  return (
    <Legacy name="网络信息中心" nav={NAV}>
      {path === '/' || path === '/notice' ? <List /> : id ? <Article id={id} /> : path === '/subnets' ? <Subnets /> : path === '/ap' ? <Aps /> : path === '/diag' ? <Diag /> : <Missing />}
    </Legacy>
  )
}
