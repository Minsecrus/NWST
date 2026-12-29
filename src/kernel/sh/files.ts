import type { Stat } from './types'
import { CST, columns, human, modeText, padEnd, parseDate, strftime, width, zone } from './fmt'
import { gunzip, gzip } from './zip'
import { globRegex } from './parse'
import type { Ctx } from './shell'
import { CmdError, defs, getopt, inputs, isDir, lines, msg, need } from './util'
import { VfsError, basename, dirname, hollowSum, isBinary, toBytes } from './vfs'

const tz = (c: Ctx, at: Date) => (c.sh.env.TZ === undefined ? CST : zone(c.sh.env.TZ, at))
const kids = (c: Ctx, path: string) => {
  try {
    return c.sh.vfs.list(path)
  } catch {
    return []
  }
}
const join = (dir: string, name: string) => (dir.endsWith('/') ? dir + name : dir + '/' + name)

/** 屏幕宽度按 80 列算，网页终端里长行会自动折行 */
const cols = (c: Ctx) => Number(c.sh.env.COLUMNS) || 80

interface Entry {
  name: string
  path: string
  st: Stat
  /** 名字看得见，信息拿不到 */
  lost?: boolean
}
const inode = (path: string) => 1310720 + [...path].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 262144, 7)

function ls(c: Ctx) {
  const { o, rest } = getopt(c, 'lahAtrR1dFCSgGisonpUXqkLm', { all: 'a', 'almost-all': 'A', 'human-readable': 'h', reverse: 'r', recursive: 'R', directory: 'd', color: 'G', classify: 'F' }, 2)
  const long = !!(o.l || o.g || o.o || o.n)
  const now = c.sh.now().getTime()
  const color = c.tty && o.G !== 'never'
  let code = 0
  const paint = (e: Entry) => {
    const quoted = c.tty && /[\s'"\\$&|;<>()*?!]/.test(e.name) ? (e.name.includes("'") ? `"${e.name}"` : `'${e.name}'`) : e.name
    if (e.lost) return quoted
    const exec = e.st.type === 'file' && e.st.mode & 0o111 && !e.st.link
    const id = (o.i ? String(inode(e.path)).padStart(7) + ' ' : '') + (o.s ? String(Math.ceil(e.st.size / 4096) * 4).padStart(4) + ' ' : '')
    const to = e.st.link !== undefined
    const tail = to && long ? ' -> ' + e.st.link : o.F || (o.p && e.st.type === 'dir') ? (to ? '@' : e.st.type === 'dir' ? '/' : exec ? '*' : '') : ''
    if (!color) return id + quoted + tail
    const hue = to ? (c.sh.vfs.stat(e.path) ? '1;36' : '31') : e.st.type === 'dir' ? '1;34' : exec ? '1;32' : /\.(tar|gz|tgz|zip|bz2|xz)$/.test(e.name) ? '1;31' : ''
    return id + (hue ? `\x1b[${hue}m${quoted}\x1b[0m` : quoted) + tail
  }
  const order = (es: Entry[]) => {
    es.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
    if (o.t) es.sort((a, b) => b.st.mtime.getTime() - a.st.mtime.getTime())
    else if (o.S) es.sort((a, b) => b.st.size - a.st.size)
    return o.r ? es.reverse() : es
  }
  const show = (es: Entry[], total: boolean) => {
    const out: string[] = []
    if (long) {
      const size = (s: Stat) => (o.h ? human(s.size) : String(s.size))
      const links = (e: Entry) => String(e.st.links ? e.st.links : e.st.type === 'dir' && e.st.link === undefined ? 2 + kids(c, e.path).filter((k) => c.sh.vfs.stat(join(e.path, k))?.type === 'dir').length : 1)
      const seen = new Map<string, string>()
      const group = (u: string) => seen.get(u) ?? (seen.set(u, c.sh.group(u)), seen.get(u)!)
      const w = { l: 1, o: 1, g: 1, s: 1 }
      for (const e of es) {
        w.l = Math.max(w.l, links(e).length)
        w.o = Math.max(w.o, e.st.owner.length)
        w.g = Math.max(w.g, group(e.st.owner).length)
        w.s = Math.max(w.s, size(e.st).length)
      }
      if (total) {
        const k = es.reduce((n, e) => n + Math.ceil(e.st.size / 4096) * 4, 0)
        out.push(`total ${o.h ? (k ? human(k * 1024) : 0) : k}`)
      }
      for (const e of es) {
        if (e.lost) {
          out.push(`-????????? ${'?'.padStart(w.l)} ${o.g ? '' : '?'.padEnd(w.o) + ' '}${'?'.padEnd(w.g)} ${'?'.padStart(w.s)}            ? ${paint(e)}`)
          continue
        }
        const t = e.st.mtime
        const recent = t.getTime() <= now + 60000 && now - t.getTime() < 15778476000
        const when = strftime(recent ? '%b %e %H:%M' : '%b %e  %Y', t, tz(c, t))
        const who = (u: string) => (o.n ? String(c.sh.uid(u)) : u)
        out.push(`${modeText(e.st.type === 'dir', e.st.mode, e.st.link !== undefined)} ${links(e).padStart(w.l)} ${o.g ? '' : who(e.st.owner).padEnd(w.o) + ' '}${o.o ? '' : (o.n ? String(c.sh.gid(e.st.owner)) : group(e.st.owner)).padEnd(w.g)} ${size(e.st).padStart(w.s)} ${when} ${paint(e)}`)
      }
    } else if (o['1'] || (!c.tty && !o.C)) out.push(...es.map(paint))
    else out.push(...columns(es.map(paint), cols(c)))
    if (out.length) c.out(out.join('\n'))
  }
  const entry = (name: string, path: string): Entry | null => {
    const st = o.L ? c.sh.vfs.stat(path) : c.sh.vfs.lstat(path)
    return st && { name, path, st }
  }
  const files: Entry[] = []
  const dirs: string[] = []
  for (const name of rest.length ? rest : ['.']) {
    try {
      const at = c.sh.path(name)
      const soft = c.sh.vfs.lstat(at)
      const st = soft?.link !== undefined && (o.l || o.d || !c.sh.vfs.stat(at)) ? soft : need(c, name)
      if (st.type === 'dir' && !o.d) dirs.push(name)
      else files.push({ name, path: at, st })
    } catch (e) {
      c.err(`ls: cannot access '${name}': ${msg(e)}`)
      code = 2
    }
  }
  if (files.length) show(order(files), false)
  let first = !files.length
  const walk = (name: string, head: boolean) => {
    const path = c.sh.path(name)
    let names: string[]
    try {
      names = c.sh.vfs.list(path)
    } catch (e) {
      c.err(`ls: cannot open directory '${name}': ${msg(e)}`)
      code = 2
      return
    }
    if (!first) c.out('')
    first = false
    if (head) c.out(`${name}:`)
    if (!o.a) names = names.filter((n) => !n.startsWith('.') || o.A)
    // 目录有 r 没有 x：看得到名单，摸不到里面的东西
    const es = order(
      names.map((n) => {
        const e = entry(n, join(path, n))
        if (e) return e
        c.err(`ls: cannot access '${join(name, n)}': Permission denied`)
        code = 1
        return { name: n, path: join(path, n), st: { type: 'file', mode: 0, mtime: new Date(0), owner: '?', size: 0 } as Stat, lost: true }
      }),
    )
    const dots = o.a ? [entry('.', path), entry('..', dirname(path))].filter((e) => !!e) : []
    show(o.r ? [...es, ...dots.reverse()] : [...dots, ...es], true)
    if (o.R) for (const e of es) if (e.st.type === 'dir') walk(join(name, e.name), true)
  }
  const many = dirs.length + files.length > 1 || !!o.R
  for (const d of order(dirs.map((d) => entry(d, c.sh.path(d))!))) walk(d.name, many)
  return code
}

/** cp / mv 的目标：目标是目录就放进去 */
const into = (c: Ctx, src: string, dst: string) => (isDir(c, dst) ? join(c.sh.path(dst), basename(c.sh.path(src))) : c.sh.path(dst))

function copyTree(c: Ctx, from: string, to: string, keep: boolean) {
  const { vfs } = c.sh
  const soft = vfs.lstat(from)
  if (soft?.link !== undefined && keep) return vfs.link(soft.link, to, true)
  const st = vfs.stat(from)!
  if (st.type === 'file') return vfs.write(to, vfs.read(from), { mode: vfs.stat(to) ? undefined : st.mode & 0o755, mtime: keep ? st.mtime : undefined })
  vfs.mkdir(to, true)
  for (const n of vfs.list(from)) copyTree(c, join(from, n), join(to, n), keep)
}

/** 每个操作数单独执行，出错时按 "命令: 前缀 '名字': 原因" 报告并继续 */
const each = (c: Ctx, names: string[], f: (name: string) => void, report: (name: string, why: string) => string) => {
  let code = 0
  for (const n of names) {
    try {
      f(n)
    } catch (e) {
      c.err(report(n, msg(e)))
      code = 1
    }
  }
  return code
}
const operand = (rest: string[], min = 1) => {
  if (rest.length < min) throw new CmdError(rest.length ? `missing destination file operand after '${rest[0]}'` : 'missing operand')
}

/** 符号模式或八进制 → 新权限 */
export function chmodBits(spec: string, old: number, dir: boolean): number | null {
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8)
  let mode = old
  for (const part of spec.split(',')) {
    const m = /^([ugoa]*)([-+=])([rwxXst]*)$/.exec(part)
    if (!m) return null
    const who = !m[1] || m[1].includes('a') ? 'ugo' : m[1]
    let bits = 0
    for (const p of m[3]) bits |= { r: 4, w: 2, x: 1, X: dir || old & 0o111 ? 1 : 0 }[p] ?? 0
    for (const w of who) {
      const sh = { u: 6, g: 3, o: 0 }[w]!
      const b = bits << sh
      mode = m[2] === '+' ? mode | b : m[2] === '-' ? mode & ~b : (mode & ~(7 << sh)) | b
    }
    if (m[3].includes('t')) mode = m[2] === '-' ? mode & ~0o1000 : mode | 0o1000
  }
  return mode
}

