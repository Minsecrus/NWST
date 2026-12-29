import { useEffect, useState } from 'react'
import { shoot, type Shoot } from './trace'

type Flat = () => HTMLCanvasElement | Promise<HTMLCanvasElement>
const done = new Map<string, string>()
const busy = new Map<string, Promise<string>>()

/** 每张照片只算一次，结果是一个 JPEG 的 blob 地址。显卡不可用时退回 CPU 版。 */
function develop(key: string, make: () => Shoot, flat: Flat) {
  let p = busy.get(key)
  if (!p) {
    p = Promise.resolve()
      .then(() => shoot(make()))
      .catch((e) => {
        if (import.meta.env.DEV) console.warn('scene', key, e)
        return flat()
      })
      .then((c) => new Promise<string>((ok) => c.toBlob((b) => ok(URL.createObjectURL(b!)), 'image/jpeg', 0.88)))
    p.then((u) => done.set(key, u))
    busy.set(key, p)
  }
  return p
}

export function Photo({ id, make, flat, tone }: { id: string; make: () => Shoot; flat: Flat; tone: string }) {
  const [url, setUrl] = useState(() => done.get(id))
  useEffect(() => {
    let on = true
    if (!url) develop(id, make, flat).then((u) => on && setUrl(u))
    return () => {
      on = false
    }
  }, [id, make, flat, url])
  return (
    <div style={{ width: '100%', height: '100%', background: tone, overflow: 'hidden' }}>
      {url && <img src={url} alt="" draggable={false} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
    </div>
  )
}
