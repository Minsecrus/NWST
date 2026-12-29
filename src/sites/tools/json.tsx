import { useMemo } from 'react'
import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Radio, Take } from './take'

export type Bad = { line: number; col: number; what: string; row: string }
/**
 * 自己从头读一遍，只为了说清楚错在哪一行、错成什么样。
 * 浏览器的 JSON.parse 只给一句英文，各家还不一样。
 */
export function check(text: string): Bad | null {
  let i = 0
  const fail = (what: string, at = i): never => {
    const before = text.slice(0, at).split('\n')
    throw { line: before.length, col: before.at(-1)!.length + 1, what, row: text.split('\n')[before.length - 1] } satisfies Bad
  }
  const ws = () => {
    while (/[ \t\r\n]/.test(text[i] ?? '')) i++
    if (text.startsWith('//', i) || text.startsWith('/*', i)) fail('JSON 里不能写注释')
  }
  const str = () => {
    const from = i++
    for (; text[i] !== '"'; i++) {
      if (i >= text.length || text[i] === '\n') fail('这个字符串没有结束的引号', from)
      if (text[i] < ' ') fail('字符串里有制表符之类的控制字符，要写成 \\t')
      if (text[i] !== '\\') continue
      i++
      if (text[i] === 'u') {
        if (!/^[0-9a-f]{4}$/i.test(text.slice(i + 1, i + 5))) fail('\\u 后面要跟四位十六进制')
        i += 4
      } else if (!'"\\/bfnrt'.includes(text[i] ?? ' ')) fail(`没有 \\${text[i] ?? ''} 这种写法。Windows 路径里的反斜杠要写两个`, i - 1)
    }
    i++
  }
  const value = () => {
    ws()
    const c = text[i]
    if (c === undefined) return fail('到这里就没有了，后面还缺东西')
    if (c === '"') return str()
    if (c === '{' || c === '[') {
      const end = c === '{' ? '}' : ']'
      const from = i++
      ws()
      if (text[i] === end) return void i++
      for (;;) {
        ws()
        if (c === '{') {
          if (text[i] === end) fail('最后一项后面不能有逗号')
          if (text[i] === "'") fail('要用双引号，不能用单引号')
          if (text[i] === '“' || text[i] === '”') fail('这是中文引号，换成英文的')
          if (text[i] !== '"') fail('名字要用双引号括起来')
          str()
          ws()
          if (text[i] !== ':') fail(text[i] === '：' ? '这是中文冒号，换成英文的' : '名字后面要有冒号')
          i++
        } else if (text[i] === end) fail('最后一项后面不能有逗号')
        value()
        ws()
        if (text[i] === end) return void i++
        if (text[i] === undefined) fail(`这个 ${c} 没有关上`, from)
        if (text[i] !== ',') fail(text[i] === '，' ? '这是中文逗号，换成英文的' : '两项之间少了逗号')
        i++
      }
    }
    const word = /^(true|false|null)\b/.exec(text.slice(i, i + 6))
    if (word) return void (i += word[1].length)
    const num = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i, i + 400))
    if (num && !/[\w.]/.test(text[i + num[0].length] ?? '')) return void (i += num[0].length)
    if (num || c === '-' || c === '+' || c === '.') fail(/^0\d/.test(text.slice(i)) ? '数字不能以 0 开头' : '数字写法不对')
    if (c === "'") fail('要用双引号，不能用单引号')
    if (c === '“' || c === '”') fail('这是中文引号，换成英文的')
    const id = /^[\w$]+/.exec(text.slice(i, i + 40))?.[0]
    if (id && /^(True|False|None)$/.test(id)) fail(`${id} 是 Python 的写法，JSON 里是 ${{ True: 'true', False: 'false', None: 'null' }[id]}`)
    if (id && /^(undefined|NaN|Infinity)$/.test(id)) fail(`JSON 里没有 ${id}`)
    fail(id ? `认不出 ${id}，文字要加双引号` : `这里不该有 ${c}`)
  }
  try {
    value()
    ws()
    if (i < text.length) fail(text[i] === ',' ? '后面多了逗号。要写好几项，外面套一对方括号' : '已经结束了，后面还有东西')
    return null
  } catch (e) {
    if (e && typeof e === 'object' && 'what' in e) return e as Bad
    throw e
  }
}

