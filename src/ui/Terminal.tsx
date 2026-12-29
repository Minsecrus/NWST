import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent, type KeyboardEvent, type ReactNode, type Ref } from 'react'
import { Console } from '@/kernel/sh/console'
import type { Key } from '@/kernel/sh/tty'
import type { Program } from '@/kernel/term'
import './terminal.css'

const NAMES = 'krgybmcw'
/** 认 30–37、90–97 前景，40–47 背景，加粗，反色；其余控制码丢掉 */
function paint(codes: string, cls: string[]): string[] {
  for (const c of (codes || '0').split(';').map(Number)) {
    if (c === 0) cls = []
    else if (c === 1) cls = [...cls, 'bold']
    else if (c === 4) cls = [...cls, 'under']
    else if (c === 7) cls = [...cls, 'inv']
    else if (c === 39) cls = cls.filter((x) => !x.startsWith('fg-'))
    else if (c === 90) cls = [...cls.filter((x) => !x.startsWith('fg-')), 'fg-k']
    else if ((c >= 30 && c < 38) || (c > 90 && c < 98)) cls = [...cls.filter((x) => !x.startsWith('fg-')), 'fg-' + NAMES[c % 10]]
    else if (c >= 40 && c < 48) cls = [...cls, 'bg-' + NAMES[c - 40]]
  }
  return cls
}

/** 输出里能点的网址。re 要整个括起来 */
export interface Links {
  re: RegExp
  open(url: string): unknown
}

