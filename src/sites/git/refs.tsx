import { useMemo, useState } from 'react'
import { ancestors, log, short, subject, type Repo } from '@/kernel/git'
import { hashObject, tagText } from '@/kernel/git/object'
import { topo } from '@/kernel/git/graph'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { RepoHead } from './code'
import { Sure, useHub, User } from './hub'
import { AUTHOR } from './edit'
import { minute } from './parts'
import { userOf } from './people'
import { canPush, iso } from './state'

const push = (repo: Repo, ref: string, to: string) => act('git.push', { repo: repo.path, ref, to, commits: [], blobs: {} })
const NAME = /^(?!.*\.\.)(?!.*\/$)[\w][\w./-]*$/

/** 分支与标签 */
export function Refs({ repo }: { repo: Repo }) {
  const hub = useHub()
  const w = useWorld()
  const mine = canPush(repo.path)
  const [name, setName] = useState('')
  const [from, setFrom] = useState(repo.head)
  const [tag, setTag] = useState('')
  const [at, setAt] = useState(repo.head)
  const [note, setNote] = useState('')
  const tip = repo.branches[repo.head]
  const branches = Object.keys(repo.branches).sort((a, b) => Number(b === repo.head) - Number(a === repo.head) || Date.parse(repo.commits[repo.branches[b]].date) - Date.parse(repo.commits[repo.branches[a]].date))
  const tags = Object.keys(repo.tags).sort((a, b) => Date.parse(repo.commits[repo.tags[b]].date) - Date.parse(repo.commits[repo.tags[a]].date))
  const drift = useMemo(() => {
    const main = ancestors(repo, tip)
    return Object.fromEntries(branches.map((b) => {
      const own = ancestors(repo, repo.branches[b])
      return [b, [[...own].filter((h) => !main.has(h)).length, [...main].filter((h) => !own.has(h)).length]]
    }))
  }, [repo, tip])
  const all = { ...repo.branches, ...repo.tags }
  const origin = hub.meta[repo.path]?.from
  useTitle(`分支 - ${repo.path}`)
  usePageShot({ title: `${repo.path} 分支和标签`, lines: [...branches, ...tags].map((b) => `${b.padEnd(20)}${minute(repo.commits[all[b]])}`) })
  const refs = (value: string, set: (v: string) => void, label: string) => (
    <select aria-label={label} value={value} onChange={(e) => set(e.target.value)}>
      {Object.keys(all).map((b) => <option key={b}>{b}</option>)}
    </select>
  )
  return (
    <>
      <RepoHead repo={repo} tab="branches" />
      <table className="git-refs">
        <tbody>
          {branches.map((b) => {
            const c = repo.commits[repo.branches[b]]
            const [more, less] = drift[b]
            return (
              <tr key={b}>
                <td className="mono"><A href={b === repo.head ? '/' + repo.path : `/${repo.path}/src/${b}`}>{b}</A></td>
                <td>{b === repo.head ? '默认分支' : more || less ? `比 ${repo.head} ` + [more && `多 ${more} 个提交`, less && `少 ${less} 个提交`].filter(Boolean).join('，') : `和 ${repo.head} 一样`}</td>
                <td>{minute(c)}</td>
                <td>
                  {b !== repo.head && <A href={`/${repo.path}/compare/${repo.head}...${b}`}>比较</A>}
                  {b === repo.head && origin && mine && <A href={`/${repo.path}/compare/${b}...${origin}:${hub.repos.find((r) => r.path === origin)?.head ?? 'main'}`}>和上游比较</A>}
                  {mine && b !== repo.head && <Sure label="删除" sure="确定删除" onYes={() => push(repo, 'refs/heads/' + b, '')} />}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      {mine && (
        <form className="git-bar" onSubmit={(e) => (e.preventDefault(), NAME.test(name) && !repo.branches[name] && (push(repo, 'refs/heads/' + name, all[from]), setName('')))}>
          <input type="text" className="mono" aria-label="新分支名" placeholder="新分支名" value={name} onChange={(e) => setName(e.target.value.trim())} />
          <span>从</span> {refs(from, setFrom, '从哪里开始')}
          <button className="btn" disabled={!NAME.test(name) || !!repo.branches[name]}>新建分支</button>
          {name && (repo.branches[name] ? '已经有了' : !NAME.test(name) && '名字里只能有字母、数字、点、短横线、下划线和斜杠')}
        </form>
      )}
      {(tags.length > 0 || mine) && <h2>标签</h2>}
      {tags.length > 0 && (
        <table className="git-refs">
          <tbody>
            {tags.map((t) => {
              const c = repo.commits[repo.tags[t]]
              const a = repo.annotated?.[t]
              return (
                <tr key={t}>
                  <td className="mono"><A href={`/${repo.path}/src/${t}`}>{t}</A></td>
                  <td>{a?.message.split('\n')[0] ?? subject(c)}</td>
                  <td>{minute(c)}</td>
                  <td>
                    <A className="mono" href={`/${repo.path}/commit/${c.hash}`}>{short(c.hash)}</A>
                    {mine && <Sure label="删除" sure="确定删除" onYes={() => push(repo, 'refs/tags/' + t, '')} />}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      {mine && (
        <form className="git-bar" onSubmit={(e) => {
          e.preventDefault()
          if (!NAME.test(tag) || repo.tags[tag]) return
          const target = all[at]
          const o = { target, tagger: AUTHOR, date: iso(w.clock), message: note.trim() }
          act('git.push', { repo: repo.path, ref: 'refs/tags/' + tag, to: target, commits: [], blobs: {}, ...(note.trim() ? { tag: { hash: hashObject('tag', tagText(tag, o)), ...o } } : {}) })
          setTag('')
          setNote('')
        }}>
          <input type="text" className="mono" aria-label="标签名" placeholder="标签名，如 v1.0" value={tag} onChange={(e) => setTag(e.target.value.trim())} />
          <span>打在</span> {refs(at, setAt, '打在哪里')}
          <input type="text" aria-label="标签说明" placeholder="说明（可以不写）" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn" disabled={!NAME.test(tag) || !!repo.tags[tag]}>打标签</button>
        </form>
      )}
    </>
  )
}

const ROW = 34
const COL = 16
const INK = ['#21604a', '#b0702a', '#3f6fa8', '#9a4a6d', '#6d7f2e', '#5b56a5']

interface Dot {
  col: number
  /** 从这一行往下画的线：起点列、终点列、颜色 */
  lines: [number, number, number][]
  color: number
}
/** 给每个提交分一条泳道：第一父提交留在原来那条，其余的另开 */
export function lanes(list: { hash: string; parents: string[] }[]): Dot[] {
  const open: (string | null)[] = []
  const color: number[] = []
  let used = 0
  return list.map((c) => {
    let col = open.indexOf(c.hash)
    if (col < 0) {
      col = open.indexOf(null)
      if (col < 0) col = open.length
      color[col] = used++ % INK.length
    }
    const before = [...open]
    // 几条线都通向它时在这里并拢
    for (let i = 0; i < open.length; i++) if (open[i] === c.hash) open[i] = null
    const ink = color[col]
    const lines: Dot['lines'] = []
    c.parents.forEach((p, k) => {
      let to = open.indexOf(p)
      if (to < 0) {
        to = k === 0 && !open[col] ? col : open.indexOf(null)
        if (to < 0) to = open.length
        if (to !== col) color[to] = used++ % INK.length
        open[to] = p
      }
      lines.push([col, to, to === col ? ink : color[to]])
    })
    before.forEach((h, i) => {
      if (h && h !== c.hash) lines.push([i, open.indexOf(h), color[i]])
    })
    return { col, lines, color: ink }
  })
}

/** 全部分支和标签的提交图 */
export function GraphPage({ repo }: { repo: Repo }) {
  const list = useMemo(() => topo(log(repo, [...Object.values(repo.branches), ...Object.values(repo.tags)])), [repo])
  const dots = useMemo(() => lanes(list), [list])
  const width = (Math.max(0, ...dots.flatMap((d) => [d.col, ...d.lines.flatMap(([a, b]) => [a, b])])) + 1) * COL
  const names = (h: string) => [...Object.keys(repo.branches).filter((b) => repo.branches[b] === h), ...Object.keys(repo.tags).filter((t) => repo.tags[t] === h)]
  const x = (c: number) => c * COL + COL / 2
  // 上一行的线要并进这一行的点：画的时候每行只画自己到下一行的那一段
  useTitle(`提交图 - ${repo.path}`)
  usePageShot({ title: `${repo.path} 提交图`, lines: list.slice(0, 12).map((c) => `${short(c.hash)}  ${subject(c)}${names(c.hash).length ? `  (${names(c.hash).join(', ')})` : ''}`) })
  return (
    <>
      <RepoHead repo={repo} tab="commits" />
      <div className="git-graph" style={{ paddingLeft: width + 10 }}>
        <svg width={width} height={list.length * ROW} aria-hidden>
          {dots.map((d, i) => d.lines.map(([a, b, c], k) => {
            const y = i * ROW + ROW / 2
            const [p, q] = [x(a), x(b)]
            return <path key={i + '-' + k} d={p === q ? `M${p} ${y}V${y + ROW}` : `M${p} ${y}C${p} ${y + ROW * 0.6} ${q} ${y + ROW * 0.4} ${q} ${y + ROW}`} stroke={INK[c]} />
          }))}
          {dots.map((d, i) => <circle key={i} cx={x(d.col)} cy={i * ROW + ROW / 2} r="4" fill={INK[d.color]} />)}
        </svg>
        <ol>
          {list.map((c) => (
            <li key={c.hash} style={{ height: ROW }}>
              <A href={`/${repo.path}/commit/${c.hash}`}>{subject(c)}</A>
              {names(c.hash).map((n) => <A key={n} className="mono soft" href={`/${repo.path}/src/${n}`}>{n}</A>)}
              <span><User id={userOf(c.author)} /></span>
              <time>{minute(c).slice(0, 10)}</time>
            </li>
          ))}
        </ol>
      </div>
    </>
  )
}
