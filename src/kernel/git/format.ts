import type { FileDiff } from './index'
import type { Author, Commit, TagObject } from './types'

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')

/** 按提交自己的时区拆开 */
export function parts(iso: string) {
  const [, sign, h, m] = /([+-])(\d\d):?(\d\d)$/.exec(iso) ?? [, '+', '00', '00']
  const d = new Date(Date.parse(iso) + (sign === '-' ? -1 : 1) * (Number(h) * 60 + Number(m)) * 60000)
  return {
    d,
    ymd: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`,
    hms: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`,
    tz: `${sign}${h}${m}`,
  }
}
/** git 默认的 Wed Nov 12 23:41:07 2014 +0800 */
export function date(iso: string, style = 'default', now = new Date()): string {
  const { d, ymd, hms, tz } = parts(iso)
  switch (style) {
    case 'iso':
    case 'iso8601':
      return `${ymd} ${hms} ${tz}`
    case 'iso-strict':
      return `${ymd}T${hms}${tz.slice(0, 3)}:${tz.slice(3)}`
    case 'short':
      return ymd
    case 'unix':
      return String(d.getTime() / 1000 - Number(tz.slice(0, 3)) * 3600)
    case 'relative':
      return ago((now.getTime() - Date.parse(iso)) / 1000)
    default:
      return `${DAY[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${d.getUTCDate()} ${hms} ${d.getUTCFullYear()} ${tz}`
  }
}
function ago(s: number) {
  const say = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'}`
  if (s < 90) return say(Math.floor(s), 'second') + ' ago'
  const min = Math.floor((s + 30) / 60)
  if (min < 90) return say(min, 'minute') + ' ago'
  const hr = Math.floor((min + 30) / 60)
  if (hr < 36) return say(hr, 'hour') + ' ago'
  const day = Math.floor((hr + 12) / 24)
  if (day < 14) return say(day, 'day') + ' ago'
  if (day < 70) return say(Math.floor((day + 3) / 7), 'week') + ' ago'
  if (day < 365) return say(Math.floor((day + 15) / 30), 'month') + ' ago'
  const mon = Math.floor((day * 12 * 2 + 365) / 730)
  if (day < 1825 && mon % 12) return `${say(Math.floor(mon / 12), 'year')}, ${say(mon % 12, 'month')} ago`
  return say(day < 1825 ? mon / 12 : Math.floor((day + 183) / 365), 'year') + ' ago'
}

export type Paint = (code: string, text: string) => string
export const painter = (on: boolean): Paint => (on ? (code, text) => `\x1b[${code}m${text}\x1b[m` : (_, text) => text)

const range = (start: number, n: number) => (n === 1 ? String(start) : `${start},${n}`)

export function patch(f: FileDiff, c: Paint): string[] {
  const id = (h: string) => (h ? h.slice(0, 7) : '0000000')
  const head = [`diff --git a/${f.was ?? f.path} b/${f.path}`]
  const mode = (i: 0 | 1) => (f.exec?.[i] ? '100755' : '100644')
  const turned = !!f.exec && f.exec[0] !== f.exec[1]
  if (f.status === 'A') head.push(`new file mode ${mode(1)}`)
  else if (f.status === 'D') head.push(`deleted file mode ${mode(0)}`)
  else if (turned) head.push(`old mode ${mode(0)}`, `new mode ${mode(1)}`)
  if (f.status === 'R') head.push('similarity index 100%', `rename from ${f.was}`, `rename to ${f.path}`)
  else if (f.from !== f.to) head.push(`index ${id(f.from)}..${id(f.to)}${f.status === 'M' && !turned ? ' ' + mode(1) : ''}`)
  if (f.hunks.length) head.push(f.from ? `--- a/${f.path}` : '--- /dev/null', f.to ? `+++ b/${f.path}` : '+++ /dev/null')
  return [
    ...head.map((l) => c('1', l)),
    ...f.hunks.flatMap((h) => [
      c('36', `@@ -${range(h.oldStart, h.oldLines)} +${range(h.newStart, h.newLines)} @@`) + (h.section ? ' ' + h.section : ''),
      ...h.lines.flatMap((l) => {
        const row = l.op === ' ' ? ' ' + l.text : c(l.op === '+' ? '32' : '31', l.op + l.text)
        return l.noeol ? [row, '\\ No newline at end of file'] : [row]
      }),
    ]),
  ]
}

export function summary(files: FileDiff[]): string {
  const add = files.reduce((n, f) => n + f.add, 0)
  const del = files.reduce((n, f) => n + f.del, 0)
  const s = (n: number) => (n === 1 ? '' : 's')
  return ` ${files.length} file${s(files.length)} changed` + (add || !del ? `, ${add} insertion${s(add)}(+)` : '') + (del || !add ? `, ${del} deletion${s(del)}(-)` : '')
}

