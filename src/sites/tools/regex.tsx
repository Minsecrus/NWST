import { useEffect, useState } from 'react'
import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Take } from './take'

export interface Hit {
  at: number
  text: string
  groups: [name: string, value: string | undefined][]
}
interface Result {
  hits: Hit[]
  out: string
}
/** 真正去匹配的那一段。放进 Worker 里跑，写成独立的函数，不引用外面的东西 */
export function scan(source: string, flags: string, text: string, to: string): Result {
  const re = new RegExp(source, flags.includes('g') ? flags : flags + 'g')
  const hits: Hit[] = []
  for (const m of text.matchAll(re)) {
    const names = Object.entries(m.groups ?? {})
    hits.push({
      at: m.index,
      text: m[0],
      groups: m.slice(1).map((v, i): [string, string | undefined] => [names.find(([, x], k) => k === i && x === v)?.[0] ?? String(i + 1), v]),
    })
    if (!flags.includes('g') || hits.length >= 5000) break
  }
  return { hits, out: text.replace(new RegExp(source, flags), to.replace(/\\n/g, '\n').replace(/\\t/g, '\t')) }
}

/** 浏览器给的英文报错，换成人话 */
export function why(message: string): string {
  const m = message.replace(/^.*?: (?=[A-Z])/, '').replace(/^Invalid regular expression: .*\/\w*: /, '')
  const table: [RegExp, string][] = [
    [/Unterminated group/i, '左括号没有配上右括号。要匹配括号本身，写 \\('],
    [/Unmatched '\)'/i, '右括号多了一个。要匹配括号本身，写 \\)'],
    [/Unterminated character class/i, '方括号没有关上。要匹配方括号本身，写 \\['],
    [/Nothing to repeat/i, '* + ? 前面要有东西可以重复。要匹配它们本身，前面加反斜杠'],
    [/Range out of order/i, '方括号里的范围写反了，小的在前，如 a-z'],
    [/\\ at end/i, '最后多了一个反斜杠'],
    [/Invalid group/i, '(? 后面写错了，认得的有 (?:…) (?=…) (?!…) (?<名字>…)'],
    [/Duplicate capture group name/i, '两个分组用了同一个名字'],
    [/numbers out of order/i, '{m,n} 里前面的数要小'],
    [/Invalid (Unicode )?escape/i, '有 u 时，反斜杠后面只能跟认识的字母'],
    [/Invalid flags/i, '标志写错了'],
  ]
  return table.find(([re]) => re.test(message))?.[1] ?? m
}

const FLAGS: [string, string][] = [['g', '全部'], ['i', '不分大小写'], ['m', '^ 和 $ 管每一行'], ['s', '点能匹配换行'], ['u', 'Unicode']]

/** 有的写法会没完没了地回溯，在 Worker 里跑，超时就掐掉 */
function useScan(source: string, flags: string, text: string, to: string): Result | string | null {
  const [r, setR] = useState<Result | string | null>(null)
  useEffect(() => {
    if (!source) return setR(null)
    let bad = ''
    try {
      new RegExp(source, flags)
    } catch (e) {
      bad = why((e as Error).message)
    }
    if (bad) return setR(bad)
    let live = true
    const url = URL.createObjectURL(new Blob([`const scan=${scan.toString()};onmessage=(e)=>postMessage(scan(...e.data))`], { type: 'text/javascript' }))
    const w = new Worker(url)
    const stop = () => {
      live = false
      w.terminate()
      URL.revokeObjectURL(url)
    }
    const t = setTimeout(() => {
      setR('一秒还没有匹配完，停掉了。多半是括号里外都有 + 或 *，比如 (a+)+，换一种写法。')
      stop()
    }, 1000)
    w.onmessage = (e: MessageEvent<Result>) => {
      if (live) setR(e.data)
      clearTimeout(t)
      stop()
    }
    w.onerror = () => {
      if (live) setR(scan(source, flags, text, to))
      clearTimeout(t)
      stop()
    }
    w.postMessage([source, flags, text, to])
    return () => {
      clearTimeout(t)
      stop()
    }
  }, [source, flags, text, to])
  return r
}

export function Regex() {
  const [source, setSource] = useKept('regex.source', '')
  const [flags, setFlags] = useKept('regex.flags', 'gm')
  const [text, setText] = useKept('regex.text', '')
  const [to, setTo] = useKept('regex.to', '')
  const [sub, setSub] = useKept('regex.sub', false)
  const r = useScan(source, flags, text, to)
  const hits = r && typeof r === 'object' ? r.hits : []
  useTitle('正则测试')
  usePageShot(hits.length ? { title: '正则测试', lines: [`/${source}/${flags}`, ...hits.slice(0, 10).map((h) => h.text)] } : null)
  let at = 0
  const marked = hits.flatMap((h, i) => {
    const before = text.slice(at, h.at)
    at = h.at + h.text.length
    return [before, h.text ? <mark key={i}>{h.text}</mark> : <mark key={i} className="empty" />]
  })
  marked.push(text.slice(at))
  const wide = Math.max(0, ...hits.map((h) => h.groups.length))
  return (
    <div className="tools-col">
      <div className="regex-in"><span>/</span><input type="text" className="mono" aria-label="正则表达式" placeholder="\d{4}-\d{2}-\d{2}" spellCheck={false} value={source} onChange={(e) => setSource(e.target.value)} /><span>/{flags}</span></div>
      <p className="tools-radio">{FLAGS.map(([f, label]) => <label key={f}><input type="checkbox" checked={flags.includes(f)} onChange={() => setFlags(FLAGS.map(([x]) => x).filter((x) => (x === f ? !flags.includes(f) : flags.includes(x))).join(''))} /> {f}，{label}</label>)}</p>
      {typeof r === 'string' && <p className="tools-bad">{r}</p>}
      <textarea className="mono" aria-label="要匹配的文字" placeholder="把要匹配的文字贴在这里" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <p><FromFile onPick={setText} /> <label><input type="checkbox" checked={sub} onChange={(e) => setSub(e.target.checked)} /> 替换</label></p>
      {source && text && r && typeof r === 'object' && (hits.length ? (
        <>
          <pre className="regex-out">{marked}</pre>
          <table className="tools-table">
            <thead><tr><th>位置</th><th>匹配到</th>{Array.from({ length: wide }, (_, i) => <th key={i}>{hits[0].groups[i]?.[0] ?? i + 1}</th>)}</tr></thead>
            <tbody>{hits.slice(0, 200).map((h, i) => <tr key={i}><td>{h.at}</td><td>{h.text}</td>{Array.from({ length: wide }, (_, k) => <td key={k}>{h.groups[k]?.[1]}</td>)}</tr>)}</tbody>
          </table>
          {!sub && <Take text={hits.map((h) => [h.text, ...h.groups.map((g) => g[1] ?? '')].join('\t')).join('\n') + '\n'} name="matches.txt" />}
        </>
      ) : <p>没有匹配到。</p>)}
      {sub && (
        <>
          <input type="text" className="mono" aria-label="换成" placeholder="换成什么。$1 是第一个括号，$& 是整段，\n 是换行" spellCheck={false} value={to} onChange={(e) => setTo(e.target.value)} />
          {r && typeof r === 'object' && text && <><pre className="regex-out">{r.out}</pre><Take text={r.out} name="replaced.txt" /></>}
        </>
      )}
    </div>
  )
}
