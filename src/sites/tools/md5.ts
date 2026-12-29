const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21]
const K = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) | 0)

/** 浏览器自带的加密接口不给算 MD5，只好自己写一份 */
export function md5(data: Uint8Array): string {
  const n = (((data.length + 8) >> 6) + 1) * 64
  const buf = new Uint8Array(n)
  buf.set(data)
  buf[data.length] = 0x80
  const v = new DataView(buf.buffer)
  v.setUint32(n - 8, (data.length * 8) >>> 0, true)
  v.setUint32(n - 4, Math.floor(data.length / 2 ** 29), true)
  let [a, b, c, d] = [0x67452301, 0xefcdab89 | 0, 0x98badcfe | 0, 0x10325476]
  for (let off = 0; off < n; off += 64) {
    const [a0, b0, c0, d0] = [a, b, c, d]
    for (let i = 0; i < 64; i++) {
      const r = i >> 4
      const f = [(b & c) | (~b & d), (d & b) | (~d & c), b ^ c ^ d, c ^ (b | ~d)][r]
      const g = [i, 5 * i + 1, 3 * i + 5, 7 * i][r] & 15
      const x = (a + f + K[i] + v.getUint32(off + g * 4, true)) | 0
      const s = S[r * 4 + (i & 3)]
      ;[a, d, c, b] = [d, c, b, (b + ((x << s) | (x >>> (32 - s)))) | 0]
    }
    a = (a + a0) | 0
    b = (b + b0) | 0
    c = (c + c0) | 0
    d = (d + d0) | 0
  }
  const out = new DataView(new ArrayBuffer(16))
  ;[a, b, c, d].forEach((x, i) => out.setInt32(i * 4, x, true))
  return [...new Uint8Array(out.buffer)].map((x) => x.toString(16).padStart(2, '0')).join('')
}
