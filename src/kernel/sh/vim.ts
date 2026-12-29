// vim 的常用子集：普通、插入、可视、命令行四种模式，计数、动作、文本对象、寄存器、撤销、点重复
import { Text, load, store, writable, type Pos } from './edit'
import { byteLength } from './vfs'
import { plain, width } from './fmt'
import { prompt } from './pager'
import type { Ctx } from './shell'
import type { Key, Screen } from './tty'

interface Motion extends Pos {
  /** 整行 */
  line?: boolean
  /** 含终点那个字 */
  incl?: boolean
  /** 文本对象自带起点 */
  from?: Pos
}
const PAIRS: Record<string, [string, string]> = { '(': ['(', ')'], ')': ['(', ')'], b: ['(', ')'], '{': ['{', '}'], '}': ['{', '}'], B: ['{', '}'], '[': ['[', ']'], ']': ['[', ']'], '<': ['<', '>'], '>': ['<', '>'] }
const kind = (ch: string | undefined, big: boolean) => (ch === undefined || /\s/.test(ch) ? 0 : big || /[\p{L}\p{N}_]/u.test(ch) ? 1 : 2)
/** vim 的正则写法 → JS */
const rx = (s: string, ic = false) => new RegExp(s.replace(/\\([<>])/g, '\\b').replace(/\\([+?|(){}=])/g, '\0$1').replace(/(?<!\0)[+?|(){}]/g, '\\$&').replace(/\0=/g, '?').replace(/\0/g, ''), ic || /\\c/.test(s) ? 'i' : '')

const HELLO = (v: string) => ['', '', `VIM - Vi IMproved`, '', `version ${v}`, 'by Bram Moolenaar et al.', 'Vim is open source and freely distributable', '', 'type  :q<Enter>               to exit         ', 'type  :help<Enter>  or  <F1>  for on-line help']
const HELP = `
  Esc              回到普通模式
  :w  :q  :wq  :q! 存盘，退出，存盘退出，不存就退

  h j k l          左 下 上 右
  w b e  0 ^ $     按词走，行首，行尾
  gg  G  12G       开头，末尾，第 12 行

  i a o O          插入：光标前，后，下面新开一行，上面新开一行
  x  dd  dw  D     删字，删行，删词，删到行尾
  yy  p  P         复制一行，贴在后面，贴在前面
  cw  cc  r        改词，改整行，换一个字
  u  Ctrl+R  .     撤销，重做，重复上一次改动
  v  V             选中，再按 d y c > <

  /文字  n  N      查找，下一处，上一处
  :%s/旧/新/g      全文替换
  :set nu          显示行号
`.slice(1, -1).split('\n')

export async function vim(c: Ctx, me = 'vim'): Promise<number> {
  if (c.args.includes('--version')) return c.out(`VIM - Vi IMproved ${c.sh.opts.box ? '7.2 (2008 Aug 9, compiled Feb 11 2010 01:51:06)' : '9.0 (2022 Jun 28, compiled Feb 20 2026 09:12:40)'}`), 0
  let start = ''
  const files = c.args.filter((a) => (/^\+/.test(a) ? ((start = a.slice(1) || '$'), false) : !a.startsWith('-')))
  const s: Screen | null = c.screen()
  if (!s) return c.err('Vim: Warning: Output is not to a terminal'), 1
  const v = new Vim(c, s, files, me === 'view' || c.args.includes('-R'))
  try {
    if (start) v.t.move(start === '$' ? Infinity : Number(start) - 1, 0)
    return await v.run()
  } finally {
    s.close()
  }
}

class Vim {
  t = new Text('')
  name = ''
  mode: 'n' | 'i' | 'R' | 'v' | 'V' = 'n'
  msg = ''
  bad = false
  opt: Record<string, boolean> = { number: false, relativenumber: false, hlsearch: false, ignorecase: false, expandtab: false, autoindent: true }
  sw = 8
  reg = { text: '', line: false }
  find: { re: RegExp; back: boolean } | null = null
  lastF: { k: string; ch: string } | null = null
  anchor: Pos = { y: 0, x: 0 }
  hello: boolean
  quit = -1
  /** 正在执行的这条命令敲过的键，和上一次改动的键（给 . 用） */
  private log: Key[] = []
  private redo: Key[] = []
  private feed: Key[] = []
  private replaying = false
  private past: Record<string, string[]> = { ':': [], '/': [] }

