import { T } from '@/kernel/clock'
import { BOARD_LINE, GROUP_NO, LAB, LAB_SHEETS, MINGCHE, PLAYER, SHENNIAN } from '@/kernel/facts'
import { speed } from '@/kernel/runner'
import { game, uid, useGame, type Save } from '@/kernel/store'
import type { ChatId, Msg, QueueItem, Shot } from '@/kernel/types'
import { parts } from '@/world/parts'
import { beats as main } from './beats'
import { on } from './events'
import { hint, told } from './hints'
import { AGAIN, EVIDENCE, idle, replies, ROLL } from './replies'
import { flag, say, sys, pause } from './kit'

const old = (at: number, from: string, text: string): Msg => ({ id: uid(), from, at, text })
const plainShot = (title: string, url: string, lines: string[], at: number): Shot => ({ id: uid(), title, url, lines, at })

/** 开局：课表已经不对劲，辅导员和教秘已经各踢了一脚皮球 */
export function begin() {
  const g = game()
  const m = T(1, '08:52')
  g.set({
    started: true,
    clock: T(1, '09:40'),
    chatOpen: true,
    chat: 'office',
    chats: {
      ...g.chats,
      counselor: [
        old(m, 'me', '方老师好，我课表周四晚上多了一节 CS1000A.00，没有课名也没有老师，退不掉。'),
        old(m + 6, 'counselor', '是不是选课的时候点错了？'),
        old(m + 7, 'me', '我没选过，今天早上自己出现的。'),
        old(m + 15, 'counselor', '我这边看不到这门课。你问问教务的钱老师。'),
      ],
      office: [
        old(m + 18, 'me', '钱老师您好，想请您看一下我课表里的 CS1000A.00，是不是排错了？'),
        { id: uid(), from: 'me', at: m + 18, shot: plainShot('我的课表', 'jw.nwst.edu.cn/timetable', ['周四 11–12 节', 'CS1000A.00', '2.0 学分', '4102'], m + 18) },
        old(m + 39, 'office', '系统里没有这个课号。'),
        old(m + 40, 'office', '教室也不对，学校没有 4 开头的教室。'),
      ],
      square: [
        old(m - 30, '林可欣', '有人军训晒伤现在还在脱皮吗'),
        old(m - 28, '韦立', '+1 我像条蛇'),
        old(m - 21, '郭宇航', '今天早八 3B 到底怎么走，我站在 3A 二楼看见了 3C'),
        old(m - 20, '钟琳', '下到一楼重新上'),
        old(m - 4, '许清和', '三教第一周都会迷路的，慢慢就好啦'),
        old(m + 26, '郭宇航', '我出来了，谢谢，课也下了'),
      ],
    },
    queue: [...say('office', 'office', '你先把浏览器缓存清一下再看。')],
  })
}

export const groupCount = (s: Save, chat: ChatId) => {
  if (chat === 'three') return 3
  if (chat !== 'group') return 0
  if (s.flags.ending) return 3
  return s.flags.nian ? 4 : 3
}

function onSend(chat: ChatId, msg: Msg) {
  const s = game()
  s.tick()
  for (const r of replies) {
    if (!(Array.isArray(r.chat) ? r.chat.includes(chat) : r.chat === chat)) continue
    if (r.when && !r.when(s)) continue
    if (!r.match(msg, s)) continue
    s.enqueue(r.run(msg, s, chat))
    return
  }
  s.enqueue(idle(chat, msg, s))
}
export function sendText(chat: ChatId, text: string, quote?: Msg['quote']) {
  onSend(chat, game().push(chat, { from: 'me', text, ...(quote ? { quote } : {}) }))
}
export function sendFile(chat: ChatId, file: { name: string; text: string }) {
  onSend(chat, game().push(chat, { from: 'me', file }))
}
/** 撤回自己刚发的一条。别人已经看见了，就是看见了 */
export function recall(chat: ChatId, id: string) {
  const s = game()
  s.set({ chats: { ...s.chats, [chat]: s.chats[chat].map((m) => (m.id === id ? { id, at: m.at, from: 'me', gone: true } : m)) } })
  if (chat === 'group' && !s.flags['said:recall'] && !s.flags.ops) {
    s.flag('said:recall', true)
    s.enqueue(say('group', 'mingche', '撤回了啥'))
  }
}
export function sendShot(chat: ChatId, shot: Shot) {
  onSend(chat, game().push(chat, { from: 'me', shot }))
}

