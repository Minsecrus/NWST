export type Rgb = [number, number, number]

/** #abc、#aabbcc、aabbcc、rgb(1, 2, 3) */
export function parseColor(text: string): Rgb | null {
  const s = text.trim().toLowerCase()
  const h = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s)
  if (h) {
    const x = h[1].length === 3 ? [...h[1]].map((c) => c + c).join('') : h[1]
    return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)) as Rgb
  }
  const r = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*[\d.]+%?\s*)?\)$/.exec(s)
  const v = r?.slice(1, 4).map(Number)
  return v?.every((n) => n <= 255) ? (v as Rgb) : null
}
export const hex = (c: Rgb) => '#' + c.map((n) => Math.round(n).toString(16).padStart(2, '0')).join('')
const lin = (n: number) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)
export const luminance = ([r, g, b]: Rgb) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
/** WCAG 2 的对比度，1 到 21 */
export function contrast(a: Rgb, b: Rgb) {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** 往黑或往白调，刚好够 want 就停。两头都不够返回 null */
export function nudge(fg: Rgb, bg: Rgb, want: number): Rgb | null {
  let best: Rgb | null = null
  for (const end of [[0, 0, 0], [255, 255, 255]] as Rgb[])
    for (let i = 0; i <= 100; i++) {
      const c = fg.map((n, k) => Math.round(n + ((end[k] - n) * i) / 100)) as Rgb
      if (contrast(c, bg) < want) continue
      const far = (x: Rgb) => x.reduce((s, n, k) => s + Math.abs(n - fg[k]), 0)
      if (!best || far(c) < far(best)) best = c
      break
    }
  return best
}