/** cursor 是光标在第几个字上，画成一个方块 */
function Ansi({ text, cursor, mark, links }: { text: string; cursor?: number; mark?: Ref<HTMLSpanElement>; links?: Links }) {
  const out: ReactNode[] = []
  let cls: string[] = []
  let left = cursor ?? -1
  const link = (s: string) => (links ? s.split(links.re).map((x, i) => (i % 2 ? <span key={i} role="link" className="term-url" onClick={() => links.open(x)}>{x}</span> : x)) : s)
  const put = (s: string, i: string) => s && out.push(cls.length ? <span key={i} className={cls.join(' ')}>{link(s)}</span> : link(s))
  text.split(/(\x1b\[[0-9;?]*[A-Za-z])/).forEach((part, i) => {
    const m = /^\x1b\[([0-9;?]*)([A-Za-z])$/.exec(part)
    if (m) {
      if (m[2] === 'm') cls = paint(m[1], cls)
      return
    }
    const chars = left >= 0 ? [...part] : null
    if (!chars || chars.length <= left) {
      if (chars) left -= chars.length
      return void put(part, String(i))
    }
    put(chars.slice(0, left).join(''), i + 'a')
    out.push(<span key="cur" ref={mark} className="cur">{chars[left]}</span>)
    put(chars.slice(left + 1).join(''), i + 'b')
    left = -1
  })
  if (left >= 0) out.push(<span key="cur" ref={mark} className="cur"> </span>)
  return <>{out}</>
}

/** 浏览器的按键 → 终端程序认的键名。输入法正在拼字时返回 null */
function keyOf(e: KeyboardEvent): Key | null {
  if (e.nativeEvent.isComposing || e.key === 'Process' || /^(Control|Shift|Alt|Meta|CapsLock|Dead|Unidentified)$/.test(e.key)) return null
  if (e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1) return { k: 'C-' + e.key.toLowerCase() }
  if (e.altKey && !e.ctrlKey && e.key.length === 1) return { k: 'M-' + e.key.toLowerCase() }
  if (e.metaKey) return null
  if (e.key.length === 1) return { k: e.key, text: true }
  return { k: (e.ctrlKey ? 'C-' : '') + (e.shiftKey && e.key === 'Tab' ? 'S-' : '') + e.key }
}

/** 正在敲的那一行，按 readline 的习惯来 */
function useLine(con: Console, input: React.RefObject<HTMLInputElement | null>, box: React.RefObject<HTMLDivElement | null>) {
  const [line, setLine] = useState('')
  const [find, setFind] = useState<{ q: string; at: number } | null>(null)
  const at = useRef(-1)
  const draft = useRef('')
  const cut = useRef('')
  const tab = useRef('')
  const put = (l: string, pos = l.length) => {
    setLine(l)
    requestAnimationFrame(() => input.current?.setSelectionRange(pos, pos))
  }
  const history = con.asking?.opts.history ?? []
  /** 从 from 往前找含有 q 的历史 */
  const seek = (q: string, from: number) => {
    for (let i = Math.min(from, history.length - 1); i >= 0; i--) if (history[i].includes(q)) return i
    return -1
  }
  const send = (l: string) => {
    put('')
    setFind(null)
    at.current = -1
    con.submit(l)
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }
  const hit = find && find.at >= 0 ? history[find.at] : ''

  const searching = (e: KeyboardEvent<HTMLInputElement>, k: Key) => {
    const done = (l: string) => (setFind(null), put(l))
    if (k.k === 'C-r') {
      const next = seek(find!.q, find!.at - 1)
      if (next >= 0) setFind({ ...find!, at: next })
    } else if (k.k === 'Enter') send(hit)
    else if (k.k === 'C-c' || k.k === 'C-g') done('')
    else if (k.k === 'Escape' || /^(Arrow|Home|End|Tab)|^C-[aebf]$/.test(k.k)) done(hit)
    else return
    e.preventDefault()
  }

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    const k = keyOf(e)
    if (!k) return
    if (con.paused || k.k === 'C-s') {
      con.pause(k.k !== 'C-q')
      return e.preventDefault()
    }
    if (find) return searching(e, k)
    const el = e.currentTarget
    const [a, b] = [el.selectionStart ?? line.length, el.selectionEnd ?? line.length]
    const word = (from: number, step: -1 | 1) => {
      let i = from
      const ch = () => line[step < 0 ? i - 1 : i]
      while (ch() !== undefined && !/[\p{L}\p{N}_]/u.test(ch())) i += step
      while (ch() !== undefined && /[\p{L}\p{N}_]/u.test(ch())) i += step
      return i
    }
    const kill = (from: number, to: number) => {
      if (from !== to) cut.current = line.slice(from, to)
      put(line.slice(0, from) + line.slice(to), from)
    }
    const walk = (d: number) => {
      if (at.current === -1) draft.current = line
      at.current = Math.max(-1, Math.min(history.length - 1, at.current + d))
      put(at.current === -1 ? draft.current : history[history.length - 1 - at.current])
    }
    const was = tab.current
    tab.current = ''
    switch (k.k) {
      case 'Enter':
        send(line)
        break
      case 'Tab': {
        const o = con.asking?.opts
        if (!o) break
        if (!o.complete) {
          put(line.slice(0, a) + '\t' + line.slice(b), a + 1)
          break
        }
        const r = o.complete(line.slice(0, a))
        if (r.line !== line.slice(0, a)) put(r.line + line.slice(a), r.line.length)
        else if (r.list?.length) {
          // 第一下只补公共部分，再按一下才全列出来
          if (was === line) con.write(con.asking!.prompt + line + '\n' + r.list.join('  ') + '\n')
          tab.current = line
        }
        break
      }
      case 'ArrowUp':
      case 'C-p':
        walk(1)
        break
      case 'ArrowDown':
      case 'C-n':
        walk(-1)
        break
      case 'C-c':
        if (window.getSelection()?.toString() || a !== b) return
        con.interrupt(line)
        put('')
        at.current = -1
        break
      case 'C-d':
        if (line) kill(a, Math.min(line.length, a + 1))
        else con.eof()
        break
      case 'C-l':
        con.clear()
        break
      case 'C-r':
        if (con.asking?.opts.history) setFind({ q: '', at: history.length })
        break
      case 'C-a':
        put(line, 0)
        break
      case 'C-e':
        put(line)
        break
      case 'C-b':
        put(line, Math.max(0, a - 1))
        break
      case 'C-f':
        put(line, Math.min(line.length, a + 1))
        break
      case 'M-b':
        put(line, word(a, -1))
        break
      case 'M-f':
        put(line, word(a, 1))
        break
      case 'C-u':
        kill(0, a)
        break
      case 'C-k':
        kill(a, line.length)
        break
      case 'C-w': {
        const m = /\S+\s*$/.exec(line.slice(0, a))
        kill(m ? m.index : 0, a)
        break
      }
      case 'M-d':
        kill(a, word(a, 1))
        break
      case 'C-y':
        put(line.slice(0, a) + cut.current + line.slice(b), a + cut.current.length)
        break
      case 'M-.':
        put(line.slice(0, a) + (history.at(-1)?.trim().split(/\s+/).pop() ?? '') + line.slice(b))
        break
      default:
        return
    }
    e.preventDefault()
  }
  const paste = (e: ClipboardEvent<HTMLInputElement>) => {
    const text = e.clipboardData.getData('text').replace(/\r\n?/g, '\n')
    if (!text.includes('\n') || find) return
    e.preventDefault()
    const el = e.currentTarget
    const rows = (line.slice(0, el.selectionStart ?? 0) + text + line.slice(el.selectionEnd ?? line.length)).split('\n')
    const rest = rows.pop()!
    rows.forEach((r) => con.submit(r))
    put(rest)
  }
  const change = (v: string) => {
    if (find) setFind({ q: v, at: seek(v, history.length - 1) })
    else setLine(v)
  }
  return { value: find ? find.q : line, find, hit, key, paste, change }
}

const wide = (s: string) => [...s].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60]/.test(c) ? 2 : 1), 0)

