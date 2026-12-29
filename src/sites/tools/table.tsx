import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Radio, Take } from './take'

/** Excel 粘过来是制表符隔开，CSV 是逗号，带引号的格子里可以有逗号和换行 */
export function cells(text: string): string[][] {
  const sep = text.includes('\t') ? '\t' : ','
  const rows: string[][] = [['']]
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const row = rows[rows.length - 1]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        row[row.length - 1] += '"'
        i++
      } else if (c === '"') quoted = false
      else row[row.length - 1] += c
    } else if (c === '"' && row[row.length - 1] === '') quoted = true
    else if (c === sep) row.push('')
    else if (c === '\n') rows.push([''])
    else if (c !== '\r') row[row.length - 1] += c
  }
  const body = rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
  const wide = Math.max(0, ...body.map((r) => r.length))
  return body.map((r) => [...r, ...Array<string>(wide - r.length).fill('')])
}
const number = (s: string) => /^[-+−]?\d[\d,]*(\.\d+)?%?$/.test(s)
/** 全是数字的列靠右，其余靠左 */
export const aligns = (rows: string[][], head: boolean) => (rows[0] ?? []).map((_, c) => {
  const col = rows.slice(head ? 1 : 0).map((r) => r[c]).filter(Boolean)
  return col.length && col.every(number) ? 'r' : 'l'
})
const TEX: Record<string, string> = { '\\': '\\textbackslash{}', '~': '\\textasciitilde{}', '^': '\\textasciicircum{}' }
/** 特殊字符转义，$ 围起来的公式原样留着 */
export const tex = (s: string) =>
  s.split(/(\$[^$]+\$)/).map((x, i) => (i % 2 ? x : x.replace(/[\\~^]|[&%$#_{}]/g, (c) => TEX[c] ?? '\\' + c).replace(/\n/g, ' '))).join('')

export type Form = 'latex' | 'markdown' | 'typst'
export function render(rows: string[][], form: Form, head: boolean, caption: string): string {
  if (!rows.length) return ''
  const al = aligns(rows, head)
  if (form === 'markdown') {
    const line = (r: string[]) => `| ${r.map((c) => c.replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`
    const body = head ? rows : [rows[0].map(() => ''), ...rows]
    return [line(body[0]), `| ${al.map((a) => (a === 'r' ? '---:' : ':---')).join(' | ')} |`, ...body.slice(1).map(line)].join('\n') + '\n'
  }
  if (form === 'typst') {
    const cell = (c: string) => `[${c.replace(/[\\#*_`$@<\[\]]/g, '\\$&')}]`
    const t = `table(\n  columns: ${al.length},\n  align: (${al.map((a) => (a === 'r' ? 'right' : 'left')).join(', ')}),\n${rows.map((r, i) => (head && !i ? `  table.header(${r.map(cell).join(', ')}),` : `  ${r.map(cell).join(', ')},`)).join('\n')}\n)`
    return (caption ? `#figure(\n  ${t.replace(/\n/g, '\n  ')},\n  caption: [${caption}],\n)` : '#' + t) + '\n'
  }
  const line = (r: string[]) => `    ${r.map(tex).join(' & ')} \\\\`
  const [first, ...rest] = rows
  return [
    '\\begin{table}[htbp]', '  \\centering', ...(caption ? [`  \\caption{${tex(caption)}}`] : []), `  \\begin{tabular}{${al.join('')}}`, '    \\toprule',
    ...(head ? [line(first), '    \\midrule', ...rest.map(line)] : rows.map(line)), '    \\bottomrule', '  \\end{tabular}', '\\end{table}',
  ].join('\n') + '\n'
}

export function Table() {
  const [text, setText] = useKept('table.text', '')
  const [form, setForm] = useKept<Form>('table.form', 'latex')
  const [head, setHead] = useKept('table.head', true)
  const [caption, setCaption] = useKept('table.caption', '')
  const rows = cells(text)
  const out = render(rows, form, head, caption.trim())
  const odd = new Set(text.trim() ? text.trim().split('\n').map((l) => l.split(text.includes('\t') ? '\t' : ',').length) : []).size > 1
  useTitle('LaTeX 表格')
  usePageShot(out ? { title: 'LaTeX 表格', lines: out.split('\n').slice(0, 14) } : null)
  return (
    <div className="tools-col">
      <textarea className="mono" aria-label="表格内容" placeholder={'从 Excel 里选中一片粘过来，或者贴 CSV\n次数,摆长 (cm),周期 (s)\n1,99.42,2.001'} spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} />
      <p><FromFile onPick={setText} /> <Radio name="格式" value={form} set={setForm} options={[['latex', 'LaTeX'], ['markdown', 'Markdown'], ['typst', 'Typst']]} /> <label><input type="checkbox" checked={head} onChange={(e) => setHead(e.target.checked)} /> 第一行是表头</label> {form !== 'markdown' && <input type="text" aria-label="标题" placeholder="标题（可以不写）" value={caption} onChange={(e) => setCaption(e.target.value)} />}</p>
      {odd && !text.includes('"') && <p>有几行的格子数不一样，缺的补成了空的。</p>}
      {out && <><pre className="tools-out">{out}</pre>{form === 'latex' && <div>导言区要有 <code>{'\\usepackage{booktabs}'}</code>。</div>}<Take text={out} name={{ latex: 'table.tex', markdown: 'table.md', typst: 'table.typ' }[form]} /></>}
    </div>
  )
}
