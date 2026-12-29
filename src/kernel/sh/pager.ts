// less。man、git log 也用它
import { width } from './fmt'
import type { Ctx } from './shell'
import type { Key, Screen } from './tty'
import { CmdError, posixRegex } from './util'

const ESC = /(\x1b\[[0-9;]*m)/
/** 按屏幕宽度折行。颜色跨行时在下一行开头补上 */
export function wrap(line: string, cols: number): string[] {
  const text = line.replace(/\t/g, '        ').replace(/[\x00-\x08\x0b-\x1a\x1c-\x1f]/g, (c) => '^' + String.fromCharCode(c.charCodeAt(0) + 64))
  if (width(text) <= cols) return [text]
  const out: string[] = []
  let [cur, x, on] = ['', 0, '']
  for (const part of text.split(ESC)) {
    if (ESC.test(part)) {
      on = /\[0?m/.test(part) ? '' : on + part
      cur += part
      continue
    }
    for (const ch of part) {
      const w = width(ch)
      if (x + w > cols) {
        out.push(cur + (on && '\x1b[0m'))
        cur = on
        x = 0
      }
      cur += ch
      x += w
    }
  }
  return [...out, cur]
}

const HELP = `
  空格 f      下一屏          b        上一屏
  回车 j ↓    下一行          k ↑      上一行
  d           下半屏          u        上半屏
  g           回到开头        G        到末尾
  /文字       往下找          ?文字    往上找
  n           下一处          N        上一处
  -N          显示或隐藏行号
  q           退出
`.slice(1, -1)

/** 底下那一行读一个输入。取消时返回 null */
export async function prompt(s: Screen, draw: (bar: string, at: number) => void, lead: string, init = '', past: string[] = []): Promise<string | null> {
  let t = init
  let at = init.length
  let h = past.length
  for (;;) {
    draw(lead + t, [...lead].length + at)
    const k = await s.key()
    if (k.text) (t = t.slice(0, at) + k.k.replace(/\n/g, ' ') + t.slice(at)), (at += k.k.length)
    else if (k.k === 'Enter') return t
    else if (k.k === 'Escape' || k.k === 'C-c' || k.k === 'C-g') return null
    else if (k.k === 'Backspace' || k.k === 'C-h') {
      if (!t && !init) return null
      if (at) (t = t.slice(0, at - 1) + t.slice(at)), at--
    } else if (k.k === 'ArrowLeft') at = Math.max(0, at - 1)
    else if (k.k === 'ArrowRight') at = Math.min(t.length, at + 1)
    else if (k.k === 'Home' || k.k === 'C-a') at = 0
    else if (k.k === 'End' || k.k === 'C-e') at = t.length
    else if (k.k === 'C-u') (t = t.slice(at)), (at = 0)
    else if (k.k === 'ArrowUp' || k.k === 'ArrowDown') {
      h = Math.max(0, Math.min(past.length, h + (k.k === 'ArrowUp' ? -1 : 1)))
      t = past[h] ?? ''
      at = t.length
    }
  }
}

export interface PageOpts {
  /** 左下角的字 */
  name?: string
  /** 一屏放得下就直接打出来；退出后留下看过的部分（git 是这样用 less 的） */
  keep?: boolean
  numbers?: boolean
  at?: string
}
export async function page(c: Ctx, text: string, o: PageOpts = {}): Promise<void> {
  const rows = c.term?.rows ?? 0
  const src = text.replace(/\n$/, '').split('\n')
  const lay = (cols: number, num: boolean) => {
    const pad = num ? 8 : 0
    return src.flatMap((l, n) => wrap(l, cols - pad).map((t, i) => ({ t: (num ? (i ? ' '.repeat(8) : `\x1b[1m${String(n + 1).padStart(7)}\x1b[0m `) : '') + t, n })))
  }
  if (!c.term || !c.tty || (o.keep && lay(c.term.cols, false).length < rows)) return c.io.write(text)
  const s = c.screen()!
  let [num, top, msg, find, back] = [!!o.numbers, 0, o.name ?? '', null as RegExp | null, false]
  let [cols, body] = [s.cols, lay(s.cols, num)]
  const h = () => s.rows - 1
  const last = () => Math.max(0, body.length - h())
  const go = (n: number) => (top = Math.max(0, Math.min(last(), n)))
  const hl = (l: string) => {
    if (!find) return l
    const re = new RegExp(find.source, find.flags.replace('g', '') + 'g')
    return l.split(ESC).map((p) => (ESC.test(p) ? p : p.replace(re, (m) => (m ? `\x1b[7m${m}\x1b[0m` : '')))).join('')
  }
  const show = (bar: string, at: number | null = null) => {
    const part = body.slice(top, top + h()).map((r) => hl(r.t))
    while (part.length < h()) part.push('~')
    s.draw([...part, bar], [h(), at ?? [...bar.replace(/\x1b\[[0-9;]*m/g, '')].length])
  }
  const plainRow = (i: number) => body[i].t.replace(/\x1b\[[0-9;]*m/g, '')
  const seek = (dir: 1 | -1, from = top + dir) => {
    if (!find) return void (msg = 'No previous search pattern')
    for (let i = from; i >= 0 && i < body.length; i += dir) if (find.test(plainRow(i))) return void go(i)
    msg = 'Pattern not found  (press RETURN)'
  }
  if (o.at === 'G') top = last()
  else if (o.at && /^\d+$/.test(o.at)) go(body.findIndex((r) => r.n === Number(o.at) - 1))
  let count = ''
  let seen = 0
  try {
    for (;;) {
      if (cols !== s.cols) {
        const n = body[top]?.n ?? 0
        cols = s.cols
        body = lay(cols, num)
        go(body.findIndex((r) => r.n === n))
      }
      seen = Math.max(seen, Math.min(body.length, top + h()))
      show(count ? ':' + count : msg ? `\x1b[7m${msg}\x1b[0m` : top >= last() ? '\x1b[7m(END)\x1b[0m' : ':')
      const { k }: Key = await s.key()
      msg = ''
      if (/^\d$/.test(k)) {
        count += k
        continue
      }
      const n = count ? Number(count) : 0
      count = ''
      if (k === 'q' || k === 'Q' || k === 'C-c') break
      else if (k === ' ' || k === 'f' || k === 'C-f' || k === 'C-v' || k === 'PageDown') go(top + (n || h()))
      else if (k === 'b' || k === 'C-b' || k === 'PageUp') go(top - (n || h()))
      else if (/^(j|e|Enter|ArrowDown|C-n|C-e)$/.test(k)) go(top + (n || 1))
      else if (/^(k|y|ArrowUp|C-p|C-y)$/.test(k)) go(top - (n || 1))
      else if (k === 'd' || k === 'C-d') go(top + (n || Math.floor(h() / 2)))
      else if (k === 'u' || k === 'C-u') go(top - (n || Math.floor(h() / 2)))
      else if (k === 'g' || k === '<' || k === 'Home') go(n ? body.findIndex((r) => r.n >= n - 1) : 0)
      else if (k === 'G' || k === '>' || k === 'End') go(n ? body.findIndex((r) => r.n >= n - 1) : last())
      else if (k === '%') go(Math.floor((body.length * n) / 100))
      else if (k === '/' || k === '?') {
        const q = await prompt(s, (b, at) => show(b, at), k)
        if (q === null) continue
        back = k === '?'
        if (q) {
          try {
            find = posixRegex(q, true, /[A-Z]/.test(q) ? '' : 'i')
          } catch {
            msg = 'Invalid pattern'
            continue
          }
        }
        seek(back ? -1 : 1, q && !back ? top : undefined)
      } else if (k === 'n') seek(back ? -1 : 1)
      else if (k === 'N') seek(back ? 1 : -1)
      else if (k === '=') msg = `${o.name ? o.name + ' ' : ''}lines ${(body[top]?.n ?? 0) + 1}-${(body[Math.min(body.length, top + h()) - 1]?.n ?? 0) + 1}/${src.length}`
      else if (k === '-') {
        const f = await s.key()
        if (f.k === 'N') {
          num = !num
          cols = 0
        }
      } else if (k === 'h' || k === 'H') {
        s.draw([...HELP.split('\n'), ...Array(Math.max(0, h() - HELP.split('\n').length)).fill('~'), '\x1b[7m按 q 回去\x1b[0m'], null)
        while (!/^(q|Escape|C-c|h| )$/.test((await s.key()).k));
      }
    }
  } finally {
    s.close()
    if (o.keep) c.io.write(src.slice(0, (body[seen - 1]?.n ?? 0) + 1).join('\n') + '\n')
  }
}

/** less 与 more 命令 */
export async function pager(c: Ctx, name: string) {
  const flags = c.args.filter((a) => /^[-+]./.test(a))
  const names = c.args.filter((a) => !/^[-+]./.test(a))
  if (!names.length && c.fds.feed.tty) {
    c.err(name === 'less' ? 'Missing filename ("less --help" for help)' : "more: bad usage\nTry 'more --help' for more information.")
    return 1
  }
  let code = 0
  const list: { name: string; text: string }[] = []
  for (const n of names) {
    const st = c.sh.vfs.stat(c.sh.path(n))
    try {
      if (st?.type === 'dir') throw new CmdError('Is a directory')
      list.push({ name: n, text: c.sh.vfs.read(c.sh.path(n)) })
    } catch (e) {
      code = 1
      const m = (e as Error).message
      c.err(m === 'Is a directory' ? (name === 'less' ? `${n} is a directory` : `\n*** ${n}: directory ***\n`) : `${name === 'less' ? '' : 'more: cannot open '}${n}: ${m}`)
    }
  }
  if (!names.length) list.push({ name: '', text: c.stdin })
  if (!list.length) return code
  const text = list.map((f) => (list.length > 1 ? `::::::::::::::\n${f.name}\n::::::::::::::\n` : '') + f.text).join('')
  const plus = flags.find((f) => f[0] === '+')?.slice(1)
  await page(c, text, { name: list[0].name, keep: name === 'more' || flags.some((f) => /^-\w*F/.test(f)), numbers: flags.some((f) => /^-\w*N/.test(f)), at: plus })
  return code
}
