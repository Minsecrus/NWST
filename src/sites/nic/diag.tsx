import { useEffect, useRef, useState } from 'react'
import { useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'
import { stamp } from '@/world/time'
import { plan, TOOLS, type Tool } from './net'

export function Diag() {
  const { query, go } = useSite()
  const w = useWorld()
  const asleep = useFlag<string>('ending') === 'HALT'
  const host = query.get('host') ?? ''
  const p = query.get('port') ?? ''
  const tool = TOOLS.find(([k]) => k === query.get('tool'))?.[0] ?? 'ping'
  const asked = query.has('host')
  const [pick, setPick] = useState<Tool>(tool)
  const [out, setOut] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pre = useRef<HTMLPreElement>(null)

  useEffect(() => {
    setPick(tool)
    setOut([])
    setError('')
    setBusy(false)
    if (!asked) return
    const lines = plan(tool, host, p, asleep)
    if (typeof lines === 'string') return setError(lines)
    let timer = 0
    const step = (i: number) => {
      if (i === lines.length) return setBusy(false)
      timer = window.setTimeout(() => {
        setOut((o) => [...o, lines[i][1]])
        step(i + 1)
      }, lines[i][0])
    }
    setBusy(true)
    step(0)
    return () => clearTimeout(timer)
  }, [asked, tool, host, p, asleep])

  // 新版 Chrome 的 scrollIntoView 返回 Promise，不能当清理函数交回去
  useEffect(() => void pre.current?.scrollIntoView({ block: 'nearest' }), [out])

  const label = TOOLS.find(([k]) => k === tool)![1]
  const name = `在线诊断 ${label} ${host}${tool === 'port' && p ? ' ' + p : ''}`
  useTitle('在线诊断')
  usePageShot(out.length ? { title: name, lines: out.filter(Boolean).slice(-8) } : null)

  return (
    <>
      <form
        key={query.toString()}
        className="nic-diag"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const q = new URLSearchParams({ tool: pick, host: String(f.get('host')).trim() })
          if (pick === 'port') q.set('port', String(f.get('port')).trim())
          go('/diag?' + q)
        }}
      >
        <select value={pick} onChange={(e) => setPick(e.target.value as Tool)} aria-label="工具">
          {TOOLS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <label>地址 <input type="text" name="host" size={28} defaultValue={host} placeholder="例如 jw.nwst.edu.cn" autoComplete="off" spellCheck={false} /></label>
        {pick === 'port' && <label>端口 <input type="text" name="port" size={12} defaultValue={p} autoComplete="off" /></label>}
        <button disabled={busy}>开始</button>
      </form>
      {error && <p className="red">{error}</p>}
      {out.length > 0 && <pre ref={pre}>{out.join('\n')}{busy && '\n'}</pre>}
      {out.length > 0 && !busy && <p><button className="www-text" onClick={() => saveFile(w, `诊断 ${label} ${host.replace(/[\\/:*?"<>|]+/g, '_')}.txt`, `${name}\n${stamp(w.clock)}\n\n${out.join('\n')}\n`, 'nic.nwst.edu.cn')}>保存结果</button></p>}
    </>
  )
}
