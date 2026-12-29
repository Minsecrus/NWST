import { T } from '@/kernel/clock'
import type { PersonId, Shot } from '@/kernel/types'
import { act, of, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { friendship } from './friends'

declare module '@/world/ledger' {
  interface ActMap {
    'chat.post': { text: string; shot?: Shot }
    'chat.unpost': { post: string }
    'chat.like': { post: string; on: boolean }
    'chat.comment': { post: string; text: string; to?: PersonId }
  }
}
export interface Comment {
  by: PersonId
  text: string
  at: number
  to?: PersonId
}
export interface Moment {
  id: string
  by: PersonId
  at: number
  text: string
  scene?: string
  shot?: Shot
  likes: PersonId[]
  comments: Comment[]
}
type Raw = Omit<Moment, 'id' | 'likes' | 'comments'> & { likes?: PersonId[]; comments?: Comment[]; when?(w: World): unknown }
const at = clockOf
const says = (by: PersonId, when: string, text: string, to?: PersonId): Comment => ({ by, at: at(when), text, ...(to ? { to } : {}) })

const RAW: Raw[] = [
  { by: 'mingche', at: at('2026-08-22 16:20'), text: '到了。比我想的热，六楼没电梯' },
  { by: 'counselor', at: at('2026-08-23 08:05'), text: '今年的新生比去年多 41 个，名单打印出来有点厚。大家好，我是方晓岚。', likes: ['mingche', 'office'] },
  { by: 'mingche', at: at('2026-09-05 19:40'), text: '军训结束。晒成两截了，袖子以上是我，以下是别人' },
  { by: 'shennian', at: at('2026-09-07 12:15'), text: '第一节课没有点名。' },
  { by: 'counselor', at: at('2026-09-10 21:30'), text: '收到一张没署名的贺卡，字很丑，谢谢。', likes: ['office', 'mingche'], comments: [says('office', '2026-09-10 21:52', '我也收到了，同一支笔')] },
  { by: 'mingche', at: at('2026-09-12 17:05'), text: '两百块收了辆二手自行车。链条响，刹车也响，但是能骑', comments: [says('counselor', '2026-09-12 17:30', '先去修刹车'), says('mingche', '2026-09-12 17:31', '收到', 'counselor')] },
  { by: 'office', at: at('2026-09-15 17:35'), text: '第二轮选课延长到 27 号。已经有人来问第三轮了。', likes: ['counselor'] },
  { by: 'mingche', at: at('2026-09-19 12:20'), text: '停水，食堂一楼排到门口，我前面那个人买了十一个馒头' },
  { by: 'shennian', at: at('2026-09-20 23:48'), text: '第 7 题有更短的证法。' },
  { by: '郭宇航', at: at('2026-09-08 08:20'), text: '3B。我在 3A。它们隔着一堵墙，我听见老师点名了' },
  { by: '郭宇航', at: at('2026-09-19 22:05'), text: '操场第一圈：我可以。第二圈：我不可以', likes: ['mingche'] },
  { by: '林可欣', at: at('2026-09-13 18:30'), text: '西区食堂的糖醋里脊，值得走二十分钟', comments: [says('韦立', '2026-09-13 18:41', '骑车六分钟'), says('林可欣', '2026-09-13 18:42', '你有车了不起', '韦立')] },
  { by: '林可欣', at: T(2, '12:10'), text: '排到第三个的时候鲜肉月饼卖完了。第三个。' },
  { by: '钟琳', at: at('2026-09-20 21:15'), text: '返程票抢到了，27 号下午三点。' },
  { by: '韦立', at: at('2026-09-16 23:50'), text: '显然是中文里最长的两个字。' },
  { by: 'qinghe', at: at('2026-09-18 12:10'), text: '东图四楼靠窗那个位置光线真好～' },
  { by: 'mingche', at: T(2, '18:45'), text: '两块钱。停了两分钟，扣我两块钱', when: (w) => w.flags.plate },
  { by: 'counselor', at: T(3, '17:20'), text: '离校登记还差 63 个没回。我知道你们看见了。', likes: ['office'] },
  { by: 'mingche', at: T(4, '21:08'), text: '月亮是真的大', when: (w) => w.flags.done, comments: [{ by: 'shennian', at: T(4, '21:08'), text: '汤凉了。' }] },
]
// 从九月四号起，每天零点三十分，一分不差
for (let d = 4; d <= 24; d++) RAW.push({ by: 'qinghe', at: at(`2026-09-${String(d).padStart(2, '0')} 00:30`), text: '晚安～' })

/** 加了好友才看得到 */
function visible(by: PersonId, w: World) {
  if (by === 'qinghe') return !!w.flags.joined && w.flags.ending !== 'HALT'
  if (by === 'mingche') return !!w.flags.joined
  if (by === 'shennian') return !!w.flags.nian
  return ['me', 'counselor', 'office'].includes(by) || friendship(w, by) === 'friend'
}

/** 朋友们看见玩家发的东西会怎么说。过几分钟才看见 */
function react(id: string, text: string, when: number, w: World): { likes: PersonId[]; comments: Comment[] } {
  const comments: Comment[] = []
  const likes: PersonId[] = []
  const say = (by: PersonId, mins: number, t: string) => visible(by, w) && comments.push({ by, at: when + mins, text: t })
  const n = [...id].reduce((a, c) => a + c.charCodeAt(0), 0)
  if (/4102|CS1000|那节课|退课|多了一节/i.test(text)) {
    say('mingche', 3, '删了吧，别让方老师看见')
    say('counselor', 40, '这门课教务有回复了吗？')
  } else if (/作业|数分|力学|不会|题/.test(text)) {
    say('mingche', 4, ['同', '我第三题写了两页，最后得 0', '借我看看（不是抄）'][n % 3])
    say('shennian', 9, '哪一题。')
  } else if (/饿|吃|食堂|月饼|饭/.test(text)) say('mingche', 3, ['东区还是西区', '给我带一份', '二楼最左边那个窗口'][n % 3])
  else if (/累|困|难受|想家|烦|睡不着/.test(text)) {
    say('mingche', 5, '走啊，下楼转一圈')
    say('counselor', 25, '早点休息。明天有空来我办公室坐坐。')
  } else if (/月亮|天气|雨|热|风|日落|照片/.test(text)) likes.push('shennian')
  else if (n % 3 === 0) say('mingche', 6, '？')
  if (n % 4 !== 1) likes.push('mingche')
  // 她从不点赞，只会说这一句
  say('qinghe', 2, '你在外面吗？早点回来～')
  return { likes: likes.filter((x) => visible(x, w) && w.clock >= when + 4), comments }
}

/** 此刻看得到的动态，新的在前 */
export function moments(w: World): Moment[] {
  const gone = new Set(of(w, 'chat.unpost').map((a) => a.post))
  const theirs: Moment[] = RAW.filter((r) => r.at <= w.clock && visible(r.by, w) && (!r.when || r.when(w))).map((r) => ({
    id: `${r.by}.${r.at}`, by: r.by, at: r.at, text: r.text, scene: r.scene, likes: r.likes ?? [], comments: r.comments ?? [],
  }))
  const mine: Moment[] = of(w, 'chat.post').filter((a) => !gone.has(a.id)).map((a) => ({ id: a.id, by: 'me', at: a.at, text: a.text, shot: a.shot, ...react(a.id, a.text, a.at, w) }))
  const said = of(w, 'chat.comment')
  return [...theirs, ...mine]
    .map((m) => {
      const like = of(w, 'chat.like').findLast((a) => a.post === m.id)
      const my = said.filter((a) => a.post === m.id).map((a): Comment => ({ by: 'me', at: a.at, text: a.text, to: a.to }))
      const back = my.flatMap((c, i): Comment[] => (i ? [] : answer(m, c)))
      return {
        ...m,
        likes: [...m.likes.filter((x) => visible(x, w)), ...(like?.on ? ['me'] : [])],
        comments: [...m.comments, ...my, ...back].filter((c) => c.at <= w.clock && visible(c.by, w)).sort((a, b) => a.at - b.at),
      }
    })
    .sort((a, b) => b.at - a.at)
}
/** 在别人的动态下面评论，本人会接一句 */
function answer(m: Moment, c: Comment): Comment[] {
  if (m.by === 'me') return []
  const re = (text: string, mins: number): Comment[] => [{ by: m.by, at: c.at + mins, text, to: 'me' }]
  if (m.by === 'qinghe') return re(/晚安/.test(m.text) ? (/为什么|怎么|每天|几点|定时/.test(c.text) ? '习惯啦～' : '晚安～') : '下次你也来坐坐，出来的时候跟我说一声', 0)
  if (m.by === 'mingche') return re(/两块/.test(m.text) ? '别提了' : /车/.test(m.text) ? '刹车修了，现在只有链条响' : '哈哈', 3)
  if (m.by === 'shennian') return re(/第 7 题/.test(m.text) ? '先证有界，再用单调。两行。' : '嗯。', 6)
  if (m.by === 'counselor') return re('有事随时找我。', 12)
  return []
}

export const post = (text: string, shot?: Shot) => act('chat.post', { text, ...(shot ? { shot } : {}) })
/** 上次看动态以后有没有新的 */
export const fresh = (w: World) => moments(w).filter((m) => m.by !== 'me' && m.at > ((w.flags['dm:moments'] as number) ?? T(1, '09:40'))).length
