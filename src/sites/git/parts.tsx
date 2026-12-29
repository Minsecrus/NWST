import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { A, useSeen, useSite } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import type { PageShot } from '@/kernel/types'
import { HOST, resolveRef, short, type Commit, type FileDiff, type Repo } from '@/kernel/git'
import { parts } from '@/kernel/git/format'
import { highlight } from './highlight'

export const day = (c: Commit) => parts(c.date).ymd
export const minute = (c: Commit) => `${parts(c.date).ymd} ${parts(c.date).hms.slice(0, 5)}`

/** 站内地址。默认分支的根目录不带 src */
export const href = (repo: Repo, kind: string, ref: string, path = '') =>
  kind === 'src' && !path && ref === repo.head ? `/${repo.path}` : `/${repo.path}/${kind}/${ref}${path && '/' + path}`

/** 换页回到顶部，带 # 的跳到那个文件，后退时回到原来的位置 */
const places = new Map<string, { pos: number; tops: number[] }>()
export function useScroll() {
  const root = useRef<HTMLDivElement>(null)
  const { tabId, url, hash } = useSite()
  const pos = useGame((s) => s.tabs.find((t) => t.id === tabId)?.pos ?? 0)
  useLayoutEffect(() => {
    const box = root.current?.closest<HTMLElement>('.page')
    if (!box) return
    const was = places.get(tabId) ?? { pos: -1, tops: [] }
    places.set(tabId, was)
    const target = hash ? root.current!.querySelector(`[data-file="${CSS.escape(hash)}"]`) : null
    if (pos < was.pos) box.scrollTop = was.tops[pos] ?? 0
    else if (target) target.scrollIntoView({ block: 'start' })
    else box.scrollTop = 0
    was.pos = pos
    const keep = () => void (was.tops[pos] = box.scrollTop)
    keep()
    box.addEventListener('scroll', keep, { passive: true })
    return () => box.removeEventListener('scroll', keep)
  }, [tabId, url, hash, pos])
  return root
}

/** 当前引用与切换 */
export function RefPicker({ repo, at, path, kind }: { repo: Repo; at: string; path: string; kind: string }) {
  const { go } = useSite()
  const named = at in repo.branches || at in repo.tags
  if (named && Object.keys({ ...repo.branches, ...repo.tags }).length === 1) return null
  const to = (ref: string) => {
    const tree = repo.commits[resolveRef(repo, ref)!].tree
    const there = !path || Object.keys(tree).some((f) => f === path || f.startsWith(path + '/'))
    return there ? href(repo, kind, ref, path) : href(repo, 'src', ref)
  }
  const group = (label: string, refs: Record<string, string>) =>
    Object.keys(refs).length > 0 && <optgroup label={label}>{Object.keys(refs).sort().map((r) => <option key={r}>{r}</option>)}</optgroup>
  return (
    <select aria-label="分支或标签" value={at} onChange={(e) => go(to(e.target.value))}>
      {!named && <option value={at}>{short(resolveRef(repo, at)!)}</option>}
      {group('分支', repo.branches)}
      {group('标签', repo.tags)}
    </select>
  )
}

export function Clone({ repo }: { repo: Repo }) {
  const url = `https://${HOST}/${repo.path}.git`
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <span className="git-clone">
      <code>{url}</code>
      <button className="btn plain" onClick={() => void navigator.clipboard?.writeText(url).then(() => setDone(true), () => {})}>{done ? '已复制' : '复制'}</button>
    </span>
  )
}

/** 提交信息里写到的哈希自动变成链接 */
export function Message({ repo, text }: { repo: Repo; text: string }) {
  return (
    <p className="git-msg">
      {text.split(/\b([0-9a-f]{7,40})\b/).map((s, i) => {
        const hash = i % 2 ? resolveRef(repo, s) : null
        return hash ? <A key={i} href={`/${repo.path}/commit/${hash}`}>{s.slice(0, 10)}</A> : s
      })}
    </p>
  )
}

export function Code({ text, path }: { text: string; path: string }) {
  return (
    <table className={/\.(md|txt)$/.test(path) ? 'git-code wrap' : 'git-code'}>
      <tbody>
        {highlight(text, path).map((row, i) => (
          <tr key={i}>
            <td className="git-n">{i + 1}</td>
            <td>{row}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

/** 两份要紧的文件：看到就记下，截屏时截的是它们 */
const SPOTS: Record<string, { clue: string; lines(text: string): string[] }> = {
  'ops/b4-notes.md': {
    clue: 'memo',
    lines: (t) => t.split('\n').filter((l) => /GRID|VLAN|svc_|ops_key|token =|seed|b4ctl/.test(l)).map((l) => l.trim().replace(/^- /, '')),
  },
  '.override_letter.asc': { clue: 'letter', lines: (t) => [...t.split('\n').slice(0, 5), '…', '-----END PGP MESSAGE-----'] },
}
export function useSpot(repo: Repo, path: string | null, text: string, shot: PageShot): PageShot {
  const spot = path && repo.path === 'cy_ops/cs1002a-lab' ? SPOTS[path] : undefined
  useSeen(spot?.clue ?? '', !!spot)
  return spot ? { ...shot, lines: spot.lines(text), tag: spot.clue } : shot
}
export const isSpot = (path: string) => path in SPOTS

export function FileChange({ repo, commit, file, onView }: { repo: Repo; commit: Commit; file: FileDiff; onView(path: string): void }) {
  const box = useRef<HTMLElement>(null)
  const watch = isSpot(file.path)
  useEffect(() => {
    if (!watch) return
    const o = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && onView(file.path), { rootMargin: '0px 0px -120px' })
    o.observe(box.current!)
    return () => o.disconnect()
  }, [watch, file.path, onView])
  const at = file.status === 'D' ? commit.parents[0] : commit.hash
  let head: ReactNode = <A href={href(repo, 'src', at, file.path)}>{file.path}</A>
  if (file.status !== 'M') head = <>{head} {file.status === 'A' ? '新文件' : '已删除'}</>
  return (
    <section ref={box} data-file={file.path}>
      <h3>{head}</h3>
      <table className="git-code git-diff wrap">
        <tbody>
          {file.hunks.flatMap((h, i) => {
            let a = h.oldStart
            let b = h.newStart
            return [
              <tr key={i} className="git-hunk">
                <td colSpan={2} />
                <td>{`@@ -${h.oldStart},${h.oldLines} +${h.newStart},${h.newLines} @@ ${h.section}`}</td>
              </tr>,
              ...h.lines.map((l, k) => (
                <tr key={i + '-' + k} className={l.op === '+' ? 'git-add' : l.op === '-' ? 'git-del' : undefined}>
                  <td className="git-n">{l.op !== '+' && a++}</td>
                  <td className="git-n">{l.op !== '-' && b++}</td>
                  <td><i>{l.op}</i>{l.text}</td>
                </tr>
              )),
            ]
          })}
        </tbody>
      </table>
    </section>
  )
}
