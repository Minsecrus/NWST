// Git 对象格式。scripts/build-repos.mjs 与运行时共用这一份，所以只写可直接擦除类型的 TS，不引别名路径。
import type { Author, Commit, TagObject } from './types'

const enc = new TextEncoder()

export function sha1(data: Uint8Array): string {
  const len = data.length
  const buf = new Uint8Array(((len + 8) >> 6) * 64 + 64)
  buf.set(data)
  buf[len] = 0x80
  const view = new DataView(buf.buffer)
  view.setUint32(buf.length - 8, Math.floor(len / 0x20000000))
  view.setUint32(buf.length - 4, (len << 3) >>> 0)
  let [a0, b0, c0, d0, e0] = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0]
  const w = new Int32Array(80)
  for (let off = 0; off < buf.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(off + i * 4)
    for (let i = 16; i < 80; i++) {
      const x = w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16]
      w[i] = (x << 1) | (x >>> 31)
    }
    let [a, b, c, d, e] = [a0, b0, c0, d0, e0]
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999] : i < 40 ? [b ^ c ^ d, 0x6ed9eba1] : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc] : [b ^ c ^ d, 0xca62c1d6]
      const t = (((a << 5) | (a >>> 27)) + f + e + k + w[i]) | 0
      e = d
      d = c
      c = (b << 30) | (b >>> 2)
      b = a
      a = t
    }
    a0 = (a0 + a) | 0
    b0 = (b0 + b) | 0
    c0 = (c0 + c) | 0
    d0 = (d0 + d) | 0
    e0 = (e0 + e) | 0
  }
  return [a0, b0, c0, d0, e0].map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('')
}

export type ObjectType = 'blob' | 'tree' | 'commit' | 'tag'

export function hashObject(type: ObjectType, body: string | Uint8Array): string {
  const data = typeof body === 'string' ? enc.encode(body) : body
  const head = enc.encode(`${type} ${data.length}\0`)
  const all = new Uint8Array(head.length + data.length)
  all.set(head)
  all.set(data, head.length)
  return sha1(all)
}

export interface TreeEntry {
  mode: '100644' | '100755' | '040000'
  name: string
  hash: string
}

/** 自带的仓库没有单独记权限，脚本按可执行算 */
const runnable = (path: string) => /\.(sh|py)$/.test(path)
export const isExec = (c: Pick<Commit, 'exec'>, path: string) => c.exec?.includes(path) ?? runnable(path)

/** 把扁平快照折成树对象。exec 是有执行权限的路径。返回根树的哈希，以及每个目录（根为 ''）的哈希和条目 */
export function buildTrees(files: Record<string, string>, exec?: string[]): { root: string; dirs: Record<string, { hash: string; entries: TreeEntry[] }> } {
  const dirs: Record<string, { hash: string; entries: TreeEntry[] }> = {}
  const build = (prefix: string, paths: string[]): string => {
    const kids = new Map<string, string[]>()
    const entries: TreeEntry[] = []
    for (const p of paths) {
      const rest = p.slice(prefix.length)
      const slash = rest.indexOf('/')
      if (slash < 0) entries.push({ mode: isExec({ exec }, p) ? '100755' : '100644', name: rest, hash: files[p] })
      else kids.set(rest.slice(0, slash), [...(kids.get(rest.slice(0, slash)) ?? []), p])
    }
    for (const [name, sub] of kids) entries.push({ mode: '040000', name, hash: build(prefix + name + '/', sub) })
    // Git 按字节序排，目录名当作以 / 结尾来比
    const key = (e: TreeEntry) => enc.encode(e.name + (e.mode === '040000' ? '/' : ''))
    const cmp = (a: Uint8Array, b: Uint8Array) => {
      for (let i = 0; i < a.length && i < b.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
      return a.length - b.length
    }
    const keyed = entries.map((e) => [key(e), e] as const).sort((x, y) => cmp(x[0], y[0]))
    const parts: number[] = []
    for (const [, e] of keyed) {
      parts.push(...enc.encode(`${e.mode.replace(/^0/, '')} ${e.name}\0`))
      for (let i = 0; i < 40; i += 2) parts.push(parseInt(e.hash.slice(i, i + 2), 16))
    }
    const hash = hashObject('tree', Uint8Array.from(parts))
    dirs[prefix.replace(/\/$/, '')] = { hash, entries: keyed.map((x) => x[1]) }
    return hash
  }
  return { root: build('', Object.keys(files)), dirs }
}

const stamp = (who: Author, iso: string) => {
  const tz = /([+-]\d\d):?(\d\d)$/.exec(iso)
  return `${who.name} <${who.email}> ${Date.parse(iso) / 1000} ${tz ? tz[1] + tz[2] : '+0000'}`
}

export const commitText = (c: Pick<Commit, 'parents' | 'author' | 'date' | 'message' | 'committer' | 'committed'>, tree: string) =>
  [`tree ${tree}`, ...c.parents.map((p) => `parent ${p}`), `author ${stamp(c.author, c.date)}`, `committer ${stamp(c.committer ?? c.author, c.committed ?? c.date)}`, '', c.message, ''].join('\n')

export const tagText = (name: string, t: Pick<TagObject, 'target' | 'tagger' | 'date' | 'message'>) =>
  [`object ${t.target}`, 'type commit', `tag ${name}`, `tagger ${stamp(t.tagger, t.date)}`, '', t.message, ''].join('\n')
