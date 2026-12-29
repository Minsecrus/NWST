import { useState } from 'react'
import { A } from '@/kernel/site'
import { files, saveFile } from '@/world/files'
import { useWorld } from '@/world/ledger'

const HOST = 'tools.lug.nwst.edu.cn'

/** 结果旁边的两个按钮：复制，存成文件 */
export function Take({ text, name }: { text: string; name: string }) {
  const w = useWorld()
  const [copied, setCopied] = useState('')
  const [saved, setSaved] = useState('')
  if (!text) return null
  return (
    <p className="tools-take">
      <button className="btn plain" onClick={() => void navigator.clipboard?.writeText(text).then(() => setCopied(text), () => {})}>{copied === text ? '已复制' : '复制'}</button>
      {saved === text ? <A href="下载内容">已存到下载内容</A> : <button className="btn plain" onClick={() => (saveFile(w, name, text, HOST), setSaved(text))}>存成文件</button>}
    </p>
  )
}

/** 从下载内容里挑一个文件，把文字填进来 */
export function FromFile({ label = '从下载内容里选', onPick }: { label?: string; onPick(text: string, name: string): void }) {
  const list = files(useWorld())
  if (!list.length) return null
  return (
    <select aria-label={label} value="" onChange={(e) => {
      const f = list.find((x) => x.id === e.target.value)
      if (f) onPick(f.text, f.name)
    }}>
      <option value="">{label}</option>
      {list.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
    </select>
  )
}

/** 一排单选 */
export function Radio<V extends string>({ name, value, set, options }: { name: string; value: V; set(v: V): void; options: readonly (readonly [V, string])[] }) {
  return (
    <span className="tools-radio" role="radiogroup" aria-label={name}>
      {options.map(([v, label]) => <label key={v}><input type="radio" name={name} checked={v === value} onChange={() => set(v)} /> {label}</label>)}
    </span>
  )
}
