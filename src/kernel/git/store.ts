// .git 目录里的东西：对象、引用、配置、暂存区。布局与真的 git 一样，只是对象没有压缩，树里的哈希写成十六进制。
import type { Vfs } from '../sh/types'
import { buildTrees, commitText, hashObject, tagText, type ObjectType, type TreeEntry } from './object'
import type { Author, Commit, Repo, TagObject } from './types'

export class GitError extends Error {
  constructor(
    message: string,
    public code = 128,
  ) {
    super(message)
  }
}
export const fatal = (msg: string, code = 128): never => {
  throw new GitError('fatal: ' + msg, code)
}
export type Files = Record<string, string>
export const ZERO = '0'.repeat(40)
export const join = (a: string, b: string) => (b ? `${a}/${b}` : a)

const MAGIC = 'x\x01'
export interface Pack {
  path: string
  tips: string[]
}
export interface Raw {
  type: ObjectType
  body: string
}
const parsed = new Map<string, { text: string; raw: Raw }>()
function unpack(hash: string, text: string): Raw | null {
  const hit = parsed.get(hash)
  if (hit?.text === text) return hit.raw
  const m = /^x\x01(blob|tree|commit|tag) \d+\0/.exec(text)
  if (!m) return null
  const raw: Raw = { type: m[1] as ObjectType, body: text.slice(m[0].length) }
  parsed.set(hash, { text, raw })
  return raw
}
export const treeBody = (entries: TreeEntry[]) => entries.map((e) => `${e.mode.replace(/^0/, '')} ${e.name}\0${e.hash}`).join('')
export const parseTree = (body: string): TreeEntry[] =>
  [...body.matchAll(/(\d+) ([^\0]+)\0([0-9a-f]{40})/g)].map((m) => ({ mode: m[1].padStart(6, '0') as TreeEntry['mode'], name: m[2], hash: m[3] }))

const who = (l: string): [Author, string] => {
  const m = /^(.*) <(.*)> (\d+) ([+-]\d{4})$/.exec(l) ?? ['', '', '', '0', '+0800']
  const off = (m[4][0] === '-' ? -1 : 1) * (Number(m[4].slice(1, 3)) * 60 + Number(m[4].slice(3)))
  return [{ name: m[1], email: m[2] }, new Date(Number(m[3]) * 1000 + off * 60000).toISOString().slice(0, 19) + m[4].slice(0, 3) + ':' + m[4].slice(3)]
}
/** 头几行 “键 值”，空行，然后是正文 */
function headers(body: string) {
  const at = body.indexOf('\n\n')
  const head = body.slice(0, at).split('\n').map((l) => [l.slice(0, l.indexOf(' ')), l.slice(l.indexOf(' ') + 1)] as const)
  return { get: (k: string) => head.filter((h) => h[0] === k).map((h) => h[1]), text: body.slice(at + 2).replace(/\n$/, '') }
}

export interface Entry {
  hash: string
  exec: boolean
}
export type Stage = { 1?: Entry; 2?: Entry; 3?: Entry }

/** 一个 .git 目录 */
export class GitDir {
  constructor(
    public vfs: Vfs,
    public dir: string,
  ) {}
  file = (p: string) => join(this.dir, p)
  has = (p: string) => !!this.vfs.stat(this.file(p))
  read = (p: string) => (this.has(p) ? this.vfs.read(this.file(p)) : '')
  write(p: string, text: string, append = false) {
    const f = this.file(p)
    this.vfs.mkdir(f.slice(0, f.lastIndexOf('/')), true)
    this.vfs.write(f, text, { append })
  }
  drop(...ps: string[]) {
    for (const p of ps) if (this.has(p)) this.vfs.remove(this.file(p), true)
  }
  ls = (p: string) => {
    try {
      return this.vfs.stat(this.file(p))?.type === 'dir' ? this.vfs.list(this.file(p)) : []
    } catch {
      return []
    }
  }

  // ---- 对象 ----

