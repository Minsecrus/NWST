import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { A, usePageShot, useSeen, useSite } from '@/kernel/site'
import { useGame } from '@/kernel/store'
import type { PageShot } from '@/kernel/types'
import { HOST, resolveRef, short, type Commit, type FileDiff, type Hunk, type Repo } from '@/kernel/git'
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

/** 一段能复制的文字 */
export function Copy({ text, show = true }: { text: string; show?: boolean }) {
  const [done, setDone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setDone(false), 1500)
    return () => clearTimeout(t)
  }, [done])
  return (
    <span className="git-clone">
      {show && <code>{text}</code>}
      <button className="btn plain" onClick={() => void navigator.clipboard?.writeText(text).then(() => setDone(true), () => {})}>{done ? '已复制' : '复制'}</button>
    </span>
  )
}

export const Clone = ({ repo }: { repo: Repo }) => <Copy text={`https://${HOST}/${repo.path}.git`} />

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
    <div className="git-wide"><table className={/\.(md|txt)$/.test(path) ? 'git-code wrap' : 'git-code'}>
      <tbody>
        {highlight(text, path).map((row, i) => (
          <tr key={i}>
            <td className="git-n">{i + 1}</td>
            <td>{row}</td>
          </tr>
        ))}
      </tbody>
    </table></div>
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

/** 改动的几段 */
export function Hunks({ hunks }: { hunks: Hunk[] }) {
  return (
    <table className="git-code git-diff wrap">
      <tbody>
        {hunks.flatMap((h, i) => {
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
  )
}

/** 一个文件改了什么。link 是它现在所在的地方 */
export function FileChange({ file, link, onView }: { file: FileDiff; link?: string; onView(path: string): void }) {
  const box = useRef<HTMLElement>(null)
  const watch = isSpot(file.path)
  useEffect(() => {
    if (!watch) return
    const o = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && onView(file.path), { rootMargin: '0px 0px -120px' })
    o.observe(box.current!)
    return () => o.disconnect()
  }, [watch, file.path, onView])
  return (
    <section ref={box} data-file={file.path}>
      <h3>{link ? <A href={link}>{file.path}</A> : file.path}{file.status !== 'M' && (file.status === 'A' ? ' 新文件' : ' 已删除')}</h3>
      <Hunks hunks={file.hunks} />
    </section>
  )
}

/** 好几个文件的改动：上面一列目录，下面逐个展开。看到要紧的文件时登记截屏 */
export function Changes({ repo, files, shot, linkOf }: { repo: Repo; files: FileDiff[]; shot: PageShot; linkOf(f: FileDiff): string | undefined }) {
  const [spot, setSpot] = useState<string | null>(null)
  const onView = useCallback((p: string) => setSpot(p), [])
  const at = files.find((f) => f.path === spot)
  usePageShot(useSpot(repo, spot, at ? repo.blobs[at.to || at.from] : '', shot))
  return (
    <>
      {files.length > 1 && (
        <ul className="git-changed mono">
          {files.map((f) => <li key={f.path}><A href={'#' + f.path}>{f.path}</A> {f.add > 0 && <ins>+{f.add}</ins>} {f.del > 0 && <del>−{f.del}</del>}</li>)}
        </ul>
      )}
      {files.map((f) => <FileChange key={f.path} file={f} link={linkOf(f)} onView={onView} />)}
    </>
  )
}
/** 截屏时抄下来的几行 */
export const changedLines = (files: FileDiff[]) => files.flatMap((f) => [f.path, ...f.hunks.flatMap((h) => h.lines.filter((l) => l.op !== ' ' && l.text.trim()).map((l) => l.op + l.text))])
