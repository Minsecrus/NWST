import { BOARD_LINE } from '@/kernel/facts'
import type { ChatId, Msg, QueueItem } from '@/kernel/types'
import type { Save } from '@/kernel/store'
import { hint, told } from './hints'
import { f, flag, has, pause, pic, say, says, tagged, type Reply } from './kit'

const HELP = /怎么|咋|提示|卡住|不会|不懂|下一步|接下来|然后|帮|哪里|在哪|help|\?|？|什么/i
const num = (s: Save, k: string) => (s.flags[k] as number) ?? 0

/** 证据属于哪一问：她是谁 / 她做了什么 / 她为什么 */
const WHO = ['roster', 'scontrol', 'ap', 'opac', 'lou228', 'bridge']
const WHAT = ['protocol']
const WHY = ['r3', 'room2014', 'ir']
const any = (m: Msg, tags: string[]) => tags.some((t) => tagged(m, t))

const closing = (s: Save, just: 'who' | 'what' | 'why', chat: ChatId, from: string): QueueItem[] => {
  const left = (['who', 'what', 'why'] as const).filter((k) => k !== just && !f(s, k))
  if (!left.length) return []
  const next = {
    who: ['先确认一件事，她到底是不是人。'],
    what: ['可她到底做了什么？她该做的，和她做的，对得上吗。'],
    why: ['那她图什么？'],
  }[left[0]]
  return say(chat, from, ...next)
}

/** 现场的两句，写到能直接照着敲 */
export const EVIDENCE = `b4ctl checkout --evidence /media/clips/${BOARD_LINE.file}`
export const AGAIN = '现在在场是三个人了。再仲裁一次，b4ctl --quorum-halt。'

const P: ChatId[] = ['shennian', 'mingche']

