import { useEffect, useState } from 'react'
import { game, only, useGame, curUrl } from '@/kernel/store'
import { Page } from '@/shell/Page'
import '@/shell/shell.css'

/** 单站预览：?only=jw.nwst.edu.cn/timetable&clues=a,b&flags=x:1,y:0&clock=2010&net=lab */
export function Only() {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    const g = game()
    g.set({
      started: true,
      clues: Object.fromEntries((q.get('clues') ?? '').split(',').filter(Boolean).map((c) => [c, true])),
      flags: Object.fromEntries((q.get('flags') ?? '').split(',').filter(Boolean).map((f) => f.split(':')).map(([k, v]) => [k, v === undefined ? true : /^\d+$/.test(v) ? Number(v) : v])),
      ...(q.get('clock') ? { clock: Number(q.get('clock')), cap: Number(q.get('clock')) } : {}),
      ...(q.get('net') === 'lab' ? { net: 'lab' as const } : {}),
    })
    g.go(only!)
    setReady(true)
  }, [])
  const tabs = useGame((s) => s.tabs)
  const active = useGame((s) => s.active)
  const tab = tabs.find((t) => t.id === active)!
  if (!ready) return null
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <output style={{ font: '12px monospace', padding: '2px 8px', background: '#ddd' }}>{curUrl(tab)}</output>
      <div style={{ position: 'relative', flex: 1 }}>
        <Page tab={tab} active />
      </div>
    </div>
  )
}
