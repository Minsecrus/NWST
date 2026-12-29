import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Radio, Take } from './take'

const HAN = /\p{Script=Han}/gu
export function count(text: string) {
  const han = text.match(HAN)?.length ?? 0
  // 英文单词、数字各算一个，和 Word 的“字数”一致：汉字和中文标点一个算一个
  const words = text.replace(/[\p{Script=Han}，。！？；：、“”‘’（）《》…—·]/gu, ' ').match(/\S+/g)?.length ?? 0
  const marks = text.match(/[，。！？；：、“”‘’（）《》…—·]/g)?.length ?? 0
  const lines = text ? text.replace(/\n$/, '').split('\n') : []
  return {
    word: han + marks + words, han, english: text.match(/[A-Za-z][A-Za-z'’-]*/g)?.length ?? 0, chars: [...text.replace(/\n/g, '')].length, bare: [...text.replace(/\s/g, '')].length,
    lines: lines.length, paragraphs: text.split(/\n\s*\n|\n/).filter((p) => p.trim()).length, sentences: text.match(/[^。！？!?.\n]+[。！？!?.]+/g)?.length ?? 0, bytes: new TextEncoder().encode(text).length,
  }
}
/** 出现得最多的字、单词或者整行 */
export function top(text: string, what: 'han' | 'word' | 'line'): [string, number][] {
  const all = what === 'han' ? (text.match(HAN) ?? []) : what === 'word' ? (text.toLowerCase().match(/[a-z][a-z'’-]*/g) ?? []) : text.split('\n').map((l) => l.trim()).filter(Boolean)
  const m = new Map<string, number>()
  for (const x of all) m.set(x, (m.get(x) ?? 0) + 1)
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 20)
}

const LABEL: [keyof ReturnType<typeof count>, string][] = [['word', '字数（和 Word 一样算）'], ['han', '汉字'], ['english', '英文单词'], ['chars', '字符，含空格'], ['bare', '字符，不含空格'], ['sentences', '句'], ['paragraphs', '段'], ['lines', '行'], ['bytes', '字节，UTF-8']]
export function Stats() {
  const [text, setText] = useKept('stats.text', '')
  const [limit, setLimit] = useKept('stats.limit', '')
  const [what, setWhat] = useKept<'han' | 'word' | 'line'>('stats.what', 'han')
  const c = count(text)
  const max = Number(limit)
  const often = text ? top(text, what).filter(([, n]) => n > 1) : []
  useTitle('文本统计')
  usePageShot(text ? { title: '文本统计', lines: LABEL.slice(0, 5).map(([k, l]) => `${l}  ${c[k]}`) } : null)
  return (
    <div className="tools-col">
      <textarea aria-label="文字" placeholder="把文字贴在这里" value={text} onChange={(e) => setText(e.target.value)} />
      <p><FromFile onPick={setText} /> <label>最多 <input type="text" inputMode="numeric" className="tools-short" value={limit} onChange={(e) => setLimit(e.target.value.trim())} /> 字</label> {limit && (max > 0 ? c.word > max ? <span className="tools-bad">超了 {c.word - max} 字</span> : `还能写 ${max - c.word} 字` : <span className="tools-bad">填一个数</span>)}</p>
      {text && (
        <div className="tools-two stats">
          <table className="tools-table"><tbody>{LABEL.map(([k, l]) => <tr key={k}><td>{l}</td><td>{c[k].toLocaleString('en')}</td></tr>)}</tbody></table>
          <div>
            <p>用得最多的 <Radio name="统计什么" value={what} set={setWhat} options={[['han', '字'], ['word', '单词'], ['line', '重复的行']]} /></p>
            {often.length ? <ol>{often.map(([x, n]) => <li key={x}><span>{x}</span>{n} 次</li>)}</ol> : <p>没有重复的。</p>}
          </div>
        </div>
      )}
      {text && <Take name="stats.txt" text={LABEL.map(([k, l]) => `${l}\t${c[k]}`).join('\n') + '\n'} />}
    </div>
  )
}
