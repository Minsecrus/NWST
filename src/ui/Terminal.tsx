import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { AskOpts, Io, Program } from '@/kernel/term'
import './terminal.css'

const COLORS: Record<string, string> = { '30': 'fg-k', '31': 'fg-r', '32': 'fg-g', '33': 'fg-y', '34': 'fg-b', '35': 'fg-m', '36': 'fg-c', '37': 'fg-w', '90': 'fg-k' }

function Ansi({ text }: { text: string }) {
  const out: React.ReactNode[] = []
  let cls: string[] = []
  text.split(/(\x1b\[[0-9;]*m)/).forEach((part, i) => {
    const m = /^\x1b\[([0-9;]*)m$/.exec(part)
    if (m) {
      for (const c of (m[1] || '0').split(';')) {
        if (c === '0' || c === '') cls = []
        else if (c === '1') cls = [...cls, 'bold']
        else if (c === '7') cls = [...cls, 'inv']
        else if (COLORS[c]) cls = [...cls.filter((x) => !x.startsWith('fg-')), COLORS[c]]
      }
    } else if (part) out.push(cls.length ? <span key={i} className={cls.join(' ')}>{part}</span> : part)
  })
  return <>{out}</>
}

interface Ask {
  prompt: string
  opts: AskOpts
  done(line: string): void
}

/** era: '2014' 是地下那台老机器，'2026' 是社团的网页沙盒 */
export function Terminal({ program, era, autoFocus = true }: { program: Program; era: '2014' | '2026'; autoFocus?: boolean }) {
  const [buf, setBuf] = useState('')
  const [ask, setAsk] = useState<Ask | null>(null)
  const [line, setLine] = useState('')
  const box = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const hist = useRef(-1)
  const draft = useRef('')
  const prog = useMemo(() => program, [program])

  useEffect(() => {
    let closed = false
    setBuf('')
    setAsk(null)
    const io: Io = {
      get closed() {
        return closed
      },
      print: (t = '') => !closed && setBuf((b) => (b + t.replace(/\n$/, '') + '\n').slice(-200000)),
      write: (t) => !closed && setBuf((b) => b + t),
      clear: () => setBuf(''),
      sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      ask: (prompt, opts = {}) =>
        new Promise((resolve) => {
          if (closed) return
          setAsk({
            prompt,
            opts,
            done(l) {
              setBuf((b) => b + prompt + l + '\n')
              setAsk(null)
              setLine('')
              hist.current = -1
              resolve(l)
            },
          })
        }),
    }
    void prog(io)
    return () => {
      closed = true
    }
  }, [prog])

  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [buf, ask])
  useEffect(() => {
    if (ask && autoFocus) input.current?.focus({ preventScroll: true })
  }, [ask, autoFocus])

  const key = (e: KeyboardEvent<HTMLInputElement>) => {
    if (!ask || e.nativeEvent.isComposing) return
    const h = ask.opts.history ?? []
    if (e.key === 'Enter') {
      ask.done(line)
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const r = ask.opts.complete?.(line)
      if (!r) return
      setLine(r.line)
      if (r.list?.length) setBuf((b) => b + ask.prompt + line + '\n' + r.list!.join('  ') + '\n')
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      if (hist.current === -1) draft.current = line
      const next = Math.max(-1, Math.min(h.length - 1, hist.current + (e.key === 'ArrowUp' ? 1 : -1)))
      hist.current = next
      setLine(next === -1 ? draft.current : h[h.length - 1 - next])
    } else if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
      setBuf((b) => b + ask.prompt + line + '^C\n')
      setLine('')
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault()
      setBuf('')
    }
  }

  const body = buf.endsWith('\n') ? buf.slice(0, -1) : buf
  return (
    <div
      ref={box}
      className={`term term-${era}`}
      onMouseUp={() => !window.getSelection()?.toString() && input.current?.focus({ preventScroll: true })}
    >
      {buf && (
        <pre>
          <Ansi text={body} />
        </pre>
      )}
      {ask && (
        <label className="term-line">
          <span className="term-prompt">
            <Ansi text={ask.prompt} />
          </span>
          <input
            ref={input}
            value={line}
            onChange={(e) => setLine(e.target.value)}
            onKeyDown={key}
            spellCheck={false}
            autoComplete="off"
            autoCapitalize="off"
            aria-label="终端输入"
          />
        </label>
      )}
    </div>
  )
}