const sorted = (v: unknown): unknown =>
  Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, sorted(x)])) : v
const cell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
/** 一串对象 → 表格。不是这种形状返回 null */
export function toCsv(v: unknown): string | null {
  if (!Array.isArray(v) || !v.length || !v.every((x) => x && typeof x === 'object' && !Array.isArray(x))) return null
  const cols = [...new Set(v.flatMap((x) => Object.keys(x as object)))]
  return [cols, ...v.map((x) => cols.map((c) => (x as Record<string, unknown>)[c]))].map((r) => r.map(cell).join(',')).join('\n') + '\n'
}

type Style = '2' | '4' | 'tab' | 'min' | 'csv'
export function Json() {
  const [text, setText] = useKept('json.text', '')
  const [style, setStyle] = useKept<Style>('json.style', '2')
  const [sort, setSort] = useKept('json.sort', false)
  const bad = useMemo(() => (text.trim() ? check(text) : null), [text])
  const out = useMemo(() => {
    if (!text.trim() || bad) return ''
    // 大整数过一遍 JSON.parse 会丢末几位，先换成带记号的字符串，写完再换回来
    const safe = text.replace(/"(?:\\.|[^"\\])*"|-?\d{16,}(?![\d.eE])/g, (m) => (m[0] === '"' ? m : `"\\u0001${m}"`))
    let v: unknown = JSON.parse(safe)
    if (sort) v = sorted(v)
    const back = (s: string) => s.replace(/"\\u0001(-?\d+)"/g, '$1').replace(/\u0001/g, '')
    if (style === 'csv') {
      const c = toCsv(v)
      return c === null ? null : back(c)
    }
    return back(JSON.stringify(v, null, style === 'min' ? undefined : style === 'tab' ? '\t' : Number(style)) + '\n')
  }, [text, bad, style, sort])
  useTitle('JSON')
  usePageShot(bad ? { title: 'JSON', lines: [`第 ${bad.line} 行第 ${bad.col} 列：${bad.what}`, bad.row.slice(0, 80)] } : out ? { title: 'JSON', lines: out.split('\n').slice(0, 14) } : null)
  return (
    <div className="tools-col">
      <textarea className="mono json-in" aria-label="JSON" placeholder={'{"贴在这里": true}'} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <p><FromFile onPick={setText} /> <Radio name="排版" value={style} set={setStyle} options={[['2', '缩进 2 格'], ['4', '缩进 4 格'], ['tab', '制表符'], ['min', '压成一行'], ['csv', '转成 CSV']]} /> <label><input type="checkbox" checked={sort} onChange={(e) => setSort(e.target.checked)} /> 按名字排序</label></p>
      {bad && (
        <div className="tools-bad">
          <p>第 {bad.line} 行第 {bad.col} 列：{bad.what}。</p>
          <pre>{(() => {
            const from = Math.max(0, bad.col - 40)
            const row = bad.row.slice(from, from + 90)
            // 中文占两格，指过去的箭头要跟着挪
            const wide = [...row.slice(0, bad.col - 1 - from)].reduce((n, c) => n + (c > '\u2e7f' ? 2 : 1), 0)
            return `${row}\n${' '.repeat(wide)}^`
          })()}</pre>
        </div>
      )}
      {out === null && <p className="tools-bad">要转成表格，最外面得是方括号，里面每一项是一对花括号。</p>}
      {out && <><pre className="tools-out">{out.length > 60000 ? out.slice(0, 60000) + '\n…' : out}</pre><Take text={out} name={style === 'csv' ? 'data.csv' : 'data.json'} /></>}
    </div>
  )
}
