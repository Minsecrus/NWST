import type { FileInit, Stat, Vfs, VfsTree } from './types'

export class VfsError extends Error {}

interface Node {
  dir: boolean
  mode: number
  mtime: number
  owner: string
  content: string
  kids: Map<string, Node>
  /** 符号链接 */
  to?: string
  /** 硬链接数，1 时不写 */
  links?: number
}
type Flat = Omit<Node, 'kids'>

export interface Snapshot {
  set: Record<string, { d?: 1; c?: string; l?: string; m: number; t: number; o: string }>
  del: string[]
}

export interface VfsOpts {
  /** 树里没写 owner 的文件归谁，缺省 root；/home/某人 下的归某人。没有接上 shell 之前，也以这个身份读写 */
  owner?: string
  /** 树里没写 mtime 的文件用这个时间 */
  mtime?: string
  /** 相对初始树最多能多写多少字符，超过报 Disk quota exceeded */
  quota?: number
}

const utf8 = new TextEncoder()
/** 装不下的大文件（光盘镜像之类）只留个空壳，记着真实大小和 SHA-256 */
export const hollow = (size: number, sum: string) => `\0BIG${size}\0${sum}\0`
const HOLLOW = /^\0BIG(\d+)\0(\w*)\0/
/** 空壳记着的 SHA-256，不是空壳返回 null */
export const hollowSum = (s: string) => (s.startsWith('\0BIG') ? (HOLLOW.exec(s)?.[2] ?? null) : null)
/** 每个人的配额，空壳按真实大小算 */
const DISK = 5 * 2 ** 30
export const byteLength = (s: string): number => (s.startsWith('\0BIG') ? Number(HOLLOW.exec(s)?.[1] ?? 0) : /^[\x00-\x7f]*$/.test(s) || isBinary(s) ? s.length : utf8.encode(s).length)
export const dirname = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/'
export const basename = (p: string) => p.replace(/\/+$/, '').split('/').pop() || '/'

export function normalize(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '..') out.pop()
    else if (part && part !== '.') out.push(part)
  }
  return '/' + out.join('/')
}

const SPECIAL_DIRS: Record<string, number> = { '/tmp': 0o1777, '/var/tmp': 0o1777, '/root': 0o700 }

// 文件内容一律是字符串。文本按 UTF-8 算字节；压缩包这类二进制，一个字符就是一个字节
const BINARY = /^(\x1f\x8b|PK[\x03\x05]|BZh|\xfd7zXZ|\0RAW|\0BIG)/
export const isBinary = (s: string) => BINARY.test(s)
export const toBytes = (s: string) => (isBinary(s) ? Uint8Array.from(s, (c) => c.charCodeAt(0)) : utf8.encode(s))
export const fromBytes = (b: Uint8Array): string => {
  let raw = ''
  for (let i = 0; i < b.length; i += 8192) raw += String.fromCharCode(...b.subarray(i, i + 8192))
  return isBinary(raw) ? raw : new TextDecoder().decode(b)
}
/** 设备文件。/dev/null 之外的读出来都有限长 */
const DEVICES = ['full', 'null', 'random', 'stderr', 'stdin', 'stdout', 'tty', 'urandom', 'zero']
const DEV_READ = 65536

export class MemFs implements Vfs {
  root: Node
  /** 当前以谁的身份访问，由 createShell 设置 */
  user: string
  now: () => Date = () => new Date()
  /** /dev/fd/63 这类临时管道 */
  pipes = new Map<string, string>()
  private last = 0
  private base = new Map<string, Flat>()
  private baseSize = 0

  constructor(tree: VfsTree, private opts: VfsOpts = {}) {
    const owner = opts.owner ?? 'root'
    const mtime = Date.parse(opts.mtime ?? '2026-09-01T09:00:00+08:00')
    this.user = 'root'
    this.root = { dir: true, mode: 0o755, mtime: 0, owner: 'root', content: '', kids: new Map() }
    const ownerOf = (p: string) => /^\/home\/([^/]+)/.exec(p)?.[1] ?? owner
    const place = (path: string, init: FileInit, dir: boolean) => {
      const parts = path.split('/').filter(Boolean)
      let node = this.root
      parts.forEach((name, i) => {
        const at = '/' + parts.slice(0, i + 1).join('/')
        const leaf = i === parts.length - 1
        let next = node.kids.get(name)
        if (!next) {
          next = { dir: !leaf || dir, mode: SPECIAL_DIRS[at] ?? 0o755, mtime: 0, owner: at in SPECIAL_DIRS ? 'root' : ownerOf(at), content: '', kids: new Map() }
          node.kids.set(name, next)
        }
        if (leaf) {
          if (!dir) {
            next.content = init.content
            next.mode = init.mode ?? 0o644
          } else if (init.mode !== undefined) next.mode = init.mode
          if (init.owner) next.owner = init.owner
          if (init.mtime || !dir) next.mtime = init.mtime ? Date.parse(init.mtime) : mtime
        }
        node = next
      })
    }
    for (const [key, v] of Object.entries(tree)) place(normalize(key), typeof v === 'string' ? { content: v } : v, key.endsWith('/'))
    // 没写时间的目录，取里面最新的一个
    const fill = (n: Node): number => {
      const newest = Math.max(0, ...[...n.kids.values()].map(fill))
      if (!n.mtime) n.mtime = newest || mtime
      return n.mtime
    }
    fill(this.root)
    this.user = owner
    this.rebase()
  }

