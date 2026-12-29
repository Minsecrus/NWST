import { USERS } from './users'
import dust from './dust'
import more from './more'
import type { Board, Thread } from './parse'
import y2014 from './y2014'
import y2017 from './y2017'
import y2020 from './y2020'
import y2023 from './y2023'
import y2026 from './y2026'

export type { Board, Post, Thread } from './parse'
export { USERS }

export const BOARDS: [Board, string][] = [
  ['new', '新生问答'],
  ['gripe', '课程吐槽'],
  ['flea', '二手跳蚤'],
  ['lost', '失物招领'],
  ['geek', '极客茶座'],
  ['dust', '微尘校史'],
]

export const THREADS: Thread[] = [...y2014, ...y2017, ...y2020, ...y2023, ...y2026, ...dust, ...more]

/** 帖子编号随发帖时间递增 */
const HOUR = 3600_000
const serial = (at: string) => String(Math.floor(((Date.parse(at.replace(' ', 'T') + 'Z') - Date.UTC(2012, 8, 1)) / HOUR) * 0.73))
const bySlug = new Map(THREADS.map((t) => [t.id, t]))
const byNo = new Map(THREADS.map((t) => [serial(t.posts[0].at), t]))

export const noOf = (t: Thread) => serial(t.posts[0].at)
/** 编号或内部代号都认 */
export const findThread = (id: string) => byNo.get(id) ?? bySlug.get(id)
