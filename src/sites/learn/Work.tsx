import { useState } from 'react'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { backAt, codeOf, counted, space, submission, task, tries, type Space, type Task } from './spaces'
import { DUES, LATE, lateRate, RETURNED } from './term'
import { Attach, Crumb, Doc, Download, keep, Missing, num, Symbols, useDrafts, when } from './ui'
import { graded, submits, team, type Doc as File, type Submit } from './world'

const KEYS: Record<string, string> = {
  'MATH1001.03': 'ε N ≤ ≥ ≠ → ∞ ∑ √ ² ⁿ ₙ ∀ ∃',
  'PHYS1001A.01': 'θ φ μ ω √ ² ³ ≈ → ∞ ₁ ₂ °',
  'CS1002A.01': '√ ² ⊕ ≤ ≥ ≠ → ₃ ₄ Σ',
}
const LEN = (t: string) => [...t.replace(/\s/g, '')].length

/** 作业页：题面、答题、批改和提交记录 */
export function Homework({ s, n }: { s: Space; n: number }) {
  const hw = s.main?.weeks[n - 1]?.hw
  if (s.main ? !hw : !s.extra?.hw || n !== 1) return <Missing />
  const t = task(s, `hw${n}`)
  const codes = s.code === 'CS1001A.02' ? codeOf(n) : []
  const title = s.extra?.hw ? s.extra.hw.title : `作业 ${n}`
  const due = t?.due ?? DUES.find((d) => d.course === s.code && d.item === `hw${n}`)!.due
  return (
    <Sheet s={s} item={`hw${n}`} title={title} due={due} t={t} how={hw?.how ?? '在本页提交。迟交一天扣一成，超过一周不收。'} body={hw?.body ?? s.extra!.hw!.body}>
      {codes.length > 0 && <Codes s={s} week={n} />}
    </Sheet>
  )
}

export function LabPage({ s, n }: { s: Space; n: number }) {
  const w = useWorld()
  const lab = s.main?.labs?.[n - 1]
  if (!lab) return <Missing />
  const t = task(s, `lab${n}`)
  const due = DUES.find((d) => d.course === s.code && d.item === `lab${n}`)?.due
  const mate = team(w)
  return (
    <Sheet s={s} item={`lab${n}`} title={lab.title} due={due} dueText={lab.dueText} t={t} how={lab.how} body={lab.body}>
      {lab.files && (
        <>
          <h2>资料</h2>
          <ul className="learn-links">{lab.files.map((f) => <li key={f}><A href={`/course/${s.code}/files/${f}`}>{f}</A></li>)}{n === 1 && <li><A href={`/course/${s.code}/oj/0-1`}>在线测试 bits.c</A></li>}</ul>
        </>
      )}
      {n === 3 && <p className="learn-note"><A href={`/course/${s.code}/group`}>{mate?.ok ? `你和${mate.mate}一组` : '去分组'}</A></p>}
    </Sheet>
  )
}

function Sheet({ s, item, title, due, dueText, how, body, t, children }: { s: Space; item: string; title: string; due?: number; dueText?: string; how: string; body: string; t?: Task; children?: React.ReactNode }) {
  const w = useWorld()
  const [again, setAgain] = useState(false)
  const paper = RETURNED.find((r) => r.course === s.code && r.item === item)
  const all = submits(w, s.code, item)
  const last = all.at(-1)
  const g = graded(w, s.code, item)
  const over = due === undefined ? 0 : w.clock - due
  const open = !paper && !!t && lateRate(s.code, over) > 0
  const writing = open && (!last || again)
  const line = due === undefined ? dueText : `${when(due)} 截止`
  useTitle(`${s.name} ${title}`)
  usePageShot({
    title: `${s.name} ${title}`,
    lines: [line ?? '', how, ...(paper && paper.at <= w.clock ? [`${num(paper.score)} / ${paper.full}`, paper.remark] : g ? [`${num(g.score)} / ${g.full}`, g.remark] : last ? [`${when(last.at)} 已提交`] : [])].filter(Boolean),
  })
  return (
    <article className="learn-narrow">
      <Crumb s={s} title={title}><span>{line}</span></Crumb>
      <p className="learn-note">{how}</p>
      {writing ? (
        <>
          {/* 程序作业的代码题不在这一页写，题面整份照出 */}
          {t!.parts.length === 1 && s.main && <Doc src={body} />}
          {item === 'lab2' && <Doc src={body} />}
          {children}
          <Answer key={again ? last?.id : 'first'} s={s} t={t!} last={last} over={over} done={() => setAgain(false)} />
        </>
      ) : (
        <>
          <Doc src={body} />
          {children}
          {last && t && <Mine s={s} t={t} a={last} g={g} now={w.clock} />}
          {last && open && <p className="learn-note"><button className="btn" onClick={() => setAgain(true)}>重新提交</button></p>}
          {!last && !paper && t && <p className="learn-note">已截止，{LATE[s.code]?.say ?? '超过一周不收'}。</p>}
        </>
      )}
      {paper && paper.at <= w.clock && (
        <>
          <h2>批改</h2>
          <p>{num(paper.score)} / {paper.full}</p>
          <p>{paper.remark}</p>
        </>
      )}
      {(paper || all.length > 0) && <Past list={all} paper={paper?.handed} now={w.clock} />}
    </article>
  )
}

