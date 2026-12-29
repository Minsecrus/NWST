import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { Take } from './take'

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

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const ZONE = '(Z|UTC|GMT|CST|[+-]\\d{2}:?\\d{2})?'
const CLOCK = '(\\d{1,2}):(\\d{2})(?::(\\d{2})(?:[.,]\\d+)?)?'
const re = (s: string) => new RegExp('^[\\s\\[("<]*' + s + '(?![\\d:])', 'i')
/** 认得的几种写法：[模式, 各个括号依次是什么] */
const FORMS: [RegExp, string][] = [
  // 2014-11-14 16:30:00Z、2014/11/14T16:30、2014 年 11 月 14 日 16:30
  [re(`(\\d{4})\\s*[-/.年]\\s*(\\d{1,2})\\s*[-/.月]\\s*(\\d{1,2})\\s*日?(?:T|[\\s,]+)${CLOCK}\\s*${ZONE}`), 'ymdhisz'],
  // date 打出来的 Mon Sep 21 09:12:44 CST 2026，git log 的 Wed Nov 12 23:41:07 2014 +0800
  [re(`(?:[a-z]{3},?\\s+)?([a-z]{3})\\s+(\\d{1,2})\\s+${CLOCK}\\s+${ZONE}\\s*(\\d{4})(?:\\s+([+-]\\d{4}))?`), 'MdhiszyZ'],
  // 邮件头里的 Sun, 20 Sep 2026 17:05:00 +0800
  [re(`(?:[a-z]{3},?\\s+)?(\\d{1,2})\\s+([a-z]{3})[a-z]*\\s+(\\d{4})\\s+${CLOCK}\\s*${ZONE}`), 'dMyhisz'],
  // nginx 的 01/Nov/2025:08:00:40 +0800
  [re(`(\\d{1,2})/([a-z]{3})/(\\d{4}):${CLOCK}\\s*${ZONE}`), 'dMyhisz'],
  // syslog 的 Sep 21 09:12:44，没有年份，当作今年
  [re(`([a-z]{3})\\s+(\\d{1,2})\\s+${CLOCK}\\s*${ZONE}`), 'Mdhisz'],
]
export interface Parsed {
  ms: number
  /** 写明了的时区，与 UTC 相差几分钟 */
  off?: number
  /** 时间写到第几个字符为止，后面的原样留着 */
  end: number
}
/** 从开头认出一个时间。认不出返回 null，像时间但不对的返回哪里不对 */
export function parseTime(s: string): Parsed | string | null {
  const stamp = /^\s*(\d{10}|\d{13})(?!\d)/.exec(s)
  if (stamp) return { ms: Number(stamp[1]) * (stamp[1].length === 10 ? 1000 : 1), off: 0, end: stamp[0].length }
  for (const [form, keys] of FORMS) {
    const m = form.exec(s)
    if (!m) continue
    const g: Record<string, string | undefined> = {}
    ;[...keys].forEach((k, i) => (g[k] = m[i + 1]))
    const mo = g.M ? MONTHS.indexOf(g.M.toLowerCase()) + 1 : Number(g.m)
    if (!mo) continue
    const [y, d, h, mi, se] = [Number(g.y ?? 2026), Number(g.d), Number(g.h), Number(g.i), Number(g.s ?? 0)]
    const ms = Date.UTC(y, mo - 1, d, h, mi, se)
    const t = new Date(ms)
    if (h > 23 || mi > 59 || se > 59) return `没有 ${g.h}:${g.i}${g.s ? ':' + g.s : ''} 这个时刻`
    if (mo > 12 || t.getUTCMonth() !== mo - 1 || t.getUTCDate() !== d) return `${y} 年没有 ${mo} 月 ${d} 日`
    const z = (g.Z ?? g.z)?.toUpperCase()
    const n = /^([+-])(\d{2}):?(\d{2})$/.exec(z ?? '')
    const off = !z ? undefined : z === 'CST' ? 480 : n ? (n[1] === '-' ? -1 : 1) * (+n[2] * 60 + +n[3]) : 0
    return { ms, off, end: m[0].length }
  }
  return null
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

const HOW = '认不出这个时间。认得的有 2014-11-14 16:30:00、1415982600、date 命令打出来的，和日志每行开头的时间。只写钟点不够，要有日期。'

export function Time() {
  const [text, setText] = useKept('time.text', '')
  const [from, setFrom] = useKept('time.from', 0)
  const [to, setTo] = useKept('time.to', 480)
  const rows = text.split('\n')
  const many = rows.filter((l) => l.trim()).length > 1
  const first = rows.map(parseTime).find((p) => p !== null) ?? null
  const p = first && typeof first === 'object' ? first : null
  const shift = (x: Parsed) => x.ms + (to - from) * 60000
  const out = p && shift(p)
  // 贴了好几行日志：每行开头的时间换掉，后面的留着
  const log = many ? rows.map((l) => {
    const x = parseTime(l)
    return x && typeof x === 'object' ? show(shift(x)) + l.slice(x.end) : l
  }).join('\n') : ''
  useTitle('时区换算')
  usePageShot(p && out !== null ? { title: '时区换算', lines: many ? log.split('\n').slice(0, 12) : [`${show(p.ms)} ${zone(from)}`, `${show(out)} ${zone(to)}  ${week(out)}`] } : null)
  const type = (v: string) => {
    setText(v)
    const got = v.split('\n').map(parseTime).find((x) => x && typeof x === 'object')
    const off = got && typeof got === 'object' ? got.off : undefined
    if (off !== undefined && ZONES.some(([m]) => m === off)) setFrom(off)
  }
  return (
    <>
      <div className="tools-time">
        <textarea className="mono" rows={many ? Math.min(12, rows.length) : 1} aria-label="日期与时间" placeholder="年-月-日 时:分:秒" spellCheck={false} value={text} onChange={(e) => type(e.target.value)} />
        <Zone name="源时区" value={from} set={setFrom} />
        {many ? <span /> : <output className="mono">{out !== null && <>{show(out)} <span>{week(out)}</span></>}</output>}
        <Zone name="目标时区" value={to} set={setTo} />
      </div>
      {text.trim() && !p && <p className="tools-bad">{typeof first === 'string' ? first + '。' : HOW}</p>}
      {many && p && <pre className="tools-out">{log}</pre>}
      {out !== null && <Take text={many ? log + '\n' : show(out)} name="time.txt" />}
    </>
  )
}