export function onCacheCleared() {
  const s = game()
  const n = ((s.flags.cache as number) ?? 0) + 1
  s.flag('cache', n)
  if (s.flags.joined && !s.flags['said:cache'] && !s.flags.ending && !s.flags.ops) s.enqueue([flag('said:cache'), pause(1500), ...say('group', 'mingche', '我也清了缓存。它还在，而且感觉加载更快了')])
}

const sheetShot = (who: { id: string }, sheet: (typeof LAB_SHEETS)[keyof typeof LAB_SHEETS]): Shot => ({
  id: uid(),
  title: '实验 0  你的接入配置',
  url: 'learn.nwst.edu.cn/course/CS1000A.00/lab0',
  at: game().clock,
  student: who.id,
  lines: [`主机\t${sheet.host}`, `端口\t${sheet.port}`, `VLAN\t${sheet.vlan}`, `会话种子\t${sheet.seed}`],
})
export const sheetB = () => sheetShot(MINGCHE, LAB_SHEETS.B)
export const sheetC = () => sheetShot(SHENNIAN, LAB_SHEETS.C)

/** 断网后玩家手里没有黑板报截屏时，由沈念补上 */
export const boardShot = (): Shot => ({
  id: uid(),
  title: '运维黑板报 2014-11-15',
  url: 'lug.nwst.edu.cn/servers-log/20141115-0110',
  at: game().clock,
  lines: [`${BOARD_LINE.at}  ${BOARD_LINE.who}`, BOARD_LINE.text],
  tag: 'board0110',
  file: BOARD_LINE.file,
})

on('teahouse:join', () => {
  const s = game()
  if (s.flags.joined) return s.openChat('group')
  s.flag('joined', true)
  s.push('group', { from: 'sys', text: `你加入了群聊（群号 ${GROUP_NO}）` })
  s.openChat('group')
  // 先在蓝鲸跟沈念搭过话的，她会回头来要群号
  if (s.flags['learn.asked']) onBoard('问到了吗？有群的话，群号发我。', 'learn.wanted')
})

interface Post {
  who: string
  text: string
  at: number
}
const onBoard = (text: string, mark: string) => {
  const s = game()
  const posts = (s.flags['learn.posts'] as Post[] | undefined) ?? []
  s.flag('learn.posts', [...posts, { who: SHENNIAN.name, text, at: s.clock }])
  s.flag(mark, true)
}

/** 沈念在讨论区接话。先回帖还是先进群都行；进群之后最多两句话，她一定会进来 */
function answerBoard(text: string) {
  setTimeout(() => {
    const { flags } = game()
    if (flags.nian) return
    if (!flags.joined) {
      if (!flags['learn.asked']) onBoard('你也有？除了我们还有谁？茶馆那边问过了吗。', 'learn.asked')
      else if (!flags['learn.sent']) onBoard('茶馆有人发帖问这个课号，你去搜一下。', 'learn.sent')
    } else if (/群|校聊|加|\d{6}/.test(text)) onBoard('加了。', 'nian')
    else if (flags['learn.wanted']) onBoard('我在茶馆那个帖子里看到群了。加了。', 'nian')
    else onBoard('有群吗？发我群号。', 'learn.wanted')
  }, 2600 * speed.factor)
}
on('learn:reply', (text) => answerBoard(String(text)))

/** 支线跟在主线后面，主线没话说时才轮到；在现场和结局里不插话 */
const quiet = (s: Save) => s.net === 'lab' || !!s.flags.ending || (!!s.flags.pact && !s.flags.warned)
const allBeats = () => [...main, ...parts.flatMap((p) => p.beats ?? []).map((b) => ({ ...b, id: 'side:' + b.id, eager: false, when: (s: Save) => !quiet(s) && b.when(s) }))]

