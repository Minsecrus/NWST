import { diffArrays, diffChars } from 'diff'
import { useMemo } from 'react'
import { clockText } from '@/kernel/clock'
import { usePageShot, useTitle } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import { diffText } from '@/kernel/git/diff'
import { useKept } from './kept'
import { FromFile, Take } from './take'

type Piece = { t: string; hit: boolean }
interface Row {
  a?: { n: number; parts: Piece[] }
  b?: { n: number; parts: Piece[] }
  same: boolean
}

const common = (a: string, b: string) => {
  if (!a || !b) return 0
  const same = diffChars(a, b).reduce((n, c) => n + (c.added || c.removed ? 0 : c.value.length), 0)
  return (2 * same) / (a.length + b.length)
}

/** 一段改动里，左右哪一行对应哪一行：按相似度做序列对齐 */
function pair(a: string[], b: string[]): [number | null, number | null][] {
  if (a.length * b.length > 4000) return Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [i < a.length ? i : null, i < b.length ? i : null])
  const sim = a.map((x) => b.map((y) => common(x, y)))
  const best = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0))
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      best[i][j] = Math.max(best[i + 1][j], best[i][j + 1], sim[i][j] > 0.35 ? sim[i][j] + best[i + 1][j + 1] : 0)
  const out: [number | null, number | null][] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && sim[i][j] > 0.35 && best[i][j] === sim[i][j] + best[i + 1][j + 1]) out.push([i++, j++])
    else if (i < a.length && (j >= b.length || best[i][j] === best[i + 1][j])) out.push([i++, null])
    else out.push([null, j++])
  }
  return out
}

function compare(left: string, right: string): Row[] {
  const rows: Row[] = []
  let na = 0
  let nb = 0
  const whole = (t: string, hit: boolean) => [{ t, hit }]
  const parts = diffArrays(left.split('\n'), right.split('\n'))
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k]
    if (!p.added && !p.removed) {
      for (const t of p.value) rows.push({ a: { n: ++na, parts: whole(t, false) }, b: { n: ++nb, parts: whole(t, false) }, same: true })
      continue
    }
    const next = parts[k + 1]
    const gone = p.removed ? p.value : next?.removed ? next.value : []
    const came = p.added ? p.value : next?.added ? next.value : []
    if (gone.length && came.length) k++
    for (const [i, j] of pair(gone, came)) {
      if (i !== null && j !== null) {
        const d = diffChars(gone[i], came[j])
        rows.push({
          a: { n: ++na, parts: d.filter((c) => !c.added).map((c) => ({ t: c.value, hit: !!c.removed })) },
          b: { n: ++nb, parts: d.filter((c) => !c.removed).map((c) => ({ t: c.value, hit: !!c.added })) },
          same: false,
        })
      } else if (i !== null) rows.push({ a: { n: ++na, parts: whole(gone[i], true) }, same: false })
      else if (j !== null) rows.push({ b: { n: ++nb, parts: whole(came[j], true) }, same: false })
    }
  }
  return rows
}

function Side({ name, value, set }: { name: string; value: string; set(v: string): void }) {
  const shots = useGame((s) => s.shots).filter((s) => s.lines.length)
  return (
    <div>
      {shots.length > 0 && (
        <select aria-label={name + '，截屏记录'} value={shots.find((s) => s.lines.join('\n') === value)?.id ?? ''} onChange={(e) => set(shots.find((s) => s.id === e.target.value)!.lines.join('\n'))}>
          <option value="" disabled>截屏记录</option>
          {shots.map((s) => <option key={s.id} value={s.id}>{[s.title, s.student, clockText(s.at)].filter(Boolean).join('  ')}</option>)}
        </select>
      )}
      <FromFile label={name + '，下载内容'} onPick={(t) => set(t)} />
      <textarea className="mono" aria-label={name} spellCheck={false} value={value} onChange={(e) => set(e.target.value)} />
    </div>
  )
}

const text = (c?: Row['a']) => c?.parts.map((p) => p.t).join('') ?? ''

const BIG = 200_000
/** 能直接喂给 patch 命令的格式 */
const patch = (a: string, b: string) => {
  const end = (s: string) => (s.endsWith('\n') ? s : s + '\n')
  return ['--- 左侧', '+++ 右侧', ...diffText(end(a), end(b)).flatMap((h) => [`@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@`, ...h.lines.map((l) => l.op + l.text)])].join('\n') + '\n'
}

export function DiffTool() {
  const [a, setA] = useKept('diff.a', '')
  const [b, setB] = useKept('diff.b', '')
  const [loose, setLoose] = useKept('diff.loose', false)
  const [only, setOnly] = useKept('diff.only', false)
  // 逐字比较是平方级的，太长会卡死页面
  const big = a.length + b.length > BIG
  const flat = (s: string) => (loose ? s.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')).filter(Boolean).join('\n') : s)
  const rows = useMemo(() => (a && b && !big ? compare(flat(a), flat(b)) : []), [a, b, big, loose])
  const changed = rows.filter((r) => !r.same)
  useTitle('文本对比')
  usePageShot(
    rows.length
      ? { title: '文本对比', lines: changed.length ? changed.slice(0, 12).flatMap((r) => [...(r.a ? ['- ' + text(r.a)] : []), ...(r.b ? ['+ ' + text(r.b)] : [])]) : ['两侧相同'] }
      : null,
  )
  return (
    <>
      <div className="tools-two">
        <Side name="左侧" value={a} set={setA} />
        <Side name="右侧" value={b} set={setB} />
      </div>
      <p className="tools-radio">
        <label><input type="checkbox" checked={loose} onChange={(e) => setLoose(e.target.checked)} /> 不管空格和空行</label>
        <label><input type="checkbox" checked={only} onChange={(e) => setOnly(e.target.checked)} /> 只看不一样的行</label>
        {(a || b) && <button className="btn plain" onClick={() => (setA(b), setB(a))}>左右对调</button>}
      </p>
      {big && <p className="tools-bad">两边加起来超过 {BIG / 10000} 万字，网页里比不动。存成文件，用命令行的 diff -u。</p>}
      {!!a !== !!b && <p>另一边还是空的。</p>}
      {rows.length > 0 && !changed.length && <p className="tools-verdict">两侧相同</p>}
      {changed.length > 0 && (
        <div className="tools-diff">
          {rows.map((r, i) => only && r.same ? null : (
            <div key={i} className={r.same ? undefined : 'on'}>
              {([['a', 'del'], ['b', 'ins']] as const).map(([k, Tag]) => {
                const c = r[k]
                return (
                  <div key={k} className={c ? k : 'none'}>
                    <i>{c?.n}</i>
                    <span>{c?.parts.map((p, j) => (p.hit && p.t ? <Tag key={j}>{p.t}</Tag> : p.t))}</span>
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      )}
      {changed.length > 0 && <Take name="changes.diff" text={patch(a, b)} />}
    </>
  )
}