  put(type: ObjectType, body: string, hash = hashObject(type, body)): string {
    const p = `objects/${hash.slice(0, 2)}/${hash.slice(2)}`
    if (!this.has(p)) {
      this.write(p, `${MAGIC}${type} ${new TextEncoder().encode(body).length}\0${body}`)
      this.vfs.chmod(this.file(p), 0o444)
    }
    return hash
  }
  loose(): Map<string, Raw> {
    const out = new Map<string, Raw>()
    for (const d of this.ls('objects'))
      if (/^[0-9a-f]{2}$/.test(d))
        for (const n of this.ls('objects/' + d)) {
          const raw = unpack(d + n, this.read(`objects/${d}/${n}`))
          if (raw) out.set(d + n, raw)
        }
    return out
  }
  /** 从服务器拿下来的包。包里只记来自哪个仓库、拿到了哪些提交为止，内容到用的时候再取 */
  packs = (): Pack[] =>
    this.ls('objects/pack').flatMap((n) => {
      if (!n.endsWith('.pack')) return []
      const [path, ...tips] = this.read('objects/pack/' + n).slice(8).trimEnd().split('\n')
      return [{ path, tips }]
    })
  addPack(path: string, tips: string[]) {
    const id = hashObject('blob', path)
    const old = this.packs().find((p) => p.path === path)?.tips ?? []
    const all = [...new Set([...old, ...tips])]
    if (all.length === old.length) return
    this.write(`objects/pack/pack-${id}.pack`, `PACK\0\0\0\x02${[path, ...all].join('\n')}\n`)
    this.write(`objects/pack/pack-${id}.idx`, '\xfftOc\0\0\0\x02')
  }

  // ---- 引用 ----

  /** 某类引用：heads、tags、remotes。松散文件盖过 packed-refs */
  refs(kind: 'heads' | 'tags' | 'remotes'): Record<string, string> {
    const out: Record<string, string> = {}
    for (const l of this.read('packed-refs').split('\n')) {
      const m = /^([0-9a-f]{40}) refs\/(\w+)\/(.+)$/.exec(l)
      if (m?.[2] === kind) out[m[3]] = m[1]
    }
    const walk = (rel: string) => {
      for (const n of this.ls(`refs/${kind}${rel}`)) {
        const p = `refs/${kind}${rel}/${n}`
        if (this.vfs.stat(this.file(p))!.type === 'dir') walk(`${rel}/${n}`)
        else {
          const v = this.read(p).trim()
          if (/^[0-9a-f]{40}$/.test(v)) out[`${rel}/${n}`.slice(1)] = v
        }
      }
    }
    walk('')
    return out
  }
  /** hash 为空串是删掉 */
  setRef(ref: string, hash: string) {
    if (hash) return this.write(ref, hash + '\n')
    this.drop(ref)
    const packed = this.read('packed-refs')
    if (!packed.includes(` ${ref}\n`)) return
    const out: string[] = []
    let gone = false
    for (const l of packed.split('\n')) {
      if (l[0] === '^' && gone) continue
      gone = l.endsWith(` ${ref}`)
      if (!gone) out.push(l)
    }
    this.write('packed-refs', out.join('\n'))
  }

  // ---- 暂存区 ----

  readIndex(): { files: Map<string, Entry>; clash: Map<string, Stage> } {
    const files = new Map<string, Entry>()
    const clash = new Map<string, Stage>()
    for (const l of this.read('index').split('\n')) {
      const m = /^(100(?:644|755)) ([0-9a-f]{40}) (\d)\t(.+)$/.exec(l)
      if (!m) continue
      const e = { hash: m[2], exec: m[1] === '100755' }
      if (m[3] === '0') files.set(m[4], e)
      else clash.set(m[4], { ...clash.get(m[4]), [m[3]]: e })
    }
    return { files, clash }
  }
  writeIndex(files: Map<string, Entry>, clash: Map<string, Stage>) {
    const row = (p: string, e: Entry, s: number | string) => `${e.exec ? '100755' : '100644'} ${e.hash} ${s}\t${p}\n`
    const all = [...[...files].map(([p, e]) => [p, row(p, e, 0)]), ...[...clash].flatMap(([p, s]) => Object.entries(s).map(([k, e]) => [p, row(p, e as Entry, k)]))]
    this.write('index', 'DIRC\0\0\0\x02\n' + all.sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((x) => x[1]).join(''))
  }
}

