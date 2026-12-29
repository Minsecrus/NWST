import { usePageShot, useTitle } from '@/kernel/site'
import { contrast, hex, nudge, parseColor } from './contrast'
import { useKept } from './kept'
import { Take } from './take'

const RULES: [string, number][] = [['正文', 4.5], ['大字，18 磅以上', 3], ['更严的正文标准', 7]]

export function Contrast() {
  const [fg, setFg] = useKept('contrast.fg', '#767676')
  const [bg, setBg] = useKept('contrast.bg', '#ffffff')
  const a = parseColor(fg)
  const b = parseColor(bg)
  const r = a && b ? contrast(a, b) : null
  const fix = a && b && r! < 4.5 ? nudge(a, b, 4.5) : null
  // 不四舍五入：4.499 不能写成 4.50 还说不够
  const text = r === null ? '' : `${(Math.floor(r * 100) / 100).toFixed(2)} : 1`
  useTitle('颜色对比')
  usePageShot(r ? { title: '颜色对比', lines: [`${hex(a!)} 在 ${hex(b!)} 上`, text] } : null)
  const field = (label: string, v: string, set: (v: string) => void) => (
    <label>{label} <input type="text" className="mono" value={v} onChange={(e) => set(e.target.value)} /> <input type="color" aria-label={`挑${label}`} value={hex(parseColor(v) ?? [0, 0, 0])} onChange={(e) => set(e.target.value)} />{!parseColor(v) && <span className="tools-bad">写成 #1b2320 或 rgb(27, 35, 32)</span>}</label>
  )
  return (
    <>
      <p className="contrast-in">{field('文字', fg, setFg)}{field('底色', bg, setBg)}<button className="btn plain" onClick={() => (setFg(bg), setBg(fg))}>对调</button></p>
      {r !== null && (
        <>
          <div className="contrast-show" style={{ color: hex(a!), background: hex(b!) }}>
            <b>海报上的大标题</b>
            <p>下面这行是正文。站远一点，或者把屏幕调暗，还看得清吗？</p>
          </div>
          <p className="contrast-num">{text}</p>
          <table className="contrast-rules"><tbody>{RULES.map(([l, n]) => <tr key={l}><td>{l}</td><td>{n} : 1</td><td>{r >= n ? '够' : '不够'}</td></tr>)}</tbody></table>
          {fix && <p>离得最近、够 4.5 的是 <code>{hex(fix)}</code>。<button className="btn plain" onClick={() => setFg(hex(fix))}>换成它</button></p>}
          <Take text={`color: ${hex(a!)};\nbackground: ${hex(b!)};\n/* ${text} */\n`} name="colors.css" />
        </>
      )}
    </>
  )
}
