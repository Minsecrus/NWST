// tmux：里面的屏幕和 shell 不归标签页管，页面关了照样往前走，再开一个能接回去。只有一个窗格，不能分屏。
import { Console } from './console'
import { CST, strftime } from './fmt'
import { ShellImpl, type Ctx } from './shell'
import type { Key } from './tty'
import type { ShellOpts, Vfs } from './types'
import { CmdError, getopt } from './util'

interface Win {
  con: Console
  name: string
  over: boolean
}
interface Session {
  name: string
  born: Date
  wins: Map<number, Win>
  at: number
  last: number
  /** 接着它的那块屏幕，离开时调用 leave */
  leave: ((why: string) => void) | null
  /** 最近一次接上来的那个 shell，存盘和截屏都走它的 */
  owner: ShellImpl
  /** 底下那行里正在问的话，或者一闪而过的提示 */
  ask: { label: string; text: string; done(t: string): void } | null
  note: string
}
const servers = new WeakMap<Vfs, Session[]>()
const list = (c: Ctx) => {
  let s = servers.get(c.sh.vfs)
  if (!s) servers.set(c.sh.vfs, (s = []))
  return s
}
export const alive = (vfs: Vfs) => !!servers.get(vfs)?.length

function open(c: Ctx, s: Session, cmd?: string) {
  let n = 0
  while (s.wins.has(n)) n++
  const con = new Console()
  const outer = c.term as Console
  con.resize(outer.cols, outer.rows - 1)
  const tell = (l: string, out: string) => {
    const o = s.owner.opts
    if (l.trim()) s.owner.history.push(l)
    // 空的一行只是让它存盘
    o.onRun?.('', '', 0)
    o.onScreen?.(l, out)
  }
  const opts: ShellOpts = { ...c.sh.opts, onRun: tell, onScreen: (l, t) => s.owner.opts.onScreen?.(l, t) }
  const sh = new ShellImpl({ ...opts, env: { ...c.sh.env, TMUX: '/tmp/tmux/default,20502,0', TERM: 'screen' } })
  sh.aliases = new Map(c.sh.aliases)
  sh.cwd = c.sh.cwd
  sh.history.push(...c.sh.history)
  const w: Win = { con, name: cmd?.trim().split(/\s+/)[0] || 'bash', over: false }
  s.wins.set(n, w)
  if (s.wins.size > 1) s.last = s.at
  s.at = n
  void (async () => {
    if (cmd) await sh.run(cmd, con)
    else await sh.repl(con)
    w.over = true
    s.wins.delete(n)
    if (!s.wins.size) {
      const all = servers.get(c.sh.vfs)!
      all.splice(all.indexOf(s), 1)
      return s.leave?.('[exited]')
    }
    if (s.at === n) s.at = s.wins.has(s.last) ? s.last : [...s.wins.keys()].sort()[0]
    show(s)
  })()
}
const mounted = new Map<Session, Console>()
function show(s: Session) {
  const outer = mounted.get(s)
  if (outer) outer.mount(s.wins.get(s.at)!.con)
}
function bar(c: Ctx, s: Session): string {
  const outer = c.term!
  if (s.ask) return `\x1b[43m${`${s.ask.label} ${s.ask.text}_`.padEnd(outer.cols)}`
  if (s.note) return `\x1b[43m${s.note.padEnd(outer.cols)}`
  const tabs = [...s.wins].sort((a, b) => a[0] - b[0]).map(([n, w]) => `${n}:${w.name}${n === s.at ? '*' : n === s.last && s.wins.size > 1 ? '-' : ' '}`).join(' ')
  const left = `[${s.name}] ${tabs}`
  const right = `"${c.sh.opts.host}" ${strftime('%H:%M %d-%b-%y', c.sh.now(), CST)}`
  return `${left}${' '.repeat(Math.max(1, outer.cols - left.length - right.length))}${right}`
}

const KEYS = 'C-b d   离开，里面的东西接着跑\nC-b c   新开一个窗口\nC-b n   下一个窗口\nC-b p   上一个窗口\nC-b 0   切到 0 号窗口，其余类推\nC-b l   回到刚才那个窗口\nC-b ,   给窗口改名\nC-b $   给会话改名\nC-b &   关掉窗口\n'