/** 把一个仓库（来自服务器的，或几个拼起来的）和本地的松散对象合成一份能查的库 */
export class Objects {
  commits: Record<string, Commit>
  blobs: Record<string, string>
  tags = new Map<string, TagObject & { name: string }>()
  private loose: Map<string, Raw>
  private bases: Repo[]

  constructor(
    private git: GitDir,
    bases: Repo[],
  ) {
    this.loose = git.loose()
    this.bases = bases
    this.commits = bases.length === 1 ? bases[0].commits : Object.assign({}, ...bases.map((b) => b.commits))
    this.blobs = bases.length === 1 ? bases[0].blobs : Object.assign({}, ...bases.map((b) => b.blobs))
    for (const b of bases) for (const [name, t] of Object.entries(b.annotated ?? {})) this.tags.set(t.hash, { ...t, name })
    // clone --depth：历史到这几个提交为止
    const cut = git.read('shallow').split('\n').filter((h) => this.commits[h])
    if (cut.length) this.commits = { ...this.commits, ...Object.fromEntries(cut.map((h) => [h, { ...this.commits[h], parents: [] }])) }
    if (!this.loose.size) return
    this.commits = { ...this.commits }
    this.blobs = { ...this.blobs }
    for (const [h, r] of this.loose) if (r.type === 'blob') this.blobs[h] = r.body
    for (const [h, r] of this.loose) {
      if (r.type === 'commit') {
        const c = this.commit(h, r.body)
        if (c) this.commits[h] = c
      } else if (r.type === 'tag') {
        const { get, text } = headers(r.body)
        const [tagger, date] = who(get('tagger')[0] ?? '')
        this.tags.set(h, { hash: h, name: get('tag')[0], target: get('object')[0], tagger, date, message: text })
      }
    }
  }
  private commit(hash: string, body: string): Commit | null {
    const { get, text } = headers(body)
    const flat = this.flatten(get('tree')[0])
    if (!flat) return null
    const [author, date] = who(get('author')[0])
    const [committer, committed] = who(get('committer')[0])
    const same = committer.name === author.name && committer.email === author.email && committed === date
    return { hash, parents: get('parent'), author, date, message: text, ...(!same && { committer, committed }), ...flat }
  }
  /** 树的条目。找不到返回 null */
  entries(hash: string): TreeEntry[] | null {
    const r = this.loose.get(hash)
    if (r?.type === 'tree') return parseTree(r.body)
    for (const b of this.bases) {
      const e = treesOf(b).get(hash)
      if (e) return e
    }
    return hash === '4b825dc642cb6eb9a060e54bf8d69288fbee4904' ? [] : null
  }
  private flatten(hash: string): { tree: Files; exec: string[] } | null {
    const tree: Files = {}
    const exec: string[] = []
    const walk = (h: string, pre: string): boolean => {
      const es = this.entries(h)
      if (!es) return false
      return es.every((e) => {
        if (e.mode === '040000') return walk(e.hash, pre + e.name + '/')
        tree[pre + e.name] = e.hash
        if (e.mode === '100755') exec.push(pre + e.name)
        return true
      })
    }
    return walk(hash, '') ? { tree, exec } : null
  }
  /** 全部对象的哈希和类型，fsck、按前缀查找用 */
  *all(): Iterable<[string, ObjectType]> {
    for (const h of Object.keys(this.commits)) yield [h, 'commit']
    for (const h of Object.keys(this.blobs)) yield [h, 'blob']
    for (const h of this.tags.keys()) yield [h, 'tag']
    for (const [h, r] of this.loose) if (r.type === 'tree') yield [h, 'tree']
    for (const b of this.bases) for (const h of treesOf(b).keys()) yield [h, 'tree']
  }
  addBlob(text: string): string {
    const h = this.git.put('blob', text)
    if (!(h in this.blobs)) this.blobs = { ...this.blobs, [h]: text }
    return h
  }
  addCommit(c: Omit<Commit, 'hash'>): Commit {
    const { root, dirs } = buildTrees(c.tree, c.exec)
    for (const d of Object.values(dirs)) if (!this.entries(d.hash)) this.loose.set(this.git.put('tree', treeBody(d.entries), d.hash), { type: 'tree', body: treeBody(d.entries) })
    const hash = this.git.put('commit', commitText(c, root))
    const full = { hash, ...c }
    this.commits = { ...this.commits, [hash]: full }
    return full
  }
  addTag(name: string, t: Omit<TagObject, 'hash'>): string {
    const h = this.git.put('tag', tagText(name, t))
    this.tags.set(h, { hash: h, name, ...t })
    return h
  }
}