export function stat(files: FileDiff[], c: Paint, width = 80): string[] {
  if (!files.length) return []
  files = files.map((f) => (f.was ? { ...f, path: `${f.was} => ${f.path}` } : f))
  const most = Math.max(...files.map((f) => f.add + f.del))
  const num = String(most).length
  let name = Math.max(...files.map((f) => f.path.length))
  let graph = most
  if (name + num + 6 + graph > width) {
    const cap = Math.max(6, Math.floor((width * 3) / 8) - num - 6)
    if (graph > cap) graph = cap
    if (name > width - num - 6 - graph) name = width - num - 6 - graph
    else graph = width - num - 6 - name
  }
  const scale = (n: number) => (n ? 1 + Math.floor((n * (graph - 1)) / most) : 0)
  return [
    ...files.map((f) => {
      let { add, del } = f
      if (graph <= most) {
        let total = scale(add + del)
        if (total < 2 && add && del) total = 2
        if (add < del) {
          add = scale(add)
          del = total - add
        } else {
          del = scale(del)
          add = total - del
        }
      }
      const label = f.path.length > name ? '...' + f.path.slice(f.path.length - name + 3) : f.path
      const marks = (add ? c('32', '+'.repeat(add)) : '') + (del ? c('31', '-'.repeat(del)) : '')
      return ` ${label.padEnd(name)} | ${String(f.add + f.del).padStart(num)}${marks ? ' ' + marks : ''}`
    }),
    summary(files),
  ]
}

const who = (a: Author) => `${a.name} <${a.email}>`
const indent = (m: string) => m.split('\n').map((l) => '    ' + l)

/** --pretty 的几种多行格式 */
export function commitHead(c: Commit, deco: string, style: string | undefined, paint: Paint, now: Date, format = 'medium'): string[] {
  const when = date(c.date, style, now)
  const lines: Record<string, string[]> = {
    short: [`Author: ${who(c.author)}`],
    medium: [`Author: ${who(c.author)}`, `Date:   ${when}`],
    full: [`Author: ${who(c.author)}`, `Commit: ${who(c.author)}`],
    fuller: [`Author:     ${who(c.author)}`, `AuthorDate: ${when}`, `Commit:     ${who(c.author)}`, `CommitDate: ${when}`],
  }
  return [
    paint('33', `commit ${c.hash}`) + deco,
    ...(c.parents.length > 1 ? [`Merge: ${c.parents.map((p) => p.slice(0, 7)).join(' ')}`] : []),
    ...(lines[format] ?? lines.medium),
    '',
    ...indent(format === 'short' ? c.message.split('\n')[0] : c.message),
  ]
}
export const tagHead = (name: string, t: TagObject, paint: Paint) => [paint('33', `tag ${name}`), `Tagger: ${who(t.tagger)}`, `Date:   ${date(t.date)}`, '', ...t.message.split('\n'), '']

/** --pretty=format: 里常用的占位符 */
export function pretty(fmt: string, c: Commit, tree: string, refs: string, color: boolean, style: string | undefined, now: Date): string {
  const [first, ...rest] = c.message.split('\n')
  const body = rest.join('\n').trim()
  const f: Record<string, string> = {
    H: c.hash, h: c.hash.slice(0, 7), T: tree, t: tree.slice(0, 7), P: c.parents.join(' '), p: c.parents.map((p) => p.slice(0, 7)).join(' '),
    s: first, b: body && body + '\n', B: c.message + '\n', d: refs && ` (${refs})`, D: refs, n: '\n', '%': '%',
  }
  for (const k of ['a', 'c'])
    Object.assign(f, {
      [k + 'n']: c.author.name, [k + 'e']: c.author.email, [k + 'd']: date(c.date, style, now), [k + 'r']: date(c.date, 'relative', now),
      [k + 'i']: date(c.date, 'iso'), [k + 'I']: date(c.date, 'iso-strict'), [k + 's']: date(c.date, 'short'), [k + 't']: date(c.date, 'unix'),
    })
  const colors: Record<string, string> = { red: '31', green: '32', yellow: '33', blue: '34', magenta: '35', cyan: '36', reset: '' }
  return fmt.replace(/%(C\((?:bold )?(\w+)\)|C(red|green|blue|reset)|x([0-9a-f]{2})|[ac][nedriIst]|[HhTtPpsbBdDn%])/g, (all, k: string, c1?: string, c2?: string, hex?: string) => {
    if (hex) return String.fromCharCode(parseInt(hex, 16))
    if (c1 || c2) return color ? `\x1b[${colors[(c1 ?? c2)!] ?? ''}m` : ''
    return f[k] ?? all
  })
}
