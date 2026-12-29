import { game } from '@/kernel/store'
import { act, of, type Act, type World } from './ledger'

/** “下载内容”里的文件，新的在前 */
export function files(w: Pick<World, 'acts'>): Act<'file.save'>[] {
  const gone = new Set(of(w, 'file.remove').map((a) => a.file))
  return of(w, 'file.save').filter((f) => !gone.has(f.id)).reverse()
}
/** 存一个文本文件到“下载内容”。同名的自动编号，和浏览器一样 */
export function saveFile(w: Pick<World, 'acts'>, name: string, text: string, from: string) {
  const names = new Set(files(w).map((f) => f.name))
  const [, stem, ext] = /^(.*?)((?:\.tar)?\.[^.]+)?$/.exec(name)!
  let n = name
  for (let i = 1; names.has(n); i++) n = `${stem} (${i})${ext ?? ''}`
  return act('file.save', { name: n, text, from })
}
/** 删掉一个下载。账只增不改是规矩，这里例外：正文要真的清掉，存档空间才腾得出来 */
export function removeFile(id: string) {
  game().set({ acts: game().acts.map((a) => (a.id === id && a.k === 'file.save' ? { ...a, text: '' } : a)) })
  return act('file.remove', { file: id })
}
export const sizeText = (text: string) => {
  const b = new TextEncoder().encode(text).length
  return b < 1024 ? `${b} B` : b < 1048576 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1048576).toFixed(1)} MB`
}
