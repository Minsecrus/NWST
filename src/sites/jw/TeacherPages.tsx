import type { FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { seats } from './seats'
import { slotText } from './courses'
import { TEACHERS } from './teachers'
import { useWorld } from '@/world/ledger'

const ALL = '全部单位'
export function Teachers() {
  const { query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const unit = query.get('unit') ?? ''
  const units = [...new Set(TEACHERS.map((t) => t.unit))]
  // 什么都没填时先给第一个学院
  const at = unit || (q ? ALL : units[0])
  const list = TEACHERS.filter((t) => (at === ALL || t.unit === at) && (!q || t.name.includes(q) || t.offers.some((o) => o.name.includes(q))))
  useTitle('教师查询')
  usePageShot({ title: '教师查询', lines: list.slice(0, 8).map((t) => `${t.name} ${t.unit} ${t.title}`) })
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const p = new URLSearchParams()
    for (const [k, v] of new FormData(e.currentTarget)) if (String(v).trim()) p.set(k, String(v).trim())
    go(p.size ? `/teachers?${p}` : '/teachers')
  }
  return (
    <>
      <form className="jw-filter" key={query.toString()} onSubmit={submit}>
        <input type="text" name="q" aria-label="姓名或课程" placeholder="姓名、课程" defaultValue={q} />
        <select name="unit" aria-label="单位" defaultValue={at}>
          <option>{ALL}</option>
          {units.map((u) => <option key={u}>{u}</option>)}
        </select>
        <button>查询</button>
      </form>
      {list.length ? (
        <table className="full">
          <thead>
            <tr>
              <th>姓名</th>
              <th>单位</th>
              <th>职称</th>
              <th>本学期课程</th>
            </tr>
          </thead>
          <tbody>
            {list.map((t) => (
              <tr key={t.name}>
                <td><A href={`/teachers/${encodeURIComponent(t.name)}`}>{t.name}</A></td>
                <td>{t.unit}</td>
                <td>{t.title}</td>
                <td>{[...new Set(t.offers.map((o) => o.name))].join('、')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>没有查到。只列出本学期有课的教师。</p>
      )}
    </>
  )
}

export function TeacherPage({ name }: { name: string }) {
  const w = useWorld()
  const t = TEACHERS.find((x) => x.name === name)
  useTitle(t ? t.name : '没有这位教师')
  usePageShot(t ? { title: `${t.name} ${t.unit} ${t.title}`, lines: t.offers.map((o) => `${o.code} ${o.name} ${o.slots.map(slotText).join('，')}`) } : null)
  if (!t) return <p>没有查到 {name}。只列出本学期有课的教师，<A href="/teachers">重新查询</A>。</p>
  return (
    <>
      <h1>{t.name}</h1>
      <table className="jw-info">
        <tbody>
          <tr>
            <th>单位</th>
            <td>{t.unit}</td>
            <th>职称</th>
            <td>{t.title}</td>
          </tr>
          <tr>
            <th>邮箱</th>
            <td colSpan={3}><A href={`mail.nwst.edu.cn/write?to=${t.mail}`}>{t.mail}</A></td>
          </tr>
        </tbody>
      </table>
      <h2>本学期课堂</h2>
      <table className="full">
        <thead>
          <tr>
            <th>课堂号</th>
            <th>课程名称</th>
            <th>时间教室</th>
            <th>已选 / 容量</th>
          </tr>
        </thead>
        <tbody>
          {t.offers.map((o) => (
            <tr key={o.code}>
              <td><A href={`/course/${o.code}`}>{o.code}</A></td>
              <td>{o.name}</td>
              <td>{o.slots.map((s) => <div key={s.day + '.' + s.from}>{slotText(s)}</div>)}</td>
              <td className="num">{seats(o, w.clock).taken} / {o.cap}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
