import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useTitle } from '@/kernel/site'
import { game, useGame } from '@/kernel/store'
import type { Io, Program } from '@/kernel/term'
import { Cam, type CamFrame } from '@/scenes/cam'
import { Terminal } from '@/ui/Terminal'
import { leaveLab, sendText } from '../story'
import { clipFiles, consoleShell } from './host'

const fl = (k: string) => game().flags[k]
const until = async (io: Io, k: string, v?: unknown) => {
  while (!io.closed && (v === undefined ? !fl(k) : fl(k) !== v)) await io.sleep(200)
}

const program: Program = async (io) => {
  io.print('4102 本地控制台')
  if (!fl('lab.phase')) await until(io, 'lab.phase')
  if (io.closed) return
  if (!fl('lab.rolled')) {
    await io.sleep(600)
    io.print('011400  2026-09-24 19:30  点名\n')
    for (;;) {
      const a = (await io.ask('A      PB26110204  陆行舟  ')).trim()
      if (io.closed) return
      if (/^(到|dao|here|y|yes|在)[。.!！]?$/i.test(a)) break
      if (a) io.print('答到请输入“到”')
    }
    await io.sleep(1300)
    io.print('B      PB26020118  周明彻  到')
    await io.sleep(1700)
    io.print('C      PB26010073  沈念    到')
    await io.sleep(1200)
    io.print('GUIDE  PB26160040  许清和  ……')
    game().flag('lab.rolled', true)
    await until(io, 'lab.phase', 'halt')
    if (io.closed) return
    io.print('\n点名结束，应到 4，实到 4。\n')
  }
  const sh = await consoleShell()
  if (!sh || io.closed) return
  for (;;) {
    if (!fl('lab.quorum')) {
      const line = await io.ask('4102# ', { history: sh.history, complete: (l) => sh.complete(l) })
      if (io.closed) return
      if (/^\s*(exit|logout)\s*$/.test(line)) {
        io.print('课堂会话未结束')
        continue
      }
      for (const [p, c] of Object.entries(clipFiles(game().shots))) if (!sh.vfs.stat(p)) sh.vfs.write(p, c as string)
      if (line.trim()) await sh.run(line, io)
      continue
    }
    if (!fl('lab.choice')) {
      await dispose(io)
      if (io.closed) return
      continue
    }
    const line = await io.ask('输入 exit 断开连接  ')
    if (io.closed) return
    if (/^\s*(exit|logout|quit)\s*$/i.test(line)) {
      game().flag('lab.leaving', true)
      return
    }
  }
}

async function dispose(io: Io) {
  // 留一份存档，通关后可以回到这里看另一个结局
  setTimeout(() => {
    try {
      localStorage.setItem('nwst-before', localStorage.getItem('nwst-save') ?? '')
    } catch {
      // 空间不够就不留这一份，不影响走到结局
    }
  }, 300)
  const letter = !!game().clues.letter
  io.print('\n  HALT      停止置课，主机休眠，本机档案随之离线')
  io.print('  PASS      结课归档，只留只读档案与三人署名')
  if (letter) io.print('  OVERRIDE  用本机私钥解密 .override_letter.asc')
  io.print()
  while (!io.closed && !fl('lab.choice')) {
    const a = (await io.ask('处置> ')).trim().toUpperCase()
    if (io.closed) return
    if (a === 'OVERRIDE' && letter) {
      io.print('gpg: encrypted with cv25519 key, "4102 <cabinet@d04.nwst.edu.cn>"')
      await io.sleep(700)
      game().open('10.4.0.2:4102/letter')
      continue
    }
    if (a === 'HALT' || a === 'PASS') {
      const b = (await io.ask(`只能执行一次。再输入一次 ${a} 确认  `)).trim().toUpperCase()
      if (io.closed) return
      if (b !== a) continue
      game().flag('lab.choice', a)
      io.print('\n已登记，三人离场、计数归零后生效。')
      return
    }
    if (a) io.print(letter ? '只接受 HALT、PASS 或 OVERRIDE' : '只接受 HALT 或 PASS')
  }
}

const SEAT: Record<string, string> = { me: 'A', mingche: 'B', shennian: 'C', guide_node: 'guide_node' }

function Discussion() {
  const log = useGame((s) => s.chats.room)
  const [text, setText] = useState('')
  const end = useRef<HTMLDivElement>(null)
  useEffect(() => {
    void end.current?.scrollIntoView({ block: 'end' })
  }, [log.length])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim()) sendText('room', text.trim())
    setText('')
  }
  return (
    <div className="room-chat">
      <div>
        {log.map((m) => (
          <p key={m.id}>
            <b>{SEAT[m.from] ?? m.from}&gt;</b> {m.text}
          </p>
        ))}
        <div ref={end} />
      </div>
      <form onSubmit={submit}>
        <label>
          A&gt; <input value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} aria-label="课堂讨论组" />
        </label>
      </form>
    </div>
  )
}

/** 三个人在 4102 里：左边控制台，右边观察室的老摄像头和 2014 年的讨论组 */
export function ConsoleRoom() {
  useTitle('4102')
  const phase = useGame((s) => s.flags['lab.phase'])
  const checkout = useGame((s) => !!s.flags['lab.checkout'])
  const answered = useGame((s) => !!s.flags['lab.answered'])
  const leaving = useGame((s) => !!s.flags['lab.leaving'])
  const choice = useGame((s) => s.flags['lab.choice'] as 'HALT' | 'PASS' | undefined)
  const [entered, setEntered] = useState(!!phase)
  const [out, setOut] = useState(4)
  useEffect(() => {
    if (!phase) game().set({ chatOpen: false, drawerOpen: false })
    const t = setTimeout(() => setEntered(true), 9000)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!leaving || !choice) return
    const ts = [2600, 5200, 8200].map((ms, i) => setTimeout(() => setOut(5 + i), ms))
    ts.push(
      setTimeout(() => {
        game().enqueue(leaveLab(choice))
        game().set({ chatOpen: true, chat: 'qinghe' })
      }, 12000),
    )
    return () => ts.forEach(clearTimeout)
  }, [leaving, choice])

  const frame: CamFrame = leaving ? (out >= 7 ? 'dark' : 'empty') : checkout && !answered ? 'last2014' : entered ? 'seated' : 'enter'
  const cam = (
    <div className="cam">
      <Cam frame={frame} inN={frame === 'last2014' ? 4 : 7} outN={frame === 'last2014' ? 3 : leaving ? out : checkout ? 4 : 3} stamp={frame === 'last2014' ? '2014-11-15 00:29' : ''} />
    </div>
  )
  const prog = useMemo(() => program, [])
  if (leaving) return <div className="b4 b4-leave">{cam}</div>
  return (
    <div className="b4 b4-room">
      <Terminal era="2014" program={prog} />
      <aside>
        {cam}
        <Discussion />
      </aside>
    </div>
  )
}
