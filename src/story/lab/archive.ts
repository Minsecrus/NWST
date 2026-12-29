import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import type { VfsTree } from '@/kernel/sh/types'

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
  if (cache) return cache
  const saved = game().flags['ops'] as { key: string; seed: string } | undefined
  return saved ? openArchive(saved.key, { host: LAB.host, port: LAB.port, vlan: LAB.vlan, seed: saved.seed }) : null
}
