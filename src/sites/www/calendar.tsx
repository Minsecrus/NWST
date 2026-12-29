import { dateText } from '@/kernel/clock'
import { useGame } from '@/kernel/store'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { cn, DAYS, iso, TERMS, weekIn } from './cal'

export function Calendar() {
  const { query } = useSite()
  const w = useWorld()
  const today = useGame((s) => dateText(s.clock))
  const term = TERMS.find((t) => t.key === query.get('term')) ?? TERMS[0]
  const weeks = Array.from({ length: term.weeks }, (_, i) => Array.from({ length: 7 }, (_, d) => iso(Date.parse(term.start) + (i * 7 + d) * 86400000)))
  const now = weekIn(term, today)
  const title = `2026–2027学年${term.name}校历`
  useTitle('校历')
  usePageShot({ title, lines: [...(now ? [`${cn(today)} 第 ${now} 周`] : []), ...term.notes.slice(0, 8).map((n) => n.join('　'))] })
  const text = () =>
    [title, '', '周次  ' + DAYS.join('   '), ...weeks.map((d, i) => String(i + 1).padStart(2) + '    ' + d.map((x) => x.slice(5) + (term.off.includes(x) ? '*' : ' ')).join('  ')), '', '* 不上课', ...Object.entries(term.swap).map(([a, b]) => `${cn(a)}上${cn(b)}的课`), '', ...term.notes.map((n) => n.filter(Boolean).join('    '))].join('\n') + '\n'
  return (
    <>
      <nav className="www-kinds">{TERMS.map((t) => <A key={t.key} href={`/calendar?term=${t.key}`} aria-current={t === term ? 'true' : undefined}>{t.name}</A>)}</nav>
      <h1>{title}</h1>
      <div className="www-cal">
        <div className="www-wide">
          <table>
            <thead><tr><th>周次</th>{DAYS.map((d) => <th key={d}>{d}</th>)}</tr></thead>
            <tbody>
              {weeks.map((days, i) => (
                <tr key={i} aria-selected={i + 1 === now}>
                  <th className="num">{i + 1}</th>
                  {days.map((d) => (
                    <td key={d} className={term.off.includes(d) ? 'off' : undefined} aria-current={d === today ? 'date' : undefined}>
                      <span className="num">{d.endsWith('-01') || (i === 0 && d === days[0]) ? `${+d.slice(5, 7)}/${+d.slice(8)}` : +d.slice(8)}</span>
                      {term.marks[d] && <i>{term.marks[d]}</i>}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <table className="www-years"><tbody>{term.notes.map(([a, b]) => <tr key={a + b}><th>{a}</th><td>{b}</td></tr>)}</tbody></table>
      </div>
      <p className="www-file"><button className="www-text" onClick={() => saveFile(w, `${title}.txt`, text(), 'www.nwst.edu.cn')}>{title}.txt</button></p>
    </>
  )
}
