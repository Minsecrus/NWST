import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { BLOCKS } from '@/sites/jw/courses'
import { dateOf, held, LAST } from '@/sites/jw/calendar'
import { INTRO } from '@/sites/jw/intro'
import { sizeText } from '@/world/files'
import { act, of, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { clockOf, dayName, weekday, weekOf } from '@/world/time'
import { board, classmates } from './people'
import { papers, plainText, type Space } from './spaces'
import { points, right, total } from './quizzes'
import { DUES, TA } from './term'
import type { Question, Quiz } from './types'
import { clock, Crumb, Doc, Download, draftOf, Head, keep, Missing, num, Rich, Sure, when } from './ui'
import { changes, quizDone, team } from './world'

const write = (mail: string) => `mail.nwst.edu.cn/write?to=${encodeURIComponent(mail)}`

// ---- 小测 ----

export function Quizzes({ s, n }: { s: Space; n?: string }) {
  const w = useWorld()
  const list = s.main?.quizzes ?? []
  const z = n ? list[Number(n) - 1] : undefined
  if (!s.main || (n && !z)) return <Missing />
  if (z) return <QuizPage key={z.item} s={s} z={z} />
  return <QuizList s={s} list={list} now={w.clock} />
}
function QuizList({ s, list, now }: { s: Space; list: Quiz[]; now: number }) {
  const w = useWorld()
  useTitle(`${s.name} 小测`)
  usePageShot({ title: `${s.name} 小测`, lines: list.map((z) => z.title) })
  return (
    <>
      <Head s={s} />
      <table className="learn-table learn-top">
        <thead><tr><th>小测</th><th>开放</th><th>截止</th><th>得分</th></tr></thead>
        <tbody>
          {list.map((z, i) => {
            const d = DUES.find((x) => x.course === s.code && x.item === z.item)!
            const done = z.mine ? points(z, z.mine) : quizDone(w, s.code, z.item)?.score
            return (
              <tr key={z.item}>
                <td>{(d.open ?? 0) <= now ? <A href={`/course/${s.code}/quiz/${i + 1}`}>{z.title}</A> : z.title}</td>
                <td className="nowrap">{when(d.open!)}</td>
                <td className="nowrap">{when(d.due)}</td>
                <td className="nowrap">{done !== undefined ? `${num(done)} / ${total(z)}` : d.due <= now ? '缺考' : ''}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

const ABC = 'ABCDEF'
function QuizPage({ s, z }: { s: Space; z: Quiz }) {
  const w = useWorld()
  const d = DUES.find((x) => x.course === s.code && x.item === z.item)!
  const key = `${s.code}/${z.item}`
  const done = z.mine ?? quizDone(w, s.code, z.item)?.picks
  const [picks, setPicks] = useState<string[]>(() => draftOf(key)?.text ?? z.questions.map(() => ''))
  const [ask, setAsk] = useState('')
  const shut = !done && d.due <= w.clock
  useTitle(`${s.name} ${z.title}`)
  usePageShot({ title: `${s.name} ${z.title}`, lines: done ? [`${num(points(z, done))} / ${total(z)}`, ...z.questions.map((q, i) => `${i + 1}  ${done[i] || '未答'}  ${right(q, done[i] ?? '') ? '对' : '错'}`)] : [`${when(d.due)} 截止`] })
  if ((d.open ?? 0) > w.clock) return <Missing />
  const pick = (i: number, v: string) => {
    const next = picks.map((x, k) => (k === i ? v : x))
    setPicks(next)
    setAsk('')
    keep(key, { text: next })
  }
  const send = (sure: boolean) => {
    const blank = picks.flatMap((p, i) => (p.trim() ? [] : [i + 1]))
    if (!sure) return setAsk(blank.length ? `第 ${blank.join('、')} 题还没有答。只能交一次，确定交吗？` : '只能交一次，确定交吗？')
    act('learn.quiz', { course: s.code, name: s.name, item: z.item, title: z.title, picks, score: points(z, picks), full: total(z) })
    keep(key, undefined)
  }
  return (
    <article className="learn-narrow">
      <Crumb s={s} title={z.title}><span>{when(d.due)} 截止</span></Crumb>
      {done && <p className="learn-note">{num(points(z, done))} / {total(z)}</p>}
      {shut && <p className="learn-note">已截止，这次没有交，按 0 分计。答案在下面，自己对一遍。</p>}
      <ol className="learn-quiz">
        {z.questions.map((q, i) => (
          <li key={i}>
            <Rich src={q.ask} />
            <Ask q={q} name={`q${i}`} v={done ? (done[i] ?? '') : picks[i]} lock={!!done || shut} set={(v) => pick(i, v)} />
            {(done || shut) && <p className="learn-say">{done ? (right(q, done[i] ?? '') ? `对，${q.pts} 分。` : `错，应为 ${q.key}${q.unit ? ' ' + q.unit : ''}。`) : `应为 ${q.key}${q.unit ? ' ' + q.unit : ''}。`}<Rich src={q.why} tag="span" /></p>}
          </li>
        ))}
      </ol>
      {!done && !shut && (
        <div className="learn-send">
          <button className="btn" onClick={() => send(false)}>交卷</button>
          {ask && <span role="alert">{ask}<button className="btn plain" onClick={() => send(true)}>交卷</button><button className="btn plain" onClick={() => setAsk('')}>再看看</button></span>}
        </div>
      )}
    </article>
  )
}
function Ask({ q, name, v, lock, set }: { q: Question; name: string; v: string; lock: boolean; set: (v: string) => void }) {
  if (q.kind === 'num') return <p className="learn-num"><input type="text" inputMode="decimal" aria-label="答案" value={v} disabled={lock} onChange={(e) => set(e.target.value)} />{q.unit}</p>
  const many = q.kind === 'many'
  return (
    <div className="learn-opts">
      {q.opts!.map((o, i) => {
        const c = ABC[i]
        return (
          <label key={c}>
            <input type={many ? 'checkbox' : 'radio'} name={name} checked={v.includes(c)} disabled={lock} onChange={(e) => set(many ? [...ABC].filter((x) => (x === c ? e.target.checked : v.includes(x))).join('') : c)} />
            <b>{c}</b><Rich src={o} tag="span" />
          </label>
        )
      })}
      {many && !lock && <small>可以多选，选全才得分。</small>}
    </div>
  )
}

// ---- 资料 ----

export function Files({ s, name }: { s: Space; name?: string }) {
  const list = papers(s)
  const p = list.find((x) => x.name === name)
  if (name && !p) return <Missing />
  return p ? <Paper s={s} name={p.name} /> : <FileList s={s} />
}
function FileList({ s }: { s: Space }) {
  const list = papers(s)
  const info = INTRO[s.code.split('.')[0]]
  useTitle(`${s.name} 资料`)
  usePageShot({ title: `${s.name} 资料`, lines: list.map((p) => `${p.name}  ${p.title}`) })
  return (
    <>
      <Head s={s} />
      {info && (
        <dl className="learn-io">
          <dt>内容</dt><dd>{info.text}</dd>
          <dt>考核</dt><dd>{info.assess}</dd>
          {info.book && <><dt>教材</dt><dd>{info.book}</dd></>}
        </dl>
      )}
      {list.length > 0 && <table className="learn-table learn-top">
        <thead><tr><th>文件</th><th>内容</th><th>大小</th><th></th></tr></thead>
        <tbody>
          {list.map((p) => (
            <tr key={p.name}>
              <td className="nowrap"><A href={`/course/${s.code}/files/${p.name}`}>{p.name}</A></td>
              <td>{p.title}{p.at && !p.title.includes(p.at) ? `（${p.at}）` : ''}</td>
              <td className="nowrap">{sizeText(plainText(p))}</td>
              <td className="nowrap"><Download name={p.name} text={plainText(p)} /></td>
            </tr>
          ))}
        </tbody>
      </table>}
    </>
  )
}
function Paper({ s, name }: { s: Space; name: string }) {
  const p = papers(s).find((x) => x.name === name)!
  const doc = p.name.endsWith('.md') && p.name !== 'report.md'
  useTitle(p.name)
  usePageShot({ title: p.name, lines: p.text.split('\n').filter((l) => l.trim()).slice(0, 12) })
  return (
    <article className={doc ? 'learn-narrow' : undefined}>
      <Crumb s={s} title={p.title}><A href={`/course/${s.code}/files`}>资料</A><Download name={p.name} text={plainText(p)}>下载 {p.name}</Download></Crumb>
      {doc ? <Doc src={p.text.replace(/^# .*\n/, '')} /> : <pre className="learn-file">{p.text}</pre>}
    </article>
  )
}

// ---- 成员 ----

export function People({ s }: { s: Space }) {
  const { query, go } = useSite()
  const q = (query.get('q') ?? '').trim()
  const [find, setFind] = useState(q)
  const all = classmates(s)
  const list = q ? all.filter((x) => x.name.includes(q) || x.college.includes(q)) : all
  const ta = TA[s.code]
  useTitle(`${s.name} 成员`)
  usePageShot({ title: `${s.name} 成员`, lines: [`教师 ${s.teacher}`, ...(ta ? [`助教 ${ta.name} ${ta.mail}`] : []), ...list.slice(0, 6).map((x) => `${x.name} ${x.college}`)] })
  return (
    <>
      <Head s={s} />
      {ta && <dl className="learn-io"><dt>助教</dt><dd>{ta.name}　<A href={write(ta.mail)}>{ta.mail}</A></dd></dl>}
      <form className="learn-form" onSubmit={(e: FormEvent) => (e.preventDefault(), go(find.trim() ? '?q=' + encodeURIComponent(find.trim()) : `/course/${s.code}/people`))}>
        <input type="search" aria-label="查找同学" placeholder="姓名或学院" value={find} onChange={(e) => setFind(e.target.value)} />
        <button className="btn">查找</button>
      </form>
      {list.length ? (
        <table className="learn-table learn-top">
          <thead><tr><th>姓名</th><th>学院</th><th>邮箱</th></tr></thead>
          <tbody>{list.map((x) => <tr key={x.name}><td className="nowrap">{x.name}</td><td>{x.college}</td><td>{x.mail && <A href={write(x.mail)}>{x.mail}</A>}</td></tr>)}</tbody>
        </table>
      ) : <p className="learn-note">班里没有叫“{q}”的同学。</p>}
    </>
  )
}

// ---- 签到 ----

const HM = (t: string) => t.split(':').reduce((a, b) => a * 60 + +b, 0)
interface Meet {
  from: number
  to: number
  room: string
  note?: string
}
/** 这门课从开学到第 16 周每一次上课 */
function meets(s: Space): Meet[] {
  const out: Meet[] = []
  for (let k = 1; k <= LAST; k++)
    for (let d = 1; d <= 7; d++)
      for (const { s: x } of held([s], k, d)) {
        const b = BLOCKS.find((y) => y.from === x.from)!
        const day = clockOf(dateOf(k, d))
        out.push({ from: day + HM(b.time[0]), to: day + HM(b.time[1]), room: x.room, ...(x.note ? { note: x.note } : {}) })
      }
  return out
}

export function SignIn({ s }: { s: Space }) {
  const w = useWorld()
  const [code, setCode] = useState('')
  const [say, setSay] = useState('')
  const joined = changes(w).filter((x) => x.add && x.c.code === s.code).at(-1)?.at ?? -Infinity
  const all = meets(s)
  const past = all.filter((m) => m.to <= w.clock && m.from >= joined)
  const now = all.find((m) => m.from - 5 <= w.clock && w.clock < m.to)
  const next = all.find((m) => m.from > w.clock)
  useTitle(`${s.name} 签到`)
  usePageShot({ title: `${s.name} 签到`, lines: past.slice(-6).map((m) => `${when(m.from)} ${m.room} 已到`) })
  const send = (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{4}$/.test(code.trim())) return setSay('签到码是四位数字。')
    if (now) return setSay(`签到失败：你的设备没有连在 ${now.room} 的接入点上。请在教室里连上 NWST-WLAN 再试，或者下课前找老师补签。`)
    setSay(`现在没有开放的签到。签到码由老师在课上放出，十分钟内有效。${next ? `下一次课是${dayName(next.from)} ${clock(next.from)}，${next.room}。` : ''}`)
  }
  return (
    <>
      <Head s={s} />
      <form className="learn-form" onSubmit={send}>
        <input type="text" inputMode="numeric" aria-label="签到码" placeholder="四位签到码" maxLength={4} value={code} onChange={(e) => (setCode(e.target.value), setSay(''))} />
        <button className="btn">签到</button>
      </form>
      {say && <p className="learn-note" role="alert">{say}</p>}
      {past.length > 0 ? (
        <table className="learn-table learn-top">
          <thead><tr><th>周</th><th>时间</th><th>教室</th><th>签到</th></tr></thead>
          <tbody>
            {[...past].reverse().map((m) => (
              <tr key={m.from}><td>{weekOf(m.from)}</td><td className="nowrap">{when(m.from)} {dayName(((weekday(m.from) - 1) % 7) * 1440)}</td><td className="nowrap">{m.room}{m.note ? ` ${m.note}` : ''}</td><td>已到</td></tr>
            ))}
          </tbody>
        </table>
      ) : <p className="learn-note">选上这门课以后还没有上过课。</p>}
    </>
  )
}

// ---- 分组 ----

export function Group({ s }: { s: Space }) {
  const w = useWorld()
  const mine = team(w)
  const due = DUES.find((d) => d.item === 'team')!.due
  const { lone, teams } = board(w.clock, mine?.ok ? mine.mate : undefined)
  const last = of(w, 'learn.team').at(-1)
  const no = last?.op === 'ask' && last.reply && last.reply.at <= w.clock && !last.reply.ok ? last : undefined
  const refused = new Set(of(w, 'learn.team').filter((a) => a.op === 'ask' && a.reply && !a.reply.ok && a.reply.at <= w.clock).map((a) => a.mate))
  useTitle('实验 3 分组')
  usePageShot({ title: '实验 3 分组', lines: [mine ? (mine.ok ? `我和${mine.mate}一组` : `等 ${mine.mate} 答复`) : '还没有分组', ...teams.slice(0, 6).map(([a, b], i) => `第 ${i + 1} 组 ${a} ${b}`)] })
  if (!s.main?.labs) return <Missing />
  const ask = (name: string) => {
    const p = lone.find((x) => x.name === name)!
    act('learn.team', { op: 'ask', team: '', mate: name, reply: { at: w.clock + p.mins, ok: p.ok, text: p.re } })
  }
  const open = w.clock < due
  return (
    <>
      <Head s={s} />
      <p className="learn-note"><A href={`/course/${s.code}/lab/3`}>实验 3</A> 两人一组，{when(due)} 截止。对方同意才算数，没有组好的由助教安排。</p>
      {mine && (
        <p className="learn-note">
          {mine.ok ? `你和${mine.mate}一组。` : `已经邀请${mine.mate}，等对方答复。`}
          {open && <Sure label={mine.ok ? '退出这一组' : '撤回邀请'} ask={mine.ok ? `退出以后${mine.mate}会收到通知，要重新找人。` : '撤回？'} yes={mine.ok ? '退出' : '撤回'} go={() => act('learn.team', { op: 'quit', team: '', mate: mine.mate })} />}
        </p>
      )}
      {no && !mine && <p className="learn-note">{no.mate}：{no.reply!.text}</p>}
      {lone.length > 0 && (
        <>
          <h2>还没有组的</h2>
          <table className="learn-table">
            <tbody>
              {lone.map((x) => (
                <tr key={x.name}>
                  <td className="nowrap">{x.name}</td>
                  <td>{x.say}</td>
                  <td className="nowrap">{!mine && open && (refused.has(x.name) ? '没有同意' : <button className="btn plain" onClick={() => ask(x.name)}>邀请</button>)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
      <h2>已经组好的</h2>
      <table className="learn-table">
        <tbody>
          {[...teams, ...(mine?.ok ? [[ME.name, mine.mate]] : [])].map(([a, b], i) => <tr key={a}><td className="nowrap">第 {i + 1} 组</td><td>{a}、{b}</td></tr>)}
        </tbody>
      </table>
    </>
  )
}
