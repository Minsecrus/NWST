/*
 * 二维码，按 ISO/IEC 18004。只用字节模式，中文按 UTF-8 存，手机都认。
 * 纠错码块的划分查表，其余（对齐图形的位置、容量）都能算出来。
 */
export type Level = 'L' | 'M' | 'Q' | 'H'
const LEVELS: Record<Level, { bits: number; per: number[]; blocks: number[] }> = {
  // 每块纠错字数、块数，下标是版本号减一
  L: { bits: 1, per: [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25] },
  M: { bits: 0, per: [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28], blocks: [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49] },
  Q: { bits: 3, per: [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68] },
  H: { bits: 2, per: [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30], blocks: [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81] },
}

/** 这个版本除去定位、对齐、时序等图形，还剩多少个字节可放 */
function room(v: number) {
  let n = (16 * v + 128) * v + 64
  if (v >= 2) {
    const a = Math.floor(v / 7) + 2
    n -= (25 * a - 10) * a - 55
    if (v >= 7) n -= 36
  }
  return Math.floor(n / 8)
}
const usable = (v: number, l: Level) => room(v) - LEVELS[l].per[v - 1] * LEVELS[l].blocks[v - 1]
/** 最多放多少字节的内容 */
export const capacity = (l: Level) => usable(40, l) - 3

/** 对齐图形的中心在哪几行（列） */
export function align(v: number): number[] {
  if (v === 1) return []
  const k = Math.floor(v / 7) + 2
  const step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (k * 2 - 2)) * 2
  return [6, ...Array.from({ length: k - 1 }, (_, i) => v * 4 + 10 - i * step).reverse()]
}

// GF(256)，模 x^8 + x^4 + x^3 + x^2 + 1
const EXP: number[] = []
const LOG: number[] = []
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = x
  LOG[x] = i
  x = (x << 1) ^ (x & 0x80 ? 0x11d : 0)
}
const mul = (a: number, b: number) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0)
function reedSolomon(data: number[], n: number): number[] {
  let gen = [1]
  for (let i = 0; i < n; i++) {
    const next = Array<number>(gen.length + 1).fill(0)
    gen.forEach((g, k) => {
      next[k] ^= g
      next[k + 1] ^= mul(g, EXP[i])
    })
    gen = next
  }
  const rem = Array<number>(n).fill(0)
  for (const b of data) {
    const f = b ^ rem.shift()!
    rem.push(0)
    for (let i = 0; i < n; i++) rem[i] ^= mul(gen[i + 1], f)
  }
  return rem
}

