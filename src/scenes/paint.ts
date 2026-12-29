// 贴图用的二维小工具：画布、随机数、系统字体栈、手写笔画。

export const SONG = 'SimSun, "宋体", "Songti SC", STSong, "Noto Serif SC", "Noto Serif CJK SC", serif'
export const HEI = 'SimHei, "黑体", "Heiti SC", "Noto Sans SC", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif'

/** 贴图默认走 CPU 光栅化：几万个小笔触交给显卡反而会把它拖垮。live 用于每帧重画的画布。 */
export function canvas(w: number, h: number, live = false): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d', { willReadFrequently: !live })!]
}

export function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 每个字在 100×100 的格子里按笔顺写，一笔一串坐标
const GLYPH: Record<string, string> = {
  若: '12,22 88,18|34,8 36,32|64,6 60,32|10,48 92,42|52,32 44,50 30,70 10,86|36,62 39,92|36,63 76,59 72,90|39,89 74,87',
  观: '8,26 40,22 34,48 8,84|12,40 26,58 44,80|54,16 55,58|54,17 88,13 87,56|71,26 69,54 58,76 40,92|72,60 72,82 80,90 94,86 95,74',
  测: '10,16 20,26|5,40 15,48|6,86 22,62|32,18 32,66|32,18 56,15 56,64|44,28 43,56 28,88|46,64 58,82|70,22 70,62|88,8 88,86 78,80',
  者: '24,20 70,16|46,4 46,36|6,40 94,35|78,10 56,38 10,72|36,56 37,94|36,57 74,54 73,92|38,73 72,71|38,91 72,89',
  自: '52,2 40,18|24,22 25,92|24,23 76,19 76,92|26,44 74,42|26,66 74,64|26,89 75,87',
  己: '20,18 76,14 74,44|24,47 74,43|24,47 22,78 32,88 80,86 84,68',
  也: '8,44 50,32 84,24 82,60 70,58|52,6 50,64|28,20 26,74 38,88 86,84 90,68',
  在: '8,28 90,22|48,4 38,36 8,66|26,50 26,94|44,54 84,50|64,34 64,86|38,89 94,85',
  回: '14,14 16,92|14,15 86,11 85,92|36,38 37,66|36,38 64,36 63,64|37,65 63,63|16,89 85,87',
  路: '10,12 12,38|10,13 38,10 36,36|12,37 36,35|26,38 26,82|27,58 42,56|11,54 12,84|6,90 46,78|64,4 50,34|62,20 86,16 70,42 44,62|56,28 74,46 96,60|56,64 58,94|56,65 84,62 82,92|58,92 82,90',
  里: '22,8 24,54|22,9 78,6 77,52|24,30 76,28|24,52 76,50|50,8 50,90|24,71 76,69|6,93 94,90',
  '？': '24,24 34,8 60,6 74,24 62,42 48,54 47,68|47,88 48,92',
  第: '26,2 10,22|20,13 44,11|30,15 36,24|62,2 50,20|58,12 88,9|70,14 76,24|20,34 76,30 74,48|22,50 74,47|22,50 18,68 82,64 78,90 66,84|50,30 49,98|48,68 30,84 8,94',
  一: '8,54 50,50 94,48',
  课: '14,10 24,20|4,40 24,36 23,80 38,66|46,12 47,48|46,13 84,10 83,46|47,29 82,27|47,47 82,45|36,62 96,58|65,11 65,96|64,62 52,78 36,90|66,62 80,78 97,88',
  '：': '22,42 24,46|22,76 24,80',
  屏: '18,14 82,10 80,30|20,31 80,28|18,14 18,50 4,92|38,38 46,48|70,34 62,48|32,56 84,53|24,74 94,70|44,55 42,76 28,96|68,54 68,98',
  幕: '10,14 90,10|34,3 35,22|64,2 62,22|32,28 33,52|32,28 68,26 67,50|33,39 67,38|33,51 67,50|8,62 94,58|48,52 36,70 8,84|54,60 72,74 94,82|30,78 30,94|30,78 70,76 69,92 62,88|50,68 50,100',
  上: '48,8 48,86|50,44 80,40|8,90 94,86',
  的: '28,4 18,22|10,24 11,82|10,25 42,22 41,80|11,51 41,49|12,80 41,78|64,4 58,26 46,46|60,26 90,22 88,70 82,90 70,82|62,46 72,60',
  '，': '20,80 28,84 22,98',
  先: '30,8 16,36|26,24 78,20|50,3 50,48|6,50 94,45|38,50 34,74 10,94|60,48 59,80 68,89 90,86 92,72',
  别: '12,10 14,36|12,11 48,8 46,34|14,35 46,33|8,52 48,48 44,88 34,82|28,38 24,66 4,92|68,18 68,64|90,4 90,90 78,82',
  信: '26,4 18,28 2,50|18,32 18,96|58,2 64,12|34,24 94,20|44,38 84,36|44,52 84,50|44,66 46,94|44,67 82,64 80,92|46,92 80,90',
  '。': '24,82 16,86 18,94 28,94 30,86 23,82',
}