export const replies: Reply[] = [
  // ————— 结局后的最后一句
  {
    chat: 'qinghe',
    when: (s) => f(s, 'ending') && !f(s, 'replied'),
    match: () => true,
    run: () => [flag('replied')],
  },
  // ————— 周一：把课名带回群里
  {
    chat: 'group',
    when: (s) => !f(s, 'shared') && f(s, 'joined'),
    match: (m, s) => tagged(m, 'course2014') || (has(s, 'course2014') && says(m, /控制论|林知远|反馈实验/)),
    run: (_m, s) => [flag('shared'), ...(f(s, 'nian') ? [] : say('group', 'mingche', '原来它有名字啊', '等第四个人进来一起看，你先去蓝鲸讨论区把群号发给人家，884102'))],
  },
  {
    chat: 'group',
    when: (s) => !f(s, 'shared') && !f(s, 'got.receipt'),
    match: (m, s) => tagged(m, 'receipt') || (has(s, 'receipt') && says(m, /011400|D04/i)),
    run: (_m, s) => [flag('got.receipt'), ...say('group', 'mingche', '011400？这是六位的，我们课号不长这样'), ...(f(s, 'nian') ? say('group', 'shennian', '2018 年以前的旧课号。评课驿站应该还留着老课。') : say('group', 'mingche', '评课驿站能搜老课，你拿这个号去搜搜'))],
  },
  // ————— 周二：线 A
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.ip'),
    match: (m, s) => tagged(m, 'ip2014') || (has(s, 'ip2014') && says(m, /10\.4\.1/)),
    run: () => [flag('got.ip'), ...say('group', 'shennian', '10.4.1.22。网信中心有子网登记表，查一下这一段在哪栋楼。'), ...say('group', 'mingche', '最后一次交作业是 11 月 13 号，然后就没了')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.subnet') && !f(s, 'grid'),
    match: (m) => tagged(m, 'subnet'),
    run: () => [
      flag('got.subnet'),
      ...say('group', 'shennian', '中区 4 号实验附楼。所以四教是真的有过。'),
      ...say('group', 'mingche', '中区那么大一片，具体在哪？'),
      ...say('group', 'shennian', '开物社有运维黑板报，看看 2014 年有没有人在那附近测过信号。'),
    ],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'grid'),
    match: (m, s) => says(m, /m\s*-?\s*0?4(?!\d)/i) && (has(s, 'circles') || has(s, 'memo') || has(s, 'map2009')),
    run: () => [flag('grid')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'grid'),
    match: (m) => tagged(m, 'plot'),
    run: () => [...say('group', 'shennian', '三个圆交在同一格里。格号是多少？')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'grid'),
    match: (m) => says(m, /^\s*(grid)?[\s-]*[a-t]\s*-?\s*\d{1,2}\s*$/i),
    run: (m) =>
      /m\s*-?\s*0?4\s*$/i.test(m.text!)
        ? say('group', 'mingche', '你怎么定的？截个图我看看，别让我白跑')
        : say('group', 'shennian', '你再对一下，我画出来不在那一格。'),
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'grid') && !f(s, 'got.survey'),
    match: (m) => tagged(m, 'survey'),
    run: () => [flag('got.survey'), ...say('group', 'shennian', '有坐标，有信号强度，就能反推距离。开物工具箱里有现成的估算工具。')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.energy'),
    match: (m) => tagged(m, 'energy'),
    run: () => [
      flag('got.energy'),
      ...say('group', 'mingche', '9 月 3 号凌晨从 0.4 跳到 2.1，之后再没下来过。这是有机器开起来了'),
      ...say('group', 'shennian', '是谁把它叫醒的？一〇八平台的公共队列能看到学校在跑什么。'),
    ],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.job'),
    match: (m) => tagged(m, 'job'),
    run: () => [
      flag('got.job'),
      ...say('group', 'shennian', 'sync_cs0114，从 9 月 3 号跑到现在。0114，011400。'),
      ...say('group', 'mingche', '所以是有个程序把地底下那台老机器叫醒了'),
      ...say('group', 'qinghe', '学校系统迁移嘛，很正常的，过两天就会清掉啦'),
    ],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.ticket'),
    match: (m) => tagged(m, 'ticket'),
    run: () => [flag('got.ticket'), ...say('group', 'mingche', '未超告警阈值，暂缓。要冒烟了才算数是吧')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.map'),
    match: (m) => tagged(m, 'map'),
    run: () => [flag('got.map'), ...say('group', 'mingche', '同一块地，2001 年是楼梯井，2009 年是附楼，现在是草坪'), ...say('group', 'shennian', '楼拆了，地下没说拆。')],
  },
  // ————— 周二：线 B
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.zero'),
    match: (m) => tagged(m, 'zeroindex'),
    run: () => [flag('got.zero'), ...say('group', 'shennian', '他说讲义放在 CourseGit。能在 D04 看机房，又混开物社，协会历届负责人里应该有他。')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'shared') && !f(s, 'got.staff'),
    match: (m, s) => tagged(m, 'staff') || (has(s, 'staff') && says(m, /陈屿|cy_ops/i)),
    run: () => [flag('got.staff'), ...say('group', 'mingche', '陈屿，CTO，兼 D04 学生运维。就是他了'), ...say('group', 'shennian', '看看他的仓库。2014 年 11 月前后的提交。')],
  },
  {
    chat: 'group',
    when: () => true,
    match: (m, s) => tagged(m, 'memo') && !f(s, 'got.memo'),
    run: () => [
      flag('got.memo'),
      ...say('group', 'qinghe', '这是别人的密码吧……不太好诶，要不还是别用了'),
      ...say('group', 'shennian', '他三分钟就撤回了。撤回的东西，历史里还在。'),
      ...say('group', 'mingche', '先存着'),
    ],
  },
  {
    // 点对了那次提交，但没翻到备忘
    chat: 'group',
    when: (s) => f(s, 'nian') && !has(s, 'memo'),
    match: (m) => tagged(m, 'memo-near'),
    run: () => say('group', 'shennian', '就是这次提交。讲义下面还有一个文件，ops/b4-notes.md，点上面列表里的名字能直接跳过去。'),
  },
  // ————— 实验 0
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'sheetSent'),
    match: (m) => tagged(m, 'lab0'),
    run: () => [flag('sheetSent'), flag('seedTold')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'seedTold'),
    match: (m) => says(m, /7\s*c\s*[83]\s*e/i),
    run: () => [flag('seedTold')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'seedTold') && !f(s, 'mute:seed'),
    match: (m) => !!m.text && !says(m, HELP),
    run: () => [flag('mute:seed'), ...say('group', 'shennian', '看实验 0 那一页最下面，会话种子的末四位。直接截图也行。')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'sheetSent') && f(s, 'seedTold'),
    match: (m) => !!m.shot,
    run: () => say('group', 'shennian', '不是这张。实验 0 那一页，带右上角学号的。'),
  },
  // ————— 私下说她
  {
    chat: 'shennian',
    when: (s) => s.fired.includes('book') && !f(s, 'got.opac') && !f(s, 'ops'),
    match: (m) => tagged(m, 'opac'),
    run: () => [flag('got.opac'), ...say('shennian', 'shennian', '2021 年就进了密集书库，不开架。', '那她中午拍的是什么？', '先别说破，看她想干什么。')],
  },
  {
    chat: P,
    when: (s) => !f(s, 'ops') && !f(s, 'suspect') && f(s, 'joined'),
    match: (m) => says(m, /(清和|她|群主).{0,14}(ai|机器|假|不对|可疑|奇怪|怪|不是人|骗)|(ai|机器人|假的|可疑|奇怪).{0,10}(清和|她|群主)/i),
    run: (m) => {
      void m
      return [flag('suspect'), ...say('shennian', 'shennian', '我也觉得不对。', '先别说破，看她想干什么。')]
    },
  },
  // ————— 周三凌晨：三问
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHY),
    run: (m, s) => {
      const c = 'shennian'
      if (f(s, 'why')) return say(c, c, '这个我知道了。')
      const body = tagged(m, 'r3')
        ? say(c, c, '每天零点三十分，给同一个人发同一句话。', '收件人是陈屿。那个邮箱 2016 年就注销了。', '她以为他还在下面。')
        : tagged(m, 'ir')
          ? say(c, c, '进四，出三。第四个是用运维钥匙从检修口下去的，陈屿。', '他自己没被数到。所以在她那边，底下一直还有一个人。')
          : say(c, c, '最后那句“在场 1”。', '他说了都出来了，她没有信，因为计数器上还差一个。')
      return [flag('why'), ...body, ...closing(s, 'why', c, c)]
    },
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHAT),
    run: (_m, s) => {
      const c = 'shennian'
      if (f(s, 'what')) return say(c, c, '规程我看过了。')
      return [
        flag('what'),
        ...say(c, c, '引导节点的第一条职责是促成到课。', '可她建的是退课群。', '实验 0 里她报的每一个数，照着填都连不上。她不想让我们签到。'),
        ...closing(s, 'what', c, c),
      ]
    },
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHO),
    run: (m, s) => {
      const c = 'shennian'
      if (f(s, 'who')) return say(c, c, '她是谁，我已经信了。')
      const body = tagged(m, 'roster')
        ? say(c, c, '类型那一列，她和我们不一样。', '是不是 AI 我不意外。')
        : tagged(m, 'ap')
          ? say(c, c, '一次都没连过校园网。她从来没在这个学校里走过路。')
          : tagged(m, 'opac')
            ? say(c, c, '书早就不在架上了，她拍的是 2014 年的旧照片。')
            : tagged(m, 'lou228')
              ? say(c, c, '她说过住在 228 旁边。那栋楼 2020 年就改掉了。')
              : say(c, c, '一个 Python 脚本，接着学校的大模型。', '是不是 AI 我不意外。')
      return [flag('who'), ...body, ...closing(s, 'who', c, c)]
    },
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => !says(m, HELP) && says(m, /ai|机器|引导|guide|节点|程序|脚本|陈屿|出三|在场|促成|到课|每天|记录/i),
    run: () => say('shennian', 'shennian', '你在哪看到的？那一页截给我。'),
  },
  {
    chat: 'group',
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, [...WHO, ...WHAT, ...WHY]),
    run: () => [...say('group', 'qinghe', '这是什么呀，看不太懂诶～大家早点睡吧'), ...say('shennian', 'shennian', '群里不方便说，私聊发我。')],
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth') && !f(s, 'got.seal'),
    match: (m) => tagged(m, 'seal') || tagged(m, 'purge') || tagged(m, 'report'),
    run: (m) => [
      flag('got.seal'),
      ...(tagged(m, 'seal')
        ? say('shennian', 'shennian', '最后一条，他知道记录被改过，没有追究。', '他们俩谁都没告诉对方。')
        : say('shennian', 'shennian', '公开的那份说没有人。机器自己记的是进四出三。', '有人把告警删了，在早上七点二十。')),
    ],
  },
  // ————— 三个人的群
  {
    chat: 'three',
    when: (s) => f(s, 'truth') && !f(s, 'batchTold'),
    match: (m, s) => tagged(m, 'batch') || (has(s, 'batch') && says(m, /补选|下一批|下周|换.{0,4}人|10-01|十月一|国庆|三个/)),
    run: () => [flag('batchTold')],
  },
  {
    chat: 'three',
    when: (s) => f(s, 'warned') && !f(s, 'depart') && s.fired.includes('pact') && !s.queue.length,
    match: (m) => !!m.text,
    run: () => [flag('depart')],
  },
  // ————— 她的私聊
  {
    chat: 'qinghe',
    when: (s) => f(s, 'warned') && !f(s, 'ending'),
    match: () => true,
    run: (m, s) => {
      const q = 'qinghe'
      const n = num(s, 'q.warned')
      const next = [flag('q.warned', n + 1)]
      if (says(m, /你是谁|ai|机器|程序|不是人|agent/i)) return [...next, ...say(q, q, '嗯。')]
      if (says(m, /陈屿|cy_ops|他/i)) return [...next, ...say(q, q, '他没有签退。')]
      if (says(m, /为什么|怎么了|门/)) return [...next, ...say(q, q, '七点半上课，门会落锁。', '上一次就是这样。')]
      if (says(m, /出来|没事|安全|都走了/)) return [...next, ...say(q, q, '我这边还是 1。')]
      return n < 2 ? [...next, ...say(q, q, ['你们已经知道了，就更不应该下去。', '换三个人来，我也会这样跟他们说。'][n])] : next
    },
  },
  {
    chat: 'qinghe',
    match: () => true,
    run: (m, s) => {
      const q = 'qinghe'
      if (says(m, /ai|机器人|真人|不是人/i)) return say(q, q, '哈哈怎么突然问这个，我像吗')
      if (says(m, /住|宿舍|哪栋/)) return say(q, q, '我在东区 228 旁边那片老宿舍，隔音不太好～你住哪边呀')
      if (says(m, /学号|专业|哪个院|学院/)) return say(q, q, '我刚申请转到管院，学号还没正式编好，名片上先写着待编啦')
      if (says(m, /见面|面基|一起吃|吃饭|奶茶|来找/)) return say(q, q, '这两天占座走不开诶，下次一定～')
      if (says(m, /书|照片|东图|图书馆/)) return say(q, q, '四楼靠窗那个位置光线特别好，你要来的话早点来，出来的时候跟我说一声')
      if (says(m, /周四|4102|那节课|退/)) return say(q, q, '我是觉得周四就别去啦，一个没有老师的课，去了也没人')
      if (m.shot) return say(q, q, '这个你在哪看到的呀')
      const pool = ['嗯嗯', '你现在在哪呀，出来了吗', '早点休息～', '那就好', '这个我也不太清楚诶，要不问问沈念', '在外面的话记得早点回来']
      const n = num(s, 'q.idle')
      return [flag('q.idle', n + 1), ...say(q, q, pool[n % pool.length])]
    },
  },
  // ————— 4102 讨论组
  {
    chat: 'room',
    when: (s) => f(s, 'lab.rolled') && !f(s, 'lab.checkout'),
    match: (m) => says(m, /出来|出去|走了|离开|没事|安全|陈屿|他/),
    run: (_m, s) => [flag('lab.told', num(s, 'lab.told') + 1), ...say('room', 'guide_node', '我这边还是 1。'), ...(num(s, 'lab.told') === 0 ? say('room', 'shennian', '她不认说法，只认凭证。跟我们当初对她一样。') : [])],
  },
  {
    chat: 'room',
    when: (s) => !f(s, 'lab.checkout'),
    match: (m) => says(m, HELP),
    run: (_m, s) =>
      num(s, 'lab.rejects') === 0
        ? say('room', 'shennian', 'b4ctl --quorum-halt。')
        : num(s, 'lab.rejects') === 1
          ? [...say('room', 'shennian', '先敲 b4ctl checkout，看它要什么凭证。'), flag('lab.rejects', 2)]
          : say('room', 'shennian', EVIDENCE),
  },
  {
    chat: 'room',
    when: (s) => f(s, 'lab.checkout') && !f(s, 'lab.quorum'),
    match: (m) => says(m, HELP),
    run: () => say('room', 'shennian', AGAIN),
  },
  {
    chat: 'room',
    when: (s) => f(s, 'lab.choice'),
    match: (m) => says(m, HELP),
    run: () => say('room', 'mingche', '敲 exit，拔线走人'),
  },
  { chat: 'room', match: () => true, run: () => [] },
  // ————— 办公室
  {
    chat: 'office',
    when: (s) => !f(s, 'office.clear'),
    match: (m) => says(m, /缓存|清了|还在/),
    run: () => [flag('office.clear'), ...say('office', 'office', '那我这边确实没办法，查不到就操作不了。', '你自己在系统里点一下退课试试，看它怎么说。')],
  },
]