  constructor(private c: Ctx, private s: Screen, private files: string[], private ro: boolean) {
    this.rc()
    this.hello = !files.length
    this.open(files[0] ?? '')
  }
  private rc() {
    try {
      for (const l of this.c.sh.vfs.read(this.c.sh.path('~/.vimrc')).split('\n')) if (/^\s*:?set?\s/.test(l)) this.set(l.trim().replace(/^:?set?\s+/, '').replace(/\s*".*$/, ''))
    } catch {
      /* 没有就算了 */
    }
    this.msg = ''
  }

  // ---- 文件 ----

  open(name: string) {
    const f = load(this.c, name)
    this.t = new Text(f.text)
    this.name = name
    if (f.why) this.fail(f.why === 'Is a directory' ? `"${name}" is a directory` : `"${name}" [Permission Denied]`)
    else if (name) this.msg = f.fresh ? `"${name}" [New]` : `"${name}"${writable(this.c, name) ? '' : ' [readonly]'}${this.t.eol ? '' : ' [noeol]'} ${this.t.text ? this.t.lines.length : 0}L, ${byteLength(f.text)}B`
  }
  private fail(m: string) {
    this.msg = m
    this.bad = true
  }
  write(name = this.name, force = false): boolean {
    if (!name) return this.fail('E32: No file name'), false
    const there = this.c.sh.vfs.stat(this.c.sh.path(name))
    if (name !== this.name && there && !force) return this.fail('E13: File exists (add ! to override)'), false
    if (this.ro && !force) return this.fail("E45: 'readonly' option is set (add ! to override)"), false
    if (there && !writable(this.c, name)) return this.fail(force ? `"${name}" E212: Can't open file for writing` : "E45: 'readonly' option is set (add ! to override)"), false
    const why = store(this.c, name, this.t.text)
    if (why) return this.fail(why === 'No such file or directory' || why === 'Permission denied' ? `"${name}" E212: Can't open file for writing` : `"${name}" E514: Write error (${why})`), false
    if (!this.name) this.name = name
    if (name === this.name) this.t.saved = this.t.text
    this.msg = `"${name}"${there ? '' : ' [New]'} ${this.t.text ? this.t.lines.length : 0}L, ${byteLength(this.t.text)}B written`
    return true
  }

  // ---- 屏幕 ----

  draw(bar: string | null = null, at = 0) {
    const { t, s, opt } = this
    const h = s.rows - 1
    const w = Math.max(3, String(t.lines.length).length)
    const nu = opt.number || opt.relativenumber
    const gutter = (y: number) => (nu ? String(opt.relativenumber && y !== t.y ? Math.abs(y - t.y) : y + 1).padStart(w) + ' ' : '')
    const sel = this.range()
    const v = t.view(h, s.cols, gutter, '\x1b[34m~\x1b[0m', (text, y, from) => {
      if (sel && y >= sel.a.y && y <= sel.b.y) {
        const all = this.mode === 'V'
        const [a, b] = [all || y > sel.a.y ? 0 : sel.a.x - from, all || y < sel.b.y ? Infinity : sel.b.x + 1 - from]
        const ch = [...(text || ' ')]
        const [p, q] = [Math.max(0, a), Math.max(0, Math.min(ch.length, b))]
        return q > p ? ch.slice(0, p).join('') + `\x1b[7m${ch.slice(p, q).join('')}\x1b[0m` + ch.slice(q).join('') : text
      }
      return opt.hlsearch && this.find ? text.replace(new RegExp(this.find.re.source, this.find.re.flags.replace('g', '') + 'g'), (m) => (m ? `\x1b[43m\x1b[30m${m}\x1b[0m` : '')) : text
    })
    if (nu) v.rows = v.rows.map((r) => (/^ *\d+ /.test(r) ? r.replace(/^ *\d+ /, (m) => `\x1b[33m${m}\x1b[0m`) : r))
    if (this.hello && t.text === '') {
      const g = HELLO(this.c.sh.opts.box ? '7.2.445' : '9.0.1378')
      const top = Math.max(1, Math.floor((h - g.length) / 2))
      g.forEach((l, i) => l && top + i < h && (v.rows[top + i] = '\x1b[34m~\x1b[0m' + ' '.repeat(Math.max(0, Math.floor((s.cols - l.length) / 2) - 1)) + l))
    }
    const label = { n: '', i: '-- INSERT --', R: '-- REPLACE --', v: '-- VISUAL --', V: '-- VISUAL LINE --' }[this.mode]
    const left = bar ?? (label ? `\x1b[1m${label}\x1b[0m` : this.bad ? `\x1b[41m\x1b[97m${this.msg}\x1b[0m` : this.msg)
    const seen = t.lines.length <= h && !t.top ? 'All' : !t.top ? 'Top' : t.top + h >= t.lines.length ? 'Bot' : Math.round((t.top / Math.max(1, t.lines.length - h)) * 100) + '%'
    const pos = `${t.y + 1},${t.line.length ? t.x + 1 : '0-1'}`.padEnd(14) + seen
    const gap = s.cols - width(plain(left)) - pos.length - 1
    s.draw([...v.rows, left + (gap > 0 && bar === null ? ' '.repeat(gap) + pos : '')], bar === null ? v.cursor : [h, at])
  }
  private async key(): Promise<Key> {
    const k = this.feed.shift()
    if (k) return this.log.push(k), k
    this.replaying = false
    this.draw()
    const got = await this.s.key()
    if (got.k === 'Resize') return this.key()
    this.hello = false
    // 粘贴进来的一整段，在普通模式里要拆开
    if (got.text && got.k.length > 1 && this.mode === 'n') {
      this.feed.push(...[...got.k].map((x) => (x === '\n' ? { k: 'Enter' } : { k: x, text: true })))
      return this.key()
    }
    this.log.push(got)
    return got
  }

  // ---- 主循环 ----

  async run(): Promise<number> {
    while (this.quit < 0) {
      if (!this.feed.length) this.log = []
      if (this.mode === 'i' || this.mode === 'R') await this.insertKey()
      else await this.normal()
      if (this.mode === 'n') this.t.move(this.t.y, Math.min(this.t.x, Math.max(0, this.t.line.length - 1)), true)
    }
    return this.quit
  }
  /** 记住刚才这一串键，. 会再来一遍 */
  private done() {
    if (!this.replaying) this.redo = [...this.log]
  }

  private async insertKey() {
    const { t } = this
    for (;;) {
      const { k, text } = await this.key()
      if (k === 'Escape' || k === 'C-[' || k === 'C-c') {
        this.mode = 'n'
        t.move(t.y, t.x - 1)
        return this.done()
      }
      if (text && this.mode === 'R' && k !== '\n') t.cut({ y: t.y, x: t.x }, { y: t.y, x: Math.min(t.line.length, t.x + k.length) })
      if (text) t.insert(k)
      else if (k === 'Enter' || k === 'C-j' || k === 'C-m') t.insert('\n' + (this.opt.autoindent ? /^[ \t]*/.exec(t.line.slice(0, t.x))![0] : ''))
      else if (k === 'Tab' || k === 'C-i') t.insert(this.opt.expandtab ? ' '.repeat(this.sw - (t.x % this.sw)) : '\t')
      else if (k === 'Backspace' || k === 'C-h') {
        if (t.x) t.cut({ y: t.y, x: t.x - 1 }, { y: t.y, x: t.x })
        else if (t.y) t.cut({ y: t.y - 1, x: t.lines[t.y - 1].length }, { y: t.y, x: 0 })
      } else if (k === 'Delete') {
        if (t.x < t.line.length) t.cut({ y: t.y, x: t.x }, { y: t.y, x: t.x + 1 })
        else if (t.y < t.lines.length - 1) t.cut({ y: t.y, x: t.x }, { y: t.y + 1, x: 0 })
      } else if (k === 'C-w') {
        const m = /(\S+|\s+)\s*$/.exec(t.line.slice(0, t.x))
        if (m) t.cut({ y: t.y, x: m.index }, { y: t.y, x: t.x })
      } else if (k === 'C-u') t.cut({ y: t.y, x: 0 }, { y: t.y, x: t.x })
      else this.arrow(k)
    }
  }
  private arrow(k: string) {
    const { t } = this
    const h = this.s.rows - 2
    if (k === 'ArrowLeft') t.move(t.y, t.x - 1)
    else if (k === 'ArrowRight') t.move(t.y, t.x + 1)
    else if (k === 'ArrowUp') t.move(t.y - 1, t.want, true)
    else if (k === 'ArrowDown') t.move(t.y + 1, t.want, true)
    else if (k === 'Home') t.move(t.y, 0)
    else if (k === 'End') t.move(t.y, Infinity)
    else if (k === 'PageUp' || k === 'C-b') t.move(t.y - h, t.want, true)
    else if (k === 'PageDown' || k === 'C-f') t.move(t.y + h, t.want, true)
    else return false
    return true
  }

  // ---- 动作 ----

  private word(k: string, n: number, change: boolean): Motion {
    const { t } = this
    const big = k === k.toUpperCase()
    let [y, x] = [t.y, t.x]
    const at = () => t.lines[y][x]
    const step = (d: 1 | -1): boolean => {
      if (d > 0) {
        if (x < t.lines[y].length) x++
        else if (y < t.lines.length - 1) y++, (x = 0)
        else return false
      } else if (x) x--
      else if (y) y--, (x = t.lines[y].length)
      else return false
      return true
    }
    for (let i = 0; i < n; i++) {
      const low = k.toLowerCase()
      if (low === 'w') {
        const was = kind(at(), big)
        while (was && kind(at(), big) === was && x < t.lines[y].length) x++
        // dw、cw 不越过行尾
        if (change && i === n - 1) {
          if (!was || change) while (x < t.lines[y].length && kind(at(), big) === 0) x++
          break
        }
        while (kind(at(), big) === 0 && step(1)) if (!t.lines[y].length) break
      } else if (low === 'e') {
        step(1)
        while (kind(at(), big) === 0 && step(1));
        const was = kind(at(), big)
        while (kind(t.lines[y][x + 1], big) === was) x++
      } else {
        step(-1)
        while (kind(at(), big) === 0 && step(-1));
        const was = kind(at(), big)
        while (x && kind(t.lines[y][x - 1], big) === was) x--
      }
    }
    return { y, x, incl: k.toLowerCase() === 'e' }
  }
  private jump(k: string, ch: string, n: number): Motion | null {
    const { t } = this
    const fwd = k === 'f' || k === 't'
    let x = t.x
    for (let i = 0; i < n; i++) {
      x = fwd ? t.line.indexOf(ch, x + 1) : t.line.lastIndexOf(ch, x - 1)
      if (x < 0 || (!fwd && t.x === 0)) return null
    }
    return { y: t.y, x: k === 't' ? x - 1 : k === 'T' ? x + 1 : x, incl: fwd }
  }
  private match(): Motion | null {
    const { t } = this
    let x = t.x
    while (x < t.line.length && !/[()[\]{}]/.test(t.line[x])) x++
    const ch = t.line[x]
    if (!ch) return null
    const [a, b] = PAIRS[ch]
    const d = ch === a ? 1 : -1
    let depth = 0
    for (let y = t.y, i = x; y >= 0 && y < t.lines.length; y += d, i = d > 0 ? 0 : (t.lines[y]?.length ?? 1) - 1) for (; i >= 0 && i < t.lines[y].length; i += d) {
      if (t.lines[y][i] === a) depth += d
      else if (t.lines[y][i] === b) depth -= d
      if (!depth) return { y, x: i, incl: true }
    }
    return null
  }
  /** iw a" i( ip 这些 */
  private object(which: 'i' | 'a', k: string): Motion | null {
    const { t } = this
    const l = t.line
    if (k === 'w' || k === 'W') {
      const was = kind(l[t.x], k === 'W')
      let [a, b] = [t.x, t.x]
      while (a && kind(l[a - 1], k === 'W') === was) a--
      while (b + 1 < l.length && kind(l[b + 1], k === 'W') === was) b++
      if (which === 'a') while (b + 1 < l.length && /\s/.test(l[b + 1])) b++
      return { from: { y: t.y, x: a }, y: t.y, x: b, incl: true }
    }
    if (/["'`]/.test(k)) {
      const at = [...l.matchAll(new RegExp(k, 'g'))].map((m) => m.index)
      for (let i = 0; i + 1 < at.length; i += 2) if (at[i + 1] >= t.x) return which === 'a' ? { from: { y: t.y, x: at[i] }, y: t.y, x: at[i + 1], incl: true } : { from: { y: t.y, x: at[i] + 1 }, y: t.y, x: at[i + 1] }
      return null
    }
    if (k === 'p') {
      let [a, b] = [t.y, t.y]
      while (a && t.lines[a - 1].trim()) a--
      while (b + 1 < t.lines.length && t.lines[b + 1].trim()) b++
      if (which === 'a') while (b + 1 < t.lines.length && !t.lines[b + 1].trim()) b++
      return { from: { y: a, x: 0 }, y: b, x: 0, line: true }
    }
    if (!PAIRS[k]) return null
    const [open, close] = PAIRS[k]
    const seek = (d: 1 | -1): Pos | null => {
      let depth = 0
      for (let y = t.y, x = t.x; y >= 0 && y < t.lines.length; y += d, x = d > 0 ? 0 : (t.lines[y]?.length ?? 1) - 1) for (; x >= 0 && x < t.lines[y].length; x += d) {
        const ch = t.lines[y][x]
        if (y === t.y && x === t.x && ch === (d > 0 ? open : close)) continue
        if (ch === (d > 0 ? close : open)) {
          if (!depth) return { y, x }
          depth--
        } else if (ch === (d > 0 ? open : close)) depth++
      }
      return null
    }
    const [a, b] = [seek(-1), seek(1)]
    if (!a || !b) return null
    return which === 'a' ? { from: a, ...b, incl: true } : { from: { y: a.y, x: a.x + 1 }, ...b }
  }

  /** 读一个动作。first 是已经读到的键 */
  private async motion(first: string, n: number, counted: boolean, op = ''): Promise<Motion | null | undefined> {
    const { t } = this
    const h = this.s.rows - 1
    const line = (y: number): Motion => {
      const to = Math.max(0, Math.min(t.lines.length - 1, y))
      return { y: to, x: op ? 0 : /^\s*/.exec(t.lines[to])![0].length, line: true }
    }
    switch (first) {
      case 'h':
      case 'ArrowLeft':
      case 'Backspace':
        return { y: t.y, x: t.x - n }
      case 'l':
      case 'ArrowRight':
      case ' ':
        return { y: t.y, x: Math.min(t.x + n, op || this.mode !== 'n' ? t.line.length : Math.max(0, t.line.length - 1)) }
      case 'j':
      case 'ArrowDown':
      case 'C-n':
        return { y: Math.min(t.lines.length - 1, t.y + n), x: t.want, line: true }
      case 'k':
      case 'ArrowUp':
      case 'C-p':
        return { y: Math.max(0, t.y - n), x: t.want, line: true }
      case '+':
      case 'Enter':
        return line(t.y + n)
      case '-':
        return line(t.y - n)
      case '0':
      case 'Home':
        return { y: t.y, x: 0 }
      case '^':
      case '_':
        return { y: t.y, x: /^\s*/.exec(t.line)![0].length }
      case '$':
      case 'End':
        return { y: Math.min(t.lines.length - 1, t.y + n - 1), x: Infinity, incl: true }
      case '|':
        return { y: t.y, x: n - 1 }
      case 'w':
      case 'W':
        return this.word(first, n, !!op)
      case 'b':
      case 'B':
      case 'e':
      case 'E':
        return this.word(first, n, false)
      case 'G':
        return line(counted ? n - 1 : t.lines.length - 1)
      case 'g': {
        const k = (await this.key()).k
        if (k === 'g') return line(counted ? n - 1 : 0)
        if (k === '_') return { y: t.y, x: t.line.trimEnd().length - 1, incl: true }
        return null
      }
      case 'H':
        return line(t.top + n - 1)
      case 'M':
        return line(t.top + Math.floor(Math.min(h, t.lines.length - t.top) / 2))
      case 'L':
        return line(Math.min(t.lines.length - 1, t.top + h - n))
      case '{':
      case '}': {
        const d = first === '}' ? 1 : -1
        let y = t.y
        for (let i = 0; i < n; i++) {
          y += d
          while (y > 0 && y < t.lines.length - 1 && t.lines[y].trim()) y += d
        }
        return { y: Math.max(0, Math.min(t.lines.length - 1, y)), x: 0 }
      }
      case 'f':
      case 'F':
      case 't':
      case 'T': {
        const ch = (await this.key()).k
        this.lastF = { k: first, ch }
        return this.jump(first, ch, n)
      }
      case ';':
      case ',': {
        if (!this.lastF) return null
        const { k, ch } = this.lastF
        return this.jump(first === ';' ? k : k === k.toLowerCase() ? k.toUpperCase() : k.toLowerCase(), ch, n)
      }
      case '%':
        return this.match()
      case 'n':
      case 'N':
        return this.seek(first === 'N')
      case '*':
      case '#': {
        const w = this.object('i', 'w')
        if (!w || kind(t.line[t.x], false) !== 1) return this.fail('E348: No string under cursor'), null
        this.find = { re: new RegExp(`\\b${t.line.slice(w.from!.x, w.x + 1)}\\b`), back: first === '#' }
        t.move(t.y, w.from!.x)
        return this.seek(false)
      }
      case '/':
      case '?': {
        const q = await prompt(this.s, (b, at) => this.draw(b, at), first, '', this.past['/'])
        if (q === null) return null
        if (q) {
          this.past['/'].push(q)
          try {
            this.find = { re: rx(q, this.opt.ignorecase), back: first === '?' }
          } catch {
            return this.fail(`E486: Pattern not found: ${q}`), null
          }
        } else if (this.find) this.find.back = first === '?'
        return this.seek(false)
      }
      case 'PageDown':
      case 'C-f':
        return line(t.y + h - 2)
      case 'PageUp':
      case 'C-b':
        return line(t.y - h + 2)
      case 'C-d':
        return line(t.y + Math.floor(h / 2))
      case 'C-u':
        return line(t.y - Math.floor(h / 2))
    }
    return undefined
  }
  private seek(flip: boolean): Motion | null {
    if (!this.find) return this.fail('E35: No previous regular expression'), null
    const back = this.find.back !== flip
    const hit = this.t.search(this.find.re, back)
    if (!hit) return this.fail(`E486: Pattern not found: ${this.find.re.source}`), null
    this.msg = hit.wrapped ? `search hit ${back ? 'TOP' : 'BOTTOM'}, continuing at ${back ? 'BOTTOM' : 'TOP'}` : `${back ? '?' : '/'}${this.find.re.source}`
    return hit
  }
  private range(): { a: Pos; b: Pos } | null {
    if (this.mode !== 'v' && this.mode !== 'V') return null
    const [p, q] = [this.anchor, { y: this.t.y, x: this.t.x }]
    return p.y < q.y || (p.y === q.y && p.x <= q.x) ? { a: p, b: q } : { a: q, b: p }
  }

  // ---- 普通模式 ----

  /** 对一段文字做 d y c > < ~ u U */
  private apply(op: string, a: Pos, b: Pos, whole: boolean) {
    const { t } = this
    if (op === '>' || op === '<') {
      t.mark()
      for (let y = a.y; y <= b.y; y++) t.lines[y] = op === '>' ? (t.lines[y] && (this.opt.expandtab ? ' '.repeat(this.sw) : '\t') + t.lines[y]) : t.lines[y].replace(new RegExp(`^(\\t| {1,${this.sw}})`), '')
      t.move(a.y, /^\s*/.exec(t.lines[a.y])![0].length)
      if (b.y - a.y > 1) this.msg = `${b.y - a.y + 1} lines ${op}ed 1 time`
      return
    }
    if (whole) {
      const n = b.y - a.y + 1
      this.reg = { text: t.lines.slice(a.y, b.y + 1).join('\n') + '\n', line: true }
      if (op === 'y') {
        t.move(a.y, a.y === t.y ? t.x : 0)
        if (n > 2) this.msg = `${n} lines yanked`
        return
      }
      t.mark()
      if (op === 'c') {
        t.lines.splice(a.y, n, this.opt.autoindent ? /^\s*/.exec(t.lines[a.y])![0] : '')
        t.move(a.y, Infinity)
        this.mode = 'i'
        return
      }
      t.lines.splice(a.y, n)
      if (!t.lines.length) t.lines = ['']
      const y = Math.min(a.y, t.lines.length - 1)
      t.move(y, /^\s*/.exec(t.lines[y])![0].length)
      if (n > 2) this.msg = `${n} fewer lines`
      return
    }
    if (op === '~' || op === 'u' || op === 'U') {
      t.mark()
      const s = t.cut(a, b)
      t.insert(op === 'u' ? s.toLowerCase() : op === 'U' ? s.toUpperCase() : [...s].map((ch) => (ch === ch.toUpperCase() ? ch.toLowerCase() : ch.toUpperCase())).join(''))
      return t.move(a.y, a.x)
    }
    this.reg = { text: t.slice(a, b), line: false }
    if (op === 'y') return t.move(a.y, a.x)
    t.mark()
    t.cut(a, b)
    if (op === 'c') this.mode = 'i'
  }
  private put(after: boolean, n: number) {
    const { t, reg } = this
    if (!reg.text) return
    t.mark()
    if (reg.line) {
      const rows = Array(n).fill(reg.text.replace(/\n$/, '').split('\n')).flat() as string[]
      const y = t.y + (after ? 1 : 0)
      t.lines.splice(y, 0, ...rows)
      t.move(y, /^\s*/.exec(rows[0])![0].length)
      if (rows.length > 2) this.msg = `${rows.length} more lines`
    } else {
      if (after && t.line.length) t.x++
      t.insert(reg.text.repeat(n))
      t.move(t.y, t.x - 1)
    }
  }

  private async normal() {
    const { t } = this
    let num = ''
    let k = (await this.key()).k
    this.msg = this.bad && k === ':' ? '' : this.msg
    this.bad = false
    if (k === '"') await this.key(), (k = (await this.key()).k)
    while (/^\d$/.test(k) && (num || k !== '0')) (num += k), (k = (await this.key()).k)
    const n = Number(num) || 1
    if (k !== 'n' && k !== 'N' && k !== ':') this.msg = ''
    const visual = this.mode === 'v' || this.mode === 'V'
    const insert = () => {
      t.mark()
      this.mode = 'i'
    }

    if (k === 'Escape' || k === 'C-[' || k === 'C-c') {
      if (k === 'C-c' && !visual) this.msg = 'Type  :qa!  and press <Enter> to abandon all changes and exit Vim'
      this.mode = 'n'
      return
    }
    if (k === ':') return this.command(visual ? "'<,'>" : num ? `.,.+${n - 1}` : '')
    if (visual) {
      const r = this.range()!
      const end = { y: r.b.y, x: Math.min(t.lines[r.b.y].length, r.b.x + 1) }
      if (/^[dxycs<>~uU]$/.test(k) || k === 'Delete' || k === 'X' || k === 'D') {
        const whole = this.mode === 'V' || k === 'X' || k === 'D' || k === '<' || k === '>'
        this.mode = 'n'
        this.apply(k === 'x' || k === 'Delete' || k === 'X' || k === 'D' ? 'd' : k === 's' ? 'c' : k, r.a, end, whole)
        return
      }
      if (k === 'p') {
        const keep = this.reg
        this.mode = 'n'
        this.apply('d', r.a, end, false)
        const cut = this.reg
        this.reg = keep
        this.put(false, 1)
        this.reg = cut
        return
      }
      if (k === 'J') return (this.mode = 'n'), t.move(r.a.y, 0), this.join(r.b.y - r.a.y + 1)
      if (k === 'o') {
        const q = { y: t.y, x: t.x }
        t.move(this.anchor.y, this.anchor.x)
        this.anchor = q
        return
      }
      if (k === 'i' || k === 'a') {
        const m = this.object(k, (await this.key()).k)
        if (m) (this.anchor = m.from!), t.move(m.y, m.incl || m.line ? m.x : m.x - 1)
        return
      }
      if (k === 'v' || k === 'V') return void (this.mode = this.mode === k ? 'n' : k)
    }

    switch (k) {
      case 'v':
      case 'V':
        this.anchor = { y: t.y, x: t.x }
        this.mode = k
        return
      case 'i':
      case 'Insert':
        return insert()
      case 'I':
        insert()
        return t.move(t.y, /^\s*/.exec(t.line)![0].length)
      case 'a':
        insert()
        return t.move(t.y, t.x + 1)
      case 'A':
        insert()
        return t.move(t.y, Infinity)
      case 'o':
      case 'O': {
        insert()
        const pad = this.opt.autoindent ? /^\s*/.exec(t.line)![0] : ''
        const y = t.y + (k === 'o' ? 1 : 0)
        t.lines.splice(y, 0, pad)
        return t.move(y, Infinity)
      }
      case 'R':
        insert()
        this.mode = 'R'
        return
      case 'x':
      case 'Delete':
        if (t.line.length) this.apply('d', { y: t.y, x: t.x }, { y: t.y, x: Math.min(t.line.length, t.x + n) }, false)
        return this.done()
      case 'X':
        if (t.x) this.apply('d', { y: t.y, x: Math.max(0, t.x - n) }, { y: t.y, x: t.x }, false)
        return this.done()
      case 's':
        return this.apply('c', { y: t.y, x: t.x }, { y: t.y, x: Math.min(t.line.length, t.x + n) }, false)
      case 'S':
        return this.apply('c', { y: t.y, x: 0 }, { y: Math.min(t.lines.length - 1, t.y + n - 1), x: 0 }, true)
      case 'D':
        this.apply('d', { y: t.y, x: t.x }, { y: t.y, x: t.line.length }, false)
        return this.done()
      case 'C':
        return this.apply('c', { y: t.y, x: t.x }, { y: t.y, x: t.line.length }, false)
      case 'Y':
        return this.apply('y', { y: t.y, x: 0 }, { y: Math.min(t.lines.length - 1, t.y + n - 1), x: 0 }, true)
      case 'p':
      case 'P':
        this.put(k === 'p', n)
        return this.done()
      case 'J':
        this.join(Math.max(2, n))
        return this.done()
      case 'r': {
        const ch = await this.key()
        if (!ch.text && ch.k !== 'Enter') return
        if (t.x + n > t.line.length) return
        t.mark()
        t.cut({ y: t.y, x: t.x }, { y: t.y, x: t.x + n })
        t.insert(ch.text ? ch.k.repeat(n) : '\n')
        if (ch.text) t.move(t.y, t.x - 1)
        return this.done()
      }
      case '~':
        if (t.line.length) {
          const to = Math.min(t.line.length, t.x + n)
          this.apply('~', { y: t.y, x: t.x }, { y: t.y, x: to }, false)
          t.move(t.y, to)
        }
        return this.done()
      case 'u':
        if (!t.undo()) this.msg = 'Already at oldest change'
        return
      case 'C-r':
        if (!t.undo(true)) this.msg = 'Already at newest change'
        return
      case '.':
        if (this.redo.length) (this.replaying = true), (this.feed = [...this.redo])
        return
      case 'Z': {
        const z = (await this.key()).k
        if (z === 'Z' && (!t.dirty || this.write())) this.quit = 0
        if (z === 'Q') this.quit = 0
        return
      }
      case 'z': {
        const z = (await this.key()).k
        const h = this.s.rows - 1
        if (z === 'z' || z === '.') t.top = Math.max(0, t.y - Math.floor(h / 2))
        if (z === 't' || z === 'Enter') t.top = t.y
        if (z === 'b' || z === '-') t.top = Math.max(0, t.y - h + 1)
        return
      }
      case 'C-e':
        t.top = Math.min(t.lines.length - 1, t.top + n)
        if (t.y < t.top) t.move(t.top, t.want, true)
        return
      case 'C-y':
        t.top = Math.max(0, t.top - n)
        return
      case 'C-g':
        this.msg = `"${this.name || '[No Name]'}" ${t.dirty ? '[Modified] ' : ''}${t.lines.length} lines --${Math.round(((t.y + 1) / t.lines.length) * 100)}%--`
        return
      case 'C-z':
        this.msg = '网页终端里不能挂起，用 :sh 或者另开一个标签页'
        return
      case 'F1':
        return this.help()
      case 'd':
      case 'c':
      case 'y':
      case '>':
      case '<': {
        let num2 = ''
        let m = (await this.key()).k
        while (/^\d$/.test(m) && (num2 || m !== '0')) (num2 += m), (m = (await this.key()).k)
        const times = n * (Number(num2) || 1)
        if (m === k) this.apply(k, { y: t.y, x: 0 }, { y: Math.min(t.lines.length - 1, t.y + times - 1), x: 0 }, true)
        else {
          if (k === 'c' && (m === 'w' || m === 'W') && kind(t.line[t.x], false)) m = m === 'w' ? 'e' : 'E'
          const from: Pos = { y: t.y, x: t.x }
          let to: Motion | null | undefined
          if (m === 'i' || m === 'a') to = this.object(m, (await this.key()).k)
          else if (m === 'e' && k === 'c') {
            // cw 停在词尾，不跳到下一个词
            let x = t.x
            const was = kind(t.line[x], false)
            while (kind(t.line[x + 1], false) === was) x++
            to = times > 1 ? await this.motion('e', times - 1 + (x > t.x ? 1 : 0), true, k) : { y: t.y, x, incl: true }
          } else to = await this.motion(m, times, !!num || !!num2, k)
          if (!to) return
          let [a, b] = [to.from ?? from, { y: to.y, x: Math.min(t.lines[to.y].length, Math.max(0, to.x)) }]
          if (!to.from && (b.y < a.y || (b.y === a.y && b.x < a.x))) [a, b] = [b, a]
          else if (to.incl) b = { y: b.y, x: Math.min(t.lines[b.y].length, b.x + 1) }
          if (to.line || k === '>' || k === '<') this.apply(k, { y: a.y, x: 0 }, b, true)
          else this.apply(k, a, b, false)
        }
        if (k !== 'y' && k !== 'c') this.done()
        return
      }
    }
    const m = await this.motion(k, n, !!num)
    if (m) t.move(m.y, m.x, /^(j|k|C-n|C-p|Arrow(Up|Down))$/.test(k))
    if (m && (k === '$' || k === 'End')) t.want = Infinity
  }
  private join(n: number) {
    const { t } = this
    if (t.y >= t.lines.length - 1) return
    t.mark()
    for (let i = 1; i < n && t.y < t.lines.length - 1; i++) {
      const a = t.line.trimEnd()
      const b = t.lines[t.y + 1].trimStart()
      t.lines.splice(t.y, 2, a + (a && b && !b.startsWith(')') ? ' ' : '') + b)
      t.move(t.y, a.length)
    }
  }
  private async help() {
    const h = this.s.rows - 1
    this.s.draw([...HELP, ...Array(Math.max(0, h - HELP.length)).fill('')].slice(0, h).concat('Press ENTER or type command to continue'), [h, 39])
    await this.s.key()
  }

  // ---- 冒号命令 ----

  private set(what: string) {
    const names: Record<string, string> = { nu: 'number', rnu: 'relativenumber', hls: 'hlsearch', ic: 'ignorecase', et: 'expandtab', ai: 'autoindent' }
    for (const w of what.split(/\s+/)) {
      const m = /^(no)?([a-z]+)([!?])?(?:=(.*))?$/.exec(w)
      if (!m) continue
      const known = (n: string) => names[n] ?? (n in this.opt ? n : null)
      const full = known(m[2]) ?? m[2]
      if (/^(sw|shiftwidth|ts|tabstop|sts|softtabstop)$/.test(m[2])) {
        if (m[4]) this.sw = /^s?w|shift/.test(m[2]) || m[2].startsWith('s') ? Number(m[4]) || 8 : this.sw
        else this.msg = `  ${m[2]}=${this.sw}`
      } else if (full in this.opt) {
        if (m[3] === '?') this.msg = (this.opt[full] ? '  ' : 'no') + full
        else this.opt[full] = m[3] === '!' ? !this.opt[full] : !m[1]
      } else if (w.startsWith('no') && known(w.slice(2))) this.opt[known(w.slice(2))!] = false
      // 认识但在这里没有作用的，和真的 vim 一样不吭声
      else if (!/^(syntax|mouse|paste|encoding|enc|fileencoding|fenc|cursorline|cul|smartindent|si|wrap|ruler|showcmd|incsearch|is|smartcase|scs|laststatus|nocompatible|compatible|cp|backspace|bs|termguicolors|background|bg)$/.test(m[2].replace(/^no/, ''))) this.fail(`E518: Unknown option: ${w}`)
    }
  }
  private line(spec: string): number {
    const { t } = this
    const m = /^(\d+|\.|\$|'<|'>|\/[^/]+\/)?([-+]\d*)*$/.exec(spec)
    let y = !m?.[1] || m[1] === '.' ? t.y : m[1] === '$' ? t.lines.length - 1 : m[1] === "'<" ? Math.min(this.anchor.y, t.y) : m[1] === "'>" ? Math.max(this.anchor.y, t.y) : m[1][0] === '/' ? (t.search(rx(m[1].slice(1, -1)))?.y ?? t.y) : Number(m[1]) - 1
    for (const [, sign, d] of spec.matchAll(/([-+])(\d*)/g)) y += (sign === '-' ? -1 : 1) * Number(d || 1)
    return Math.max(0, Math.min(t.lines.length - 1, y))
  }
  private async command(init: string) {
    const { t } = this
    const raw = await prompt(this.s, (b, at) => this.draw(b, at), ':', init, this.past[':'])
    const visual = this.mode !== 'n'
    if (raw === null) return void (this.mode = 'n')
    this.past[':'].push(raw)
    const m = /^\s*(%|(?:[\d.$]|'[<>]|\/[^/]+\/)?(?:[-+]\d*)*)(?:,((?:[\d.$]+|'[<>]|\/[^/]+\/)?(?:[-+]\d*)*))?\s*([\s\S]*)$/.exec(raw.replace(/^\s*(\d+)/, (d) => d))!
    let [, r1, r2, cmd] = m
    // 多位数的行号
    const lead = /^\s*(\d+|\.|\$|'<|'>)((?:[-+]\d*)*)(?:,(\d+|\.|\$|'<|'>)?((?:[-+]\d*)*))?\s*([\s\S]*)$/.exec(raw)
    if (lead) [r1, r2, cmd] = [lead[1] + lead[2], raw.includes(',') && lead[0].includes(',') ? (lead[3] ?? '.') + (lead[4] ?? '') : (undefined as unknown as string), lead[5]]
    const given = !!r1 || r2 !== undefined
    const from = r1 === '%' ? 0 : this.line(r1 || '.')
    const to = r1 === '%' ? t.lines.length - 1 : r2 !== undefined ? this.line(r2 || '.') : from
    this.mode = 'n'
    if (!cmd) {
      if (given) t.move(to, 0)
      return
    }
    const w = /^([a-zA-Z]+|!|=|&&?|<+|>+)(!?)\s*([\s\S]*)$/.exec(cmd)
    if (!w) return this.fail(`E492: Not an editor command: ${raw}`)
    const [, name, bang, arg] = w
    const force = !!bang
    const is = (...n: string[]) => n.includes(name)
    const leave = () => {
      if (t.dirty && !force) this.fail(`E37: No write since last change (add ! to override)`)
      else this.quit = 0
    }
    if (is('w', 'write', 'up', 'update')) {
      if (arg.startsWith('!') || arg.startsWith('>>')) return this.fail('E492: Not an editor command: ' + raw)
      this.write(arg || undefined, force)
    } else if (is('wq', 'x', 'xit', 'wqa', 'xa')) {
      if ((name[0] === 'x' && !t.dirty) || this.write(arg || undefined, force)) this.quit = 0
    } else if (is('q', 'quit', 'qa', 'qall', 'quita', 'quitall', 'clo', 'close')) leave()
    else if (is('cq', 'cquit')) this.quit = 1
    else if (is('e', 'edit')) {
      if (t.dirty && !force && (arg || !force)) return this.fail('E37: No write since last change (add ! to override)')
      this.open(arg || this.name)
    } else if (is('r', 'read')) {
      let text: string
      if (arg.startsWith('!')) text = plain(await this.c.sh.capture(arg.slice(1), { ...this.c.fds, feed: { text: '' } }))
      else {
        const f = load(this.c, arg || this.name)
        if (f.why || f.fresh) return this.fail(`E484: Can't open file ${arg}`)
        text = f.text
      }
      t.mark()
      t.lines.splice((given ? to : t.y) + 1, 0, ...text.replace(/\n$/, '').split('\n'))
      t.move((given ? to : t.y) + 1, 0)
    } else if (is('d', 'delete')) this.apply('d', { y: from, x: 0 }, { y: to, x: 0 }, true)
    else if (is('y', 'yank')) this.apply('y', { y: from, x: 0 }, { y: to, x: 0 }, true)
    else if (/^[<>]+$/.test(name)) this.apply(name[0], { y: from, x: 0 }, { y: to, x: 0 }, true)
    else if (is('m', 'move', 't', 'co', 'copy')) {
      const at = arg === '0' ? -1 : this.line(arg)
      t.mark()
      const rows = t.lines.slice(from, to + 1)
      t.lines.splice(at + 1, 0, ...rows)
      if (name[0] === 'm') t.lines.splice(at < from ? from + rows.length : from, rows.length)
      t.move(at < from || name[0] !== 'm' ? at + rows.length : at, 0)
    } else if (is('se', 'set', 'setlocal')) this.set(arg)
    else if (is('noh', 'nohlsearch')) this.find = this.find && { ...this.find, re: /(?!)/ }
    else if (is('sy', 'syn', 'syntax', 'filetype', 'colorscheme', 'colo', 'let', 'map', 'nnoremap', 'inoremap', 'imap')) return
    else if (is('u', 'undo')) t.undo()
    else if (is('red', 'redo')) t.undo(true)
    else if (is('=')) this.msg = String(given ? to + 1 : t.lines.length)
    else if (is('f', 'file')) this.msg = `"${arg ? (this.name = arg) : this.name || '[No Name]'}" ${t.lines.length} lines`
    else if (is('pwd')) this.msg = this.c.sh.cwd
    else if (is('n', 'next', 'bn', 'bnext', 'N', 'prev', 'bp')) {
      const i = this.files.indexOf(this.name) + (/^(N|p|bp)/.test(name) ? -1 : 1)
      if (!this.files[i]) return this.fail(i < 0 ? 'E164: Cannot go before first file' : 'E165: Cannot go beyond last file')
      if (t.dirty && !force) return this.fail('E37: No write since last change (add ! to override)')
      this.open(this.files[i])
    } else if (is('h', 'help')) await this.help()
    else if (is('sh', 'shell', '!', 'make')) {
      const line = name === '!' ? bang + arg : name === 'make' ? 'make ' + arg : 'bash'
      this.s.close()
      this.c.io.print(`:${raw}`)
      await this.c.sh.exec(['bash', ...(line === 'bash' ? [] : ['-c', line.replace(/%/g, this.name)])], this.c.fds)
      this.c.io.print('')
      await this.c.term!.line('Press ENTER or type command to continue').catch(() => null)
      this.s = this.c.screen()!
    } else if (/^s(ubstitute)?$/.test(name) || /^s\W/.test(cmd)) this.substitute(cmd.replace(/^s(ubstitute)?/, ''), from, to)
    else if (is('g', 'global', 'v')) {
      const g = /^([/#])(.*?)(?<!\\)\1\s*d\s*$/.exec(bang + arg)
      if (!g) return this.fail(`E492: Not an editor command: ${raw}`)
      const re = rx(g[2])
      t.mark()
      const [a, b] = given ? [from, to] : [0, t.lines.length - 1]
      t.lines = t.lines.filter((l, y) => y < a || y > b || re.test(l) === (name === 'v'))
      if (!t.lines.length) t.lines = ['']
      t.move(t.y, 0)
    } else this.fail(`E492: Not an editor command: ${raw}`)
    if (visual && this.quit < 0 && this.mode === 'n') return
  }
  private substitute(spec: string, from: number, to: number) {
    const { t } = this
    const d = spec[0]
    if (!d) return this.fail('E35: No previous regular expression')
    const p: string[] = ['']
    for (let i = 1; i < spec.length; i++) {
      if (spec[i] === '\\' && spec[i + 1] === d) p[p.length - 1] += spec[++i]
      else if (spec[i] === '\\') p[p.length - 1] += spec[i] + (spec[++i] ?? '')
      else if (spec[i] === d && p.length < 3) p.push('')
      else p[p.length - 1] += spec[i]
    }
    const [a, b = '', fl = ''] = p
    let re: RegExp
    try {
      re = a ? rx(a, fl.includes('i') || this.opt.ignorecase) : (this.find?.re ?? /(?!)/)
    } catch {
      return this.fail(`E486: Pattern not found: ${a}`)
    }
    if (a) this.find = { re, back: false }
    const g = new RegExp(re.source, re.flags.replace('g', '') + (fl.includes('g') ? 'g' : ''))
    const put = (...m: string[]) => b.replace(/\\(.)|&/g, (x, ch?: string) => (x === '&' ? m[0] : ch === 'n' || ch === 'r' ? '\n' : ch === 't' ? '\t' : /\d/.test(ch!) ? (m[Number(ch)] ?? '') : ch!))
    let [n, rows, last] = [0, 0, t.y]
    t.mark()
    const out: string[] = []
    t.lines.forEach((l, y) => {
      if (y < from || y > to || !re.test(l)) return void out.push(l)
      const s = l.replace(g, (...m) => (n++, put(...(m.slice(0, m.findIndex((x) => typeof x === 'number')) as string[]))))
      rows++
      out.push(...s.split('\n'))
      last = out.length - 1
    })
    if (!n) {
      t.undo()
      return this.fail(`E486: Pattern not found: ${a}`)
    }
    t.lines = out
    t.move(last, 0)
    if (n > 2) this.msg = `${n} substitutions on ${rows} line${rows === 1 ? '' : 's'}`
  }
}

