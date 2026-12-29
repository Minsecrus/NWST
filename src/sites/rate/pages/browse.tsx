import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import type { World } from '@/world/ledger'
import { COURSES, courseOf, find, findTeachers, GRADE, history, LOAD, reviews, stat, TEACHERS, type Course, type Item, type Teacher } from '../model'
import { courseHref, RECO, ReviewItem, teacherHref } from './parts'

const recentOf = (w: World, c: Course) => reviews(w, c).filter((r) => !r.old)
const one = (n: number) => n.toFixed(1)

export function Results({ q, w, page }: { q: string; w: World; page(c: Course): React.ReactNode }) {
  const hits = find(q)
  const people = findTeachers(q)
  // 旧课号、全名这样指得准的，直接给出那门课
  if (hits.length === 1) return page(hits[0])
  return <Found q={q} hits={hits} people={people} w={w} />
}
function Found({ q, hits, people, w }: { q: string; hits: Course[]; people: Teacher[]; w: World }) {
  useTitle(`搜索 ${q}`)
  const none = `没有找到 ${q}。2018 年教务改版前的课程请用 6 位旧课号检索。`
  usePageShot({ title: `搜索 ${q}`, lines: hits.length ? hits.slice(0, 6).map((c) => `${c.code} ${c.name} ${c.teachers.join('、')}`) : [none] })
  if (!hits.length && !people.length) return <p>{none}</p>
  return (
    <>
      {people.length > 0 && <p className="rate-people">教师　{people.slice(0, 10).map((t) => <A key={t.name} href={teacherHref(t.name)}>{t.name}</A>)}</p>}
      <Courses list={hits} w={w} dept />
    </>
  )
}

/** 课程列表，每门课一行：名字、谁教、大家怎么说 */
export function Courses({ list, w, dept }: { list: Course[]; w: World; dept?: boolean }) {
  return (
    <ul className="rows rate-list">
      {list.map((c) => {
        const s = stat(recentOf(w, c))
        return (
          <li key={c.code}>
            <A className="rate-name" href={courseHref(c.code)}>{c.name}</A>
            <p className="rate-by">
              <span>{c.code}</span>
              <span>{c.teachers.slice(0, 4).join('、')}{c.teachers.length > 4 && ' 等'}</span>
              {dept && <span>{c.dept}</span>}
              {s && <span>推荐 {one(s.avg[0])}</span>}
              {c.term && <span>{c.term}停开</span>}
            </p>
            {c.say && <p>{c.say}</p>}
          </li>
        )
      })}
    </ul>
  )
}

const DEPTS = [...new Set(COURSES.filter((c) => !/^\d{6}$/.test(c.code) || c.dept.endsWith('学院')).map((c) => c.dept))]
export function Depts() {
  useTitle('院系')
  usePageShot({ title: '评课驿站 院系', lines: DEPTS })
  return (
    <>
      <h1>院系</h1>
      <ul className="rate-depts">{DEPTS.map((d) => <li key={d}><A href={'/dept/' + d}>{d}</A></li>)}</ul>
    </>
  )
}
const LEVEL = ['公选', '通修', '学科基础', '专业', '实验']
export function Dept({ name, w }: { name: string; w: World }) {
  const list = COURSES.filter((c) => c.dept === name).sort((a, b) => a.code.localeCompare(b.code))
  useTitle(name)
  usePageShot({ title: name, lines: list.slice(0, 8).map((c) => `${c.code} ${c.name} ${c.teachers.join('、')}`) })
  if (!list.length) return <p>没有这个院系。</p>
  // 通识课号都是 19 打头；其余按第一位数字分层次
  const groupOf = (c: Course) => (/^[A-Z]+19/.test(c.code) ? 0 : /^\d/.test(c.code) ? Number(c.code[3]) : Math.min(4, Number(/\d/.exec(c.code)![0])))
  const people = [...TEACHERS.values()].filter((t) => t.dept === name)
  return (
    <>
      <h1>{name}</h1>
      <p className="rate-people">{people.map((t) => <A key={t.name} href={teacherHref(t.name)}>{t.name}</A>)}</p>
      {[1, 2, 3, 4, 0].map((g) => {
        const xs = list.filter((c) => groupOf(c) === g)
        return xs.length ? <section key={g}><h2>{LEVEL[g]}</h2><Courses list={xs} w={w} /></section> : null
      })}
    </>
  )
}

