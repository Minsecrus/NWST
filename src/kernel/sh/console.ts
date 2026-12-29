// 一块屏幕：回滚区、正在等的那一行、全屏程序。界面只负责把它画出来、把按键递进来，
// 所以 tmux 里的屏幕没人看着的时候也照样往前走。
import { Interrupt, type Key, type LineOpts, type Screen, type Tty } from './tty'

interface Asking {
  prompt: string
  opts: LineOpts
  done(line: string): void
  eof(): void
  intr(): void
}
interface Full {
  lines: string[]
  cursor: [number, number] | null
}
const KEEP = 160_000

export class Console implements Tty {
  buf = ''
  asking: Asking | null = null
  full: Full | null = null
  /** 盖在上面的另一块屏幕（tmux），底下那行字由 bar 给 */
  child: Console | null = null
  bar: (() => string) | null = null
  /** 按键先问它，返回 true 表示已经处理掉 */
  hook: ((key: Key) => boolean) | null = null
  ints = 0
  closed = false
  cols = 80
  rows = 24
  version = 0
  /** 上一个命令还没跑完时就敲进来的行，null 是 Ctrl+D */
  private typed: (string | null)[] = []
  private keys: Key[] = []
  private waiting: ((k: Key) => void) | null = null
  private subs = new Set<() => void>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private cr = false
  /** Ctrl+S 之后屏幕不动，输出先攒着，Ctrl+Q 一起放出来 */
  private held: string | null = null
  get paused() {
    return this.held !== null
  }
  pause(on: boolean) {
    const t = this.held
    this.held = on ? (t ?? '') : null
    if (!on && t) this.write(t)
  }

  subscribe = (f: () => void) => {
    this.subs.add(f)
    return () => void this.subs.delete(f)
  }
  // 箭头函数：外面拿到的常常是套了一层的 io，this 得认准这块屏幕
  touch = () => {
    this.version++
    this.timer ??= setTimeout(() => {
      this.timer = null
      this.subs.forEach((f) => f())
    }, 4)
  }
  private gone: (() => void) | null = null
  close() {
    this.closed = true
    this.ints++
    // 里面的屏幕还归 tmux 管，这里只是不看了
    this.gone?.()
    this.asking?.intr()
  }
  /** 盖上一块屏幕。只给第一个参数是换一块，给 null 是撤掉 */
  mount = (child: Console | null, bar = child ? this.bar : null, hook = child ? this.hook : null, gone = child ? this.gone : null) => {
    this.child = child
    this.bar = bar
    this.hook = hook
    this.gone = gone
    child?.resize(this.cols, this.rows - 1)
    child?.touch()
    this.touch()
  }
  resize(cols: number, rows: number) {
    this.child?.resize(cols, rows - (this.bar ? 1 : 0))
    if (cols === this.cols && rows === this.rows) return
    this.cols = cols
    this.rows = rows
    if (this.full) this.feed({ k: 'Resize' })
  }

  // ---- 程序这一侧 ----

  write = (t: string) => {
    if (this.closed || !t) return
    if (this.held !== null) return void (this.held += t)
    const wipe = Math.max(t.lastIndexOf('\x1b[2J'), t.lastIndexOf('\x1bc'))
    if (wipe >= 0) {
      this.buf = ''
      t = t.slice(wipe).replace(/^\x1b(\[2J|c)/, '')
    }
    // 单独的回车回到行首，后面的字盖掉这一行
    for (const part of t.replace(/\r\n/g, '\n').split(/(\r)/)) {
      if (part === '\r') this.cr = true
      else if (part) {
        if (this.cr && part[0] !== '\n') this.buf = this.buf.slice(0, this.buf.lastIndexOf('\n') + 1)
        this.cr = false
        this.buf += part
      }
    }
    if (this.buf.length > KEEP * 1.25) this.buf = this.buf.slice(-KEEP).replace(/^[^\n]*\n/, '')
    this.touch()
  }
  print = (t = '') => this.write(t.replace(/\n$/, '') + '\n')
  clear = () => {
    this.buf = ''
    this.touch()
  }
  sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

  line = (prompt: string, opts: LineOpts = {}) =>
    new Promise<string | null>((resolve, reject) => {
      if (this.closed) return
      const echo = (l: string) => this.write(prompt + (opts.secret ? '' : l) + '\n')
      const end = () => {
        this.asking = null
        this.touch()
      }
      if (this.typed.length) {
        const l = this.typed.shift()!
        if (l === null) this.write(prompt)
        else echo(l)
        return resolve(l)
      }
      this.asking = {
        prompt,
        opts,
        done: (l) => (end(), echo(l), resolve(l)),
        eof: () => (end(), this.write(prompt), resolve(null)),
        intr: () => (end(), reject(new Interrupt())),
      }
      this.touch()
    })
  /** 老接口：不理 Ctrl+C 和 Ctrl+D，直到真的敲了一行 */
  ask = async (prompt: string, opts: LineOpts = {}): Promise<string> => {
    for (;;) {
      try {
        const l = await this.line(prompt, opts)
        if (l !== null) return l
        this.write('\n')
      } catch (e) {
        if (!(e instanceof Interrupt)) throw e
      }
    }
  }

  screen = (): Screen => {
    this.full = { lines: [], cursor: null }
    this.keys = []
    this.touch()
    const me = this
    return {
      get rows() {
        return me.rows
      },
      get cols() {
        return me.cols
      },
      draw: (lines, cursor = null) => {
        if (!this.full) return
        this.full = { lines, cursor }
        this.touch()
      },
      key: () =>
        new Promise((r) => {
          const k = this.keys.shift()
          if (k) r(k)
          else this.waiting = r
        }),
      close: () => {
        this.full = null
        this.waiting = null
        this.touch()
      },
    }
  }

  // ---- 键盘这一侧 ----

  /** 全屏程序收到一个键 */
  feed(key: Key) {
    if (key.k === 'C-c') this.ints++
    if (this.waiting) {
      const f = this.waiting
      this.waiting = null
      f(key)
    } else if (this.keys.length < 200) this.keys.push(key)
  }
  submit(l: string) {
    if (this.asking) this.asking.done(l)
    else {
      this.typed.push(l)
      this.write(l + '\n')
    }
  }
  interrupt(l = '') {
    this.ints++
    this.typed = []
    this.write((this.asking?.prompt ?? '') + (this.asking?.opts.secret ? '' : l) + '^C\n')
    this.asking?.intr()
  }
  eof() {
    if (this.asking) this.asking.eof()
    else this.typed.push(null)
  }
}
