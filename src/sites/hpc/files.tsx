import { useState } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { files, saveFile, sizeText } from '@/world/files'
import { act, useWorld } from '@/world/ledger'
import { brief, clockOf } from '@/world/time'
import { EXAMPLES } from './examples'
import { NoAccount } from './mine'
import { account, home, type HomeFile } from './world'

const PUB = '/public/examples'
const clean = (s: string) => s.trim().replace(/^~?\/+/, '').replace(/\/+/g, '/')
const href = (p: string) => `/files/${p.split('/').map(encodeURIComponent).join('/')}`

export function Files({ path }: { path: string }) {
  const w = useWorld()
  const { query } = useSite()
  const pub = query.get('dir') === PUB
  useTitle('文件 - 一〇八')
  const all: Record<string, HomeFile> = pub ? Object.fromEntries(Object.entries(EXAMPLES).map(([p, text]) => [p, { text, at: clockOf('2026-08-20 10:12') }])) : home(w)
  if (account(w).state !== 'active' && !pub) return <NoAccount />
  if (path && all[path]) return <FileView key={path} path={path} f={all[path]} pub={pub} />
  return <Dir dir={path} all={all} pub={pub} />
}

function Dir({ dir, all, pub }: { dir: string; all: Record<string, HomeFile>; pub: boolean }) {
  const { go } = useSite()
  const w = useWorld()
  const [name, setName] = useState('')
  const [up, setUp] = useState(false)
  const pre = dir ? dir + '/' : ''
  const inside = Object.keys(all).filter((p) => p.startsWith(pre))
  const dirs = [...new Set(inside.map((p) => p.slice(pre.length)).filter((p) => p.includes('/')).map((p) => p.split('/')[0]))].sort()
  const here = inside.filter((p) => !p.slice(pre.length).includes('/')).sort()
  const mine = files(w)
  usePageShot({ title: pub ? PUB : `~/${dir}`, lines: [...dirs.map((d) => d + '/'), ...here.map((p) => `${p.slice(pre.length)}  ${sizeText(all[p].text)}`)] })
  if (dir && !inside.length) return <p>没有 ~/{dir}。</p>
  return (
    <>
      <nav className="hpc-path">
        {pub ? <><A href="/files">家目录</A><b>{PUB}</b></> : <>
          {dir ? <A href="/files">家目录</A> : <b>家目录</b>}
          {dir.split('/').filter(Boolean).map((d, i, a) => (i === a.length - 1 ? <b key={i}>{d}</b> : <A key={i} href={href(a.slice(0, i + 1).join('/'))}>{d}</A>))}
          <A className="far" href={`/files?dir=${PUB}`}>公共示例</A>
        </>}
      </nav>
      <table className="hpc-files">
        <tbody>
          {dirs.map((d) => <tr key={d}><td><A href={href(pre + d)}>{d}/</A></td><td /><td /></tr>)}
          {here.map((p) => (
            <tr key={p}>
              <td><A href={href(p) + (pub ? `?dir=${PUB}` : '')}>{p.slice(pre.length)}</A></td>
              <td className="t">{sizeText(all[p].text)}</td>
              <td className="t">{brief(all[p].at, w.clock)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!pub && (
        <>
          <form className="hpc-acts" onSubmit={(e) => { e.preventDefault(); const p = clean(pre + name); if (!p || p.endsWith('/')) return; if (!all[p]) act('hpc.put', { path: p, text: '' }); go(href(p) + '?edit=1') }}>
            <input type="text" aria-label="新文件名" placeholder="新文件名" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} />
            <button className="btn plain" disabled={!name.trim()}>新建</button>
            <button type="button" className="btn plain" aria-expanded={up} onClick={() => setUp(!up)}>上传</button>
          </form>
          {up && (mine.length ? (
            <ul className="hpc-up">
              {mine.map((f) => <li key={f.id}><button className="btn plain" onClick={() => (act('hpc.put', { path: pre + f.name, text: f.text }), setUp(false))}>{f.name}</button></li>)}
            </ul>
          ) : <p className="soft">“下载内容”里还没有文件。</p>)}
        </>
      )}
    </>
  )
}

function FileView({ path, f, pub }: { path: string; f: HomeFile; pub: boolean }) {
  const { query, go } = useSite()
  const w = useWorld()
  const [edit, setEdit] = useState(query.get('edit') === '1')
  const [text, setText] = useState(f.text)
  const [sure, setSure] = useState(false)
  const name = path.split('/').pop()!
  const bin = f.text.startsWith('\x7fELF')
  const up = pub ? `/files?dir=${PUB}` : path.includes('/') ? href(path.slice(0, path.lastIndexOf('/'))) : '/files'
  usePageShot({ title: name, lines: bin ? ['ELF 64-bit executable'] : f.text.split('\n').slice(0, 24) })
  return (
    <>
      <nav className="hpc-path"><A href={up}>{pub ? PUB : path.includes('/') ? `~/${path.slice(0, path.lastIndexOf('/'))}` : '家目录'}</A><b>{name}</b></nav>
      <p className="hpc-acts">
        {edit ? <>
          <button className="btn" onClick={() => (act('hpc.put', { path, text: text.replace(/\r\n/g, '\n') }), setEdit(false))}>保存</button>
          <button className="btn plain" onClick={() => (setText(f.text), setEdit(false))}>不改了</button>
        </> : <>
          {!pub && !bin && <button className="btn plain" onClick={() => (setText(f.text), setEdit(true))}>编辑</button>}
          {pub && account(w).state === 'active' && <button className="btn plain" onClick={() => (act('hpc.put', { path, text: f.text }), go(href(path)))}>复制到家目录</button>}
          {!pub && /^#!/.test(f.text) && <A className="btn plain" href={`/submit?file=${encodeURIComponent(path)}`}>提交</A>}
          {!bin && <button className="btn plain" onClick={() => saveFile(w, name, f.text, 'next.108.nwst.edu.cn')}>下载</button>}
          {!pub && (sure ? <><span>删除以后找不回来。</span><button className="btn plain" onClick={() => (act('hpc.rm', { path }), go(up))}>删除</button><button className="btn plain" onClick={() => setSure(false)}>不删</button></> : <button className="btn plain" onClick={() => setSure(true)}>删除</button>)}
        </>}
      </p>
      {edit ? <textarea className="hpc-edit" aria-label={name} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} rows={Math.max(18, text.split('\n').length + 1)} autoFocus />
        : bin ? <p>编译出来的程序，{sizeText(f.text)}。</p> : f.text ? <pre className="hpc-file">{f.text.trimEnd()}</pre> : null}
    </>
  )
}
