import { usePageShot, useTitle } from '@/kernel/site'
import { useKept } from './kept'
import { FromFile, Radio, Take } from './take'

/** 同一个种子洗出来的顺序一样，别人能照着重来一遍 */
export function shuffle<V>(list: V[], seed: number): V[] {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
/** 分成 n 组，人数最多差一个 */
export function split<V>(list: V[], n: number): V[][] {
  const out = Array.from({ length: n }, (): V[] => [])
  list.forEach((x, i) => out[i % n].push(x))
  return out
}
/** 一行一个，或者用顿号逗号隔开 */
export const names = (text: string) => text.split(/[\n,，、;；\t]+/).map((s) => s.trim()).filter(Boolean)

export function Group() {
  const [text, setText] = useKept('group.text', '')
  const [by, setBy] = useKept<'size' | 'count' | 'pick'>('group.by', 'size')
  const [n, setN] = useKept('group.n', '3')
  const [seed, setSeed] = useKept('group.seed', '')
  const list = names(text)
  const twice = [...new Set(list.filter((x, i) => list.indexOf(x) !== i))]
  const k = Number(n)
  const s = /^\d+$/.test(seed) ? Number(seed) : null
  let bad = ''
  if (n && (!Number.isInteger(k) || k < 1)) bad = '要填一个正整数'
  else if (list.length && k > list.length) bad = `只有 ${list.length} 个人`
  const ok = list.length > 1 && !bad && n && s !== null
  const mixed = ok ? shuffle(list, s) : []
  const groups = !ok ? [] : by === 'pick' ? [mixed.slice(0, k)] : split(mixed, by === 'count' ? k : Math.max(1, Math.round(list.length / k)))
  const out = by === 'pick' ? groups[0]?.join('\n') ?? '' : groups.map((g, i) => `第 ${i + 1} 组：${g.join('、')}`).join('\n')
  const roll = () => setSeed(String(Math.floor(Math.random() * 900000) + 100000))
  useTitle('随机分组')
  usePageShot(out ? { title: '随机分组', lines: [...out.split('\n').slice(0, 12), `种子 ${seed}`] } : null)
  return (
    <div className="tools-two group">
      <div>
        <textarea aria-label="名单" placeholder={'名单，一行一个'} value={text} onChange={(e) => setText(e.target.value)} />
        <p><FromFile onPick={setText} /></p>
        {twice.length > 0 && <p>名单里重复的：{twice.join('、')}。<button className="btn plain" onClick={() => setText([...new Set(list)].join('\n'))}>去掉重复的</button></p>}
      </div>
      <div>
        <p><Radio name="怎么分" value={by} set={setBy} options={[['size', '每组几个人'], ['count', '分成几组'], ['pick', '抽几个人']]} /> <input type="text" inputMode="numeric" className="mono" aria-label="几" value={n} onChange={(e) => setN(e.target.value.trim())} /></p>
        <p><button className="btn" disabled={list.length < 2 || !!bad || !n} onClick={roll}>{seed ? '重新来一次' : '开始'}</button> {seed && <label>种子 <input type="text" inputMode="numeric" className="mono" value={seed} onChange={(e) => setSeed(e.target.value.trim())} /></label>}</p>
        {bad && <p className="tools-bad">{bad}。</p>}
        {seed && s === null && <p className="tools-bad">种子是一串数字。</p>}
        {out && <><pre className="tools-out">{out}</pre><p>名单和种子都一样，结果就一样，不信的人可以自己重来一遍。</p><Take text={`${out}\n\n种子 ${seed}\n`} name="groups.txt" /></>}
      </div>
    </div>
  )
}
