/*
 * 帖子用纯文本写，格式：
 *
 *   # id 板块 标题
 *   @ 作者 2014-10-22 23:52
 *   正文……
 *
 *   @ 作者 23:55 >回复谁
 *   正文……
 *
 * 时间可以省略与上一楼相同的年或日期。">某人" 指向此人在本帖里最近的一楼，">楼主" 指向主楼。
 * “+ id” 接着写已有的一帖，后面的楼排在它原来的楼后面。
 * 主楼是 1 楼。正文里 [文字](地址) 是链接，{join} 是加群链接。
 */
export type Board = 'new' | 'gripe' | 'flea' | 'lost' | 'geek' | 'dust'

export interface Post {
  floor: number
  by: string
  /** 2014-10-22 23:52 */
  at: string
  to?: number
  text: string
}
export interface Thread {
  id: string
  board: Board
  title: string
  posts: Post[]
}

const HEAD = /^# (\S+) (new|gripe|flea|lost|geek|dust) (.+)$/
const POST = /^@ (\S+) (?:(?:(\d{4})-)?(\d\d-\d\d) )?(\d\d:\d\d)(?: >(\S+))?$/

export function parse(src: string, base: Thread[] = []): Thread[] {
  const out: Thread[] = []
  let t: Thread | undefined
  let year = ''
  let day = ''
  for (const line of src.split('\n')) {
    const h = HEAD.exec(line)
    if (h) {
      t = { id: h[1], board: h[2] as Board, title: h[3], posts: [] }
      out.push(t)
      continue
    }
    const more = /^\+ (\S+)$/.exec(line)
    if (more) {
      t = base.find((x) => x.id === more[1])
      if (!t) throw new Error('没有这一帖：' + more[1])
      continue
    }
    if (!t) continue
    const p = POST.exec(line)
    if (p) {
      year = p[2] ?? year
      day = p[3] ?? day
      const to = p[5] === '楼主' ? 1 : p[5] ? t.posts.findLast((x) => x.by === p[5])?.floor : undefined
      t.posts.push({ floor: t.posts.length + 1, by: p[1], at: `${year}-${day} ${p[4]}`, to, text: '' })
      continue
    }
    const last = t.posts.at(-1)
    if (last) last.text += line + '\n'
  }
  for (const t of [...base, ...out]) for (const p of t.posts) p.text = p.text.trim()
  return out
}
