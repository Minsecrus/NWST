export type Width = 8 | 16 | 32 | 64

/** 十进制、0x、0b、0o，带下划线和空格的也认。放不进 w 位的返回说明 */
export function whole(text: string, w: Width): bigint | string {
  const s = text.trim().replace(/[\s_]/g, '').replace(/[−–]/g, '-').toLowerCase()
  if (!s) return ''
  const m = /^([-+]?)(0x[0-9a-f]+|0b[01]+|0o[0-7]+|\d+)$/.exec(s)
  if (!m) return /^[0-9a-f]+$/.test(s) ? '十六进制要写成 0x 开头' : '认不出。可以写 100、-37、0xff、0b1010'
  const v = BigInt(m[2]) * (m[1] === '-' ? -1n : 1n)
  const top = 1n << BigInt(w)
  if (v >= top || v < -(top >> 1n)) return `${w} 位放不下，有符号是 ${-(top >> 1n)} 到 ${(top >> 1n) - 1n}，无符号到 ${top - 1n}`
  return BigInt.asUintN(w, v)
}
export const signed = (v: bigint, w: Width) => BigInt.asIntN(w, v)
/** 四位一组 */
export const binary = (v: bigint, w: Width) => v.toString(2).padStart(w, '0').replace(/(?=(....)+$)/g, ' ').trim()
export const hexOf = (v: bigint, w: Width) => '0x' + v.toString(16).padStart(w / 4, '0')

export const OPS = ['+', '-', '*', '&', '|', '^', '<<', '>>', '>>>'] as const
export type Op = (typeof OPS)[number]
export interface Done {
  value: bigint
  /** 无符号看：最高位有没有进位或借位 */
  carry?: boolean
  /** 有符号看：装不装得下 */
  overflow?: boolean
  note?: string
}
export function run(op: Op, a: bigint, b: bigint, w: Width): Done {
  const cut = (v: bigint) => BigInt.asUintN(w, v)
  const [x, y] = [signed(a, w), signed(b, w)]
  const over = (v: bigint) => v !== BigInt.asIntN(w, v)
  switch (op) {
    case '+': return { value: cut(a + b), carry: a + b >= 1n << BigInt(w), overflow: over(x + y) }
    case '-': return { value: cut(a - b), carry: a < b, overflow: over(x - y) }
    case '*': return { value: cut(a * b), overflow: over(x * y) }
    case '&': return { value: a & b }
    case '|': return { value: a | b }
    case '^': return { value: a ^ b }
  }
  // x86 和多数机器只看位移量的低几位；C 里移过头是未定义行为
  const n = b & BigInt(w === 64 ? 63 : 31)
  const note = y < 0n || b >= BigInt(w) ? `C 里移动的位数是负数或者不小于 ${w}，结果没有规定，这里按 x86 只取低位，移了 ${n} 位` : undefined
  if (op === '<<') return { value: cut(a << n), note }
  if (op === '>>') return { value: cut(x >> n), note }
  return { value: a >> n, note }
}

/** 浮点数的三段 */
export function float(text: string, w: 32 | 64) {
  const v = Number(text.trim().replace(/[−–]/g, '-'))
  if (!text.trim() || (Number.isNaN(v) && !/^nan$/i.test(text.trim()))) return null
  const view = new DataView(new ArrayBuffer(8))
  if (w === 32) view.setFloat32(0, v)
  else view.setFloat64(0, v)
  const raw = w === 32 ? BigInt(view.getUint32(0)) : view.getBigUint64(0)
  const [eb, fb, bias] = w === 32 ? [8, 23, 127] : [11, 52, 1023]
  const bits = raw.toString(2).padStart(w, '0')
  const exp = parseInt(bits.slice(1, 1 + eb), 2)
  const frac = bits.slice(1 + eb)
  const kept = w === 32 ? view.getFloat32(0) : view.getFloat64(0)
  const kind = exp === (1 << eb) - 1 ? (frac.includes('1') ? 'NaN' : '无穷') : exp === 0 ? (frac.includes('1') ? '非规格化' : '零') : '规格化'
  return { bits: [bits[0], bits.slice(1, 1 + eb), frac] as const, exp, bias, fb, kept, hex: '0x' + raw.toString(16).padStart(w / 4, '0'), kind }
}
/** 双精度能写准的十进制，最多 60 位 */
export function exact(v: number): string {
  if (!Number.isFinite(v) || v === 0) return String(v)
  let s = v.toPrecision(60)
  if (s.includes('e')) return s.replace(/\.?0+e/, 'e')
  if (s.includes('.')) s = s.replace(/\.?0+$/, '')
  return s
}
