import { useEffect, useState, type FormEvent } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { ARCHIVE, D04_ID, D04_IPS, findArchive, YEARS, type Archived } from './archive'
import { Missing } from './ui'

export function Archive({ id }: { id?: string }) {
  if (!id) return <ArchiveSearch />
  const a = ARCHIVE.find((x) => x.id === id)
  return a ? <ArchivePage a={a} /> : <Missing />
}

function ArchiveSearch() {
  const { query, go } = useSite()
  const y = query.get('year') ?? ''
  const q = (query.get('code') ?? '').trim()
  const asked = query.has('year') || query.has('code')
  const [year, setYear] = useState(y)
  const [code, setCode] = useState(q)
  useEffect(() => {
    setYear(y)
    setCode(q)
  }, [y, q])
  const hits = asked ? findArchive(y, q) : []
  useTitle(asked ? `归档 ${[y, q].filter(Boolean).join(' ')}` : '历史归档')
  usePageShot(hits.length ? { title: '历史归档', lines: hits.slice(0, 6).map((a) => `${a.year} ${a.term} ${a.code} ${a.name}`) } : null)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const p = new URLSearchParams()
    if (year) p.set('year', year)
    if (code.trim() || !year) p.set('code', code.trim())
    go('?' + p)
  }
  return (
    <>
      <h1>历史归档</h1>
      <form className="learn-form" onSubmit={submit}>
        <select aria-label="学年" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">全部年份</option>
          {YEARS.map((v) => <option key={v}>{v}</option>)}
        </select>
        <input type="text" aria-label="课号、课名或教师" placeholder="课号、课名或教师" value={code} onChange={(e) => setCode(e.target.value)} />
        <button className="btn">查询</button>
      </form>
      {asked && !hits.length && <p className="learn-note">没有查到。这里只有计算机学院的归档。</p>}
      {hits.length > 0 && (
        <table className="learn-table" style={{ marginTop: 24 }}>
          <thead><tr><th>学期</th><th>课号</th><th>课程</th><th>教师</th></tr></thead>
          <tbody>
            {hits.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{a.year} {a.term}</td>
                <td className="nowrap">{a.code}</td>
                <td><A href={`/archive/${a.id}`}>{a.name}</A></td>
                <td className="nowrap">{a.teacher}{q && a.ta?.includes(q.replace(/(老师|助教)$/, '')) ? `，助教${a.ta}` : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  )
}

function ArchivePage({ a }: { a: Archived }) {
  const d04 = a.id === D04_ID
  useTitle(`${a.year} ${a.name}`)
  useSeen('ip2014', d04)
  const last = a.rows[a.rows.length - 1]
  usePageShot({
    title: `${a.year} ${a.term} ${a.name} 提交记录`,
    lines: [
      `${a.code} ${a.name}`,
      `教室 ${a.room}`,
      `来源 IP ${d04 ? D04_IPS.join('、') : last.ip}`,
      `最后一次提交 ${last.at}，来源 ${last.ip}，${last.result}`,
    ],
    ...(d04 ? { tag: 'ip2014' } : {}),
  })
  return (
    <>
      <h1>{a.name}</h1>
      <p className="learn-meta">
        <span>{a.year} 年{a.term}</span><span>{a.code}</span><span>{a.teacher}</span>{a.ta && <span>助教 {a.ta}</span>}<span>教室 {a.room}</span>
      </p>
      <h2>课程大纲</h2>
      {a.outline.map((l) => <p key={l} style={{ marginTop: 0 }}>{l}</p>)}
      {a.book && <p>参考书：{a.book}</p>}
      <h2>提交记录</h2>
      <table className="learn-table">
        <thead><tr><th>提交时间</th><th>作业</th><th>提交人</th><th>来源 IP</th><th>结果</th></tr></thead>
        <tbody>
          {a.rows.map((r, i) => (
            <tr key={i}>
              <td className="nowrap">{r.at}</td>
              <td>{r.task}</td>
              <td className="nowrap">{r.group}</td>
              <td className="mono nowrap">{r.ip}</td>
              <td>{r.result}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
