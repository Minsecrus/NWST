import { useEffect, useId, useState, type DragEvent } from 'react'
import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { md5 } from './md5'
import { FromFile, Radio, Take } from './take'

type Src = { text: string } | { file: File }

const ALGS = [['SHA-256', 'SHA-256'], ['SHA-1', 'SHA-1'], ['SHA-512', 'SHA-512'], ['MD5', 'MD5']] as const
type Alg = (typeof ALGS)[number][0]
const LENGTH: Record<Alg, number> = { 'SHA-256': 64, 'SHA-1': 40, 'SHA-512': 128, MD5: 32 }

const bytes = async (s: Src) => ('file' in s ? s.file.arrayBuffer() : (new TextEncoder().encode(s.text).buffer as ArrayBuffer))
async function digest(s: Src, alg: Alg) {
  const data = await bytes(s)
  if (alg === 'MD5') return md5(new Uint8Array(data))
  const d = await crypto.subtle.digest(alg, data)
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function useHash(s: Src, alg: Alg) {
  const empty = 'text' in s && !s.text
  const [out, setOut] = useState('')
  const [bad, setBad] = useState('')
  useEffect(() => {
    let live = true
    setOut('')
    setBad('')
    if (!empty)
      digest(s, alg).then((h) => live && setOut(h), () => live && setBad('读不了这个文件。可能是太大，或者选完以后又被改过、移走了，重新选一次。'))
    return () => {
      live = false
    }
  }, [s, empty, alg])
  return { hash: empty ? '' : out, bad: empty ? '' : bad }
}
/** 有人把发布页上的那串哈希直接贴进来，当作“应该是”来核对 */
const given = (s: Src, alg: Alg) => ('text' in s && new RegExp(`^\\s*([0-9a-f]{${LENGTH[alg]}})(\\s+\\*?\\S+)?\\s*$`, 'i').exec(s.text)?.[1].toLowerCase()) || ''
/** 两段文字只差换行符或者末尾的空白时，说出来 */
const nearly = (a: Src, b: Src) => {
  if (!('text' in a) || !('text' in b) || a.text === b.text) return ''
  if (a.text.trimEnd() === b.text.trimEnd()) return '只差末尾的换行或空格。'
  return a.text.replace(/\s+/g, '') === b.text.replace(/\s+/g, '') ? '只差空格和换行。' : ''
}

function Side({ src, set, hash, bad, name }: { src: Src; set(s: Src): void; hash: string; bad: string; name: string }) {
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
      <FromFile label={name + '，下载内容'} onPick={(text) => set({ text })} />
      <output className="tools-sum">{hash}</output>
      {bad && <p className="tools-bad">{bad}</p>}
    </div>
  )
}

const head = (s: Src) => ('file' in s ? s.file.name : s.text.trim().split('\n')[0].slice(0, 40))

export function Hash() {
  const [a, setA] = useKept<Src>('hash.a', { text: '' })
  const [b, setB] = useKept<Src>('hash.b', { text: '' })
  const [alg, setAlg] = useKept<Alg>('hash.alg', 'SHA-256')
  const [ha, hb] = [useHash(a, alg), useHash(b, alg)]
  const [ga, gb] = [given(a, alg), given(b, alg)]
  const want = ga && !gb ? ga : gb && !ga ? gb : ''
  const got = ga && !gb ? hb.hash : gb && !ga ? ha.hash : ''
  const verdict = want && got ? (want === got ? '和贴进来的哈希一致' : '和贴进来的哈希不一致') : ha.hash && hb.hash ? (ha.hash === hb.hash ? '两份内容一致' : '两份内容不一致') : ''
  const list = [[a, ha.hash], [b, hb.hash]] as const
  useTitle(alg)
  usePageShot(ha.hash || hb.hash ? { title: alg, lines: [...list.flatMap(([s, h]) => (h ? [head(s), h] : [])), verdict].filter(Boolean) } : null)
  return (
    <>
      <p><Radio name="算法" value={alg} set={setAlg} options={ALGS} /></p>
      <div className="tools-two">
        <Side src={a} set={setA} {...ha} name="第一份" />
        <Side src={b} set={setB} {...hb} name="第二份" />
      </div>
      {verdict && <p className="tools-verdict">{verdict}</p>}
      {verdict === '两份内容不一致' && nearly(a, b) && <p>{nearly(a, b)}</p>}
      {(alg === 'MD5' || alg === 'SHA-1') && verdict && <p>{alg} 能查出下坏了的文件，防不住有人故意换掉。要防人，用 SHA-256。</p>}
      <Take name={alg.replace('-', '') + 'SUMS'} text={list.filter(([, h]) => h).map(([s, h]) => `${h}  ${'file' in s ? s.file.name : '-'}\n`).join('')} />
    </>
  )
}