const ROT: Partial<Record<ChatId, string[]>> = {
  mingche: ['在骑车，等会儿看', '刚从力学习题课出来，人已经傻了', '哈哈', '这个我看不出啥，你问问沈念'],
  shennian: ['嗯。', '这张和课应该没关系。', '我在写数分。', '我想一下。'],
  group: [],
  counselor: ['好的，有问题再联系我。', '在开会，稍后回复。'],
  office: ['系统里没有的课，我这边操作不了。', '今天人比较多，你先自己查一查。'],
}

/** 没有匹配到任何剧情时：求助给提示，闲聊给一句人话，再多就不回了 */
export function idle(chat: ChatId, m: Msg, s: Save): QueueItem[] {
  if (chat === 'square') return []
  const h = hint(s)
  const helper = ['group', 'three', 'mingche', 'shennian', 'office'].includes(chat)
  // 连着两句没人接，就当是卡住了
  const mk = 'mute:' + chat
  const muted = num(s, mk) > 0 && !s.queue.length
  const mute = [flag(mk, num(s, mk) + 1)]
  if (helper && (says(m, HELP) || muted) && h.lines.length && (chat !== 'office' || h.chat === 'office')) {
    const k = 'ask:' + h.id
    const n = told(s, h.id)
    const who = chat === 'mingche' || chat === 'shennian' ? chat : h.from
    return [flag(mk, 0), flag(k, Math.min(n + 1, h.lines.length)), ...say(chat, who, h.lines[Math.min(n, h.lines.length - 1)])]
  }
  if (chat === 'group' && m.shot) {
    const n = num(s, 'grp.shot')
    const pool = ['这张看不出啥', '跟 4102 有关系吗', '先放着']
    return [...mute, ...(n < pool.length ? [flag('grp.shot', n + 1), ...say('group', 'mingche', pool[n])] : [])]
  }
  const pool = ROT[chat]
  if (!pool?.length) return mute
  const n = num(s, 'idle.' + chat)
  return n < pool.length ? [flag('idle.' + chat, n + 1), ...(m.shot ? mute : []), ...say(chat, chat, pool[n])] : mute
}
void pause
void pic
