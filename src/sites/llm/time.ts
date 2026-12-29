/** 时间换算类问题：认出时刻、它属于哪个时区、要换成哪个时区 */
interface Zone {
  name: string
  off: number
  at: number
  end: number
}
const ZONES: [RegExp, string, number | null][] = [
  [/(?:utc|gmt)\s*([+-])\s*(\d{1,2})(?::?(\d{2}))?/g, '', null],
  [/utc|gmt|协调世界时|世界时|格林[尼威]治(?:标准)?(?:时间)?|零时区/g, 'UTC', 0],
  [/北京时间|北京|中国标准时间|中国时间|国内时间|东八区|\bcst\b|本地时间/g, '北京时间', 480],
  [/东京时间|东京|日本时间|\bjst\b|东九区/g, '东京时间', 540],
]
const TIME = /(?:(?:(\d{4})\s*[-/.年]\s*)?(\d{1,2})\s*[-/.月]\s*(\d{1,2})\s*日?\s*t?)?\s*(凌晨|早上|上午|中午|下午|傍晚|晚上|夜里)?\s*(\d{1,2})\s*(?::\s*(\d{2})(?::\s*(\d{2}))?|[点时]\s*(?:(\d{1,2})\s*分?|(半))?)/

const pad = (n: number) => String(n).padStart(2, '0')
const spaced = (n: string) => (/^[\x20-\x7e]+$/.test(n) ? ` ${n} ` : n)
const hours = (min: number) => (min % 60 ? `${Math.floor(min / 60)} 小时 ${min % 60} 分` : `${min / 60} 小时`)

export function convertTime(q: string): string | null {
  const s = q.normalize('NFKC').toLowerCase()
  const zones: Zone[] = []
  let rest = s
  for (const [re, name, off] of ZONES) {
    for (const m of rest.matchAll(re)) {
      const o = off ?? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0))
      zones.push({ name: name || (o === 480 ? '北京时间' : o === 0 ? 'UTC' : m[0].replace(/\s/g, '').toUpperCase()), off: o, at: m.index, end: m.index + m[0].length })
    }
    // 认过的时区抹掉，UTC+8 里的 8 不能再当成时刻
    rest = rest.replace(re, (x) => ' '.repeat(x.length))
  }
  const m = TIME.exec(rest)
  if (!m) return null
  const asksConvert = /换|转|对应|等于|是(北京|utc|几点|什么时候)|几点|多少|=|→/.test(s)
  if (!zones.length && !/(时区|换算成?(北京|utc))/.test(s)) return null
  if (!asksConvert && zones.length < 1) return null

  let [, y, mo, d, part, hh, mm, ss, cm, half] = m
  let h = Number(hh)
  const min = mm ? Number(mm) : half ? 30 : Number(cm ?? 0)
  if (/下午|傍晚|晚上/.test(part ?? '') && h < 12) h += 12
  if (part === '中午' && h < 3) h += 12
  if (h > 24 || min > 59) return `${hh}:${pad(min)} 不是一个有效的时刻，再核对一下？`

  const t0 = m.index + (m[0].length - m[0].trimStart().length)
  const t1 = m.index + m[0].trimEnd().length
  const far = (z: Zone) => {
    const gap = z.at >= t1 ? s.slice(t1, z.at) : s.slice(z.end, t0)
    return gap.replace(/[\s,，的是]/g, '').length + (/换|转|对应|等于|到|=|→|是/.test(gap) ? 50 : 0)
  }
  const near = zones.map((z) => ({ z, k: far(z) })).sort((a, b) => a.k - b.k)
  const UTC: Zone = { name: 'UTC', off: 0, at: 0, end: 0 }
  const BJ: Zone = { name: '北京时间', off: 480, at: 0, end: 0 }
  let src: Zone
  let dst: Zone
  if (!near.length) return null
  if (near.length === 1 && near[0].k >= 50) {
    // “16:30 换成北京时间”，没说原来是哪个时区
    dst = near[0].z
    src = dst.off === 0 ? BJ : UTC
  } else {
    src = near[0].z
    dst = near.slice(1).find((x) => x.z.off !== src.off)?.z ?? (src.off === 480 ? UTC : BJ)
  }

  const base = Date.UTC(y ? Number(y) : 2026, mo ? Number(mo) - 1 : 0, d ? Number(d) : 15, h, min, Number(ss ?? 0))
  const out = new Date(base + (dst.off - src.off) * 60000)
  const from = new Date(base)
  const shift = Math.round((Date.UTC(out.getUTCFullYear(), out.getUTCMonth(), out.getUTCDate()) - Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate())) / 86400000)
  const clock = `${pad(out.getUTCHours())}:${pad(out.getUTCMinutes())}${ss ? ':' + pad(out.getUTCSeconds()) : ''}`
  const day = mo
    ? `${y ? out.getUTCFullYear() + ' 年 ' : ''}${out.getUTCMonth() + 1} 月 ${out.getUTCDate()} 日 `
    : shift > 0 ? '第二天 ' : shift < 0 ? '前一天 ' : ''
  const diff = dst.off - src.off
  const span = hours(Math.abs(diff))
  const how =
    diff === 0
      ? '两边是同一个时区，不用换。'
      : `${spaced(dst.name)}比${spaced(src.name)}${diff > 0 ? '快' : '慢'} ${span}，${pad(h)}:${pad(min)} ${diff > 0 ? '加' : '减'} ${span}${shift > 0 ? '过了零点，日期往后算一天' : shift < 0 ? '退到零点以前，日期往前算一天' : '，日期不变'}。`
  const head = shift && !mo && /[\u4e00-\u9fff]$/.test(dst.name) ? dst.name : dst.name + ' '
  return `${head}${day}${clock}。\n\n${how.trim()}`
}