const treeCache = new WeakMap<Repo, Map<string, TreeEntry[]>>()
/** 仓库里出现过的全部树对象 */
export function treesOf(repo: Repo) {
  let map = treeCache.get(repo)
  if (!map) {
    map = new Map()
    for (const c of Object.values(repo.commits)) for (const d of Object.values(buildTrees(c.tree, c.exec).dirs)) map.set(d.hash, d.entries)
    treeCache.set(repo, map)
  }
  return map
}

// ---- 配置 ----

export interface Item {
  /** 小写的 节.子节.键，子节保留大小写 */
  key: string
  value: string
}
export function parseConfig(text: string): Item[] {
  const out: Item[] = []
  let sec = ''
  for (const raw of text.split('\n')) {
    const l = raw.trim()
    if (!l || /^[#;]/.test(l)) continue
    const s = /^\[\s*([\w.-]+)(?:\s+"((?:\\.|[^"])*)")?\s*\]\s*(.*)$/.exec(l)
    if (s) {
      sec = s[1].toLowerCase() + (s[2] !== undefined ? '.' + s[2].replace(/\\(.)/g, '$1') : '')
      if (!s[3]) continue
    }
    const m = /^([\w-]+)\s*(?:=\s*(.*))?$/.exec(s ? s[3] : l)
    if (!m || !sec) throw new GitError(`fatal: bad config line ${text.split('\n').indexOf(raw) + 1} in file `)
    out.push({ key: `${sec}.${m[1].toLowerCase()}`, value: (m[2] ?? 'true').replace(/\s+[#;].*$/, '').replace(/^"(.*)"$/, '$1').replace(/\\(["\\nt])/g, (_, c: string) => ({ n: '\n', t: '\t' })[c] ?? c) })
  }
  return out
}
export const normKey = (k: string) => {
  const p = k.split('.')
  return [p[0].toLowerCase(), ...p.slice(1, -1).join('.') ? [p.slice(1, -1).join('.')] : [], p[p.length - 1].toLowerCase()].join('.')
}
const quote = (v: string) => (/^\s|\s$|[#;"\\]/.test(v) ? `"${v.replace(/["\\]/g, '\\$&')}"` : v)
/** 改一项。value 为 null 是删掉；add 是再加一条同名的 */
export function editConfig(text: string, key: string, value: string | null, add = false): string {
  const at = key.lastIndexOf('.')
  const [sec, name] = [key.slice(0, at), key.slice(at + 1)]
  const dot = sec.indexOf('.')
  const head = dot < 0 ? `[${sec}]` : `[${sec.slice(0, dot)} "${sec.slice(dot + 1)}"]`
  const lines = text.replace(/\n$/, '').split('\n').filter((l, i, a) => l || a.length > 1)
  let cur = ''
  let last = -1
  for (let i = 0; i < lines.length; i++) {
    const s = /^\s*\[\s*([\w.-]+)(?:\s+"((?:\\.|[^"])*)")?\s*\]/.exec(lines[i])
    if (s) cur = s[1].toLowerCase() + (s[2] !== undefined ? '.' + s[2] : '')
    if (normKey(cur + '.x') !== normKey(sec + '.x')) continue
    last = i
    if (!add && new RegExp(`^\\s*${name}\\s*(=|$)`, 'i').test(lines[i])) {
      if (value === null) {
        lines.splice(i, 1)
        // 节里空了就把节头也去掉
        if (/^\s*\[/.test(lines[i - 1] ?? '') && (i >= lines.length || /^\s*\[/.test(lines[i]))) lines.splice(i - 1, 1)
      } else lines[i] = `\t${name} = ${quote(value)}`
      return lines.length ? lines.join('\n') + '\n' : ''
    }
  }
  if (value === null) return text
  if (last >= 0) lines.splice(last + 1, 0, `\t${name} = ${quote(value)}`)
  else lines.push(head, `\t${name} = ${quote(value)}`)
  return lines.filter((l, i) => l || i).join('\n') + '\n'
}