type P = [number, number]
/** 折线转成带圆角的密集点列 */
function smooth(ps: P[], step: number): P[] {
  const out: P[] = []
  const seg = (a: P, b: P) => {
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / step))
    for (let i = 0; i < n; i++) out.push([a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n])
  }
  let cur = ps[0]
  for (let i = 1; i < ps.length - 1; i++) {
    const [a, b, c] = [ps[i - 1], ps[i], ps[i + 1]]
    const r = (p: P, q: P, sharp: number): P => [p[0] + (q[0] - p[0]) * sharp, p[1] + (q[1] - p[1]) * sharp]
    const p1 = r(b, a, 0.32)
    const p2 = r(b, c, 0.32)
    seg(cur, p1)
    const n = Math.max(2, Math.round((Math.hypot(b[0] - p1[0], b[1] - p1[1]) + Math.hypot(p2[0] - b[0], p2[1] - b[1])) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      const u = 1 - t
      out.push([u * u * p1[0] + 2 * u * t * b[0] + t * t * p2[0], u * u * p1[1] + 2 * u * t * b[1] + t * t * p2[1]])
    }
    cur = p2
  }
  seg(cur, ps[ps.length - 1])
  out.push(ps[ps.length - 1])
  return out
}

/** 一笔一笔写。dab 在每个落点画一小下，press 为 0–1 的笔压。 */
export function hand(
  text: string,
  o: { x: number; y: number; size: number; gap?: number; seed: number; wild?: number; slope?: number },
  dab: (x: number, y: number, press: number, r: () => number) => void,
) {
  const r = rng(o.seed)
  const wild = o.wild ?? 1
  let x = o.x
  let y = o.y
  for (const ch of text) {
    const g = GLYPH[ch]
    if (!g) {
      x += o.size * 0.6
      continue
    }
    const s = (o.size / 100) * (0.94 + r() * 0.12 * wild)
    const rot = (r() - 0.5) * 0.09 * wild
    const shear = -0.05 + (r() - 0.5) * 0.08 * wild
    const dy = (r() - 0.5) * o.size * 0.08 * wild
    for (const st of g.split('|')) {
      const jx = (r() - 0.5) * 3 * wild
      const jy = (r() - 0.5) * 3 * wild
      const ps = st.split(' ').map((p) => {
        const [a, b] = p.split(',').map(Number)
        const u = a - 50 + jx + (r() - 0.5) * 4 * wild
        const v = b - 50 + jy + (r() - 0.5) * 4 * wild
        const w = u - v * shear
        return [x + o.size / 2 + (w * Math.cos(rot) - v * Math.sin(rot)) * s, y + o.size / 2 + dy + (w * Math.sin(rot) + v * Math.cos(rot)) * s] as P
      })
      // 一笔中间微微带弧
      if (ps.length === 2) {
        const [a, b] = ps
        const k = (r() - 0.35) * 0.05 * wild
        ps.splice(1, 0, [(a[0] + b[0]) / 2 - (b[1] - a[1]) * k, (a[1] + b[1]) / 2 + (b[0] - a[0]) * k])
      }
      const pts = smooth(ps, Math.max(0.35, o.size / 160))
      const heavy = 0.75 + r() * 0.25
      pts.forEach(([px, py], i) => {
        const t = i / Math.max(1, pts.length - 1)
        const press = heavy * Math.min(1, 0.7 + t * 6) * (1 - 0.55 * Math.max(0, (t - 0.72) / 0.28) ** 1.5)
        dab(px, py, press, r)
      })
    }
    const punct = '，。：'.includes(ch)
    x += o.size * (punct ? 0.62 : 1) + (o.gap ?? 0)
    y += o.slope ?? 0
  }
}
