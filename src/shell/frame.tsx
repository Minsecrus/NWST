import { useEffect, useState } from 'react'

const has = typeof window !== 'undefined'
export const desktop = has && '__TAURI_INTERNALS__' in window
/** Windows 桌面版去掉了系统标题栏，标签栏就是标题栏；其他系统保留自带的 */
export const framed = desktop && navigator.userAgent.includes('Windows')
/** 加在空白处，按住可以拖动窗口，双击最大化 */
export const drag = framed ? { 'data-tauri-drag-region': '' } : {}

const win = () => import('@tauri-apps/api/window').then((m) => m.getCurrentWindow())
/** 桌面外壳最小化时不会告诉页面它被隐藏了，得自己问 */
export function onMinimize(f: (away: boolean) => void) {
  if (!desktop) return () => {}
  let off: (() => void) | undefined
  let gone = false
  void win().then(async (w) => {
    off = await w.onResized(async () => f(await w.isMinimized()))
    if (gone) off()
  })
  return () => {
    gone = true
    off?.()
  }
}

const D = {
  min: 'M1 6h10',
  max: 'M1.5 1.5h9v9h-9z',
  restore: 'M1.5 3.5h7v7h-7zM3.5 3.5v-2h7v7h-2',
  close: 'M1.5 1.5l9 9M10.5 1.5l-9 9',
}
const Glyph = ({ d }: { d: string }) => (
  <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" aria-hidden><path d={d} /></svg>
)

export function WindowButtons() {
  const [max, setMax] = useState(false)
  useEffect(() => {
    if (!framed) return
    let off: (() => void) | undefined
    let gone = false
    void win().then(async (w) => {
      const sync = async () => setMax(await w.isMaximized())
      await sync()
      off = await w.onResized(() => void sync())
      if (gone) off()
    })
    return () => {
      gone = true
      off?.()
    }
  }, [])
  if (!framed) return null
  return (
    <div className="winbtn">
      <button aria-label="最小化" onClick={() => void win().then((w) => w.minimize())}><Glyph d={D.min} /></button>
      <button aria-label={max ? '还原' : '最大化'} onClick={() => void win().then((w) => w.toggleMaximize())}><Glyph d={max ? D.restore : D.max} /></button>
      <button aria-label="关闭" onClick={() => void win().then((w) => w.close())}><Glyph d={D.close} /></button>
    </div>
  )
}
