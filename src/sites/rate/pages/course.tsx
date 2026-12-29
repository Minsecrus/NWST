import { useState, type FormEvent } from 'react'
import { COURSE } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { slotText } from '@/sites/jw/courses'
import { act, worldNow, type World } from '@/world/ledger'
import { stamp } from '@/world/time'
import { planAsk, planReview } from '../engine'
import { byTerm, canAnswer, canReview, follows, GRADE, history, LOAD, myReview, questions, reviews, stat, votes, type Course, type Item, type Score } from '../model'
import { courseHref, Line, RECO, ReviewItem, Sure, teacherHref } from './parts'

const SORTS = [['', '最新'], ['up', '最有用'], ['good', '评价高的在前'], ['bad', '评价低的在前']] as const
const one = (n: number) => n.toFixed(1)

export function CoursePage({ c, w }: { c: Course; w: World }) {
  const { path, query, go } = useSite()
  const [open, setOpen] = useState(false)
  const [all, setAll] = useState(false)
  const lab = c.code === COURSE.oldCode
  // 十二年前的课，没有人再修过它，页面只剩下当年的点评
  const closed = lab && w.flags.ending !== 'PASS'
  const items = reviews(w, c)
  const old = items.filter((r) => r.old)
  const recent = items.filter((r) => !r.old)
  const get = (k: string) => query.get(k) ?? ''
  const [who, term, sort, level] = [get('t'), get('term'), get('sort'), Number(get('s'))]
  const tab = get('tab') === 'ask' ? 'ask' : 'review'
  const href = (over: Record<string, string>) => {
    const q = Object.entries({ tab: get('tab'), t: who, term, sort, s: get('s'), ...over }).filter(([, v]) => v).map(([k, v]) => `${k}=${v}`).join('&')
    return (path === '/' ? courseHref(c.code) : path) + (q ? '?' + q : '')
  }
  const s = stat(recent)
  const past = history(c)
  const terms = [...new Set(recent.map((r) => r.term))].sort(byTerm)
  const shown = recent
    .filter((r) => (!who || r.teacher === who) && (!term || r.term === term) && (!level || r.score?.[0] === level))
    .sort((a, b) => (sort === 'up' ? votes(w, b).up - votes(w, a).up : sort === 'good' ? (b.score?.[0] ?? 0) - (a.score?.[0] ?? 0) : sort === 'bad' ? (a.score?.[0] ?? 9) - (b.score?.[0] ?? 9) : 0))
  const oldest = old.filter((r) => !who || r.teacher === who)
  const followed = follows(w).includes(c.code)
  useTitle(c.name)
  useSeen('course2014', lab)
  const by = `教师 ${c.teachers.join('、')}`
  const dept = `开课单位 ${c.dept}`
  usePageShot({
    title: `${c.name} 点评`,
    lines: [`${c.code} ${c.name}`, by + (c.term ? `，${c.term}` : ''), dept, ...(lab ? (open ? [old[0].text] : []) : c.say ? [c.say] : shown.slice(0, 2).map((r) => r.text))],
    ...(lab ? { tag: 'course2014' } : {}),
  })
  const asks = questions(w, c.code)
  return (
    <>
      <div className="rate-head">
        <h1>{c.name}</h1>
        {!closed && <button className="btn plain" onClick={() => act('rate.follow', { code: c.code, on: !followed })}>{followed ? '取消关注' : '关注'}</button>}
      </div>
      <p className="rate-by rate-facts">
        <span>{c.code}{c.old && `（旧 ${c.old}）`}</span>
        <span>教师 {c.teachers.length > 6 ? c.teachers.slice(0, 6).join('、') + ' 等' : c.teachers.map((t, i) => <span key={t}>{i > 0 && '、'}<A href={teacherHref(t)}>{t}</A></span>)}</span>
        <span>{c.dept.endsWith('中心') || c.dept === '学生工作处' ? dept : <>开课单位 <A href={'/dept/' + c.dept}>{c.dept}</A></>}</span>
        {c.credit !== undefined && <span>{c.credit} 学分</span>}
        {c.term && <span>{c.term}</span>}
      </p>
      {c.book && <p className="rate-facts" style={{ marginTop: 2 }}>参考书 {c.book}</p>}
      {c.say && <p className="rate-say">{c.say}</p>}

      {(s || c.teachers.length > 1) && (
        <div className="rate-grid">
          {s && <Bars s={s} level={level} href={(k) => href({ s: level === k ? '' : String(k), tab: '' })} />}
          <table className="rate-who">
            <thead><tr><th>教师</th><th>开课</th><th>推荐</th><th>给分</th><th>作业量</th></tr></thead>
            <tbody>
              {past.map((h) => {
                const x = stat(recent.filter((r) => r.teacher === h.teacher))
                return (
                  <tr key={h.teacher}>
                    <td><A href={href({ t: who === h.teacher ? '' : h.teacher, tab: '' })} aria-current={who === h.teacher ? 'true' : undefined}>{h.teacher}</A></td>
                    <td>{h.from === h.to ? h.from : `${h.from} 至 ${h.to}`}</td>
                    <td>{x && one(x.avg[0])}</td><td>{x && one(x.avg[1])}</td><td>{x && one(x.avg[2])}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {past.length > 1 && <p><A href={`/compare?c=${c.code}&a=${past[0].teacher}&b=${past[1].teacher}`}>比较两位老师</A></p>}

      {c.now.length > 0 && (
        <>
          <h2>本学期课堂</h2>
          <table className="rate-now">
            <tbody>
              {c.now.filter((o) => !who || o.teacher === who).slice(0, all ? undefined : 5).map((o) => (
                <tr key={o.code}>
                  <td><A href={`jw.nwst.edu.cn/course/${o.code}`}>{o.code}</A></td>
                  <td>{o.teacher}</td>
                  <td>{o.slots.map(slotText).join('，')}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!all && !who && c.now.length > 5 && <button className="btn plain" onClick={() => setAll(true)}>展开全部 {c.now.length} 个课堂</button>}
        </>
      )}

      {!closed && <div className="rate-tabs">
        <nav>
          <A href={href({ tab: '' })} aria-current={tab === 'review' ? 'page' : undefined}>点评</A>
          <A href={href({ tab: 'ask' })} aria-current={tab === 'ask' ? 'page' : undefined}>提问{asks.length > 0 && ` ${asks.length}`}</A>
        </nav>
        {tab === 'review' && recent.length > 3 && (
          <span>
            {c.teachers.length > 1 && <select aria-label="教师" value={who} onChange={(e) => go(href({ t: e.target.value }))}><option value="">全部教师</option>{c.teachers.map((t) => <option key={t}>{t}</option>)}</select>}
            {terms.length > 1 && <select aria-label="学期" value={term} onChange={(e) => go(href({ term: e.target.value }))}><option value="">全部学期</option>{terms.map((t) => <option key={t}>{t}</option>)}</select>}
            <select aria-label="排序" value={sort} onChange={(e) => go(href({ sort: e.target.value }))}>{SORTS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select>
          </span>
        )}
      </div>}

      {tab === 'ask' ? (
        <Asks c={c} w={w} />
      ) : (
        <>
          {!closed && <Mine c={c} w={w} />}
          <ul className="rows rate-list" style={closed ? { marginTop: 14 } : undefined}>
            {shown.filter((r) => !r.mine).map((r) => <ReviewItem key={r.id} r={r} c={c} w={w} />)}
            {!shown.length && (who || term || level > 0) && <li>没有符合条件的点评。<A href={path === '/' ? courseHref(c.code) : path}>看全部</A></li>}
            {!items.length && <li>还没有点评。</li>}
            {oldest.length > 0 && !open && !term && !level && (
              <li><button className="btn plain" onClick={() => setOpen(true)}>展开 2018 年以前的 {oldest.length} 条点评</button></li>
            )}
            {open && !term && !level && oldest.map((r) => <ReviewItem key={r.id} r={r} c={c} w={w} />)}
          </ul>
        </>
      )}
    </>
  )
}

/** 推荐程度的分布，点一条只看这一档 */
function Bars({ s, level, href }: { s: { n: number; bars: number[] }; level: number; href(k: number): string }) {
  const max = Math.max(...s.bars)
  return (
    <ul className="rate-bars" aria-label="推荐程度分布">
      {s.bars.map((n, i) => {
        const k = 5 - i
        return (
          <li key={k}>
            <A href={href(k)} aria-current={level === k ? 'true' : undefined} title={`${RECO[k]}：${n} 人，占 ${Math.round((n / s.n) * 100)}%`}>
              <span>{RECO[k]}</span>
              <i>{n > 0 && <b style={{ width: `${(n / max) * 100}%` }} />}</i>
              <em>{n}</em>
            </A>
          </li>
        )
      })}
    </ul>
  )
}

function Mine({ c, w }: { c: Course; w: World }) {
  const [form, setForm] = useState(false)
  const [no, setNo] = useState('')
  const can = canReview(w, c)
  const mine = myReview(w, c.code)
  if (form) return <Form c={c} old={mine} can={can as Exclude<typeof can, string>} done={() => setForm(false)} />
  if (mine) return <ul className="rows rate-list rate-mine"><ReviewItem r={mine} c={c} w={w} onEdit={() => setForm(true)} /></ul>
  return (
    <p className="rate-write">
      <button className="btn" onClick={() => (typeof can === 'string' ? setNo(can) : setForm(true))}>写点评</button>
      {no}
    </p>
  )
}

const FIELDS: [string, string[]][] = [['推荐', RECO], ['给分', GRADE.map((x) => x.replace('给分', ''))], ['作业', LOAD.map((x) => x.replace('作业', ''))]]
function Form({ c, old, can, done }: { c: Course; old?: Item; can: { term: string; teacher: string }; done(): void }) {
  const [score, setScore] = useState<number[]>(old?.score ?? [0, 0, 0])
  const [text, setText] = useState(old?.text ?? '')
  const long = [...text.trim()].length
  const ok = score.every(Boolean) && long >= 10
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ok) return
    const now = worldNow()
    if (old) act('rate.edit', { review: old.id, score: score as Score, text: text.trim() })
    else act('rate.review', { code: c.code, name: c.name, teacher: can.teacher, term: can.term, score: score as Score, text: text.trim(), ...planReview(now, c, score as Score, text.trim()) })
    done()
  }
  return (
    <form className="rate-form" onSubmit={submit}>
      {FIELDS.map(([label, words], i) => (
        <fieldset key={label}>
          <legend>{label}</legend>
          {words.slice(1).map((x, n) => (
            <label key={x}><input type="radio" name={label} checked={score[i] === n + 1} onChange={() => setScore(score.map((v, j) => (j === i ? n + 1 : v)))} />{x}</label>
          ))}
        </fieldset>
      ))}
      <textarea aria-label="点评" placeholder="作业多不多，考什么，给下一届一句话" value={text} onChange={(e) => setText(e.target.value)} />
      <button className="btn" disabled={!ok}>{old ? '保存' : '发布'}</button>
      <button type="button" className="btn plain" onClick={done}>取消</button>
      {text.trim() && long < 10 && <span className="soft">至少写十个字</span>}
    </form>
  )
}

function Asks({ c, w }: { c: Course; w: World }) {
  const list = questions(w, c.code)
  return (
    <>
      <Line placeholder="问问上过这门课的人" button="提问" onSend={(text) => { const now = worldNow(); act('rate.ask', { code: c.code, name: c.name, text, words: planAsk(now, c, text) }) }} />
      <ul className="rows rate-list rate-asks">
        {list.map((q) => (
          <li key={q.id}>
            <h3>{q.text}</h3>
            <p className="rate-by">
              <span>{q.who}</span><span>{stamp(q.at)}</span>
              {q.mine && <Sure label="删除" ask="删掉这个提问？" onYes={() => act('rate.delete', { item: q.id })} />}
            </p>
            {q.answers.map((a) => (
              <div key={a.id}>
                <p>{a.text}</p>
                <p className="rate-by">
                  <span>{a.who}</span><span>{stamp(a.at)}</span>
                  {a.mine && <Sure label="删除" ask="删掉这个回答？" onYes={() => act('rate.delete', { item: a.id })} />}
                </p>
              </div>
            ))}
            {!q.mine && canAnswer(w, c) && !q.answers.some((a) => a.mine) && <Answer ask={q.id} c={c} />}
            {!q.answers.length && q.mine && <p className="soft">还没有人回答。</p>}
          </li>
        ))}
      </ul>
    </>
  )
}
function Answer({ ask, c }: { ask: string; c: Course }) {
  const [open, setOpen] = useState(false)
  if (!open) return <p className="rate-acts"><button type="button" onClick={() => setOpen(true)}>回答</button></p>
  return <Line placeholder="你的回答" button="回答" onSend={(text) => act('rate.answer', { ask, code: c.code, name: c.name, text })} />
}
