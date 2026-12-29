import { A, usePageShot, useTitle } from '@/kernel/site'
import { MERGES, mailOf, OFFICES, SCHOOLS, UNITS, type Unit } from './org'
import { Missing } from './parts'
import { Rich } from './rich'

export function Org() {
  useTitle('机构设置')
  usePageShot({ title: '机构设置', lines: [SCHOOLS.map((s) => `${s.code} ${s.name}`).join('，'), ...MERGES.map((m) => m.join('，'))] })
  return (
    <>
      <h1>学院</h1>
      <table className="full www-org">
        <thead><tr><th>代码</th><th>名称</th><th>办公地点</th><th>分机</th></tr></thead>
        <tbody>
          {SCHOOLS.map((u) => (
            <tr key={u.slug}><td className="num">{u.code}</td><td><A href={`/org/${u.slug}`}>{u.name}</A></td><td>{u.place}</td><td className="num">{u.tel}</td></tr>
          ))}
        </tbody>
      </table>
      <h1 className="www-next">机关与直属单位</h1>
      <table className="full www-org">
        <thead><tr><th>名称</th><th>办公地点</th><th>分机</th></tr></thead>
        <tbody>{OFFICES.map((u) => <tr key={u.slug}><td><A href={`/org/${u.slug}`}>{u.name}</A></td><td>{u.place}</td><td className="num">{u.tel}</td></tr>)}</tbody>
      </table>
      <h1 className="www-next">设立与并撤记录</h1>
      <table className="www-years"><tbody>{MERGES.map(([y, t]) => <tr key={y}><th>{y}</th><td>{t}</td></tr>)}</tbody></table>
    </>
  )
}

export function OrgPage({ slug }: { slug: string }) {
  const u = UNITS.find((x) => x.slug === slug)
  return u ? <One u={u} /> : <Missing />
}
/** 分机号从校外要拨总机；邮箱点一下就去写信 */
const Mailto = ({ mail }: { mail: string }) => <A href={`mail.nwst.edu.cn/write?to=${mailOf(mail)}`}>{mailOf(mail)}</A>

function One({ u }: { u: Unit }) {
  useTitle(u.name)
  usePageShot({ title: u.name, lines: [`${u.place}，分机 ${u.tel}`, ...u.people.map((p) => `${p.role} ${p.name} ${p.room ?? ''} ${p.tel ?? ''}`.trim())] })
  return (
    <div className="www-doc">
      <h1>{u.name}</h1>
      <table className="www-form">
        <tbody>
          <tr><th>地点</th><td>{u.place}</td></tr>
          <tr><th>分机</th><td className="num">{u.tel}</td></tr>
          {u.mail && <tr><th>邮箱</th><td className="num"><Mailto mail={u.mail} /></td></tr>}
          {u.hours && <tr><th>办公时间</th><td>{u.hours}</td></tr>}
          {u.site && <tr><th>网站</th><td className="num"><A href={u.site}>{u.site.replace(/\/timetable$/, '')}</A></td></tr>}
          {u.majors && <tr><th>本科专业</th><td>{u.majors.join('、')}</td></tr>}
          {u.freshmen && <tr><th>2026级本科生</th><td>{u.freshmen}人</td></tr>}
        </tbody>
      </table>
      {u.about.map((p) => <p key={p}><Rich text={p} /></p>)}
      <h2>人员</h2>
      <div className="www-wide">
        <table>
          <thead><tr><th>职务</th><th>姓名</th><th>办公室</th><th>分机</th><th>邮箱</th></tr></thead>
          <tbody>
            {u.people.map((p) => (
              <tr key={p.role + p.name}><td>{p.role}</td><td>{p.name}</td><td>{p.room}</td><td className="num">{p.tel}</td><td className="num">{p.mail && <Mailto mail={p.mail} />}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      {u.sections && (
        <>
          <h2>{u.slug === 'xsc' ? '窗口' : '科室'}</h2>
          <div className="www-wide">
            <table>
              <thead><tr><th>名称</th><th>地点</th><th>分机</th><th>办什么</th></tr></thead>
              <tbody>{u.sections.map((s) => <tr key={s.name}><td>{s.name}</td><td>{s.room}</td><td className="num">{s.tel}</td><td>{s.work}</td></tr>)}</tbody>
            </table>
          </div>
        </>
      )}
      <p className="www-back"><A href="/org">机构设置</A></p>
    </div>
  )
}