  private can(n: Node, bit: number) {
    if (this.user === 'root') return true
    return ((n.owner === this.user ? n.mode >> 6 : n.mode) & bit) !== 0
  }
  private tick() {
    this.last = Math.max(this.now().getTime(), this.last + 1)
    return this.last
  }
  /** 沿路径走到节点；中途没有执行权限的目录进不去 */
  private walk(path: string, follow = true, depth = 0): Node | null {
    let node = this.root
    const parts = normalize(path).split('/').filter(Boolean)
    for (let i = 0; i < parts.length; i++) {
      if (!node.dir) throw new VfsError('Not a directory')
      if (!this.can(node, 1)) throw new VfsError('Permission denied')
      let next: Node | null | undefined = node.kids.get(parts[i])
      if (next?.to !== undefined && (follow || i < parts.length - 1)) {
        if (depth > 20) throw new VfsError('Too many levels of symbolic links')
        const here = '/' + parts.slice(0, i).join('/')
        next = this.walk(next.to.startsWith('/') ? next.to : here + '/' + next.to, true, depth + 1)
      }
      if (!next) return null
      node = next
    }
    return node
  }
  /** 写一个指向别处的链接，等于写那个地方 */
  private through(path: string, depth = 0): string {
    const n = this.walk(path, false)
    if (n?.to === undefined || depth > 20) return path
    return this.through(normalize(n.to.startsWith('/') ? n.to : dirname(normalize(path)) + '/' + n.to), depth + 1)
  }
  private need(path: string): Node {
    const n = this.walk(path)
    if (!n) throw new VfsError('No such file or directory')
    return n
  }
  /** 要在里面增删条目的父目录 */
  private parent(path: string): [Node, string] {
    const p = normalize(path)
    if (p === '/') throw new VfsError('Device or resource busy')
    const dir = this.need(dirname(p))
    if (!dir.dir) throw new VfsError('Not a directory')
    return [dir, basename(p)]
  }
  private writable(dir: Node, victim?: Node) {
    if (!this.can(dir, 2) || !this.can(dir, 1)) throw new VfsError('Permission denied')
    if (victim && dir.mode & 0o1000 && this.user !== 'root' && victim.owner !== this.user && dir.owner !== this.user)
      throw new VfsError('Operation not permitted')
  }

  read(path: string) {
    if (path.startsWith('/dev/')) {
      const p = this.pipes.get(path)
      if (p !== undefined) return p
      const d = path.slice(5)
      if (d === 'zero') return '\0'.repeat(DEV_READ)
      if (d === 'urandom' || d === 'random') return Array.from({ length: DEV_READ }, () => String.fromCharCode(Math.floor(Math.random() * 256))).join('')
      if (DEVICES.includes(d)) return ''
    }
    const n = this.need(path)
    if (n.dir) throw new VfsError('Is a directory')
    if (!this.can(n, 4)) throw new VfsError('Permission denied')
    return n.content
  }

  /** 不看权限读一眼 */
  peek = (path: string) => this.walk(path)?.content ?? ''