/** 现实中的北京时间，周四 19:30–21:05 */
const thursday = () => {
  const d = new Date(Date.now() + 8 * 3600000)
  const m = d.getUTCHours() * 60 + d.getUTCMinutes()
  return d.getUTCDay() === 4 && m >= 1170 && m < 1265
}

/** 停太久时，队友会自己来说一句。现实时间计。 */
const IDLE = [5, 10, 18, 26, 34].map((m) => m * 60000)

export function startStory() {
  let busy = false
  const beats = allBeats()
  const check = () => {
    if (busy) return
    busy = true
    try {
      for (let again = true; again; ) {
        again = false
        const s = game()
        for (const b of beats) {
          if (s.fired.includes(b.id) || (!b.eager && s.queue.length) || !b.when(s)) continue
          useGame.setState({ fired: [...s.fired, b.id], queue: [...s.queue, ...b.run(s)], progressAt: Date.now() })
          again = true
          break
        }
      }
    } finally {
      busy = false
    }
  }
  // 上次发完帖就关了页面，这次接着回
  const talk = (game().flags['learn.posts'] as Post[] | undefined)?.at(-1)
  if (talk?.who === PLAYER.name) answerBoard(talk.text)
  // 卡关计时从这次打开算起，不把没玩的时间算进去
  game().set({ progressAt: Date.now() })
  check()
  const un = useGame.subscribe(check)
  const timer = setInterval(() => {
    const s = game()
    if (document.hidden || s.queue.length) return
    if (s.flags.ending) {
      // 最后一句不回也行，等一会儿大家照样去吃饭
      if (!s.flags.replied && !s.flags.timeout && Date.now() - s.progressAt > 60000) s.flag('timeout', true)
      return
    }
    // 现实里的周四晚上七点半，明彻顺口提一句
    if (thursday() && s.flags.nian && !s.flags.ops && !s.flags['said:thursday'] && s.net === 'wlan') {
      s.flag('said:thursday', true)
      return s.enqueue(say('group', 'mingche', ...(s.flags.plate ? ['刚好七点半，路过中区草坪', '排风亭那边风机声大了一截'] : ['七点半了', '这见鬼的 4102 到底在哪上课啊'])))
    }
    const h = hint(s)
    // 到了现场不该让人干等：被驳回后一分半没动静，沈念就把话说完，并把那条记录递过来
    if (s.net === 'lab') {
      const n = (s.flags['lab.rejects'] as number) ?? 0
      const still = Date.now() - s.progressAt > 90000
      const nudge = (k: string, line: string) => {
        if (!still || s.flags['lab.nudge'] === k) return
        s.flag('lab.nudge', k)
        s.enqueue(say('room', 'shennian', line))
      }
      if (!s.flags['lab.rolled']) return s.flags['lab.phase'] === 'roll' ? nudge('roll', ROLL) : undefined
      if (s.flags['lab.checkout']) return s.flags['lab.quorum'] ? undefined : nudge('again', AGAIN)
      if (n === 1 && still) s.flag('lab.rejects', 2)
      else if (n > 1) nudge('evidence', EVIDENCE)
      return
    }
    const nth = told(s, h.id)
    if (nth < h.lines.length && nth < IDLE.length && Date.now() - s.progressAt > IDLE[nth]) {
      useGame.setState({ flags: { ...s.flags, ['idle:' + h.id]: nth + 1 } })
      s.enqueue(say(h.chat, h.from, h.lines[nth]))
    }
  }, 15000)
  return () => {
    un()
    clearInterval(timer)
  }
}

export const leaveLab = (choice: 'HALT' | 'PASS'): QueueItem[] => [
  { t: 'net', to: 'wlan' },
  { t: 'clock', to: T(4, '21:08') },
  flag('ending', choice),
  pause(1800),
  ...say('qinghe', 'qinghe', '出来了吗？'),
]
export { sys, LAB }
