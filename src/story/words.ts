import { cellAt, GRID, SURVEY } from '@/kernel/facts'

/** 全角转半角，去掉首尾空白 */
export const half = (s: string) => s.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/　/g, ' ').trim()

const HAN: Record<string, number> = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
const han = (s: string) => (/^\d+$/.test(s) ? +s : s.length === 1 ? HAN[s] : s.startsWith('十') ? 10 + (HAN[s[1]] ?? 0) : NaN)

/**
 * 从一句话里认出总平图格号，认不出返回 null。
 * 能认：M04、m-4、GRID-M04、M列04行、M，4、4M、M 四、坐标 252 71
 */
export function cellIn(input: string): string | null {
  const s = half(input).toUpperCase()
  // 会话种子、旧单位代号、课号里也有字母加数字，不能当格号
  if (/0114|7\s*C\s*[38]\s*E|D\s*04|CS\s*\d/.test(s)) return null
  const ok = (col: string, row: number) => (row >= 1 && row <= GRID.rows ? col + String(row).padStart(2, '0') : null)
  const a = /(?<![A-Z])(?:GRID[\s-]*)?([A-T])\s*(?:列|,|、|，)?\s*(?:第\s*)?[\s\-—_]*(\d{1,2}|[一二三四五六七八九十]{1,2})(?!\d)/.exec(s)
  if (a) return ok(a[1], han(a[2]))
  const b = /^\D{0,4}(\d{1,2})\s*(?:行)?\s*([A-T])(?![A-Z])\s*列?\D{0,3}$/.exec(s)
  if (b) return ok(b[2], +b[1])
  const c = /(\d{2,3})\s*[,，、\s]\s*(\d{1,3})(?!\d)/.exec(s)
  if (c && +c[1] < GRID.cols * GRID.size && +c[2] < GRID.rows * GRID.size) return cellAt(+c[1], +c[2])
  return null
}
export const CELL = SURVEY.cell

/** 对、嗯、没错 */
export const isYes = (s: string) => /^(对|嗯|是|没错|正确|就是|好|行|可以|ok|yes|确定|一样)[的了呀啊吧]*[。.!！~～]*$/i.test(half(s))

/** 到了、我来了、可以下去了。带“先别”“等等”的不算 */
export const isHere = (input: string) => {
  const s = half(input)
  if (/别|不|没|等等|等一?下|再查|晚点|还差/.test(s)) return false
  return /到(了|啦|咯|达)|来(了|啦)|在(了|门口|亭)|出发|走吧|下去?(吧|了)|下来|开始吧|^到$|here|arrived/i.test(s)
}
