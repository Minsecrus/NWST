// 三方合并
import { diffArrays } from 'diff'
import { ancestors } from './index'
import type { Repo } from './types'

const split = (s: string) => s.match(/[^\n]*\n|[^\n]+$/g) ?? []
/** 一侧相对共同祖先的改动：原来的 [from, to) 换成了 rows */
interface Edit {
  from: number
  to: number
  rows: string[]
}
function edits(base: string[], side: string[]): Edit[] {
  const out: Edit[] = []
  let at = 0
  let open: Edit | null = null
  for (const p of diffArrays(base, side)) {
    if (!p.added && !p.removed) {
      at += p.value.length
      open = null
      continue
    }
    if (!open) out.push((open = { from: at, to: at, rows: [] }))
    if (p.removed) (at += p.value.length), (open.to = at)
    else open.rows.push(...p.value)
  }
  return out
}

/** 合并文字。冲突处写上标记，clash 是有几处冲突 */
export function merge3(base: string, ours: string, theirs: string, names: [string, string]): { text: string; clash: number } {
  if (ours === theirs || base === theirs) return { text: ours, clash: 0 }
  if (base === ours) return { text: theirs, clash: 0 }
  const b = split(base)
  const [ea, eb] = [edits(b, split(ours)), edits(b, split(theirs))]
  let out = ''
  let clash = 0
  let at = 0
  const end = (s: string) => (s && !s.endsWith('\n') ? s + '\n' : s)
  while (ea.length || eb.length) {
    const from = Math.min(ea[0]?.from ?? Infinity, eb[0]?.from ?? Infinity)
    let to = from
    const [ta, tb]: Edit[][] = [[], []]
    // 挨着或重叠的改动并成一块
    for (let grew = true; grew; ) {
      grew = false
      for (const [e, t] of [[ea, ta], [eb, tb]] as const)
        while (e.length && (e[0].from < to || (e[0].from === from && !t.length) || (e[0].from === to && (ta.length > 0 || tb.length > 0)))) {
          t.push(e[0])
          to = Math.max(to, e.shift()!.to)
          grew = true
        }
    }
    out += b.slice(at, from).join('')
    const apply = (t: Edit[]) => {
      let s = ''
      let p = from
      for (const e of t) (s += b.slice(p, e.from).join('') + e.rows.join('')), (p = e.to)
      return s + b.slice(p, to).join('')
    }
    const [x, y] = [apply(ta), apply(tb)]
    if (!tb.length || x === y) out += x
    else if (!ta.length) out += y
    else {
      clash++
      // 两边开头结尾一样的行不放进标记里
      const [rx, ry] = [split(x), split(y)]
      const head: string[] = []
      const tail: string[] = []
      while (rx.length && ry.length && rx[0] === ry[0]) head.push(rx.shift()!), ry.shift()
      while (rx.length && ry.length && rx[rx.length - 1] === ry[ry.length - 1]) tail.unshift(rx.pop()!), ry.pop()
      out += `${head.join('')}<<<<<<< ${names[0]}\n${end(rx.join(''))}=======\n${end(ry.join(''))}>>>>>>> ${names[1]}\n${tail.join('')}`
    }
    at = to
  }
  return { text: out + b.slice(at).join(''), clash }
}

/** 最近的共同祖先，没有返回 null */
export function mergeBase(repo: Pick<Repo, 'commits'>, a: string, b: string): string | null {
  const mine = ancestors(repo as Repo, a)
  const both = [...ancestors(repo as Repo, b)].filter((h) => mine.has(h))
  // 去掉是别的共同祖先的祖先的那些
  const older = new Set(both.flatMap((h) => repo.commits[h].parents.flatMap((p) => [...ancestors(repo as Repo, p)])))
  return both.filter((h) => !older.has(h)).sort((x, y) => Date.parse(repo.commits[y].committed ?? repo.commits[y].date) - Date.parse(repo.commits[x].committed ?? repo.commits[x].date))[0] ?? null
}