  write(path: string, content: string, o: { append?: boolean; mode?: number; mtime?: Date; owner?: string } = {}) {
    if (path.startsWith('/dev/')) {
      if (this.pipes.has(path)) this.pipes.set(path, (o.append ? this.pipes.get(path)! : '') + content)
      else if (path === '/dev/full') throw new VfsError('No space left on device')
      else if (!DEVICES.includes(path.slice(5))) throw new VfsError('Permission denied')
      return
    }
    if (/\/$/.test(path) && path !== '/') throw new VfsError('Is a directory')
    const old = this.walk(path)
    if (old?.dir) throw new VfsError('Is a directory')
    const text = o.append && old ? old.content + content : content
    if (this.opts.quota && text.length > (old?.content.length ?? 0) && this.size() - (old?.content.length ?? 0) + text.length - this.baseSize > this.opts.quota)
      throw new VfsError('Disk quota exceeded')
    if (text.startsWith('\0BIG') && this.bytes() - (old ? byteLength(old.content) : 0) + byteLength(text) > DISK) throw new VfsError('Disk quota exceeded')
    const t = o.mtime ? o.mtime.getTime() : this.tick()
    if (old) {
      if (!this.can(old, 2)) throw new VfsError('Permission denied')
      old.content = text
      old.mtime = t
      if (o.mode !== undefined) old.mode = o.mode
      if (o.owner) old.owner = o.owner
      return
    }
    const [dir, name] = this.parent(this.through(path))
    this.writable(dir)
    dir.kids.set(name, { dir: false, mode: o.mode ?? 0o644, mtime: t, owner: o.owner ?? this.user, content: text, kids: new Map() })
    dir.mtime = t
  }

