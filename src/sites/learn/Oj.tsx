import { useRef, useState, type KeyboardEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { files } from '@/world/files'
import { act, useWorld } from '@/world/ledger'
import { problem, type Problem } from './problems'
import { runJudge, scoreOf } from './runjudge'
import { tries, type Space, type Try } from './spaces'
import { DUES } from './term'
import { Crumb, Doc, Download, draftOf, keep, Missing, num, when } from './ui'

export function Oj({ s, id }: { s: Space; id: string }) {
  const p = problem(id)
  // 实验 1 的在线测试挂在计算系统概论下面
  if (!p || (p.week === 0) !== !!s.main?.labs || !s.main) return <Missing />
  return <Judge key={id} s={s} p={p} />
}

function Judge({ s, p }: { s: Space; p: Problem }) {
  const w = useWorld()
  const { query, go } = useSite()
  const key = `oj/${p.id}`
  const list = tries(w, p.id)
  const [code, setCode] = useState(() => draftOf(key)?.text[0] ?? list[0]?.code ?? p.starter)
  const [busy, setBusy] = useState<number | null>(null)
  const due = DUES.find((d) => d.course === s.code && d.item === `hw${p.week}`)?.due
  const late = p.week === 0 || (due !== undefined && w.clock > due)
  const shown = list.find((t) => t.id === query.get('t')) ?? list[0]
  const back = p.week ? `/course/${s.code}/hw/${p.week}` : `/course/${s.code}/lab/1`
  useTitle(p.title)
  usePageShot({ title: p.title, lines: [`${s.name}  ${p.pts} 分`, ...(shown ? [`${when(shown.at)}  ${shown.v}  ${num(shown.score)} / ${p.pts}`] : []), ...(shown?.cases ?? []).map((c, i) => `${i + 1}  ${c.v}`)] })

  const write = (v: string) => {
    setCode(v)
    keep(key, v.trim() && v !== p.starter ? { text: [v] } : undefined)
  }
  const send = async () => {
    setBusy(0)
    const r = await runJudge(p, code, setBusy)
    setBusy(null)
    // 只留看得见的那部分输出，免得存档越滚越大
    const cases = r.cases.map((c) => ({ v: c.v, got: c.got.slice(0, 600), ...(c.note ? { note: c.note } : {}) }))
    act('learn.run', { course: s.code, name: s.name, problem: p.id, title: p.title, code, v: r.v, warnings: r.warnings, log: r.log.slice(0, 3000), cases, score: scoreOf(p, r), ...(late ? { late: true } : {}) })
    keep(key, undefined)
    if (query.get('t')) go(`/course/${s.code}/oj/${p.id}`)
    else requestAnimationFrame(() => document.getElementById('learn-result')?.scrollIntoView({ block: 'nearest' }))
  }
  return (
    <article>
      <Crumb s={s} title={p.title}>
        <A href={back}>{p.week ? `作业 ${p.week}` : '实验 1'}</A>
        <span>{p.pts} 分</span>
        {due !== undefined && <span>{when(due)} 截止</span>}
      </Crumb>
      {late && <p className="learn-note">{p.week ? '已经截止，还可以交上来练习，不改成绩。' : '练习用，不计入实验成绩。'}</p>}
      <Doc src={p.desc} />
      <dl className="learn-io"><dt>输入</dt><dd>{p.input}</dd><dt>输出</dt><dd>{p.output}</dd></dl>
      {p.cases.slice(0, p.shown).map((c, i) => (
        <div className="learn-sample" key={i}>
          <div><h3>样例输入{p.shown > 1 ? ` ${i + 1}` : ''}</h3><pre>{c.in}</pre></div>
          <div><h3>样例输出{p.shown > 1 ? ` ${i + 1}` : ''}</h3><pre>{c.out}</pre></div>
        </div>
      ))}
      <h2>代码</h2>
      <Editor value={code} set={write} />
      <div className="learn-send">
        <button className="btn" disabled={busy !== null || !code.trim()} onClick={send}>{busy === null ? '提交评测' : busy ? `评测中 ${busy} / ${p.cases.length}` : '编译中'}</button>
        <Load into={write} />
        <Download name={p.week ? `${p.id.replace('-', '_')}.c` : 'bits.c'} text={code}>存为文件</Download>
        <button type="button" className="btn plain" onClick={() => write(p.starter)}>恢复框架</button>
      </div>
      {shown && <Result p={p} t={shown} />}
      {list.length > 0 && (
        <>
          <h2>提交记录</h2>
          <table className="learn-table">
            <thead><tr><th>时间</th><th>结果</th><th>得分</th><th>代码</th></tr></thead>
            <tbody>
              {list.map((t) => (
                <tr key={t.id}>
                  <td className="nowrap"><A href={`?t=${t.id}`} aria-current={t === shown ? 'true' : undefined}>{when(t.at)}</A></td>
                  <td className="nowrap">{t.v}</td>
                  <td className="nowrap">{t.late ? '练习' : num(t.score)}</td>
                  <td><button className="btn plain" onClick={() => write(t.code)}>载入</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </article>
  )
}

function Load({ into }: { into: (text: string) => void }) {
  const w = useWorld()
  const mine = files(w)
  if (!mine.length) return null
  return (
    <select aria-label="从下载内容读入" value="" onChange={(e) => { const f = mine.find((x) => x.id === e.target.value); if (f) into(f.text) }}>
      <option value="">从下载内容读入</option>
      {mine.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  )
}

function Result({ p, t }: { p: Problem; t: Try }) {
  const warn = t.log && t.cases?.length
  const extra = p.harness
  const cases = t.cases?.filter((c) => c.v !== '未测') ?? []
  return (
    <section id="learn-result">
      <h2>{t.v}</h2>
      {t.log && (
        <>
          {warn ? <p>编译有警告，这道题按九折计。</p> : null}
          <pre className="learn-log">{t.log}</pre>
        </>
      )}
      {cases.length > 0 && (
        <table className="learn-table learn-cases">
          <thead><tr><th>点</th><th>结果</th>{!extra && <th>输入</th>}<th>你的输出</th>{!extra && <th>正确输出</th>}</tr></thead>
          <tbody>
            {cases.map((c, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td className="nowrap">{c.v}</td>
                {!extra && <td><pre>{p.cases[i]?.in.trimEnd()}</pre></td>}
                <td><pre>{show(c.got) || (c.note ? '' : '（没有输出）')}</pre>{c.note && <p>{c.note}</p>}</td>
                {!extra && <td><pre>{p.cases[i]?.out.trimEnd()}</pre></td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {cases.length > 0 && cases.length < p.cases.length && <p className="learn-note">第 {cases.length} 个点超时，后面的没有再测。</p>}
    </section>
  )
}
/** 行末的空格看不见，格式错误多半出在这里，画出来 */
const show = (s: string) => s.replace(/\n$/, '').replace(/[ \t]+$/gm, (m) => '␣'.repeat(m.length))

/** 带行号的输入框。Tab 插四个空格，回车跟着上一行缩进 */
function Editor({ value, set }: { value: string; set: (v: string) => void }) {
  const gutter = useRef<HTMLPreElement>(null)
  const lines = value.split('\n').length
  const insert = (el: HTMLTextAreaElement, text: string, from = el.selectionStart) => {
    const to = el.selectionEnd
    set(value.slice(0, from) + text + value.slice(to))
    requestAnimationFrame(() => el.setSelectionRange(from + text.length, from + text.length))
  }
  const key = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const el = e.currentTarget
    if (e.key === 'Tab' && !e.shiftKey && !e.ctrlKey) {
      e.preventDefault()
      insert(el, '    ')
    } else if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      const line = value.slice(value.lastIndexOf('\n', el.selectionStart - 1) + 1, el.selectionStart)
      const lead = /^[ \t]*/.exec(line)![0] + (/\{\s*$/.test(line) ? '    ' : '')
      if (!lead) return
      e.preventDefault()
      insert(el, '\n' + lead)
    } else if (e.key === '}' && /^[ \t]+$/.test(value.slice(value.lastIndexOf('\n', el.selectionStart - 1) + 1, el.selectionStart))) {
      e.preventDefault()
      insert(el, '}', Math.max(value.lastIndexOf('\n', el.selectionStart - 1) + 1, el.selectionStart - 4))
    }
  }
  return (
    <div className="learn-code">
      <pre ref={gutter} aria-hidden>{Array.from({ length: lines }, (_, i) => i + 1).join('\n')}</pre>
      <textarea aria-label="代码" spellCheck={false} autoCapitalize="off" wrap="off" value={value} onChange={(e) => set(e.target.value)} onKeyDown={key} onScroll={(e) => gutter.current && (gutter.current.scrollTop = e.currentTarget.scrollTop)} />
    </div>
  )
}
