import { useEffect, useRef, useState } from 'react'
import { game, useGame } from '@/kernel/store'
import { of, type Act } from '@/world/ledger'

/** 下载完成时右上角冒一下，点开看内容 */
export function Saved() {
  const acts = useGame((s) => s.acts)
  const seen = useRef(acts.length)
  const [file, setFile] = useState<Act<'file.save'> | null>(null)
  useEffect(() => {
    const fresh = of({ acts: acts.slice(seen.current) }, 'file.save').at(-1)
    seen.current = acts.length
    if (!fresh) return
    setFile(fresh)
    const t = setTimeout(() => setFile(null), 6000)
    return () => clearTimeout(t)
  }, [acts])
  if (!file) return null
  return (
    <button className="saved" onClick={() => (setFile(null), game().open('下载内容/' + file.id))}>
      已下载 <b>{file.name}</b>
    </button>
  )
}