async function attach(c: Ctx, s: Session): Promise<void> {
  const outer = c.term as Console
  s.leave?.('[detached (from session ' + s.name + ')]')
  s.owner = c.sh
  let prefix = false
  const flash = (t: string) => {
    s.note = t
    outer.touch()
    setTimeout(() => ((s.note = ''), outer.touch()), 1500)
  }
  const ask = (label: string, text: string, done: (t: string) => void) => (s.ask = { label, text, done })
  const go = (n: number) => {
    if (!s.wins.has(n)) return flash(`can't find window: ${n}`)
    if (n !== s.at) (s.last = s.at), (s.at = n)
    show(s)
  }
  const near = (d: number) => {
    const all = [...s.wins.keys()].sort((a, b) => a - b)
    go(all[(all.indexOf(s.at) + d + all.length) % all.length])
  }
  const command = (k: string) => {
    if (k === 'd') return s.leave?.(`[detached (from session ${s.name})]`)
    if (k === 'c') return open(c, s), show(s)
    if (k === 'n') return near(1)
    if (k === 'p') return near(-1)
    if (k === 'l') return go(s.last)
    if (/^\d$/.test(k)) return go(Number(k))
    if (k === ',') return void ask('(rename-window)', s.wins.get(s.at)!.name, (t) => t && (s.wins.get(s.at)!.name = t))
    if (k === '$') return void ask('(rename-session)', s.name, (t) => t && (s.name = t))
    if (k === '&') return void ask(`kill-window ${s.wins.get(s.at)!.name}? (y/n)`, '', (t) => /^y/i.test(t) && s.wins.get(s.at)!.con.close())
    if (k === '?') return s.wins.get(s.at)!.con.print(KEYS)
    if (k === '%' || k === '"') return flash('create pane failed: pane too small')
    if (k === 'C-b') return s.wins.get(s.at)!.con.feed({ k })
  }
  const hook = (key: Key): boolean => {
    if (s.ask) {
      if (key.k === 'Escape' || key.k === 'C-c') s.ask = null
      else if (key.k === 'Enter') {
        const { done, text } = s.ask
        s.ask = null
        done(text)
      } else if (key.k === 'Backspace') s.ask.text = s.ask.text.slice(0, -1)
      else if (key.text) {
        s.ask.text += key.k
        // 只要一个字的确认不用再按回车
        if (/\(y\/n\)$/.test(s.ask.label)) return hook({ k: 'Enter' })
      }
      outer.touch()
      return true
    }
    if (prefix) {
      prefix = false
      command(key.k)
      outer.touch()
      return true
    }
    return key.k === 'C-b' && (prefix = true)
  }
  const why = await new Promise<string>((r) => {
    s.leave = r
    mounted.set(s, outer)
    outer.mount(s.wins.get(s.at)!.con, () => bar(c, s), hook, () => r(''))
  })
  s.leave = null
  s.ask = null
  mounted.delete(s)
  outer.mount(null)
  if (why) c.io.print(why)
}

export async function tmux(c: Ctx): Promise<number | void> {
  const [verb = 'new-session', ...args] = /^-[^V]/.test(c.args[0] ?? '') ? ['new-session', ...c.args] : c.args
  if (verb === '-V') return c.out('tmux 3.3a')
  const all = list(c)
  const is = (...names: string[]) => names.includes(verb)
  const { o, rest } = getopt(Object.assign(Object.create(c), { args }) as Ctx, 's:t:n:dDaAF:c:x:y:P', {}, 1)
  const pick = (name = o.t): Session => {
    const s = name === undefined ? all[all.length - 1] : all.find((x) => x.name === name.replace(/:.*$/, '')) ?? all.find((x) => x.name.startsWith(name.replace(/:.*$/, '')))
    if (!s) throw new CmdError(name === undefined ? 'no sessions' : `can't find session: ${name}`)
    return s
  }
  const none = () => c.fds.err.write(`no server running on /tmp/tmux-${c.sh.uid(c.sh.opts.user)}/default\n`)
  if (is('ls', 'list-sessions')) {
    if (!all.length) return none(), 1
    return c.out(all.map((s) => `${s.name}: ${s.wins.size} windows (created ${strftime('%a %b %e %H:%M:%S %Y', s.born, CST)})${s.leave ? ' (attached)' : ''}`).join('\n'))
  }
  if (is('list-keys', 'lsk')) return c.out(KEYS)
  if (is('kill-server')) {
    if (!all.length) return none(), 1
    for (const s of [...all]) s.wins.forEach((w) => w.con.close()), s.leave?.('[server exited]')
    return void all.splice(0)
  }
  if (is('kill-session')) {
    if (!all.length) return none(), 1
    const s = pick()
    all.splice(all.indexOf(s), 1)
    s.wins.forEach((w) => w.con.close())
    return s.leave?.('[exited]')
  }
  if (is('rename-session', 'rename')) return void (pick().name = rest[0] ?? pick().name)
  const nested = !!c.sh.env.TMUX
  if (is('new-window', 'neww') && nested) {
    const s = all.find((x) => [...x.wins.values()].some((w) => w.con === c.term)) ?? pick()
    open(Object.assign(Object.create(c), { term: mounted.get(s) ?? c.term }), s, rest.join(' ') || undefined)
    return show(s)
  }
  if (is('detach', 'detach-client')) return nested ? all.find((s) => s.leave)?.leave?.('[detached]') : (c.fds.err.write('no current client\n'), 1)
  if (!is('new-session', 'new', 'attach', 'attach-session', 'a', 'at')) throw new CmdError(`unknown command: ${verb}`)
  if (nested && !o.d) return c.fds.err.write('sessions should be nested with care, unset $TMUX to force\n'), 1
  if (!(c.term && 'mount' in c.term) || !c.tty) return c.fds.err.write('open terminal failed: not a terminal\n'), 1
  if (is('attach', 'attach-session', 'a', 'at')) {
    if (!all.length) return c.fds.err.write('no sessions\n'), 1
    return attach(c, pick())
  }
  let n = 0
  while (all.some((s) => s.name === String(n))) n++
  const name = o.s ?? String(n)
  const old = all.find((s) => s.name === name)
  if (old && o.A) return attach(c, old)
  if (old) return c.fds.err.write(`duplicate session: ${name}\n`), 1
  const s: Session = { name, born: c.sh.now(), wins: new Map(), at: 0, last: 0, leave: null, owner: c.sh, ask: null, note: '' }
  all.push(s)
  open(c, s, rest.join(' ') || undefined)
  if (o.n) s.wins.get(0)!.name = o.n
  if (!o.d) return attach(c, s)
}
