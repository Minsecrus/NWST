/** 同步的 SHA-256。crypto.subtle 是异步的，解释器和指纹等不了 */
export function sha256(b: Uint8Array): Uint8Array {
  const K: number[] = []
  const H: number[] = []
  for (let n = 2; K.length < 64; n++) {
    let prime = true
    for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false
    if (!prime) continue
    const frac = (x: number) => ((x - Math.floor(x)) * 2 ** 32) | 0
    if (H.length < 8) H.push(frac(Math.sqrt(n)))
    K.push(frac(Math.cbrt(n)))
  }
  const buf = new Uint8Array(((b.length + 8) >> 6) * 64 + 64)
  buf.set(b)
  buf[b.length] = 0x80
  const v = new DataView(buf.buffer)
  v.setUint32(buf.length - 4, b.length * 8)
  const r = (x: number, n: number) => (x >>> n) | (x << (32 - n))
  const w = new Int32Array(64)
  for (let p = 0; p < buf.length; p += 64) {
    for (let i = 0; i < 16; i++) w[i] = v.getInt32(p + i * 4)
    for (let i = 16; i < 64; i++) w[i] = (w[i - 16] + (r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3)) + w[i - 7] + (r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10))) | 0
    let [a, c, d, e, f, g, h, k] = H
    for (let i = 0; i < 64; i++) {
      const t = (k + (r(f, 6) ^ r(f, 11) ^ r(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0
      const u = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0
      ;[k, h, g, f, e, d, c, a] = [h, g, f, (e + t) | 0, d, c, a, (t + u) | 0]
    }
    ;[a, c, d, e, f, g, h, k].forEach((x, i) => (H[i] = (H[i] + x) | 0))
  }
  const out = new DataView(new ArrayBuffer(32))
  H.forEach((x, i) => out.setInt32(i * 4, x))
  return new Uint8Array(out.buffer)
}
export const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
