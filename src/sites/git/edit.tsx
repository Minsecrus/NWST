import { useMemo, useState, type KeyboardEvent } from 'react'
import { ancestors, type Repo } from '@/kernel/git'
import { diffText } from '@/kernel/git/diff'
import { makeCommit, PUSH_MAX } from '@/kernel/git/hosted'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { files } from '@/world/files'
import { act, useWorld, worldNow } from '@/world/ledger'
import { RepoHead } from './code'
import { useHub } from './hub'
import { Markdown } from './markdown'
import { Hunks } from './parts'
import { canPush, iso, secondOf } from './state'
import { ME, MINE } from './world'

export const AUTHOR = { name: ME.name, email: ME.mail }

/** 在 repo 的 parent 上改几个文件，提交到 dest 的某个分支，记账。dest 缺的旧提交一起带过去。返回新提交的哈希 */
export function commitTo(repo: Repo, branch: string, parent: string | null, message: string, changes: Record<string, string | null>, dest = repo) {
  const w = worldNow()
  const { commit, pack } = makeCommit(repo, parent, { author: AUTHOR, date: iso(w.clock, secondOf(w)), message }, changes)
  const old = parent ? [...ancestors(repo, parent)].filter((h) => !dest.commits[h]).map((h) => repo.commits[h]) : []
  const blobs: Record<string, string> = {}
  for (const c of [...old, commit]) for (const h of Object.values(c.tree)) if (!dest.blobs[h]) blobs[h] = pack.blobs[h] ?? repo.blobs[h]
  act('git.push', { repo: dest.path, ref: 'refs/heads/' + branch, to: commit.hash, commits: [...old, commit], blobs })
  return commit.hash
}
/** 找一个还没用过的名字：patch-1、patch-2 …… */
const spare = (taken: (n: string) => boolean, stem: string) => {
  let i = 1
  while (taken(`${stem}-${i}`)) i++
  return `${stem}-${i}`
}

const tab = (e: KeyboardEvent<HTMLTextAreaElement>, set: (v: string) => void) => {
  if (e.key !== 'Tab' || e.shiftKey || e.ctrlKey) return
  e.preventDefault()
  const el = e.currentTarget
  el.setRangeText('\t', el.selectionStart, el.selectionEnd, 'end')
  set(el.value)
}

