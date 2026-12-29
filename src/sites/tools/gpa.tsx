import { usePageShot, useTitle } from '@/kernel/site'
import { LESSONS } from '@/sites/jw/courses'
import { taken } from '@/world/courses'
import { useWorld } from '@/world/ledger'
import { useKept } from './kept'
import { Take } from './take'

/** 《本科生学业成绩管理办法》第八条的换算表 */
export const SCALE: [from: number, point: number][] = [[95, 4.3], [90, 4], [85, 3.7], [82, 3.3], [78, 3], [75, 2.7], [72, 2.3], [68, 2], [64, 1.7], [61, 1.3], [60, 1], [0, 0]]
export interface Row {
  name: string
  credit: string
  score: string
}
export type Read = { credit: number; score: number; point: number } | 'pass' | 'empty' | string
/** 看懂一行。两级制的不计入，写错的说哪里错 */
export function read(r: Row): Read {
  const [c, s] = [r.credit.trim(), r.score.trim()]
  if (!c && !s) return 'empty'
  if (/^(p|f|w|通过|不通过|退课)$/i.test(s)) return 'pass'
  if (!s) return 'empty'
  const [credit, score] = [Number(c), Number(s)]
  if (!c || !(credit > 0) || credit > 30) return '学分不对'
  if (!Number.isFinite(score) || score < 0 || score > 100) return '成绩是 0 到 100，两级制写 P'
  return { credit, score, point: SCALE.find(([from]) => score >= from)![1] }
}
export function sum(rows: Row[]) {
  const all = rows.map(read).filter((x) => typeof x === 'object')
  const credit = all.reduce((n, x) => n + x.credit, 0)
  return credit ? { credit, gpa: all.reduce((n, x) => n + x.credit * x.point, 0) / credit, mean: all.reduce((n, x) => n + x.credit * x.score, 0) / credit } : null
}
const BLANK: Row = { name: '', credit: '', score: '' }

export function Gpa() {
  const w = useWorld()
  const [rows, setRows] = useKept<Row[]>('gpa.rows', [BLANK, BLANK, BLANK])
  const [goal, setGoal] = useKept('gpa.goal', '')
  const r = sum(rows)
  const put = (i: number, p: Partial<Row>) => setRows(rows.map((x, k) => (k === i ? { ...x, ...p } : x)))
  // 有学分、还没有成绩的，算作“还没考的”
  const left = rows.filter((x) => Number(x.credit) > 0 && !x.score.trim()).reduce((n, x) => n + Number(x.credit), 0)
  const want = Number(goal)
  const need = goal && left && want > 0 ? (want * ((r?.credit ?? 0) + left) - (r ? r.gpa * r.credit : 0)) / left : null
  const from = need === null ? null : ([...SCALE].reverse().find(([, p]) => p >= need - 1e-9) ?? null)
  const mine = () => setRows([...taken(w).map((c) => ({ name: c.name, credit: LESSONS.find((l) => l.code === c.code)?.credit ?? '', score: '' })), BLANK])
  useTitle('绩点计算')
  usePageShot(r ? { title: '绩点计算', lines: [`平均学分绩点 ${r.gpa.toFixed(2)}`, `加权平均分 ${r.mean.toFixed(2)}`, `计入 ${r.credit} 学分`] } : null)
  return (
    <div className="gpa">
      <table className="tools-table">
        <thead><tr><th>课程</th><th>学分</th><th>成绩</th><th>绩点</th><th /></tr></thead>
        <tbody>
          {rows.map((x, i) => {
            const v = read(x)
            return (
              <tr key={i}>
                <td><input type="text" aria-label={`第 ${i + 1} 门课程`} value={x.name} onChange={(e) => put(i, { name: e.target.value })} /></td>
                <td><input type="text" inputMode="decimal" aria-label={`第 ${i + 1} 门学分`} value={x.credit} onChange={(e) => put(i, { credit: e.target.value })} /></td>
                <td><input type="text" inputMode="decimal" aria-label={`第 ${i + 1} 门成绩`} value={x.score} onChange={(e) => put(i, { score: e.target.value })} /></td>
                <td>{typeof v === 'object' ? v.point.toFixed(1) : v === 'pass' ? '不计入' : v === 'empty' ? '' : <span className="tools-bad">{v}</span>}</td>
                <td><button className="btn plain" aria-label={`删掉第 ${i + 1} 门`} onClick={() => setRows(rows.length > 1 ? rows.filter((_, k) => k !== i) : [BLANK])}>删</button></td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="tools-line"><button className="btn plain" onClick={() => setRows([...rows, BLANK])}>加一门</button><button className="btn plain" onClick={mine}>填入我这学期的课</button></div>
      {r && <p className="gpa-sum"><b>{r.gpa.toFixed(2)}</b> 平均学分绩点，加权平均分 {r.mean.toFixed(2)}，计入 {r.credit} 学分</p>}
      <p><label>想要的绩点 <input type="text" inputMode="decimal" aria-label="想要的绩点" value={goal} onChange={(e) => setGoal(e.target.value)} /></label>{' '}
        {goal && (!(want > 0) || want > 4.3 ? <span className="tools-bad">最高是 4.3。</span>
          : !left ? '把还没考的课也填上学分，成绩留空，就能算出它们平均要到多少。'
          : need! <= 0 ? '已经够了。' : from ? `还没考的 ${left} 学分，平均绩点要到 ${need!.toFixed(2)}，大约每门 ${from[0]} 分。` : `还没考的 ${left} 学分全拿 4.3 也不够了。`)}
      </p>
      {r && <Take name="gpa.csv" text={['课程,学分,成绩,绩点', ...rows.filter((x) => read(x) !== 'empty').map((x) => { const v = read(x); return [x.name, x.credit, x.score, typeof v === 'object' ? v.point.toFixed(1) : ''].join(',') }), `合计,${r.credit},${r.mean.toFixed(2)},${r.gpa.toFixed(2)}`].join('\n') + '\n'} />}
      <p className="soft">换算照教务处《本科生学业成绩管理办法》第八条：{SCALE.slice(0, -2).map(([f, p]) => `${f} 分 ${p.toFixed(1)}`).join('，')}，60 分 1.0，不及格 0。两级制的课写 P，不计入。算着玩可以，排名以教务处的为准。</p>
    </div>
  )
}