function sniff(name: string, text: string): string {
  if (!text) return 'empty'
  if (text.startsWith('\x7fELF')) return 'ELF 64-bit LSB pie executable, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, for GNU/Linux 3.2.0, not stripped'
  if (/^[\s\S]{257}ustar/.test(text)) return 'POSIX tar archive (GNU)'
  if (text.startsWith('-----BEGIN PGP MESSAGE')) return 'PGP message Public-Key Encrypted Session Key (old)'
  if (text.startsWith('-----BEGIN PGP PUBLIC')) return 'PGP public key block Public-Key (old)'
  if (text.startsWith('DIRC')) return 'Git index, version 2'
  if (text.startsWith('\x1f\x8b')) return 'gzip compressed data, from Unix'
  if (text.startsWith('PK\x03\x04')) return 'Zip archive data, at least v2.0 to extract, compression method=deflate'
  if (text.startsWith('BZh')) return 'bzip2 compressed data, block size = 900k'
  if (text.startsWith('\xfd7zXZ')) return 'XZ compressed data, checksum CRC64'
  if (text.startsWith('PACK')) return 'Git pack, version 2'
  if (hollowSum(text) !== null)
    return /\.jpe?g$/.test(name) ? 'JPEG image data, JFIF standard 1.01' : /\.iso$/.test(name) ? 'ISO 9660 CD-ROM filesystem data (DOS/MBR boot sector)' : /\.deb$/.test(name) ? 'Debian binary package (format 2.0), with control.tar.xz, data compression xz' : /\.rpm$/.test(name) ? 'RPM v3.0 bin i386/x86_64' : /gz$/.test(name) ? 'gzip compressed data, from Unix' : /xz$/.test(name) ? 'XZ compressed data, checksum CRC64' : /zst$/.test(name) ? 'Zstandard compressed data (v0.8+), Dictionary ID: None' : /\.(zip|whl|jar)$/.test(name) ? 'Zip archive data, at least v2.0 to extract, compression method=deflate' : 'data'
  if (/\0/.test(text)) return 'data'
  const base = /^[\x00-\x7f]*$/.test(text) ? 'ASCII text' : 'Unicode text, UTF-8 text'
  const tail = (/\r\n/.test(text) ? ', with CRLF line terminators' : '') + (text.includes('\n') ? '' : ', with no line terminators') + (/\x1b/.test(text) ? ', with escape sequences' : '')
  const bang = /^#!\s*(\S+)(?:\s+(\S+))?/.exec(text)
  if (bang) {
    const p = bang[1].endsWith('env') ? (bang[2] ?? '') : bang[1].split('/').pop()!
    const kind = p.startsWith('python') ? 'Python script' : p === 'bash' ? 'Bourne-Again shell script' : p === 'sh' ? 'POSIX shell script' : `a ${bang[1]} script`
    return `${kind}, ${base} executable${tail}`
  }
  if (/^GNUmakefile$|^[Mm]akefile$/.test(name)) return `makefile script, ${base}${tail}`
  if (/\.[ch]$/.test(name) || /^\s*#include\s*[<"]/m.test(text)) return `C source, ${base}${tail}`
  if (/\\documentclass/.test(text)) return `LaTeX 2e document, ${base}${tail}`
  if (/^\s*[[{]/.test(text)) {
    try {
      JSON.parse(text)
      return 'JSON text data'
    } catch {
      /* 不是 JSON */
    }
  }
  return base + tail
}

type Test = (e: { path: string; name: string; st: Stat; depth: number }) => boolean | Promise<boolean>

async function find(c: Ctx) {
  const a = [...c.args]
  const starts: string[] = []
  while (a.length && !/^[-!(]/.test(a[0])) starts.push(a.shift()!)
  let [min, max, acted] = [0, Infinity, false]
  const batches: { cmd: string[]; found: string[] }[] = []
  const now = c.sh.now().getTime()
  const need1 = (f: string) => {
    if (!a.length) throw new CmdError(`missing argument to \`${f}'`)
    return a.shift()!
  }
  const cmp = (spec: string, unit = 1) => {
    const n = Number(spec.replace(/^[+-]/, '')) * unit
    return (v: number) => (spec[0] === '+' ? v > n : spec[0] === '-' ? v < n : v === n)
  }
  const primary = (): Test => {
    const f = a.shift()!
    switch (f) {
      case '!':
      case '-not': {
        const t = primary()
        return async (e) => !(await t(e))
      }
      case '(': {
        const t = either()
        if (a.shift() !== ')') throw new CmdError("invalid expression; I was expecting to find a ')' somewhere but did not see one.")
        return t
      }
      case '-name':
      case '-iname': {
        const re = globRegex(need1(f))
        const r = f === '-iname' ? new RegExp(re.source, 'iu') : re
        return (e) => r.test(e.name)
      }
      case '-path':
      case '-wholename': {
        const re = globRegex(need1(f))
        return (e) => re.test(e.path)
      }
      case '-type': {
        const t = need1(f)
        if (!/^[fdlbcps]$/.test(t)) throw new CmdError(`Unknown argument to -type: ${t}`)
        return (e) => (e.st.link !== undefined ? t === 'l' : t === 'd' ? e.st.type === 'dir' : t === 'f' && e.st.type === 'file')
      }
      case '-maxdepth':
        max = Number(need1(f))
        return () => true
      case '-mindepth':
        min = Number(need1(f))
        return () => true
      case '-user': {
        const u = need1(f)
        return (e) => e.st.owner === u
      }
      case '-perm': {
        const p = need1(f)
        const n = parseInt(p.replace(/^[-/]/, ''), 8)
        return (e) => (p[0] === '-' ? (e.st.mode & n) === n : p[0] === '/' ? !!(e.st.mode & n) : e.st.mode === n)
      }
      case '-size': {
        const m = /^([+-]?\d+)([cwbkMG]?)$/.exec(need1(f))
        if (!m) throw new CmdError('invalid -size type')
        const unit = { c: 1, w: 2, b: 512, k: 1024, M: 1048576, G: 1073741824, '': 512 }[m[2]]!
        const t = cmp(m[1])
        return (e) => t(Math.ceil(e.st.size / unit))
      }
      case '-empty':
        return (e) => (e.st.type === 'file' ? e.st.size === 0 : !kids(c, c.sh.path(e.path)).length)
      case '-mtime':
      case '-mmin': {
        const t = cmp(need1(f))
        const unit = f === '-mmin' ? 60000 : 86400000
        return (e) => t(Math.floor((now - e.st.mtime.getTime()) / unit))
      }
      case '-newer': {
        const t = need(c, need1(f)).mtime.getTime()
        return (e) => e.st.mtime.getTime() > t
      }
      case '-print':
        acted = true
        return (e) => (c.out(e.path), true)
      case '-delete':
        acted = true
        return (e) => {
          try {
            if (e.st.type === 'dir' && kids(c, c.sh.path(e.path)).length) throw new VfsError('Directory not empty')
            c.sh.vfs.remove(c.sh.path(e.path), true)
            return true
          } catch (x) {
            c.err(`find: cannot delete '${e.path}': ${msg(x)}`)
            return false
          }
        }
      case '-exec': {
        acted = true
        const cmd: string[] = []
        while (a.length && a[0] !== ';' && !(a[0] === '+' && cmd[cmd.length - 1] === '{}')) cmd.push(a.shift()!)
        const end = a.shift()
        if (!end || !cmd.length) throw new CmdError("missing argument to `-exec'")
        if (end === '+') {
          const b = { cmd: cmd.slice(0, -1), found: [] as string[] }
          batches.push(b)
          return (e) => (b.found.push(e.path), true)
        }
        return async (e) => (await c.sh.exec(cmd.map((x) => x.split('{}').join(e.path)), { ...c.fds, feed: { text: '' } })) === 0
      }
    }
    throw new CmdError(f.startsWith('-') ? `unknown predicate \`${f}'` : `paths must precede expression: \`${f}'`)
  }
  const both = (): Test => {
    let l = primary()
    while (a.length && a[0] !== ')' && a[0] !== '-o' && a[0] !== '-or') {
      if (a[0] === '-a' || a[0] === '-and') a.shift()
      const [x, y] = [l, primary()]
      l = async (e) => (await x(e)) && (await y(e))
    }
    return l
  }
  const either = (): Test => {
    let l = both()
    while (a[0] === '-o' || a[0] === '-or') {
      a.shift()
      const [x, y] = [l, both()]
      l = async (e) => (await x(e)) || (await y(e))
    }
    return l
  }
  const test: Test = a.length ? either() : () => true
  if (a.length) throw new CmdError(`paths must precede expression: \`${a[0]}'`)
  let code = 0
  const visit = async (path: string, name: string, depth: number) => {
    const st = c.sh.vfs.lstat(c.sh.path(path))
    if (!st) return void (c.err(`find: '${path}': Permission denied`), (code = 1))
    const self = async () => {
      if (depth >= min && (await test({ path, name, st, depth })) && !acted) c.out(path)
    }
    const late = c.args.includes('-delete')
    if (!late) await self()
    if (st.type === 'dir' && st.link === undefined && depth < max) {
      try {
        for (const k of c.sh.vfs.list(c.sh.path(path))) await visit(join(path, k), k, depth + 1)
      } catch (e) {
        c.err(`find: '${path}': ${msg(e)}`)
        code = 1
      }
    }
    if (late) await self()
  }
  for (const s of starts.length ? starts : ['.']) {
    try {
      need(c, s)
    } catch (e) {
      c.err(`find: '${s}': ${msg(e)}`)
      code = 1
      continue
    }
    await visit(s, basename(s), 0)
  }
  for (const b of batches) if (b.found.length) await c.sh.exec([...b.cmd, ...b.found], { ...c.fds, feed: { text: '' } })
  return code
}

const enc = new TextEncoder()
const dec = new TextDecoder()

/** 真正的 ustar 归档，只是整个文件按 UTF-8 文本存着 */
function tarPack(files: { name: string; st: Stat; text: string }[]): string {
  const parts: string[] = []
  const field = (s: string, n: number) => s + '\0'.repeat(Math.max(0, n - enc.encode(s).length))
  const oct = (v: number, n: number) => v.toString(8).padStart(n - 1, '0') + '\0'
  for (const f of files) {
    const dir = f.st.type === 'dir'
    const size = dir ? 0 : enc.encode(f.text).length
    const head = (sum: string) =>
      field(f.name + (dir ? '/' : ''), 100) + oct(f.st.mode, 8) + oct(1000, 8) + oct(1000, 8) + oct(size, 12) + oct(Math.floor(f.st.mtime.getTime() / 1000), 12) + sum + (dir ? '5' : '0') + '\0'.repeat(100) + 'ustar  \0' + field(f.st.owner, 32) + field(f.st.owner, 32) + '\0'.repeat(183)
    const sum = enc.encode(head(' '.repeat(8))).reduce((a, b) => a + b, 0)
    parts.push(head(sum.toString(8).padStart(6, '0') + '\0 '), dir ? '' : f.text + '\0'.repeat((512 - (size % 512)) % 512))
  }
  return parts.join('') + '\0'.repeat(1024)
}
function tarList(text: string) {
  const b = enc.encode(text)
  const out: { name: string; dir: boolean; mode: number; mtime: Date; owner: string; size: number; text: string }[] = []
  const str = (at: number, n: number) => dec.decode(b.subarray(at, at + n)).replace(/\0[\s\S]*$/, '')
  for (let p = 0; p + 512 <= b.length && b[p]; ) {
    if (str(p + 257, 5) !== 'ustar') return null
    const size = parseInt(str(p + 124, 12), 8)
    const name = str(p, 100)
    out.push({ name: name.replace(/\/$/, ''), dir: b[p + 156] === 53, mode: parseInt(str(p + 100, 8), 8), mtime: new Date(parseInt(str(p + 136, 12), 8) * 1000), owner: str(p + 265, 32), size, text: dec.decode(b.subarray(p + 512, p + 512 + size)) })
    p += 512 + Math.ceil(size / 512) * 512
  }
  return out.length ? out : null
}

async function tar(c: Ctx) {
  if (c.args[0] && !c.args[0].startsWith('-')) c.args[0] = '-' + c.args[0]
  const { o, rest } = getopt(c, 'cxtvzjJaf:C:p', { 'auto-compress': 'a', exclude: 'X', create: 'c', extract: 'x', list: 't', verbose: 'v', gzip: 'z', file: 'f', directory: 'C' }, 2)
  const verb = ['c', 'x', 't'].filter((k) => o[k])
  if (verb.length !== 1) throw new CmdError(verb.length ? "You may not specify more than one '-Acdtrux' option" : "You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' for more information.", 2)
  if (!o.f) throw new CmdError(o.c ? 'Refusing to write archive contents to terminal (missing -f option?)\ntar: Error is not recoverable: exiting now' : 'Refusing to read archive contents from terminal (missing -f option?)\ntar: Error is not recoverable: exiting now', 2)
  const zip = o.z ? 'gz' : o.j ? 'bz2' : o.J ? 'xz' : o.a ? (/\.(t?gz)$/.test(o.f) ? 'gz' : /\.(t?bz2?)$/.test(o.f) ? 'bz2' : /\.t?xz$/.test(o.f) ? 'xz' : '') : ''
  const { vfs } = c.sh
  const base = o.C ? c.sh.path(o.C) : c.sh.cwd
  if (o.C && !isDir(c, o.C)) throw new CmdError(`${o.C}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`, 2)
  if (o.c) {
    if (!rest.length) throw new CmdError("Cowardly refusing to create an empty archive\nTry 'tar --help' for more information.", 2)
    const files: Parameters<typeof tarPack>[0] = []
    let code = 0
    const add = (name: string) => {
      const path = vfs.resolve(base, name)
      const st = vfs.stat(path)
      if (!st) {
        c.err(`tar: ${name}: Cannot stat: No such file or directory`)
        code = 2
        return
      }
      if (path === c.sh.path(o.f) || (o.X && globRegex(o.X).test(basename(path)))) return
      files.push({ name: name.replace(/^\/+/, '').replace(/\/+$/, ''), st, text: st.type === 'dir' ? '' : vfs.read(path) })
      if (o.v) c.out(name + (st.type === 'dir' ? '/' : ''))
      if (st.type === 'dir') for (const k of vfs.list(path)) add(join(name.replace(/\/+$/, ''), k))
    }
    if (rest.some((r) => r.startsWith('/'))) c.err("tar: Removing leading `/' from member names")
    rest.forEach(add)
    const raw = tarPack(files)
    const packed = zip ? await gzip(raw, zip) : raw
    if (o.f === '-') c.io.write(packed)
    else vfs.write(c.sh.path(o.f), packed)
    if (code) c.err('tar: Exiting with failure status due to previous errors')
    return code
  }
  let text: string
  try {
    text = o.f === '-' ? c.stdin : vfs.read(c.sh.path(o.f))
  } catch (e) {
    throw new CmdError(`${o.f}: Cannot open: ${msg(e)}\ntar: Error is not recoverable: exiting now`, 2)
  }
  if (isBinary(text)) text = (await gunzip(text)) ?? text
  else if (zip) throw new CmdError(`\n${{ gz: 'gzip: stdin: not in gzip format', bz2: 'bzip2: (stdin) is not a bzip2 file.', xz: 'xz: (stdin): File format not recognized' }[zip as 'gz']}\ntar: Child returned status 1\ntar: Error is not recoverable: exiting now`, 2)
  const all = tarList(text)
  if (!all) throw new CmdError('This does not look like a tar archive\ntar: Exiting with failure status due to previous errors', 2)
  const pick = rest.length ? all.filter((f) => rest.some((r) => f.name === r.replace(/\/$/, '') || f.name.startsWith(r.replace(/\/$/, '') + '/'))) : all
  const w = Math.max(...pick.map((f) => `${f.owner}/${f.owner} ${f.size}`.length))
  for (const f of pick) {
    const shown = f.name + (f.dir ? '/' : '')
    if (o.t) {
      const who = `${f.owner}/${f.owner}`
      c.out(o.v ? `${modeText(f.dir, f.mode)} ${who}${String(f.size).padStart(w - who.length)} ${strftime('%F %R', f.mtime, tz(c, f.mtime))} ${shown}` : shown)
      continue
    }
    const to = vfs.resolve(base, f.name)
    if (f.dir) vfs.mkdir(to, true)
    else {
      vfs.mkdir(dirname(to), true)
      vfs.write(to, f.text, { mode: f.mode, mtime: f.mtime })
    }
    if (o.v) c.out(shown)
  }
}

export const files = defs({
  ls,
  dir: ls,
  find,
  tar,
  async cat(c) {
    const { o, rest } = getopt(c, 'nbsAETvu', { number: 'n', 'number-nonblank': 'b', 'show-all': 'A', 'squeeze-blank': 's' })
    if (c.fds.feed.tty && !Object.keys(o).length && (!rest.length || rest.join() === '-')) {
      for await (const l of c.chunks()) c.io.write(l)
      return
    }
    const { list, code } = inputs(c, rest, 'cat')
    let text = list.map((f) => f.text).join('')
    if (o.s) text = text.replace(/\n{3,}/g, '\n\n')
    if (o.T || o.A) text = text.replace(/\t/g, '^I')
    if (o.E || o.A) text = text.replace(/\n/g, '$\n')
    if (o.n || o.b) {
      let n = 0
      text = text.replace(/^.*(\n|$)/gm, (l, _e, at: number) => (at === text.length || (o.b && l === '\n') ? l : `${String(++n).padStart(6)}\t${l}`))
    }
    c.io.write(text)
    return code
  },
  cp(c) {
    const { o, rest } = getopt(c, 'rRapfiuvn', { recursive: 'r', archive: 'a', verbose: 'v', force: 'f' })
    operand(rest)
    operand(rest, 2)
    const dst = rest.pop()!
    if (rest.length > 1 && !isDir(c, dst)) throw new CmdError(`target '${dst}': ${c.sh.vfs.stat(c.sh.path(dst)) ? 'Not a directory' : 'No such file or directory'}`)
    return each(
      c,
      rest,
      (src) => {
        const st = need(c, src)
        const to = into(c, src, dst)
        const from = c.sh.path(src)
        if (st.type === 'dir' && !(o.r || o.R || o.a)) throw new VfsError('\0omit')
        if (from === to) throw new VfsError('\0same')
        if (st.type === 'dir' && (to + '/').startsWith(from + '/')) throw new VfsError('\0self')
        if (o.n && c.sh.vfs.stat(to)) return
        copyTree(c, from, to, !!(o.p || o.a))
        if (o.v) c.out(`'${src}' -> '${isDir(c, dst) && st.type === 'file' ? join(dst, basename(from)) : dst}'`)
      },
      (n, why) =>
        why === '\0omit' ? `cp: -r not specified; omitting directory '${n}'`
        : why === '\0same' ? `cp: '${n}' and '${dst}' are the same file`
        : why === '\0self' ? `cp: cannot copy a directory, '${n}', into itself, '${join(dst, basename(n))}'`
        : why === 'No such file or directory' && !c.sh.vfs.stat(c.sh.path(n)) ? `cp: cannot stat '${n}': ${why}`
        : c.sh.vfs.stat(c.sh.path(n))?.type === 'file' && !readable(c, n) ? `cp: cannot open '${n}' for reading: ${why}`
        : `cp: cannot create regular file '${dst}': ${why}`,
    )
  },
  mv(c) {
    const { o, rest } = getopt(c, 'fivnu', { verbose: 'v', force: 'f' })
    operand(rest)
    operand(rest, 2)
    const dst = rest.pop()!
    if (rest.length > 1 && !isDir(c, dst)) throw new CmdError(`target '${dst}': ${c.sh.vfs.stat(c.sh.path(dst)) ? 'Not a directory' : 'No such file or directory'}`)
    return each(
      c,
      rest,
      (src) => {
        need(c, src)
        const to = into(c, src, dst)
        if (to === c.sh.path(src)) throw new VfsError('\0same')
        if (o.n && c.sh.vfs.stat(to)) return
        c.sh.vfs.rename(c.sh.path(src), to)
        if (o.v) c.out(`renamed '${src}' -> '${dst}'`)
      },
      (n, why) => (why === '\0same' ? `mv: '${n}' and '${dst}' are the same file` : c.sh.vfs.stat(c.sh.path(n)) ? `mv: cannot move '${n}' to '${dst}': ${why}` : `mv: cannot stat '${n}': ${why}`),
    )
  },
  rm(c) {
    const { o, rest } = getopt(c, 'rRfivd', { recursive: 'r', force: 'f', verbose: 'v', 'no-preserve-root': 'N' })
    if (!rest.length && !o.f) throw new CmdError("missing operand\nTry 'rm --help' for more information.")
    const deep = o.r || o.R
    return each(
      c,
      rest,
      (n) => {
        const path = c.sh.path(n)
        const st = c.sh.vfs.lstat(path)
        if (!st && o.f) return
        if (!st) need(c, n)
        if (st!.type === 'dir' && st!.link === undefined && !deep) throw new VfsError('Is a directory')
        if (path === '/' && !o.N) throw new VfsError('\0root')
        if (/(^|\/)\.\.?\/*$/.test(n)) throw new VfsError('\0dot')
        c.sh.vfs.remove(path, true)
        if (o.v) c.out(st!.type === 'dir' ? `removed directory '${n}'` : `removed '${n}'`)
      },
      (n, why) =>
        why === '\0root' ? "rm: it is dangerous to operate recursively on '/'\nrm: use --no-preserve-root to override this failsafe"
        : why === '\0dot' ? `rm: refusing to remove '.' or '..' directory: skipping '${n}'`
        : `rm: cannot remove '${n}': ${why}`,
    )
  },
  rmdir(c) {
    const { rest } = getopt(c, 'pv')
    operand(rest)
    return each(
      c,
      rest,
      (n) => {
        if (need(c, n).type !== 'dir') throw new VfsError('Not a directory')
        if (c.sh.vfs.list(c.sh.path(n)).length) throw new VfsError('Directory not empty')
        c.sh.vfs.remove(c.sh.path(n), true)
      },
      (n, why) => `rmdir: failed to remove '${n}': ${why}`,
    )
  },
  mkdir(c) {
    const { o, rest } = getopt(c, 'pvm:', { parents: 'p', verbose: 'v', mode: 'm' })
    operand(rest)
    return each(
      c,
      rest,
      (n) => {
        c.sh.vfs.mkdir(c.sh.path(n), !!o.p)
        if (o.m) c.sh.vfs.chmod(c.sh.path(n), chmodBits(o.m, 0o755, true) ?? 0o755)
        if (o.v) c.out(`mkdir: created directory '${n}'`)
      },
      (n, why) => `mkdir: cannot create directory '${n}': ${why}`,
    )
  },
  touch(c) {
    const { o, rest } = getopt(c, 'camr:t:d:', { date: 'd', reference: 'r', 'no-create': 'c' })
    let when: Date | undefined
    if (o.t) {
      const m = /^(\d{2})?(\d{2})?(\d{2})(\d{2})(\d{2})(\d{2})(?:\.(\d{2}))?$/.exec(o.t)
      if (!m) throw new CmdError(`invalid date format '${o.t}'`)
      const y = m[1] && m[2] ? m[1] + m[2] : m[1] ? '20' + m[1] : String(new Date(c.sh.now().getTime() + 288e5).getUTCFullYear())
      when = new Date(`${y}-${m[3]}-${m[4]}T${m[5]}:${m[6]}:${m[7] ?? '00'}+08:00`)
    }
    if (o.d) {
      const d = parseDate(o.d, c.sh.now(), tz(c, c.sh.now()))
      if (!d) throw new CmdError(`invalid date format '${o.d}'`)
      when = d
    }
    operand(rest)
    return each(
      c,
      rest,
      (n) => {
        const path = c.sh.path(n)
        const st = c.sh.vfs.stat(path)
        if (st?.type === 'dir' || (!st && o.c)) return
        const mtime = o.r ? need(c, o.r).mtime : when
        c.sh.vfs.write(path, '', { append: true, mtime })
      },
      (n, why) => `touch: cannot touch '${n}': ${why}`,
    )
  },
  chmod(c) {
    // 形如 -x 的符号模式会被当成选项，先挑出来
    const deep = c.args.some((a) => a === '-R' || a === '--recursive')
    const rest = c.args.filter((a) => a !== '-R' && a !== '--recursive')
    if (rest.length < 2) throw new CmdError(rest.length ? `missing operand after '${rest[0]}'` : 'missing operand')
    const [spec, ...names] = rest
    if (chmodBits(spec, 0, false) === null) throw new CmdError(`invalid mode: '${spec}'`)
    const apply = (path: string) => {
      const st = c.sh.vfs.stat(path)!
      c.sh.vfs.chmod(path, chmodBits(spec, st.mode, st.type === 'dir')!)
      if (deep && st.type === 'dir') for (const k of c.sh.vfs.list(path)) apply(join(path, k))
    }
    return each(
      c,
      names,
      (n) => {
        need(c, n)
        apply(c.sh.path(n))
      },
      (n, why) => (why === 'Operation not permitted' ? `chmod: changing permissions of '${n}': ${why}` : `chmod: cannot access '${n}': ${why}`),
    )
  },
  chown(c) {
    operand(c.args)
    operand(c.args, 2)
    c.args.slice(1).forEach((n) => c.err(c.sh.vfs.stat(c.sh.path(n)) ? `chown: changing ownership of '${n}': Operation not permitted` : `chown: cannot access '${n}': No such file or directory`))
    return 1
  },
  ln(c) {
    const { o, rest } = getopt(c, 'sfnrv', { symbolic: 's', force: 'f' })
    operand(rest)
    const dst = rest.length > 1 ? rest.pop()! : '.'
    return each(
      c,
      rest,
      (src) => {
        const to = into(c, src, dst)
        if (!o.s) need(c, src)
        if (o.f && c.sh.vfs.lstat(to)) c.sh.vfs.remove(to)
        c.sh.vfs.link(o.s ? src : c.sh.path(src), to, !!o.s)
        if (o.v) c.out(`'${dst}' ${o.s ? '->' : '=>'} '${src}'`)
      },
      (n, why) => (why === 'hard link not allowed for directory' ? `ln: ${n}: ${why}` : why === 'No such file or directory' && !o.s ? `ln: failed to access '${n}': ${why}` : `ln: failed to create ${o.s ? 'symbolic' : 'hard'} link '${isDir(c, dst) ? join(dst, basename(n)) : dst}'${o.s ? '' : ` => '${n}'`}: ${why}`),
    )
  },
  stat(c) {
    const { o, rest } = getopt(c, 'c:tf', { format: 'c' })
    operand(rest)
    return each(
      c,
      rest,
      (n) => {
        const st = need(c, n)
        const dir = st.type === 'dir'
        const uid = c.sh.uid(st.owner)
        const gid = c.sh.gid(st.owner)
        const group = c.sh.group(st.owner)
        const oct = pad4(st.mode)
        const t = strftime('%F %T.%N %z', st.mtime, tz(c, st.mtime))
        const blocks = dir ? 8 : Math.ceil(st.size / 4096) * 8
        const ino = inode(c.sh.path(n))
        const kind = dir ? 'directory' : st.size ? 'regular file' : 'regular empty file'
        if (o.c) {
          const f: Record<string, string | number> = { n, N: `'${n}'`, s: st.size, a: st.mode.toString(8), A: modeText(dir, st.mode), U: st.owner, G: group, u: uid, g: gid, y: t, Y: Math.floor(st.mtime.getTime() / 1000), z: t, x: t, w: '-', F: kind, i: ino, h: dir ? 2 : 1, b: blocks, B: 512 }
          return c.out(o.c.replace(/%([a-zA-Z%])/g, (all, k: string) => (k === '%' ? '%' : String(f[k] ?? all))))
        }
        const id = (n: number, s: string) => `(${String(n).padStart(5)}/${s.padStart(8)})`
        c.out(
          `  File: ${n}\n  Size: ${String(st.size).padEnd(10)}\tBlocks: ${String(blocks).padEnd(10)} IO Block: 4096   ${kind}\nDevice: 254,1\tInode: ${String(ino).padEnd(11)} Links: ${dir ? 2 : 1}\n` +
            `Access: (${oct}/${modeText(dir, st.mode)})  Uid: ${id(uid, st.owner)}   Gid: ${id(gid, group)}\nAccess: ${t}\nModify: ${t}\nChange: ${t}\n Birth: ${t}`,
        )
      },
      (n, why) => `stat: cannot statx '${n}': ${why}`,
    )
  },
  file(c) {
    const { o, rest } = getopt(c, 'bi', { brief: 'b' })
    if (!rest.length) throw new CmdError('需要至少一个文件名，例如 file README')
    const w = Math.max(...rest.map(width))
    for (const n of rest) {
      let kind: string
      try {
        const soft = c.sh.vfs.lstat(c.sh.path(n))
        kind = soft?.link !== undefined ? `${c.sh.vfs.stat(c.sh.path(n)) ? '' : 'broken '}symbolic link to ${soft.link}` : need(c, n).type === 'dir' ? 'directory' : sniff(basename(n), c.sh.vfs.read(c.sh.path(n)))
      } catch (e) {
        kind = msg(e) === 'Permission denied' ? 'regular file, no read permission' : `cannot open \`${n}' (${msg(e)})`
      }
      c.out(o.b ? kind : `${padEnd(n + ':', w + 1)} ${kind}`)
    }
  },
  du(c) {
    const { o, rest } = getopt(c, 'shacbd:k', { summarize: 's', 'human-readable': 'h', all: 'a', total: 'c', 'max-depth': 'd', bytes: 'b' })
    const depth = o.s ? 0 : o.d ? Number(o.d) : Infinity
    let code = 0
    let sum = 0
    const show = (k: number, n: string) => c.out(`${o.b ? k : o.h ? human(k * 1024) : k}\t${n}`)
    const walk = (n: string, d: number): number => {
      const st = c.sh.vfs.stat(c.sh.path(n))!
      let k = o.b ? st.size : Math.ceil(st.size / 4096) * 4
      if (st.type === 'dir') {
        try {
          for (const x of c.sh.vfs.list(c.sh.path(n))) k += walk(join(n, x), d + 1)
        } catch (e) {
          c.err(`du: cannot read directory '${n}': ${msg(e)}`)
          code = 1
        }
      }
      if (d === 0 || (d <= depth && (st.type === 'dir' || o.a))) show(k, n)
      return k
    }
    for (const n of rest.length ? rest : ['.']) {
      if (c.sh.vfs.stat(c.sh.path(n))) sum += walk(n, 0)
      else {
        c.err(`du: cannot access '${n}': No such file or directory`)
        code = 1
      }
    }
    if (o.c) show(sum, 'total')
    return code
  },
  readlink(c) {
    const { o, rest } = getopt(c, 'fenmz', { canonicalize: 'f' })
    operand(rest)
    let code = 0
    for (const n of rest) {
      const l = c.sh.vfs.lstat(c.sh.path(n))
      if (o.f || o.e || o.m) c.out(l?.link !== undefined ? c.sh.vfs.resolve(dirname(c.sh.path(n)), l.link) : c.sh.path(n))
      else if (l?.link !== undefined) c.out(l.link)
      else code = 1
    }
    return code
  },
  basename(c) {
    operand(c.args)
    const b = basename(c.args[0])
    c.out(c.args[1] && b !== c.args[1] && b.endsWith(c.args[1]) ? b.slice(0, -c.args[1].length) : b)
  },
  dirname(c) {
    operand(c.args)
    c.args.forEach((a) => c.out(a.includes('/') ? dirname(a.replace(/(?<=.)\/+$/, '')) : '.'))
  },
  realpath(c) {
    operand(c.args)
    return each(c, c.args.filter((a) => !a.startsWith('-')), (n) => (need(c, n), c.out(c.sh.path(n))), (n, why) => `realpath: ${n}: ${why}`)
  },
  tree(c) {
    const { o, rest } = getopt(c, 'adL:')
    let [nd, nf] = [0, 0]
    const max = Number(o.L ?? Infinity)
    const walk = (path: string, lead: string, depth: number) => {
      if (depth > max) return
      const names = kids(c, path).filter((n) => (o.a || !n.startsWith('.')) && (!o.d || c.sh.vfs.stat(join(path, n))?.type === 'dir'))
      names.forEach((n, i) => {
        const dir = c.sh.vfs.stat(join(path, n))?.type === 'dir'
        const last = i === names.length - 1
        c.out(`${lead}${last ? '└── ' : '├── '}${dir && c.tty ? `\x1b[1;34m${n}\x1b[0m` : n}`)
        if (dir) {
          nd++
          walk(join(path, n), lead + (last ? '    ' : '│   '), depth + 1)
        } else nf++
      })
    }
    for (const n of rest.length ? rest : ['.']) {
      if (!isDir(c, n)) {
        c.out(`${n}  [error opening dir]`)
        continue
      }
      c.out(n)
      walk(c.sh.path(n), '', 1)
    }
    c.out(`\n${nd} ${nd === 1 ? 'directory' : 'directories'}${o.d ? '' : `, ${nf} ${nf === 1 ? 'file' : 'files'}`}`)
  },
  'sha256sum'(c) {
    return hashFiles(c, 'sha256sum', async (t) => {
      const known = hollowSum(t)
      if (known) return known
      const d = await crypto.subtle.digest('SHA-256', toBytes(t) as BufferSource)
      return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
    }, 64)
  },
  ...Object.fromEntries(([['sha1sum', 'SHA-1', 40], ['sha384sum', 'SHA-384', 96], ['sha512sum', 'SHA-512', 128]] as const).map(([n, algo, len]) => [
    n,
    (c: Ctx) => hashFiles(c, n, async (t) => [...new Uint8Array(await crypto.subtle.digest(algo, toBytes(t) as BufferSource))].map((b) => b.toString(16).padStart(2, '0')).join(''), len),
  ])),
  'md5sum'(c) {
    return hashFiles(c, 'md5sum', async (t) => md5(toBytes(t)), 32)
  },
})

const pad4 = (m: number) => m.toString(8).padStart(4, '0')
const readable = (c: Ctx, n: string) => {
  try {
    c.sh.vfs.read(c.sh.path(n))
    return true
  } catch {
    return false
  }
}

async function hashFiles(c: Ctx, cmd: string, digest: (text: string) => Promise<string>, len: number) {
  const { o, rest } = getopt(c, 'cbtwz', { check: 'c', quiet: 'q', status: 's', 'ignore-missing': 'm', binary: 'b', text: 't', warn: 'w' })
  const { list, code } = inputs(c, rest, cmd)
  if (!o.c) {
    for (const f of list) c.out(`${await digest(f.text)}  ${f.name || '-'}`)
    return code
  }
  let [bad, missing, ok, junk] = [0, 0, 0, 0]
  for (const f of list) {
    for (const l of lines(f.text)) {
      const m = new RegExp(`^([0-9a-fA-F]{${len}}) [ *](.+)$`).exec(l)
      if (!m) {
        if (l.trim()) junk++
        continue
      }
      try {
        const same = (await digest(c.sh.vfs.read(c.sh.path(m[2])))) === m[1].toLowerCase()
        if (same) ok++
        else bad++
        if (!o.s && !(o.q && same)) c.out(`${m[2]}: ${same ? 'OK' : 'FAILED'}`)
      } catch (e) {
        if (o.m) continue
        missing++
        c.err(`${cmd}: ${m[2]}: ${msg(e)}`)
        if (!o.s) c.out(`${m[2]}: FAILED open or read`)
      }
    }
    if (!ok && !bad && !missing) {
      c.err(`${cmd}: ${f.name || "'standard input'"}: no properly formatted checksum lines found`)
      return 1
    }
  }
  const s = (n: number) => (n === 1 ? '' : 's')
  if (junk) c.err(`${cmd}: WARNING: ${junk} line${s(junk)} ${junk === 1 ? 'is' : 'are'} improperly formatted`)
  if (missing) c.err(`${cmd}: WARNING: ${missing} listed file${s(missing)} could not be read`)
  if (bad) c.err(`${cmd}: WARNING: ${bad} computed checksum${s(bad)} did NOT match`)
  return bad || missing || code ? 1 : 0
}

export function md5(input: Uint8Array): string {
  const n = input.length
  const words = new Uint32Array((((n + 8) >> 6) + 1) * 16)
  for (let i = 0; i < n; i++) words[i >> 2] |= input[i] << ((i % 4) * 8)
  words[n >> 2] |= 0x80 << ((n % 4) * 8)
  words[words.length - 2] = n * 8
  words[words.length - 1] = Math.floor(n / 0x20000000)
  const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32))
  const S = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]]
  let [a0, b0, c0, d0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476]
  for (let p = 0; p < words.length; p += 16) {
    let [a, b, c, d] = [a0, b0, c0, d0]
    for (let i = 0; i < 64; i++) {
      const r = i >> 4
      const f = r === 0 ? (b & c) | (~b & d) : r === 1 ? (d & b) | (~d & c) : r === 2 ? b ^ c ^ d : c ^ (b | ~d)
      const g = r === 0 ? i : r === 1 ? (5 * i + 1) % 16 : r === 2 ? (3 * i + 5) % 16 : (7 * i) % 16
      const x = (a + f + K[i] + words[p + g]) | 0
      const s = S[r][i % 4]
      ;[a, d, c, b] = [d, c, b, (b + ((x << s) | (x >>> (32 - s)))) | 0]
    }
    ;[a0, b0, c0, d0] = [(a0 + a) | 0, (b0 + b) | 0, (c0 + c) | 0, (d0 + d) | 0]
  }
  return [a0, b0, c0, d0].map((v) => [0, 8, 16, 24].map((s) => ((v >>> s) & 255).toString(16).padStart(2, '0')).join('')).join('')
}