const MASKS: ((r: number, c: number) => boolean)[] = [
  (r, c) => (r + c) % 2 === 0,
  (r) => r % 2 === 0,
  (_, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
  (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
  (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
]

export interface Qr {
  size: number
  version: number
  cells: boolean[][]
}
/** 放不下返回 null */
export function qr(text: string, level: Level): Qr | null {
  const bytes = [...new TextEncoder().encode(text)]
  let v = 1
  const need = (n: number) => 4 + (n < 10 ? 8 : 16) + bytes.length * 8
  while (v <= 40 && need(v) > usable(v, level) * 8) v++
  if (v > 40) return null

  // 数据：模式 4 位、长度、内容、结尾，补到装满
  const bits: number[] = []
  const put = (x: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1)
  }
  put(4, 4)
  put(bytes.length, v < 10 ? 8 : 16)
  for (const b of bytes) put(b, 8)
  const cap = usable(v, level) * 8
  put(0, Math.min(4, cap - bits.length))
  put(0, (8 - (bits.length % 8)) % 8)
  for (let pad = 0xec; bits.length < cap; pad ^= 0xec ^ 0x11) put(pad, 8)
  const data = Array.from({ length: cap / 8 }, (_, i) => bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0))

  // 分块，各算各的纠错码，再一列一列交错排
  const { per, blocks } = LEVELS[level]
  const [ecc, count, total] = [per[v - 1], blocks[v - 1], room(v)]
  const short = count - (total % count)
  const len = Math.floor(total / count) - ecc
  const parts: { d: number[]; e: number[] }[] = []
  for (let i = 0, k = 0; i < count; i++) {
    const d = data.slice(k, (k += len + (i < short ? 0 : 1)))
    parts.push({ d, e: reedSolomon(d, ecc) })
  }
  const code: number[] = []
  for (let i = 0; i <= len; i++) for (const p of parts) if (i < p.d.length) code.push(p.d[i])
  for (let i = 0; i < ecc; i++) for (const p of parts) code.push(p.e[i])

  // 画固定图形
  const n = v * 4 + 17
  const cells = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const fixed = Array.from({ length: n }, () => Array<boolean>(n).fill(false))
  const set = (r: number, c: number, on: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return
    cells[r][c] = on
    fixed[r][c] = true
  }
  for (let i = 0; i < n; i++) {
    set(6, i, i % 2 === 0)
    set(i, 6, i % 2 === 0)
  }
  for (const [r, c] of [[3, 3], [3, n - 4], [n - 4, 3]])
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const d = Math.max(Math.abs(x), Math.abs(y))
        set(r + y, c + x, d !== 2 && d !== 4)
      }
  if (v > 1) {
    const at = align(v)
    const k = at.length
    at.forEach((r, i) => at.forEach((c, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === k - 1) || (i === k - 1 && j === 0)) return
      for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) set(r + y, c + x, Math.max(Math.abs(x), Math.abs(y)) !== 1)
    }))
  }
  const format = (mask: number) => {
    const d = (LEVELS[level].bits << 3) | mask
    let rem = d
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >> 9) * 0x537)
    const f = ((d << 10) | rem) ^ 0x5412
    const bit = (i: number) => ((f >> i) & 1) === 1
    for (let i = 0; i <= 5; i++) set(i, 8, bit(i))
    set(7, 8, bit(6))
    set(8, 8, bit(7))
    set(8, 7, bit(8))
    for (let i = 9; i < 15; i++) set(8, 14 - i, bit(i))
    for (let i = 0; i < 8; i++) set(8, n - 1 - i, bit(i))
    for (let i = 8; i < 15; i++) set(n - 15 + i, 8, bit(i))
    set(n - 8, 8, true)
  }
  format(0)
  if (v >= 7) {
    let rem = v
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >> 11) * 0x1f25)
    const f = (v << 12) | rem
    for (let i = 0; i < 18; i++) {
      const [a, b] = [n - 11 + (i % 3), Math.floor(i / 3)]
      set(a, b, ((f >> i) & 1) === 1)
      set(b, a, ((f >> i) & 1) === 1)
    }
  }

  // 从右下角起两列两列蛇形填数据
  let i = 0
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const c = right - j
        const r = ((right + 1) & 2) === 0 ? n - 1 - k : k
        if (!fixed[r][c] && i < code.length * 8) {
          cells[r][c] = ((code[i >> 3] >> (7 - (i & 7))) & 1) === 1
          i++
        }
      }
  }
  // 八种掩码里挑最好认的一种
  const flip = (m: number) => {
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!fixed[r][c] && MASKS[m](r, c)) cells[r][c] = !cells[r][c]
  }
  let best = 0
  let low = Infinity
  for (let m = 0; m < 8; m++) {
    flip(m)
    format(m)
    const p = penalty(cells)
    if (p < low) [best, low] = [m, p]
    flip(m)
  }
  flip(best)
  format(best)
  return { size: n, version: v, cells }
}

/** 四条扣分规则：连成一条、连成一块、像定位图形、黑白不匀 */
function penalty(q: boolean[][]): number {
  const n = q.length
  let p = 0
  for (const at of [(a: number, b: number) => q[a][b], (a: number, b: number) => q[b][a]])
    for (let a = 0; a < n; a++) {
      let run = 1
      let line = at(a, 0) ? '1' : '0'
      for (let b = 1; b < n; b++) {
        line += at(a, b) ? '1' : '0'
        if (at(a, b) === at(a, b - 1)) {
          run++
          if (run === 5) p += 3
          else if (run > 5) p++
        } else run = 1
      }
      for (const pat of ['10111010000', '00001011101']) for (let k = line.indexOf(pat); k >= 0; k = line.indexOf(pat, k + 1)) p += 40
    }
  let dark = 0
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) {
      if (q[r][c]) dark++
      if (r + 1 < n && c + 1 < n && q[r][c] === q[r][c + 1] && q[r][c] === q[r + 1][c] && q[r][c] === q[r + 1][c + 1]) p += 3
    }
  return p + Math.floor(Math.abs((dark * 20) / (n * n) - 10)) * 10
}

/** 四周留四格白边，少了扫不出来 */
export function svg(q: Qr, dark = '#000000', light = '#ffffff'): string {
  const n = q.size + 8
  const d = q.cells.map((row, r) => row.map((on, c) => (on ? `M${c + 4} ${r + 4}h1v1h-1z` : '')).join('')).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>\n`
}