  list(path: string) {
    if (normalize(path) === '/dev') return [...DEVICES]
    const n = this.need(path)
    if (!n.dir) throw new VfsError('Not a directory')
    if (!this.can(n, 4)) throw new VfsError('Permission denied')
    return [...n.kids.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
  }

  lstat(path: string): Stat | null {
    let n: Node | null
    try {
      n = this.walk(path, false)
    } catch {
      return null
    }
    if (n?.to === undefined) return this.stat(path)
    return { type: 'file', link: n.to, mode: 0o777, mtime: new Date(n.mtime), owner: n.owner, size: byteLength(n.to) }
  }

  link(target: string, path: string, soft: boolean) {
    const [dir, name] = this.parent(path)
    if (dir.kids.has(name)) throw new VfsError('File exists')
    this.writable(dir)
    if (!soft) {
      const n = this.need(target)
      if (n.dir) throw new VfsError('hard link not allowed for directory')
      if (this.user !== 'root' && n.owner !== this.user) throw new VfsError('Operation not permitted')
      n.links = (n.links ?? 1) + 1
      dir.kids.set(name, n)
    } else dir.kids.set(name, { dir: false, mode: 0o777, mtime: this.tick(), owner: this.user, content: '', kids: new Map(), to: target })
    dir.mtime = this.tick()
  }

  stat(path: string): Stat | null {
    if (path === '/dev' || path.startsWith('/dev/')) {
      const pipe = this.pipes.get(path)
      if (path === '/dev') return { type: 'dir', mode: 0o755, mtime: this.now(), owner: 'root', size: 3200 }
      return pipe !== undefined || DEVICES.includes(path.slice(5)) ? { type: 'file', mode: 0o666, mtime: this.now(), owner: 'root', size: pipe?.length ?? 0 } : null
    }
    let n: Node | null
    try {
      n = this.walk(path)
    } catch {
      return null
    }
    if (!n) return null
    return { type: n.dir ? 'dir' : 'file', mode: n.mode, mtime: new Date(n.mtime), owner: n.owner, size: n.dir ? 4096 : byteLength(n.content), ...(n.links && { links: n.links }) }
  }

  mkdir(path: string, recursive = false) {
    const p = normalize(path)
    const old = this.walk(p)
    if (old) {
      if (recursive && old.dir) return
      throw new VfsError('File exists')
    }
    if (recursive && !this.walk(dirname(p))) this.mkdir(dirname(p), true)
    const [dir, name] = this.parent(p)
    this.writable(dir)
    const t = this.tick()
    dir.kids.set(name, { dir: true, mode: 0o755, mtime: t, owner: this.user, content: '', kids: new Map() })
    dir.mtime = t
  }

  remove(path: string, recursive = false) {
    const n = this.walk(path, false)
    if (!n) throw new VfsError('No such file or directory')
    const [dir, name] = this.parent(path)
    if (n.dir && !recursive) throw new VfsError('Is a directory')
    this.writable(dir, n)
    const deep = (d: Node) => {
      if (!d.kids.size) return
      this.writable(d)
      for (const k of d.kids.values()) if (k.dir) deep(k)
    }
    if (n.dir) deep(n)
    if (n.links) n.links--
    dir.kids.delete(name)
    dir.mtime = this.tick()
  }

  rename(from: string, to: string) {
    const a = normalize(from)
    const b = normalize(to)
    const n = this.walk(a, false)
    if (!n) throw new VfsError('No such file or directory')
    if (a === b) return
    if (b.startsWith(a + '/')) throw new VfsError('Invalid argument')
    const [src, sn] = this.parent(a)
    const [dst, dn] = this.parent(b)
    const old = dst.kids.get(dn)
    this.writable(src, n)
    this.writable(dst, old)
    if (old?.dir && !n.dir) throw new VfsError('Is a directory')
    if (old && !old.dir && n.dir) throw new VfsError('Not a directory')
    if (old?.dir && old.kids.size) throw new VfsError('Directory not empty')
    src.kids.delete(sn)
    dst.kids.set(dn, n)
    src.mtime = dst.mtime = this.tick()
  }

  chmod(path: string, mode: number) {
    const n = this.need(path)
    if (this.user !== 'root' && n.owner !== this.user) throw new VfsError('Operation not permitted')
    n.mode = mode & 0o7777
  }

  resolve(cwd: string, path: string, home?: string) {
    if (home && /^~(\/|$)/.test(path)) path = home + path.slice(1)
    return normalize(path.startsWith('/') ? path : cwd + '/' + path)
  }

  private flat() {
    const out = new Map<string, Flat>()
    const go = (n: Node, at: string) => {
      out.set(at || '/', { dir: n.dir, mode: n.mode, mtime: n.mtime, owner: n.owner, content: n.content, ...(n.to !== undefined && { to: n.to }) })
      for (const [k, v] of n.kids) go(v, at + '/' + k)
    }
    go(this.root, '')
    return out
  }
  private size() {
    let sum = 0
    const go = (n: Node) => {
      sum += n.content.length
      n.kids.forEach(go)
    }
    go(this.root)
    return sum
  }

  /** 自己名下的文件一共多少字节 */
  private bytes() {
    let sum = 0
    const go = (n: Node) => {
      if (!n.dir && n.owner === this.user) sum += n.content.startsWith('\0BIG') ? byteLength(n.content) : n.content.length
      n.kids.forEach(go)
    }
    go(this.root)
    return sum
  }

  /** 把现在的样子当作初始树，此后 snapshot 只记录与它的差别 */
  rebase() {
    this.base = this.flat()
    this.baseSize = this.size()
  }

  /** 全部恢复成初始树 */
  revert() {
    const root = this.base.get('/')!
    this.root = { ...root, kids: new Map() }
    for (const [p, n] of this.base) if (p !== '/') this.at(dirname(p))!.kids.set(basename(p), { ...n, kids: new Map() })
  }
  private at(p: string) {
    let n: Node | undefined = this.root
    for (const name of p.split('/').filter(Boolean)) n = n?.kids.get(name)
    return n
  }

  snapshot(): Snapshot {
    const cur = this.flat()
    const snap: Snapshot = { set: {}, del: [] }
    for (const [p, n] of cur) {
      const b = this.base.get(p)
      if (b && b.dir === n.dir && b.to === n.to && b.mode === n.mode && b.owner === n.owner && b.content === n.content && b.mtime === n.mtime) continue
      const rest = { m: n.mode, t: n.mtime, o: n.owner }
      snap.set[p] = n.dir ? { d: 1, ...rest } : n.to !== undefined ? { l: n.to, ...rest } : { c: n.content, ...rest }
    }
    for (const p of this.base.keys()) if (!cur.has(p) && cur.has(dirname(p))) snap.del.push(p)
    return snap
  }

  restore(snap: Snapshot) {
    for (const p of snap.del) this.at(dirname(p))?.kids.delete(basename(p))
    for (const [p, s] of Object.entries(snap.set).sort(([a], [b]) => (a < b ? -1 : 1))) {
      let n = this.at(p)
      if (!n || n.dir !== !!s.d) {
        n = { dir: !!s.d, mode: s.m, mtime: s.t, owner: s.o, content: '', kids: new Map() }
        this.at(dirname(p))?.kids.set(basename(p), n)
      }
      Object.assign(n, { mode: s.m, mtime: s.t, owner: s.o, content: s.c ?? '' }, s.l !== undefined && { to: s.l })
      this.last = Math.max(this.last, s.t)
    }
  }
}

export const createVfs = (tree: VfsTree, opts: VfsOpts = {}): Vfs => new MemFs(tree, opts)
export const snapshot = (vfs: Vfs): Snapshot => (vfs as MemFs).snapshot()
export const restore = (vfs: Vfs, snap: Snapshot | null | undefined) => {
  if (snap?.set) (vfs as MemFs).restore(snap)
}
export const rebase = (vfs: Vfs) => (vfs as MemFs).rebase()
export const revert = (vfs: Vfs) => (vfs as MemFs).revert()
