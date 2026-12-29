import { useGame } from '@/kernel/store'
import { dateText } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { NOTICES, type Notice } from './notices'
import './www.css'

const NAV = [
  { href: '/', label: '通知公告', match: (p: string) => p === '/' || p.startsWith('/notice') },
  { href: '/about', label: '学校概况' },
  { href: '/org', label: '机构设置' },
  { href: '/buildings', label: '公共教学楼' },
]

const cnDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number)
  return `${y}年${m}月${day}日`
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  return (
    <table>
      <thead>
        <tr>
          {head.map((h) => (
            <th key={h}>{h}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.join()}>
            {r.map((c, i) => (
              <td key={i}>{c}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function List() {
  const today = useGame((s) => dateText(s.clock))
  const list = NOTICES.filter((n) => n.date <= today)
  useTitle('南梧科学技术大学')
  usePageShot({ title: '通知公告', lines: list.slice(0, 6).map((n) => `${n.date} ${n.title}`) })
  return (
    <table className="full www-list">
      <tbody>
        {list.map((n) => (
          <tr key={n.id}>
            <td>
              <A href={`/notice/${n.id}`}>{n.title}</A>
            </td>
            <td>{n.dept}</td>
            <td className="num">{n.date}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Doc({ n }: { n: Notice }) {
  useTitle(n.title)
  usePageShot({ title: n.title, lines: [...n.body.filter((b) => typeof b === 'string').slice(0, 5), `${n.dept} ${cnDate(n.date)}`] })
  return (
    <div className="www-doc">
      <h1>{n.title}</h1>
      {n.body.map((b, i) => (typeof b === 'string' ? <p key={i}>{b}</p> : <Table key={i} {...b} />))}
      <p className="sign">
        {n.dept}
        <br />
        {cnDate(n.date)}
      </p>
    </div>
  )
}

function About() {
  useTitle('学校概况')
  usePageShot({ title: '学校概况', lines: ['南梧科学技术大学创建于1958年，初名南梧工学院（Nanwu School of Technology），英文缩写 NWST 沿用至今。'] })
  return (
    <div className="www-doc">
      <p>南梧科学技术大学创建于1958年，初名南梧工学院（Nanwu School of Technology）。升格为大学后改用现名，英文缩写 NWST 沿用未改。</p>
      <p>东区为建校时的老校区，第一、第二、第五教学楼和东区图书馆在此。西区为后来的拓展校区，有第三教学楼和各工科实验楼。两区之间的中区建有体育馆、本科生公寓和中心绿地。</p>
      <p>本科学制四年，新生入学后前两年按培养方案统一修读通修课程和学科基础课程。</p>
    </div>
  )
}

const SCHOOLS: [string, string][] = [
  ['01', '数学科学学院'],
  ['02', '物理学院'],
  ['03', '化学与材料学院'],
  ['05', '生命科学学院'],
  ['06', '工程学院'],
  ['07', '地球与空间学院'],
  ['10', '信息学院'],
  ['11', '计算机学院'],
  ['14', '网络空间安全学院'],
  ['16', '管理与人文学院'],
]
const OFFICES: [string, string?][] = [
  ['党政办公室'],
  ['教务处', 'jw.nwst.edu.cn/timetable'],
  ['学生工作处'],
  ['保卫处'],
  ['总务基建处', 'campus.nwst.edu.cn'],
  ['网络信息中心', 'nic.nwst.edu.cn'],
  ['现代教育技术中心', 'learn.nwst.edu.cn'],
  ['图书馆', 'lib.nwst.edu.cn'],
  ['马克思主义学院'],
  ['体育教学部'],
  ['外语教学中心'],
]
const MERGES = [
  '2009年9月，力学与机械工程系、热科学系合并组建工程学院。',
  '2012年3月，天文与地球物理系更名为地球与空间学院。',
  '2015年6月，信息与系统联合实验中心并入信息学院。',
  '2019年7月，由计算机学院、信息学院相关学科组建网络空间安全学院。',
  '2025年7月，管理学院与人文社科系合并为管理与人文学院。',
]

function Org() {
  useTitle('机构设置')
  usePageShot({ title: '机构设置', lines: [SCHOOLS.map((s) => s.join(' ')).join('，'), ...MERGES] })
  return (
    <>
      <h1>学院</h1>
      <table>
        <thead>
          <tr>
            <th>代码</th>
            <th>名称</th>
          </tr>
        </thead>
        <tbody>
          {SCHOOLS.map(([k, v]) => (
            <tr key={k}>
              <td className="num">{k}</td>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h1 style={{ marginTop: 22 }}>机关与直属单位</h1>
      <p>
        {OFFICES.map(([name, href], i) => (
          <span key={name}>
            {i > 0 && '、'}
            {href ? <A href={href}>{name}</A> : name}
          </span>
        ))}
      </p>
      <h1 style={{ marginTop: 22 }}>设立与并撤记录</h1>
      {MERGES.map((m) => (
        <p key={m}>{m}</p>
      ))}
    </>
  )
}

const HALLS = [
  ['第一教学楼', '东区', '1101–1508', '1101、1103、1105'],
  ['第二教学楼', '东区', '2101–2406', '2301–2306'],
  ['第三教学楼', '西区', '3A、3B、3C 加三位房号', '3A101、3C 座四层'],
  ['第五教学楼', '东区', '5101–5510', '5401–5406'],
]

function Buildings() {
  useTitle('公共教学楼')
  usePageShot({ title: '公共教学楼', lines: HALLS.map((h) => h.slice(0, 3).join(' ')) })
  return (
    <>
      <p>教室编号首位为楼号，次位为楼层。教学楼每日6:30开放，22:30清楼。</p>
      <Table head={['名称', '校区', '教室编号', '自习教室']} rows={HALLS} />
    </>
  )
}

function Missing() {
  useTitle('页面不存在')
  usePageShot(null)
  return <p>您访问的页面不存在或已删除。</p>
}

function Route() {
  const { path } = useSite()
  const today = useGame((s) => dateText(s.clock))
  if (path === '/') return <List />
  if (path === '/about') return <About />
  if (path === '/org') return <Org />
  if (path === '/buildings') return <Buildings />
  const n = NOTICES.find((x) => path === `/notice/${x.id}` && x.date <= today)
  return n ? <Doc key={n.id} n={n} /> : <Missing />
}

export default function Site() {
  return (
    <Legacy name="南梧科学技术大学" nav={NAV}>
      <Route />
    </Legacy>
  )
}
