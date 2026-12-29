import type { FormEvent } from 'react'
import { usePageShot, useSite, useTitle } from '@/kernel/site'
import { CODES, DEPTS, LEVELS } from './mapping'

function Rules() {
  return (
    <>
      <h2>旧课程号（2018 年 8 月以前）</h2>
      <p>六位数字。前三位为开课院系代码，第四位为课程层次，后两位为序号。序号自 01 起编，00 为试点课程保留。</p>
      <div className="jw-side">
        <table>
          <thead>
            <tr>
              <th>前三位</th>
              <th>院系</th>
            </tr>
          </thead>
          <tbody>
            {Object.entries(DEPTS).map(([k, v]) => (
              <tr key={k}>
                <td className="num">{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <table>
          <thead>
            <tr>
              <th>第四位</th>
              <th>层次</th>
            </tr>
          </thead>
          <tbody>
            {LEVELS.map(([k, v]) => (
              <tr key={k}>
                <td className="num">{k}</td>
                <td>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ marginTop: 10 }}>表中没有的代码属于 2018 年以前已经并撤的单位，可到档案馆查询。</p>
      <h2>现行课程号</h2>
      <p>由学科缩写、四位数字和分级字母组成，四位数字自 1001 起编。分级字母 A、B、C 按难度和学时由高到低，L 为实验课，不分级的课程不加字母。</p>
      <p>课堂号在课程号后加课堂序号，自 .01 起编，荣誉班为 .H。例如 MATH1001.03 为数学分析 A1 的第 3 个课堂。</p>
      <h2>对照表</h2>
    </>
  )
}

export function Codes() {
  const { query, go } = useSite()
  const dept = query.get('dept') ?? ''
  const q = (query.get('q') ?? '').trim()
  const low = q.toLowerCase()
  const rows = CODES.filter(
    (r) => (!dept || r.old.startsWith(dept)) && (!low || [r.old, r.now, r.name, r.note ?? ''].some((s) => s.toLowerCase().includes(low))),
  )
  useTitle('新旧课程编号对照')
  usePageShot(
    q || dept
      ? { title: '新旧课程编号对照', lines: rows.length ? rows.slice(0, 6).map((r) => `${r.old} ${r.now} ${r.name}`) : ['没有符合条件的课程'] }
      : { title: '旧课程号编制规则', lines: ['前三位为开课院系代码：' + Object.entries(DEPTS).map((d) => d.join(' ')).join('，'), '第四位为课程层次：' + LEVELS.map((l) => l.join(' ')).join('，'), '后两位为序号，00 为试点课程保留'] },
  )
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = new FormData(e.currentTarget)
    const p = new URLSearchParams()
    for (const k of ['dept', 'q']) {
      const v = String(f.get(k) ?? '').trim()
      if (v) p.set(k, v)
    }
    go(p.size ? `?${p}` : '/codes')
  }
  return (
    <>
      <Rules />
      <form className="jw-filter" key={`${dept}|${q}`} onSubmit={submit}>
        <label>
          院系{' '}
          <select name="dept" defaultValue={dept}>
            <option value="">全部</option>
            {Object.entries(DEPTS).map(([k, v]) => (
              <option key={k} value={k}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          关键词 <input type="text" name="q" defaultValue={q} />
        </label>
        <button>查询</button>
      </form>
      {rows.length ? (
        <table>
          <thead>
            <tr>
              <th>旧课程号</th>
              <th>现行课程号</th>
              <th>课程名称</th>
              <th>学分</th>
              <th>备注</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.old}>
                <td className="num">{r.old}</td>
                <td className="num">{r.now}</td>
                <td>{r.name}</td>
                <td className="num">{r.credit}</td>
                <td>{r.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>没有符合条件的课程。</p>
      )}
      <p style={{ marginTop: 8 }}>注：未完成映射的旧课程号不列出。</p>
    </>
  )
}
