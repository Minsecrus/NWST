import { useMemo, useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { TEMPLATES } from './examples'
import { NoAccount } from './mine'
import { directives, minutes, read, SbatchError, setDirective } from './sbatch'
import { account, home, mine, submit } from './world'

/** 现在交上去 sbatch 会说什么 */
function complain(script: string): string {
  try {
    read(script)
    return ''
  } catch (e) {
    if (e instanceof SbatchError) return e.message
    throw e
  }
}
const FIELDS = [['J', '作业名'], ['n', '进程数'], ['c', '每个进程的核数'], ['t', '时限'], ['gres', 'GPU']] as const

export function Submit() {
  const { query, go } = useSite()
  const w = useWorld()
  const [file, job, tpl] = [query.get('file') ?? '', query.get('job'), query.get('t')]
  const from = file ? home(w)[file]?.text : job ? mine(w).find((j) => String(j.id) === job)?.act.script : TEMPLATES.find((t) => t.id === tpl)?.script
  const [script, setScript] = useState(from ?? TEMPLATES[0].script)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [name, setName] = useState('')
  const live = useMemo(() => complain(script), [script])
  const o = useMemo(() => directives(script), [script])
  const part = o.p ?? 'cpu-epyc'
  useTitle('提交作业 - 一〇八')
  usePageShot({ title: '提交作业', lines: script.trimEnd().split('\n').slice(0, 18) })
  if (account(w).state !== 'active') return <NoAccount />

  const change = (s: string) => (setScript(s), setError(''))
  const set = (k: Parameters<typeof setDirective>[1], v: string) => change(setDirective(script, k, v))
  const value: Record<(typeof FIELDS)[number][0], string> = { J: o.J ?? '', n: o.n ?? '1', c: o.c ?? '1', t: o.t ?? '01:00:00', gres: o.gres?.split(':').pop() ?? '' }
  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const same = file && home(w)[file]?.text === script
    const r = await submit({ script, file: same ? file : undefined, cwd: same && file.includes('/') ? file.slice(0, file.lastIndexOf('/')) : '' })
    setBusy(false)
    if ('error' in r) setError(r.error)
    else go(`/job/${r.id}`)
  }
  const save = () => {
    const path = name.trim().replace(/^[~/]+/, '') || file
    if (!path) return
    act('hpc.put', { path, text: script })
    go(`/files/${path}`)
  }
  return (
    <form className="hpc-write" onSubmit={(e) => void send(e)}>
      <div className="hpc-side">
        <label>
          模板
          <select value="" onChange={(e) => change(TEMPLATES.find((t) => t.id === e.target.value)!.script)}>
            <option value="" disabled>选一个</option>
            {TEMPLATES.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label>
          分区
          <select value={part} onChange={(e) => {
            const p = e.target.value
            let s = setDirective(script, 'p', p)
            if (p === 'gpu-a100' && !o.gres) s = setDirective(s, 'gres', 'gpu:1')
            if (p === 'cpu-epyc') s = setDirective(s, 'gres', '')
            if (p === 'debug' && !(minutes(value.t)! <= 30)) s = setDirective(s, 't', '00:30:00')
            change(s)
          }}>
            {[...new Set(['debug', 'cpu-epyc', 'gpu-a100', part])].map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        {FIELDS.map(([k, label]) => (
          <label key={k}>
            {label}
            <input key={value[k]} type="text" defaultValue={value[k]} disabled={k === 'gres' && part === 'cpu-epyc'} spellCheck={false}
              onBlur={(e) => { const v = e.target.value.trim(); if (v !== value[k]) set(k, k === 'gres' ? (v && v !== '0' ? `gpu:${v}` : '') : v.replace(/\s+/g, '_')) }}
              onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())} />
          </label>
        ))}
      </div>
      <div className="hpc-pad">
        <textarea aria-label="作业脚本" value={script} onChange={(e) => change(e.target.value)} spellCheck={false} rows={Math.max(12, script.split('\n').length + 1)} />
        {(error || live) && <pre className="hpc-err">{error || live}</pre>}
        <p className="hpc-acts">
          <button className="btn" disabled={busy || !!live}>{busy ? '提交中' : '提交'}</button>
          <input type="text" aria-label="文件名" placeholder={file || '存成文件，如 run.sh'} value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
          <button type="button" className="btn plain" disabled={!name.trim() && !file} onClick={save}>保存</button>
          <A href="/docs/script">脚本怎么写</A>
        </p>
      </div>
    </form>
  )
}
