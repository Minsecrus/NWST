import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'

/** 与 UTC 相差的分钟数，以及这个时区里大家认得的地方 */
const ZONES: [number, string][] = [
  [-720, ''], [-660, '帕果帕果'], [-600, '檀香山'], [-540, '安克雷奇'], [-480, '洛杉矶'], [-420, '丹佛'], [-360, '芝加哥'], [-300, '纽约'],
  [-240, '圣地亚哥'], [-210, '圣约翰斯'], [-180, '圣保罗'], [-120, ''], [-60, '亚速尔'], [0, ''], [60, '柏林'], [120, '开罗'],
  [180, '莫斯科'], [210, '德黑兰'], [240, '迪拜'], [270, '喀布尔'], [300, '塔什干'], [330, '新德里'], [345, '加德满都'], [360, '达卡'],
  [390, '仰光'], [420, '曼谷'], [480, '北京'], [540, '东京'], [570, '达尔文'], [600, '悉尼'], [660, '努美阿'], [720, '奥克兰'], [780, '努库阿洛法'], [840, '圣诞岛'],
]
const zone = (m: number) => {
  const a = Math.abs(m)
  return 'UTC' + (m ? (m < 0 ? '-' : '+') + Math.floor(a / 60) + (a % 60 ? ':' + (a % 60) : '') : '')
}
const pad = (n: number) => String(n).padStart(2, '0')

const RE = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?:T|\s+)(\d{1,2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|UTC|GMT|CST|[+-]\d{2}:?\d{2})?$/i

export function parseTime(s: string): { ms: number; off?: number } | null {
  const m = RE.exec(s.trim())
  if (!m) return null
  const [y, mo, d, h, mi, se] = m.slice(1, 7).map((v) => Number(v ?? 0))
  const ms = Date.UTC(y, mo - 1, d, h, mi, se)
  const t = new Date(ms)
  if (h > 23 || mi > 59 || se > 59 || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return null
  const z = m[7]?.toUpperCase()
  if (!z) return { ms }
  if (z === 'CST') return { ms, off: 480 }
  const n = /^([+-])(\d{2}):?(\d{2})$/.exec(z)
  return { ms, off: n ? (n[1] === '-' ? -1 : 1) * (+n[2] * 60 + +n[3]) : 0 }
}

const show = (ms: number) => {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`
}
const week = (ms: number) => '周' + '日一二三四五六'[new Date(ms).getUTCDay()]

const Zone = ({ value, set, name }: { value: number; set(v: number): void; name: string }) => (
  <select aria-label={name} value={value} onChange={(e) => set(Number(e.target.value))}>
    {ZONES.map(([m, city]) => <option key={m} value={m}>{(zone(m) + ' ' + city).trim()}</option>)}
  </select>
)

export function Time() {
  const [text, setText] = useKept('time.text', '')
  const [from, setFrom] = useKept('time.from', 0)
  const [to, setTo] = useKept('time.to', 480)
  const p = parseTime(text)
  const out = p && p.ms + (to - from) * 60000
  useTitle('时区换算')
  usePageShot(p && out !== null ? { title: '时区换算', lines: [`${show(p.ms)} ${zone(from)}`, `${show(out)} ${zone(to)}  ${week(out)}`] } : null)
  const type = (v: string) => {
    setText(v)
    const off = parseTime(v)?.off
    if (off !== undefined && ZONES.some(([m]) => m === off)) setFrom(off)
  }
  return (
    <div className="tools-time">
      <input type="text" className="mono" aria-label="日期与时间" placeholder="年-月-日 时:分:秒" spellCheck={false} value={text} onChange={(e) => type(e.target.value)} />
      <Zone name="源时区" value={from} set={setFrom} />
      <output className="mono">{out !== null && <>{show(out)} <span>{week(out)}</span></>}</output>
      <Zone name="目标时区" value={to} set={setTo} />
    </div>
  )
}
