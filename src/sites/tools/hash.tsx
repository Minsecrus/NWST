import { useEffect, useId, useState, type DragEvent } from 'react'
import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'

type Src = { text: string } | { file: File }

const bytes = async (s: Src) => ('file' in s ? s.file.arrayBuffer() : (new TextEncoder().encode(s.text).buffer as ArrayBuffer))
async function sha256(s: Src) {
  const d = await crypto.subtle.digest('SHA-256', await bytes(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function useHash(s: Src) {
  const empty = 'text' in s && !s.text
  const [out, setOut] = useState('')
  useEffect(() => {
    let live = true
    if (empty) setOut('')
    else sha256(s).then((h) => live && setOut(h), () => live && setOut(''))
    return () => {
      live = false
    }
  }, [s, empty])
  return empty ? '' : out
}

function Side({ src, set, hash, name }: { src: Src; set(s: Src): void; hash: string; name: string }) {
  const id = useId()
  const take = (f?: File | null) => f && set({ file: f })
  const drop = (e: DragEvent) => {
    if (!e.dataTransfer.files.length) return
    e.preventDefault()
    take(e.dataTransfer.files[0])
  }
  return (
    <div onDragOver={(e) => e.preventDefault()} onDrop={drop}>
      {'file' in src ? (
        <div className="tools-file">
          <span>{src.file.name}</span>
          <button className="btn plain" onClick={() => set({ text: '' })}>移除</button>
        </div>
      ) : (
        <textarea className="mono" aria-label={name} spellCheck={false} value={src.text} onChange={(e) => set({ text: e.target.value })} />
      )}
      <label className="tools-pick" htmlFor={id}>选择文件</label>
      <input id={id} type="file" className="tools-hide" onChange={(e) => (take(e.target.files?.[0]), (e.target.value = ''))} />
      <output className="tools-sum">{hash}</output>
    </div>
  )
}

const head = (s: Src) => ('file' in s ? s.file.name : s.text.trim().split('\n')[0].slice(0, 40))

export function Hash() {
  const [a, setA] = useKept<Src>('hash.a', { text: '' })
  const [b, setB] = useKept<Src>('hash.b', { text: '' })
  const ha = useHash(a)
  const hb = useHash(b)
  const verdict = ha && hb ? (ha === hb ? '两份内容一致' : '两份内容不一致') : ''
  useTitle('SHA-256')
  usePageShot(ha || hb ? { title: 'SHA-256', lines: [...(ha ? [head(a), ha] : []), ...(hb ? [head(b), hb] : []), verdict].filter(Boolean) } : null)
  return (
    <>
      <div className="tools-two">
        <Side src={a} set={setA} hash={ha} name="第一份" />
        <Side src={b} set={setB} hash={hb} name="第二份" />
      </div>
      {verdict && <p className="tools-verdict">{verdict}</p>}
    </>
  )
}