/** era: '2014' 是地下那台老机器，'2026' 是社团的网页沙盒 */
export function Terminal({ program, era, autoFocus = true, links }: { program: Program; era: '2014' | '2026'; autoFocus?: boolean; links?: Links }) {
  const [root, setRoot] = useState<Console | null>(null)
  useEffect(() => {
    const c = new Console()
    setRoot(c)
    void program(c)
    return () => c.close()
  }, [program])
  return root ? <View key={era} root={root} era={era} autoFocus={autoFocus} links={links} /> : <div className={`term term-${era}`} />
}

function View({ root, era, autoFocus, links }: { root: Console; era: string; autoFocus: boolean; links?: Links }) {
  // tmux 开着时看到的是它里面那块屏幕
  const stack = [root]
  while (stack[stack.length - 1].child) stack.push(stack[stack.length - 1].child!)
  const con = stack[stack.length - 1]
  const watch = useCallback((f: () => void) => {
    const offs = stack.map((c) => c.subscribe(f))
    return () => offs.forEach((off) => off())
  }, stack.concat(Array(4 - stack.length).fill(root)))
  useSyncExternalStore(watch, () => stack.reduce((n, c) => n + c.version, 0))

  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const keys = useRef<HTMLTextAreaElement>(null)
  const mark = useRef<HTMLSpanElement>(null)
  const ruler = useRef<HTMLSpanElement>(null)
  const l = useLine(con, input, box)
  const { full, asking } = con
  const bar = stack.length > 1 ? stack[stack.length - 2].bar?.() : undefined

  // 命令要知道屏幕能放下多少行多少列
  useLayoutEffect(() => {
    const el = box.current!
    const measure = () => {
      const { width, height } = ruler.current!.getBoundingClientRect()
      const s = getComputedStyle(el)
      if (!width || !el.clientWidth) return
      root.resize(Math.max(20, Math.floor((el.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight)) / (width / 10))), Math.max(6, Math.floor((el.clientHeight - parseFloat(s.paddingTop) * 2) / height)))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    void document.fonts?.ready.then(measure)
    return () => ro.disconnect()
  }, [root])

  const focus = () => (con.full ? keys : input).current?.focus({ preventScroll: true })
  useEffect(() => {
    if (autoFocus) focus()
  }, [con, !!full, autoFocus])
  useEffect(() => {
    if (!full) box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [con.buf, asking, full])
  // 隐形的输入框跟着光标走，输入法的候选窗才在对的地方
  useLayoutEffect(() => {
    if (!full || !mark.current || !keys.current) return
    keys.current.style.left = mark.current.offsetLeft + 'px'
    keys.current.style.top = mark.current.offsetTop + 'px'
  })
  // 编辑器里习惯性按 Ctrl+W，外面的浏览器会把整个页面关掉，拦一下
  const busy = !!full || !!l.value
  useEffect(() => {
    if (!busy) return
    const stop = (e: BeforeUnloadEvent) => box.current?.contains(document.activeElement) && e.preventDefault()
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [busy])

  const hooked = (e: KeyboardEvent) => {
    const k = keyOf(e)
    if (!k || !stack.some((c) => c.hook?.(k))) return false
    e.preventDefault()
    return true
  }
  const press = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (hooked(e)) return
    const k = keyOf(e)
    // Ctrl+V 等粘贴事件，选中文字时的 Ctrl+C 让给复制
    if (!k || k.k === 'C-v' && e.shiftKey || (k.k === 'C-c' && window.getSelection()?.toString())) return
    e.preventDefault()
    con.feed(k)
  }

  const body = con.buf.endsWith('\n') ? con.buf.slice(0, -1) : con.buf
  const secret = asking?.opts.secret
  // 输出没换行就等输入（printf 之后的 scanf），光标接在同一行
  const tail = !full && con.buf && !con.buf.endsWith('\n') ? con.buf.slice(con.buf.lastIndexOf('\n') + 1) : ''
  const above = tail ? con.buf.slice(0, con.buf.length - tail.length).replace(/\n$/, '') : body
  return (
    <div ref={box} className={`term term-${era}${full ? ' term-in' : ''}${bar !== undefined ? ' term-mux' : ''}`} onMouseUp={() => !window.getSelection()?.toString() && focus()}>
      <span ref={ruler} className="term-ruler" aria-hidden>0000000000</span>
      {full ? (
        <>
          <pre className="term-full">
            {full.lines.map((t, i) => (
              <div key={i}><Ansi text={t || ' '} cursor={full.cursor?.[0] === i ? full.cursor[1] : undefined} mark={mark} /></div>
            ))}
          </pre>
          <textarea
            ref={keys}
            className="term-keys"
            aria-label="终端按键"
            spellCheck={false}
            autoComplete="off"
            onKeyDown={press}
            onCompositionEnd={(e) => {
              if (e.data) con.feed({ k: e.data, text: true })
              e.currentTarget.value = ''
            }}
            onPaste={(e) => {
              e.preventDefault()
              con.feed({ k: e.clipboardData.getData('text').replace(/\r\n?/g, '\n'), text: true })
            }}
          />
        </>
      ) : (
        <>
          {above && <pre><Ansi text={above} links={links} /></pre>}
          <label className="term-line">
            <span className="term-prompt">
              {l.find ? `(reverse-i-search)\`` : <Ansi text={tail + (asking?.prompt ?? '')} />}
            </span>
            <input
              ref={input}
              value={l.value}
              className={secret ? 'secret' : undefined}
              style={l.find ? { flex: 'none', width: wide(l.value) + 1 + 'ch' } : undefined}
              onChange={(e) => l.change(e.target.value)}
              onKeyDown={(e) => !hooked(e) && l.key(e)}
              onPaste={l.paste}
              spellCheck={false}
              autoComplete="off"
              autoCapitalize="off"
              aria-label="终端输入"
            />
            {l.find && <span className="term-hit">{`': ${l.hit}`}</span>}
          </label>
        </>
      )}
      {bar !== undefined && <pre className="term-bar"><Ansi text={bar} /></pre>}
    </div>
  )
}