function Answer({ s, t, last, over, done }: { s: Space; t: Task; last?: Submit; over: number; done: () => void }) {
  const key = `${t.course}/${t.item}`
  const drafts = useDrafts()
  const d = drafts[key] ?? { text: last?.text ?? t.parts.map(() => ''), files: last?.files ?? [] }
  const files: File[] = d.files ?? []
  const [ask, setAsk] = useState('')
  const w = useWorld()
  const write = (i: number, v: string) => {
    setAsk('')
    keep(key, { text: t.parts.map((_, k) => (k === i ? v : (d.text[k] ?? ''))), files })
  }
  const send = (sure = false) => {
    const text = t.parts.map((_, i) => d.text[i] ?? '')
    const blank = t.parts.filter((_, i) => !text[i].trim())
    if (blank.length === t.parts.length && !files.length) return setAsk('还什么都没有写。')
    if (blank.length && !files.length && !sure) return setAsk(`${blank.map((p) => p.n).join('、')}还空着。`)
    act('learn.submit', submission(t, text, files, w.clock))
    keep(key, undefined)
    done()
    requestAnimationFrame(() => document.getElementById('learn-mine')?.scrollIntoView({ block: 'nearest' }))
  }
  const solo = t.parts.length === 1
  return (
    <form className="learn-form-hw" onSubmit={(e) => (e.preventDefault(), send())}>
      {KEYS[t.course] && t.item.startsWith('hw') && <Symbols list={KEYS[t.course]} />}
      {t.parts.map((p, i) => (
        <section key={p.n}>
          {!(solo && s.main) && (p.body ? <Doc src={solo ? p.body : `**${i + 1}.** ${p.body}`} /> : <h3>{p.n}</h3>)}
          {solo && s.main && <h2>{p.n}</h2>}
          <textarea className="learn-answer" aria-label={p.n || '作答'} value={d.text[i] ?? ''} rows={t.item === 'lab2' ? 4 : 5} onChange={(e) => write(i, e.target.value)} />
        </section>
      ))}
      <Attach list={files} set={(f) => keep(key, { text: t.parts.map((_, k) => d.text[k] ?? ''), files: f })} />
      <div className="learn-send">
        <button className="btn">{over > 0 ? `提交，${LATE[t.course]?.say.split('，')[0] ?? '迟交一天扣一成'}` : '提交'}</button>
        {last && <button type="button" className="btn plain" onClick={() => { keep(key, undefined); done() }}>不改了</button>}
        {ask ? (
          <span role="alert">{ask}{ask.endsWith('还空着。') && <button type="button" className="btn plain" onClick={() => send(true)}>就这样交</button>}</span>
        ) : drafts[key] ? <span className="soft">草稿已保存</span> : null}
      </div>
    </form>
  )
}