export function TeacherPage({ name, w }: { name: string; w: World }) {
  const t = TEACHERS.get(name)
  useTitle(t ? name : '没有这个页面')
  const all: { c: Course; r: Item }[] = t ? t.courses.flatMap((c) => reviews(w, c).filter((r) => r.teacher === name).map((r) => ({ c, r }))).sort((a, b) => b.r.at - a.r.at) : []
  usePageShot(t ? { title: name, lines: [t.dept, ...t.courses.map((c) => `${c.code} ${c.name}`), ...all.slice(0, 3).map((x) => x.r.text)] } : null)
  if (!t) return <p>没有这位老师的课。</p>
  return (
    <>
      <h1>{name}</h1>
      <p className="rate-facts">{t.dept}</p>
      <table className="rate-who">
        <thead><tr><th>课程</th><th>开课</th><th>推荐</th><th>给分</th><th>作业量</th></tr></thead>
        <tbody>
          {t.courses.map((c) => {
            const h = history(c).find((x) => x.teacher === name)!
            const s = stat(recentOf(w, c).filter((r) => r.teacher === name))
            return (
              <tr key={c.code}>
                <td><A href={courseHref(c.code, c.teachers.length > 1 ? `?t=${name}` : '')}>{c.name}</A></td>
                <td>{h.from === h.to ? h.from : `${h.from} 至 ${h.to}`}</td>
                <td>{s && one(s.avg[0])}</td><td>{s && one(s.avg[1])}</td><td>{s && one(s.avg[2])}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <h2>点评</h2>
      <ul className="rows rate-list">
        {all.filter(({ r }) => !r.old).map(({ c, r }) => <ReviewItem key={r.id} r={r} c={c} w={w} solo head={t.courses.length > 1 && <A className="rate-in" href={courseHref(c.code)}>{c.name}</A>} />)}
        {all.some(({ r }) => r.old) && !all.some(({ r }) => !r.old) && <li>2018 年以前的点评在课程页面里。</li>}
      </ul>
    </>
  )
}

const RANKS = [
  ['good', '好评', 0, 1],
  ['grade', '给分好', 1, 1],
  ['light', '作业少', 2, -1],
  ['heavy', '作业多', 2, 1],
] as const
export function Ranks({ w }: { w: World }) {
  const { query, go } = useSite()
  const by = RANKS.find(([k]) => k === query.get('by')) ?? RANKS[0]
  const kind = query.get('kind') ?? ''
  const [, label, i, way] = by
  useTitle(`${label}榜`)
  // 三个人以下说了不算
  const list = COURSES.filter((c) => !c.term && (!kind || (kind === '通识' ? /^[A-Z]+19/.test(c.code) : !/^[A-Z]+19/.test(c.code) && !c.code.startsWith('PE'))))
    .flatMap((c) => {
      const s = stat(recentOf(w, c))
      return s && s.n >= 3 ? [{ c, s }] : []
    })
    .sort((a, b) => way * (b.s.avg[i] - a.s.avg[i]) || b.s.n - a.s.n)
    .slice(0, 30)
  usePageShot({ title: `${label}榜`, lines: list.slice(0, 8).map((x, n) => `${n + 1}. ${x.c.name} ${one(x.s.avg[i])}`) })
  const word = (s: number) => (i === 0 ? RECO : i === 1 ? GRADE : LOAD)[Math.round(s)]
  return (
    <>
      <div className="rate-tabs">
        <nav>{RANKS.map(([k, t]) => <A key={k} href={`/rank?by=${k}${kind && '&kind=' + kind}`} aria-current={by[0] === k ? 'page' : undefined}>{t}</A>)}</nav>
        <span><select aria-label="课程类别" value={kind} onChange={(e) => go(`/rank?by=${by[0]}${e.target.value && '&kind=' + e.target.value}`)}><option value="">全部课程</option><option value="通识">通识选修</option><option value="必修">通修和专业</option></select></span>
      </div>
      <table className="rate-rank">
        <thead><tr><th /><th>课程</th><th>教师</th><th>{i === 0 ? '推荐' : i === 1 ? '给分' : '作业量'}</th><th>点评</th></tr></thead>
        <tbody>
          {list.map(({ c, s }, n) => (
            <tr key={c.code}>
              <td>{n + 1}</td>
              <td><A href={courseHref(c.code)}>{c.name}</A></td>
              <td>{c.teachers.slice(0, 3).join('、')}{c.teachers.length > 3 && ' 等'}</td>
              <td title={word(s.avg[i])}>{one(s.avg[i])}</td>
              <td>{s.n}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export function Compare({ w }: { w: World }) {
  const { query, go } = useSite()
  const c = courseOf(query.get('c') ?? '')
  const [a, b] = [query.get('a') ?? '', query.get('b') ?? '']
  useTitle(c ? `${c.name}：${a}、${b}` : '比较')
  const side = (name: string) => {
    const rs = c ? recentOf(w, c).filter((r) => r.teacher === name) : []
    const s = stat(rs)
    const h = c && history(c).find((x) => x.teacher === name)
    // 最能说明问题的两条：一条说好，一条说不好
    const sorted = [...rs].sort((x, y) => (y.score?.[0] ?? 0) - (x.score?.[0] ?? 0) || y.at - x.at)
    return { name, s, h, best: sorted[0], worst: sorted.length > 1 ? sorted.at(-1) : undefined, now: c?.now.filter((o) => o.teacher === name) ?? [], n: rs.length }
  }
  const pair = [side(a), side(b)]
  usePageShot(c ? { title: `${c.name} 教师比较`, lines: pair.map((p) => `${p.name}　${p.s ? `推荐 ${one(p.s.avg[0])}，给分 ${one(p.s.avg[1])}，作业量 ${one(p.s.avg[2])}` : '没有打分'}`) } : null)
  if (!c || c.teachers.length < 2) return <p>没有可以比较的老师。</p>
  const pick = (k: 'a' | 'b', v: string) => go(`/compare?c=${c.code}&a=${k === 'a' ? v : a}&b=${k === 'b' ? v : b}`)
  const row = (label: string, f: (p: (typeof pair)[number]) => React.ReactNode) => <tr><th>{label}</th>{pair.map((p, i) => <td key={i}>{f(p)}</td>)}</tr>
  return (
    <>
      <h1><A href={courseHref(c.code)}>{c.name}</A></h1>
      <table className="rate-vs">
        <tbody>
          {row('教师', (p) => <select aria-label="教师" value={p.name} onChange={(e) => pick(p === pair[0] ? 'a' : 'b', e.target.value)}>{c.teachers.map((t) => <option key={t}>{t}</option>)}</select>)}
          {row('开课', (p) => p.h && (p.h.from === p.h.to ? p.h.from : `${p.h.from} 至 ${p.h.to}`))}
          {row('本学期', (p) => (p.now.length ? p.now.slice(0, 4).map((o) => <A key={o.code} href={`jw.nwst.edu.cn/course/${o.code}`}>{o.code}</A>) : '不开'))}
          {row('推荐', (p) => p.s && `${one(p.s.avg[0])}，${RECO[Math.round(p.s.avg[0])]}`)}
          {row('给分', (p) => p.s && `${one(p.s.avg[1])}，${GRADE[Math.round(p.s.avg[1])].slice(2)}`)}
          {row('作业量', (p) => p.s && `${one(p.s.avg[2])}，${LOAD[Math.round(p.s.avg[2])].slice(2)}`)}
          {row('有人说', (p) => p.best && `${p.best.text}（${p.best.who}，${p.best.term}）`)}
          {row('也有人说', (p) => p.worst && `${p.worst.text}（${p.worst.who}，${p.worst.term}）`)}
          {row('点评', (p) => (p.n ? <A href={courseHref(c.code, `?t=${p.name}`)}>看全部 {p.n} 条</A> : '还没有'))}
        </tbody>
      </table>
    </>
  )
}
