// 压缩。gzip 与 zip 是真的格式，下载下来别的软件也打得开；bz2 与 xz 浏览器没有现成的，只有文件头是真的
import { fromBytes, toBytes } from './vfs'

const run = async (b: Uint8Array, s: CompressionStream | DecompressionStream) =>
  new Uint8Array(await new Response(new Blob([b as BlobPart]).stream().pipeThrough(s as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)).arrayBuffer())

const latin = (b: Uint8Array) => {
  let s = ''
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192))
  return s
}
const MAGIC = { gz: '', bz2: 'BZh91AY&SY', xz: '\xfd7zXZ\0\0\x04' }

export async function gzip(text: string, kind = 'gz'): Promise<string> {
  return MAGIC[kind as 'gz'] + latin(await run(toBytes(text), new CompressionStream('gzip')))
}
/** 解开 gz、bz2、xz。不是或坏了返回 null */
export async function gunzip(s: string): Promise<string | null> {
  const raw = Object.values(MAGIC).find((m) => m && s.startsWith(m)) ? s.slice(s.indexOf('\x1f\x8b')) : s
  if (!raw.startsWith('\x1f\x8b')) return null
  try {
    return fromBytes(await run(Uint8Array.from(raw, (c) => c.charCodeAt(0)), new DecompressionStream('gzip')))
  } catch {
    return null
  }
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
export const crc32 = (b: Uint8Array) => (b.reduce((c, x) => CRC[(c ^ x) & 255] ^ (c >>> 8), -1) ^ -1) >>> 0

export interface ZipEntry {
  name: string
  dir: boolean
  text: string
  mtime: Date
}
const le = (n: number, size: number) => String.fromCharCode(...Array.from({ length: size }, (_, i) => (n >>> (8 * i)) & 255))
const dos = (d: Date) => {
  const t = new Date(d.getTime() + 8 * 3600000)
  return le((t.getUTCHours() << 11) | (t.getUTCMinutes() << 5) | (t.getUTCSeconds() >> 1), 2) + le(((t.getUTCFullYear() - 1980) << 9) | ((t.getUTCMonth() + 1) << 5) | t.getUTCDate(), 2)
}

export async function zipPack(files: ZipEntry[]): Promise<{ data: string; ratio: number[] }> {
  let body = ''
  let index = ''
  const ratio: number[] = []
  for (const f of files) {
    const raw = f.dir ? new Uint8Array() : toBytes(f.text)
    const small = f.dir ? raw : await run(raw, new CompressionStream('deflate-raw'))
    const use = small.length < raw.length ? small : raw
    const name = latin(new TextEncoder().encode(f.name + (f.dir ? '/' : '')))
    const head = le(20, 2) + le(0x800, 2) + le(use === raw ? 0 : 8, 2) + dos(f.mtime) + le(crc32(raw), 4) + le(use.length, 4) + le(raw.length, 4) + le(name.length, 2) + le(0, 2)
    index += 'PK\x01\x02' + le(20, 2) + head + le(0, 2) + le(0, 2) + le(0, 2) + le(f.dir ? 16 : 0, 4) + le(body.length, 4) + name
    body += 'PK\x03\x04' + head + name + latin(use)
    ratio.push(raw.length ? Math.round((1 - use.length / raw.length) * 100) : 0)
  }
  return { data: body + index + 'PK\x05\x06' + le(0, 4) + le(files.length, 2) + le(files.length, 2) + le(index.length, 4) + le(body.length, 4) + le(0, 2), ratio }
}

export async function zipList(s: string): Promise<ZipEntry[] | null> {
  const end = s.lastIndexOf('PK\x05\x06')
  if (end < 0) return null
  const num = (at: number, n: number) => Array.from({ length: n }, (_, i) => s.charCodeAt(at + i) * 256 ** i).reduce((a, b) => a + b, 0)
  const out: ZipEntry[] = []
  let p = num(end + 16, 4)
  for (let i = num(end + 10, 2); i > 0; i--) {
    const [method, time, date, size, nameLen, extra, note, at] = [num(p + 10, 2), num(p + 12, 2), num(p + 14, 2), num(p + 20, 4), num(p + 28, 2), num(p + 30, 2), num(p + 32, 2), num(p + 42, 4)]
    const name = new TextDecoder().decode(Uint8Array.from(s.slice(p + 46, p + 46 + nameLen), (c) => c.charCodeAt(0)))
    const from = at + 30 + num(at + 26, 2) + num(at + 28, 2)
    const raw = Uint8Array.from(s.slice(from, from + size), (c) => c.charCodeAt(0))
    try {
      out.push({
        name: name.replace(/\/$/, ''), dir: name.endsWith('/'), text: fromBytes(method ? await run(raw, new DecompressionStream('deflate-raw')) : raw),
        mtime: new Date(Date.UTC((date >> 9) + 1980, ((date >> 5) & 15) - 1, date & 31, time >> 11, (time >> 5) & 63, (time & 31) * 2) - 8 * 3600000),
      })
    } catch {
      return null
    }
    p += 46 + nameLen + extra + note
  }
  return out
}