/** 我交上去的和批语 */
function Mine({ s, t, a, g, now }: { s: Space; t: Task; a: Submit; g?: Submit; now: number }) {
  const seen = g?.id === a.id ? g : undefined
  return (
    <section id="learn-mine">
      <h2>我的提交</h2>
      <p>{seen ? <>{num(seen.score)} / {seen.full}，{seen.by}批改于 {when(seen.back)}。{t.parts.length > 1 ? seen.aside : seen.remark}</> : `${when(a.at)} 已提交，${t.by}${backAt(s.code, a.at) - now < 1440 && Math.floor(a.back / 1440) === Math.floor(now / 1440) ? '今晚' : '在' + when(a.back).replace(/ .*/, '') + '晚上'}批改。`}{!seen && g && `上一次的分数是 ${num(g.score)} / ${g.full}。`}</p>
      <Filled t={t} a={a} show={!!seen} />
    </section>
  )
}
function Filled({ t, a, show }: { t: Task; a: Submit; show: boolean }) {
  return (
    <div className="learn-mine">
      {t.parts.map((p, i) => (
        <div key={p.n}>
          {t.parts.length > 1 && <h3>{p.n}{show && a.marks[i] && <span>{num(a.marks[i].got)} / {num(a.marks[i].full)}</span>}</h3>}
          <p className={a.text[i]?.trim() ? 'learn-said' : 'soft'}>{a.text[i]?.trim() || (a.files.length ? '见附件' : '没有写')}</p>
          {show && t.parts.length > 1 && a.marks[i]?.say && a.marks[i].say !== '没有写。' && <p className="learn-say">{a.marks[i].say}</p>}
        </div>
      ))}
      {a.files.map((f) => <p key={f.name}>{f.name} <Download name={f.name} text={f.text} /></p>)}
    </div>
  )
}

function Past({ list, paper, now }: { list: Submit[]; paper?: number; now: number }) {
  const [open, setOpen] = useState('')
  const w = useWorld()
  return (
    <>
      <h2>提交记录</h2>
      <table className="learn-table">
        <thead><tr><th>时间</th><th>内容</th><th>得分</th></tr></thead>
        <tbody>
          {paper !== undefined && <tr><td className="nowrap">{when(paper)}</td><td>作业纸</td><td className="nowrap">{(() => { const r = RETURNED.find((x) => x.handed === paper)!; return r.at <= now ? `${num(r.score)} / ${r.full}` : '待批改' })()}</td></tr>}
          {[...list].reverse().map((a) => {
            const cut = list[list.indexOf(a) + 1]
            const back = a.back <= now && !(cut && cut.at < a.back)
            const words = a.text.reduce((k, x) => k + LEN(x), 0)
            const s = space(w, a.course)
            const t = s && task(s, a.item)
            return (
              <tr key={a.id}>
                <td className="nowrap">{when(a.at)}{a.late > 0 && '，迟交'}</td>
                <td>
                  <button className="btn plain" onClick={() => setOpen(open === a.id ? '' : a.id)}>{[words ? `${words} 字` : '', ...a.files.map((f) => f.name)].filter(Boolean).join('，') || '空'}</button>
                  {open === a.id && t && <Filled t={t} a={a} show={back} />}
                </td>
                <td className="nowrap">{back ? `${num(a.score)} / ${a.full}` : cut ? '已重交' : '待批改'}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

function Codes({ s, week }: { s: Space; week: number }) {
  const w = useWorld()
  return (
    <>
      <h2>评测</h2>
      <table className="learn-table">
        <thead><tr><th>题目</th><th>结果</th><th>得分</th></tr></thead>
        <tbody>
          {codeOf(week).map((p) => {
            const c = counted(w, p.id) ?? tries(w, p.id)[0]
            return (
              <tr key={p.id}>
                <td><A href={`/course/${s.code}/oj/${p.id}`}>{p.title}</A></td>
                <td className="nowrap">{c?.v ?? '未提交'}</td>
                <td className="nowrap">{c && !c.late ? `${num(c.score)} / ${p.pts}` : ''}</td>
              </tr>
            )
          })}
          {week === 1 && <tr><td>四个阶段（书面）</td><td>已批改</td><td>30 / 30</td></tr>}
        </tbody>
      </table>
      {week === 1 && <p className="learn-note">沙一鸣：第 3 题写得清楚。可以再用 nm 看看目标文件里 printf 前面的 U 是什么意思。</p>}
      {week === 2 && <p className="learn-note">沙一鸣：第 2 题最后一个测试点没过，a + b 用 int 加完才转 long long，已经晚了。要先转再加。</p>}
    </>
  )
}