export function Editor({ repo, at, path, mode }: { repo: Repo; at: string; path: string; mode: 'new' | 'edit' | 'delete' }) {
  const hub = useHub()
  const { go } = useSite()
  const w = useWorld()
  const mine = canPush(repo.path)
  const parent = repo.branches[at] ?? null
  const tree = parent ? repo.commits[parent].tree : {}
  const old = mode === 'new' ? '' : repo.blobs[tree[path]]
  const [name, setName] = useState(mode === 'new' ? (path ? path + '/' : '') : path)
  const [text, setText] = useState(old)
  const [view, setView] = useState<'write' | 'diff' | 'read'>('write')
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [fresh, setFresh] = useState(!mine)
  const copy = Object.entries(hub.meta).find(([p, m]) => m.from === repo.path && canPush(p))?.[0]
  const fork = copy ? hub.repos.find((r) => r.path === copy) : undefined
  const [branch, setBranch] = useState(() => spare((n) => n in ((mine ? repo : fork)?.branches ?? {}), 'patch'))
  const [error, setError] = useState('')
  const kept = files(w)

  const clean = name.trim().replace(/^\/+|\/+$/g, '').replace(/\/{2,}/g, '/')
  // 文件末尾没有换行就补一个，和多数编辑器一样
  const next = mode === 'delete' ? null : text && !text.endsWith('\n') ? text + '\n' : text
  const hunks = useMemo(() => diffText(old, next ?? ''), [old, next])
  const verb = { new: '新建', edit: '修改', delete: '删除' }[mode]
  const auto = `${verb} ${clean || '文件'}`
  useTitle(`${verb} ${path || repo.path}`)
  usePageShot(null)

  const submit = () => {
    if (!clean) return setError('文件叫什么名字？')
    if (/[\\:*?"<>|]|(^|\/)\.\.?(\/|$)|(^|\/)\.git(\/|$)/.test(clean)) return setError('文件名里不能有这些字符：\\ : * ? " < > |，也不能叫 .git。')
    if (mode === 'new' && tree[clean]) return setError(`已经有 ${clean} 了，去修改它。`)
    if (Object.keys(tree).some((f) => f.startsWith(clean + '/') || (f !== path && clean.startsWith(f + '/')))) return setError(`${clean} 和已有的文件夹或文件重名。`)
    if (mode === 'edit' && clean === path && next === old) return setError('还没有改动。')
    if ((next ?? '').length > PUSH_MAX) return setError('文件太大，请从命令行推，或者只放链接。')
    if (fresh && !/^[\w./-]+$/.test(branch)) return setError('分支名只能用字母、数字、短横线、下划线、点和斜杠。')
    const changes: Record<string, string | null> = mode === 'delete' ? { [path]: null } : { ...(mode === 'edit' && clean !== path ? { [path]: null } : {}), [clean]: next }
    const message = (title.trim() || auto) + (body.trim() ? '\n\n' + body.trim() : '')
    if (mine) {
      const to = fresh ? branch : at
      if (fresh && repo.branches[branch]) return setError(`已经有叫 ${branch} 的分支了。`)
      commitTo(repo, to, parent, message, changes)
      return go(fresh ? `/${repo.path}/compare/${at}...${to}` : mode === 'delete' ? `/${repo.path}` : `/${repo.path}/src/${to}/${clean}`)
    }
    // 不是自己的仓库：没派生过就先派生，改动放进那一份的新分支，再去比较页提请求
    let to = copy
    if (!to) {
      to = MINE + repo.path.split('/')[1]
      if (hub.repos.some((r) => r.path === to)) to = MINE + spare((n) => hub.repos.some((r) => r.path === MINE + n), repo.path.split('/')[1])
      act('git.repo', { path: to, desc: repo.desc, from: repo.path })
    }
    commitTo(repo, branch, parent, message, changes, fork ?? { ...repo, path: to })
    go(`/${repo.path}/compare/${at}...${to}:${branch}`)
  }

  return (
    <>
      <RepoHead repo={repo} tab="edit" />
      {mode === 'delete' ? <h2>删除 <span className="mono">{path}</span></h2> : (
        <>
          <div className="git-bar">
            <input type="text" className="mono git-name" aria-label="文件名" placeholder="文件名，用 / 建文件夹" value={name} onChange={(e) => setName(e.target.value)} />
            <nav>
              {([['write', '编辑'], ['diff', '改动'], ...(/\.md$/.test(clean) ? [['read', '预览']] : [])] as ['write' | 'diff' | 'read', string][]).map(([k, label]) => (
                <button key={k} className="git-tab" aria-current={view === k ? 'page' : undefined} onClick={() => setView(k)}>{label}</button>
              ))}
            </nav>
            {mode === 'new' && kept.length > 0 && (
              <select className="git-side" aria-label="从下载内容里选" value="" onChange={(e) => {
                const f = kept.find((x) => x.id === e.target.value)
                if (!f) return
                setText(f.text)
                setName((path ? path + '/' : '') + f.name)
              }}>
                <option value="">从下载内容里选</option>
                {kept.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            )}
          </div>
          {view === 'write' && <textarea className="mono git-edit" aria-label="文件内容" spellCheck={false} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => tab(e, setText)} />}
          {view === 'diff' && (hunks.length ? <Hunks hunks={hunks} /> : <p>没有改动。</p>)}
          {view === 'read' && <Markdown text={text} link={(to) => to} />}
        </>
      )}
      <form className="git-form" onSubmit={(e) => (e.preventDefault(), submit())}>
        <input type="text" aria-label="提交信息" placeholder={auto} value={title} onChange={(e) => (setTitle(e.target.value), setError(''))} />
        <textarea aria-label="补充说明" placeholder="补充说明（可以不写）" value={body} onChange={(e) => setBody(e.target.value)} />
        {mine && parent && (
          <div className="git-where">
            <label><input type="radio" name="where" checked={!fresh} onChange={() => setFresh(false)} /> 直接提交到 {at}</label>
            <label><input type="radio" name="where" checked={fresh} onChange={() => setFresh(true)} /> 放到新分支 <input type="text" className="mono" aria-label="分支名" value={branch} onFocus={() => setFresh(true)} onChange={(e) => setBranch(e.target.value)} /></label>
          </div>
        )}
        {!mine && <p className="soft">你不能直接改 {repo.path}。提交会放进{copy ? <>你的 <A href={'/' + copy}>{copy}</A></> : '你派生出来的一份'}，再从那里提合并请求。</p>}
        {error && <p className="git-warn">{error}</p>}
        <button className="btn">{mode === 'delete' ? '删除并提交' : '提交'}</button>
      </form>
    </>
  )
}

/** 新建仓库 */
export function NewRepo() {
  const hub = useHub()
  const { go } = useSite()
  const [name, setName] = useState('')
  const [desc, setDesc] = useState('')
  const [hide, setHide] = useState(false)
  const [readme, setReadme] = useState(true)
  const [ignore, setIgnore] = useState('')
  const [error, setError] = useState('')
  useTitle('新建仓库')
  usePageShot(null)
  const submit = () => {
    const n = name.trim().replace(/\s+/g, '-')
    const path = MINE + n
    if (!/^[\w][\w.-]*$/.test(n)) return setError('仓库名用字母、数字、短横线、下划线和点，不能是中文，也不能以点开头。')
    if (hub.repos.some((r) => r.path.toLowerCase() === path.toLowerCase())) return setError(`你已经有一个叫 ${n} 的仓库了。`)
    act('git.repo', { path, desc: desc.trim(), ...(hide ? { vis: 'private' as const } : {}) })
    const start = { ...(readme ? { 'README.md': `# ${n}\n${desc.trim() ? `\n${desc.trim()}\n` : ''}` } : {}), ...(ignore ? { '.gitignore': IGNORE[ignore] } : {}) }
    if (Object.keys(start).length) commitTo({ path, desc: '', head: 'main', branches: {}, tags: {}, commits: {}, blobs: {} }, 'main', null, '第一次提交', start)
    go('/' + path)
  }
  return (
    <>
      <h1>新建仓库</h1>
      <form className="git-form" onSubmit={(e) => (e.preventDefault(), submit())}>
        <label className="git-line">{MINE} <input type="text" className="mono" aria-label="仓库名" autoFocus value={name} onChange={(e) => (setName(e.target.value), setError(''))} /></label>
        <input type="text" aria-label="一句话说明" placeholder="一句话说明（可以不写）" value={desc} onChange={(e) => setDesc(e.target.value)} />
        <div className="git-where">
          <label><input type="radio" name="vis" checked={!hide} onChange={() => setHide(false)} /> 公开，校内谁都能看</label>
          <label><input type="radio" name="vis" checked={hide} onChange={() => setHide(true)} /> 私有，只有自己能看</label>
        </div>
        <div className="git-where">
          <label><input type="checkbox" checked={readme} onChange={(e) => setReadme(e.target.checked)} /> 放一个 README.md</label>
          <label>.gitignore <select aria-label=".gitignore 模板" value={ignore} onChange={(e) => setIgnore(e.target.value)}>
            <option value="">不要</option>
            {Object.keys(IGNORE).map((k) => <option key={k}>{k}</option>)}
          </select></label>
        </div>
        {error && <p className="git-warn">{error}</p>}
        <button className="btn" disabled={!name.trim()}>新建</button>
      </form>
    </>
  )
}
const IGNORE: Record<string, string> = {
  C: '*.o\n*.exe\na.out\n',
  Python: '__pycache__/\n*.pyc\n.venv/\n.env\n',
  LaTeX: '*.aux\n*.bbl\n*.blg\n*.fdb_latexmk\n*.fls\n*.log\n*.out\n*.synctex.gz\n*.toc\n',
}

/** 派生 */
export function Fork({ repo }: { repo: Repo }) {
  const hub = useHub()
  const { go } = useSite()
  const [name, setName] = useState(repo.path.split('/')[1])
  const path = MINE + name.trim()
  const taken = hub.repos.some((r) => r.path === path)
  const ok = /^[\w][\w.-]*$/.test(name.trim())
  useTitle(`派生 ${repo.path}`)
  usePageShot(null)
  return (
    <>
      <RepoHead repo={repo} tab="fork" />
      <form className="git-form" onSubmit={(e) => {
        e.preventDefault()
        if (taken || !ok) return
        act('git.repo', { path, desc: repo.desc, from: repo.path })
        go('/' + path)
      }}>
        <label className="git-line">派生到 {MINE} <input type="text" className="mono" aria-label="仓库名" value={name} onChange={(e) => setName(e.target.value)} /></label>
        <p className="soft">连同全部历史、分支和标签一起抄一份，之后在你那份里怎么改都不影响原来的。</p>
        {taken && <p className="git-warn">你已经有一个叫 {name.trim()} 的仓库了，换个名字。</p>}
        <button className="btn" disabled={taken || !ok}>派生</button>
      </form>
    </>
  )
}
