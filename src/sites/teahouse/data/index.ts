import { USERS } from './users'
import dust from './dust'
import more from './more'
import type { Board, Thread } from './parse'
import { parse } from './parse'
import week from './week'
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

const old: Thread[] = [...y2014, ...y2017, ...y2020, ...y2023, ...y2026, ...dust, ...more]
/** week 里既有这一周的新帖，也有旧帖底下的新回复 */
export const THREADS: Thread[] = [...old, ...parse(week, old)]

/** 版主挑过的 */
export const PRIME = new Set(['migong', 'hongheibang24', 'sifang15', 'chazuo23', 'bainian18', 'jiaocai22', 'wugui22', 'baokao24', 'zhalei19', 'jumao', 'yaoshi', 'biye22', 'zuihouyike26', 'fengxiao22', 'wutong19', 'shiyou16', 'ayi21'])

/** 帖子编号随发帖时间递增，挨得太近撞了号就往后挪一个 */
const HOUR = 3600_000
const EPOCH = Date.UTC(2012, 8, 1)
const serial = (ms: number) => Math.floor(((ms - EPOCH) / HOUR) * 0.73)
const bySlug = new Map(THREADS.map((t) => [t.id, t]))
const byNo = new Map<string, Thread>()
const nos = new Map<Thread, string>()
for (const t of [...THREADS].sort((a, b) => (a.posts[0].at < b.posts[0].at ? -1 : 1))) {
  let n = serial(Date.parse(t.posts[0].at.replace(' ', 'T') + 'Z'))
  while (byNo.has(String(n))) n++
  byNo.set(String(n), t)
  nos.set(t, String(n))
}
export const noOf = (t: Thread) => nos.get(t)!
/** 游戏时钟的这一刻发的帖，大概是多少号 */
export const serialAt = (clock: number) => serial(Date.UTC(2026, 8, 21) + clock * 60000)
/** 编号或内部代号都认 */
export const findThread = (id: string) => byNo.get(id) ?? bySlug.get(id)
