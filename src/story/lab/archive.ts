import { dateText, toDate } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import type { VfsTree } from '@/kernel/sh/types'
import { clockOf } from '@/world/time'

interface Opened {
  tree: VfsTree
  passphrase: string
}
export interface Tuple {
  host: string
  port: string | number
  vlan: string
  seed: string
}
const PASS = '/.pass'
const DATED = /^(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/
const clockAt = (l: string) => {
  const m = DATED.exec(l)
  return m ? clockOf(`${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]}`) : -Infinity
}
/** 封存的是某一刻的样子。日志按此刻的时间截断或续写，结课归档之后再盖上那几份 */
function current(tree: VfsTree): VfsTree {
  const { clock, flags } = game()
  const out: VfsTree = {}
  const over: VfsTree = {}
  for (const [p, f] of Object.entries(tree)) (p.startsWith(PASS + '/') ? (over[p.slice(PASS.length)] = f) : (out[p] = f))
  const text = (f: VfsTree[string]) => (typeof f === 'string' ? f : f.content)
  const put = (p: string, lines: string[]) => {
    const at = clockAt(lines[lines.length - 1])
    out[p] = { ...(out[p] as object), content: lines.join('\n') + '\n', mtime: toDate(at).toISOString() }
  }
  for (const p of Object.keys(out)) {
    if (!/\.(log|out)$/.test(p)) continue
    const lines = text(out[p]).trimEnd().split('\n')
    const kept = lines.filter((l) => clockAt(l) <= clock)
    // r3_watch 每晚 00:30 呼叫一次，直到有人把在场人数归零
    const last = /^\d{4}-\d\d-\d\d( 00:30:00  occupancy=1  call .*)$/.exec(lines[lines.length - 1])
    if (last) for (let at = clockAt(lines[lines.length - 1]) + 1440; at <= Math.min(clock, flags['ending'] ? OUT : Infinity); at += 1440) kept.push(dateText(at) + last[1])
    if (kept.length < lines.length || last) put(p, kept)
  }
  if (flags['ending'] !== 'PASS') return out
  for (const [p, f] of Object.entries(over)) {
    if (/\.(log|out)$/.test(p)) put(p, [...text(out[p]).trimEnd().split('\n'), ...text(f).trimEnd().split('\n')])
    else out[p] = f
  }
  return out
}
/** 三个人出来，周四 21:08 */
const OUT = clockOf('2026-09-24 21:08')

let cache: Opened | null = null
const bytes = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))

/** 口令正确时返回档案，否则返回 null。判定靠解密本身，不靠比较字符串。 */
export async function openArchive(opsKey: string, t: Tuple): Promise<Opened | null> {
  const { default: sealed } = await import('@/data/sealed.json')
  const enc = new TextEncoder()
  try {
    const ikm = await crypto.subtle.importKey('raw', enc.encode(opsKey), 'HKDF', false, ['deriveKey'])
    const key = await crypto.subtle.deriveKey(
      { name: 'HKDF', hash: 'SHA-256', salt: enc.encode('b4/4102'), info: enc.encode([t.host, t.port, t.vlan, t.seed].join('|')) },
      ikm,
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    )
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(sealed.iv) }, key, bytes(sealed.data))
    cache = JSON.parse(new TextDecoder().decode(plain)) as Opened
    return cache
  } catch {
    return null
  }
}

/** 登入过之后，刷新页面时用存档里的口令重新解密 */
export async function archive(): Promise<Opened | null> {
  const saved = game().flags['ops'] as { key: string; seed: string } | undefined
  const a = cache ?? (saved ? await openArchive(saved.key, { host: LAB.host, port: LAB.port, vlan: LAB.vlan, seed: saved.seed }) : null)
  return a && { ...a, tree: current(a.tree) }
}
