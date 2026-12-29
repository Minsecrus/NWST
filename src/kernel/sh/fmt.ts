// 时间、对齐、转义这类各命令都要用的格式化

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const pad = (n: number | string, w = 2, c = '0') => String(n).padStart(w, c)

const ESC = /\x1b\[[0-9;]*m/g
export const plain = (s: string) => s.replace(ESC, '')
const WIDE = /[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|[\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/gu
export const width = (s: string) => {
  const p = plain(s)
  return [...p].length + (p.match(WIDE)?.length ?? 0)
}
export const padEnd = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
export const padStart = (s: string, w: number) => ' '.repeat(Math.max(0, w - width(s))) + s

export interface Zone {
  name: string
  /** 相对 UTC 的分钟数 */
  off: number
}
export const CST: Zone = { name: 'CST', off: 480 }
export const UTC: Zone = { name: 'UTC', off: 0 }

/** TZ 环境变量 → 时区。没设就是北京时间 */
export function zone(tz: string | undefined, at: Date): Zone {
  if (tz === undefined || /^(Asia\/(Shanghai|Chongqing|Urumqi)|PRC|CST-8)$/.test(tz)) return CST
  if (/^(UTC0?|GMT0?|Etc\/UTC|)$/.test(tz)) return UTC
  const posix = /^([A-Za-z]{3,})([+-]?\d{1,2})$/.exec(tz)
  if (posix) return { name: posix[1], off: -Number(posix[2]) * 60 }
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', timeZoneName: 'short' }).formatToParts(at)
    const g = (t: string) => Number(parts.find((p) => p.type === t)?.value)
    const off = Math.round((Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute')) - Math.floor(at.getTime() / 60000) * 60000) / 60000)
    const name = parts.find((p) => p.type === 'timeZoneName')?.value ?? tz
    return { name: name.startsWith('GMT') ? offset(off, false).slice(0, 3) : name, off }
  } catch {
    return { name: tz.split('/').pop()!, off: 0 }
  }
}

const offset = (off: number, colon: boolean) => {
  const a = Math.abs(off)
  return (off < 0 ? '-' : '+') + pad(Math.floor(a / 60)) + (colon ? ':' : '') + pad(a % 60)
}

export function strftime(fmt: string, date: Date, z: Zone = CST): string {
  const d = new Date(date.getTime() + z.off * 60000)
  const Y = d.getUTCFullYear()
  const [m, D, H, M, S, w] = [d.getUTCMonth(), d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds(), d.getUTCDay()]
  const yday = Math.floor((Date.UTC(Y, m, D) - Date.UTC(Y, 0, 1)) / 86400000)
  const isoWeek = () => {
    const t = new Date(Date.UTC(Y, m, D + 3 - ((w + 6) % 7)))
    return [t.getUTCFullYear(), 1 + Math.floor((t.getTime() - Date.UTC(t.getUTCFullYear(), 0, 1)) / 604800000)]
  }
  const f: Record<string, () => string | number> = {
    Y: () => Y, C: () => pad(Math.floor(Y / 100)), y: () => pad(Y % 100), m: () => pad(m + 1), d: () => pad(D), e: () => pad(D, 2, ' '),
    H: () => pad(H), I: () => pad(H % 12 || 12), k: () => pad(H, 2, ' '), l: () => pad(H % 12 || 12, 2, ' '), M: () => pad(M), S: () => pad(S),
    N: () => pad(date.getMilliseconds(), 3) + '000000', p: () => (H < 12 ? 'AM' : 'PM'), P: () => (H < 12 ? 'am' : 'pm'),
    a: () => DAY[w].slice(0, 3), A: () => DAY[w], b: () => MON[m], h: () => MON[m], B: () => MONTH[m], j: () => pad(yday + 1, 3), u: () => w || 7, w: () => w,
    V: () => pad(isoWeek()[1]), G: () => isoWeek()[0], U: () => pad(Math.floor((yday + 7 - w) / 7)), W: () => pad(Math.floor((yday + 7 - ((w + 6) % 7)) / 7)),
    s: () => Math.floor(date.getTime() / 1000), Z: () => z.name, z: () => offset(z.off, false), n: () => '\n', t: () => '\t', '%': () => '%',
    F: () => `${Y}-${pad(m + 1)}-${pad(D)}`, T: () => `${pad(H)}:${pad(M)}:${pad(S)}`, R: () => `${pad(H)}:${pad(M)}`, D: () => `${pad(m + 1)}/${pad(D)}/${pad(Y % 100)}`,
    c: () => `${DAY[w].slice(0, 3)} ${MON[m]} ${pad(D, 2, ' ')} ${pad(H)}:${pad(M)}:${pad(S)} ${Y}`, x: () => `${pad(m + 1)}/${pad(D)}/${pad(Y % 100)}`, X: () => `${pad(H)}:${pad(M)}:${pad(S)}`,
    r: () => `${pad(H % 12 || 12)}:${pad(M)}:${pad(S)} ${H < 12 ? 'AM' : 'PM'}`,
  }
  return fmt.replace(/%:z|%([-_0^]?)([A-Za-z%])/g, (all, flag: string, c: string) => {
    if (all === '%:z') return offset(z.off, true)
    if (!f[c]) return all
    const v = String(f[c]())
    if (flag === '-') return v.replace(/^[0 ]+(?=.)/, '')
    if (flag === '_') return v.replace(/^0+(?=.)/, (x) => ' '.repeat(x.length))
    if (flag === '^') return v.toUpperCase()
    return v
  })
}

const ZONES: Record<string, number> = { utc: 0, gmt: 0, z: 0, ut: 0, cst: 480, jst: 540, kst: 540, hkt: 480, est: -300, edt: -240, pst: -480, pdt: -420, cet: 60, bst: 60 }
const UNIT: Record<string, number> = { sec: 1e3, second: 1e3, min: 6e4, minute: 6e4, hour: 36e5, day: 864e5, week: 6048e5, fortnight: 12096e5 }

/** GNU date -d 能认的常见写法。认不出返回 null */
export function parseDate(input: string, now: Date, local: Zone): Date | null {
  let s = ' ' + input.trim().toLowerCase().replace(/,/g, ' ').replace(/\s+/g, ' ') + ' '
  const at = /^ @(-?\d+(?:\.\d+)?) $/.exec(s)
  if (at) return new Date(Number(at[1]) * 1000)
  const wall = new Date(now.getTime() + local.off * 60000)
  let [Y, M, D] = [wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate()]
  let clock: [number, number, number, number] | null = null
  let zoneOff: number | null = null
  let dated = false
  let shift = 0
  let months = 0
  const take = (re: RegExp, f: (m: RegExpExecArray) => void) => {
    const m = re.exec(s)
    if (m) {
      f(m)
      s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)
    }
    return !!m
  }
  const date = (y: number, m: number, d: number) => {
    ;[Y, M, D] = [y, m, d]
    dated = true
  }
  // 日期与时间之间的 T
  s = s.replace(/(\d{4}-\d{1,2}-\d{1,2})t(\d)/, '$1 $2')
  take(/ (\d{4})[-/](\d{1,2})[-/](\d{1,2})(?= )/, (m) => date(+m[1], +m[2] - 1, +m[3])) ||
    take(/ (\d{1,2})\/(\d{1,2})\/(\d{4})(?= )/, (m) => date(+m[3], +m[1] - 1, +m[2])) ||
    take(/ (\d{4})(\d{2})(\d{2})(?= )/, (m) => date(+m[1], +m[2] - 1, +m[3]))
  const mon = MON.map((x) => x.toLowerCase()).join('|')
  if (!dated)
    take(new RegExp(` (${mon})[a-z]* (\\d{1,2})(?=[ ])(?: (\\d{4})(?= ))?`), (m) => date(m[3] ? +m[3] : Y, mon.split('|').indexOf(m[1]), +m[2])) ||
      take(new RegExp(` (\\d{1,2}) (${mon})[a-z]*(?: (\\d{4}))?(?= )`), (m) => date(m[3] ? +m[3] : Y, mon.split('|').indexOf(m[2]), +m[1]))
  take(/ (\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)? ?(am|pm)?(?=[ +\-z])/, (m) => {
    const h = m[5] ? (+m[1] % 12) + (m[5] === 'pm' ? 12 : 0) : +m[1]
    clock = [h, +m[2], +(m[3] ?? 0), m[4] ? Math.floor(Number('0.' + m[4]) * 1000) : 0]
  }) || take(/ (\d{1,2}) ?(am|pm)(?= )/, (m) => (clock = [(+m[1] % 12) + (m[2] === 'pm' ? 12 : 0), 0, 0, 0]))
  if (clock) take(/ ?([+-])(\d{2}):?(\d{2})?(?= )(?! ?(sec|min|hour|day|week|month|year))/, (m) => (zoneOff = (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +(m[3] ?? 0))))
  if (clock && !dated) take(new RegExp(` (\\d{4})(?= )`), (m) => (Y = +m[1]))
  take(/ ?(?<![a-z])(utc|gmt|ut|z|cst|jst|kst|hkt|est|edt|pst|pdt|cet|bst)([+-]\d{1,2})?(?= )/, (m) => (zoneOff = ZONES[m[1]] + (m[2] ? Number(m[2]) * 60 : 0)))
  take(/ now(?= )/, () => {})
  let day0 = false
  take(/ (today|midnight)(?= )/, (m) => (day0 = m[1] === 'midnight'))
  take(/ noon(?= )/, () => (clock = [12, 0, 0, 0]))
  take(/ yesterday(?= )/, () => (shift -= UNIT.day))
  take(/ tomorrow(?= )/, () => (shift += UNIT.day))
  while (
    take(/ ([+-]? ?\d+|next|last|a|an) (sec|second|min|minute|hour|day|week|fortnight|month|year)s?( ago)?(?= )/, (m) => {
      let n = m[1] === 'last' ? -1 : /^[a-z]/.test(m[1]) ? 1 : Number(m[1].replace(' ', ''))
      if (m[3]) n = -n
      if (m[2] === 'month') months += n
      else if (m[2] === 'year') months += n * 12
      else shift += n * UNIT[m[2]]
    })
  );
  let wd: number | null = null
  take(/ (?:(next|last|this) )?(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?= )/, (m) => {
    wd = DAY.findIndex((x) => x.toLowerCase().startsWith(m[2]))
    if (m[1] === 'last') shift -= 7 * UNIT.day
    if (m[1] === 'next' && wd === wall.getUTCDay()) shift += 7 * UNIT.day
  })
  if (s.trim()) return null
  if (M < 0 || M > 11 || D < 1 || D > new Date(Date.UTC(Y, M + 1, 0)).getUTCDate()) return null
  const c = clock as [number, number, number, number] | null
  if (c && (c[0] > 23 || c[1] > 59 || c[2] > 60)) return null
  if (wd !== null && !dated) shift += ((wd - wall.getUTCDay() + 7) % 7) * UNIT.day
  const useClock = c ?? (dated || day0 || wd !== null ? [0, 0, 0, 0] : [wall.getUTCHours(), wall.getUTCMinutes(), wall.getUTCSeconds(), wall.getUTCMilliseconds()])
  return new Date(Date.UTC(Y, M + months, D, useClock[0], useClock[1], useClock[2], useClock[3]) - (zoneOff ?? local.off) * 60000 + shift)
}

export const human = (n: number) => {
  if (n < 1024) return String(n)
  let u = -1
  do {
    n /= 1024
    u++
  } while (n >= 1023.5 && u < 5)
  return (n < 9.95 ? (Math.ceil(n * 10) / 10).toFixed(1) : String(Math.ceil(n))) + 'KMGTPE'[u]
}

export const modeText = (dir: boolean, mode: number, link = false) => {
  let s = link ? 'l' : dir ? 'd' : '-'
  for (let i = 8; i >= 0; i--) s += mode & (1 << i) ? 'rwx'[(8 - i) % 3] : '-'
  if (mode & 0o1000) s = s.slice(0, 9) + (mode & 1 ? 't' : 'T')
  return s
}

/** 把一串名字排成 ls 那样的多列，先竖后横 */
export function columns(names: string[], total: number): string[] {
  if (!names.length) return []
  const w = names.map(width)
  for (let cols = Math.min(names.length, Math.floor(total / 3)); cols > 1; cols--) {
    const rows = Math.ceil(names.length / cols)
    const used = Math.ceil(names.length / rows)
    const cw = Array.from({ length: used }, (_, c) => Math.max(...w.slice(c * rows, (c + 1) * rows)))
    if (cw.reduce((a, b) => a + b, 0) + (used - 1) * 2 > total) continue
    return Array.from({ length: rows }, (_, r) =>
      Array.from({ length: used }, (_, c) => names[c * rows + r])
        .map((n, c) => (n === undefined ? '' : c === used - 1 || (c + 1) * rows + r >= names.length ? n : padEnd(n, cw[c] + 2)))
        .join(''),
    )
  }
  return names
}

/** printf / echo -e 的反斜杠转义 */
export const unescape = (s: string) =>
  s.replace(/\\(x[0-9a-fA-F]{1,2}|u[0-9a-fA-F]{1,4}|0[0-7]{0,3}|[1-7][0-7]{0,2}|.)/gs, (all, c: string) => {
    const one: Record<string, string> = { n: '\n', t: '\t', r: '\r', a: '\x07', b: '\b', f: '\f', v: '\v', e: '\x1b', E: '\x1b', '\\': '\\', '"': '"', "'": "'" }
    if (one[c]) return one[c]
    if (/^[xu]./.test(c)) return String.fromCharCode(parseInt(c.slice(1), 16))
    if (/^[0-7]/.test(c)) return String.fromCharCode(parseInt(c, 8))
    return all
  })

/** printf 的格式化，awk 与 C 占位程序也用它。args 用完后按空串或 0 处理 */
export function sprintf(fmt: string, args: (string | number)[], next = { i: 0 }): string {
  return fmt.replace(/%([-+ 0#]*)(\*|\d+)?(?:\.(\*|\d+))?(?:hh|ll|[hlLzjt])?([diouxXeEfFgGcsbqp%])/g, (_, flags: string, w: string, p: string, c: string) => {
    if (c === '%') return '%'
    const arg = () => args[next.i++]
    const wn = w === '*' ? Number(arg()) : Number(w ?? 0)
    const pn = p === '*' ? Number(arg()) : p === undefined ? undefined : Number(p)
    const v = arg()
    let s: string
    const num = typeof v === 'number' ? v : Number(v ?? 0) || 0
    if ('diouxX'.includes(c)) {
      const n = BigInt(Number.isFinite(num) ? Math.trunc(num) : 0)
      const u = n < 0n && !'di'.includes(c) ? BigInt.asUintN(64, n) : n
      const digits = (u < 0n ? -u : u).toString(c === 'o' ? 8 : 'xX'.includes(c) ? 16 : 10).padStart(pn ?? 1, '0')
      s = (u < 0n ? '-' : '') + (flags.includes('#') && u ? ('xX'.includes(c) ? '0x' : c === 'o' ? '0' : '') : '') + digits
    } else if (!Number.isFinite(num) && 'fFeEgG'.includes(c)) s = Number.isNaN(num) ? '-nan' : num < 0 ? '-inf' : 'inf'
    else if ('fF'.includes(c)) s = num.toFixed(pn ?? 6)
    else if ('eE'.includes(c)) s = num.toExponential(pn ?? 6).replace(/e([+-])(\d)$/, 'e$10$2')
    else if ('gG'.includes(c)) {
      const p = pn === undefined ? 6 : pn || 1
      const x = num ? Number(num.toExponential(p - 1).split('e')[1]) : 0
      s = x < -4 || x >= p ? num.toExponential(p - 1).replace(/\.?0*e/, 'e').replace(/e([+-])(\d)$/, 'e$10$2') : num.toFixed(Math.max(0, p - 1 - x)).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')
    }
    else if (c === 'p') s = num ? '0x' + num.toString(16) : '(nil)'
    else if (c === 'c') s = typeof v === 'number' ? String.fromCharCode(v) : String(v ?? '').slice(0, 1)
    else {
      s = String(v ?? '')
      if (c === 'b') s = unescape(s)
      if (c === 'q') s = /^[\w./:=@%+-]+$/.test(s) ? s : "'" + s.replace(/'/g, "'\\''") + "'"
      if (pn !== undefined) s = [...s].slice(0, pn).join('')
    }
    if (c === 'X' || c === 'E' || c === 'G') s = s.toUpperCase()
    const numeric = 'diouxXeEfFgG'.includes(c)
    if (numeric && !s.startsWith('-') && 'dieEfFgG'.includes(c)) s = (flags.includes('+') ? '+' : flags.includes(' ') ? ' ' : '') + s
    if (flags.includes('-')) return padEnd(s, wn)
    if (numeric && flags.includes('0')) {
      const sign = /^[+-]/.test(s) ? s[0] : ''
      return sign + s.slice(sign.length).padStart(wn - sign.length, '0')
    }
    return padStart(s, wn)
  })
}
