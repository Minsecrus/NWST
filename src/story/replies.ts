import { BOARD_LINE, COURSE } from '@/kernel/facts'
import type { ChatId, Msg, PersonId, QueueItem } from '@/kernel/types'
import type { Save } from '@/kernel/store'
import { CRISIS } from '@/world/care'
import { hint, told } from './hints'
import { f, flag, has, say, says, tagged, type Reply } from './kit'
import { CELL, cellIn, isHere, isYes } from './words'

const HELP = /怎么|咋|提示|卡住|不会|不懂|下一步|接下来|然后|帮|哪里|在哪|help|\?|？|什么/i
const num = (s: Save, k: string) => (s.flags[k] as number) ?? 0

/** 证据属于哪一问：她是谁 / 她做了什么 / 她为什么 */
const WHO = ['roster', 'scontrol', 'ap', 'opac', 'lou228', 'bridge']
const WHAT = ['protocol']
const WHY = ['r3', 'room2014', 'ir']
/** 周一周二在各站查到的东西 */
const FOUND = ['ip2014', 'subnet', 'survey', 'plot', 'energy', 'job', 'ticket', 'map', 'zeroindex', 'staff', 'memo', 'letter']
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

/** 现场的几句，写到能直接照着敲 */
export const ROLL = '不是这里。左边控制台，光标停着的那一行，敲一个“到”。'
export const EVIDENCE = `b4ctl checkout --evidence /media/clips/${BOARD_LINE.file}`
export const AGAIN = '现在在场是三个人了。再仲裁一次，b4ctl --quorum-halt。'

const P: ChatId[] = ['shennian', 'mingche']
const S: ChatId = 'shennian'
/** 头一次说 a，之后说 b */
const once = (s: Save, k: string, a: QueueItem[], b: QueueItem[] = []) => (f(s, 'said:' + k) ? b : [flag('said:' + k), ...a])
/** 只在解谜阶段的退课群里 */
const early = (s: Save) => f(s, 'joined') && !f(s, 'ops')
/** 人齐了、课名也有了，才谈得上往下查 */
const working = (s: Save) => f(s, 'nian') && f(s, 'shared')
const about = (m: Msg, re: RegExp) => says(m, /清和|群主/) && says(m, re)

export const replies: Reply[] = [
  // ————— 这一条永远最先。不提示、不推剧情，只是有人在
  {
    chat: ['group', 'three', 'mingche', 'shennian', 'qinghe', 'counselor', 'office', 'square'],
    match: (m) => says(m, CRISIS),
    run: (_m, s, chat) => {
      if (chat === 'square') return say('square', '钟琳', '你在哪？我现在过去', '先打 12356，那边 24 小时有人。别一个人待着')
      if (chat === 'qinghe') return f(s, 'closed:qinghe') ? [] : say('qinghe', 'qinghe', '你在哪？', '先去有人的地方。校医院三层，分机 2141，夜里也有人。校外打 12356。', '到了跟我说一声。')
      if (chat === 'counselor') return say('counselor', 'counselor', '你在哪里，身边有人吗？我现在过来。', '等我的时候先打 12356，或者校内分机 2141，都有人接。', '不用解释，接了电话说你想有人陪着就行。')
      if (chat === 'office') return say('office', 'office', '先别管课的事了。你在哪？', '打分机 2141，或者 12356，现在就打。我给方老师打电话。')
      if (chat === 'shennian') return say('shennian', 'shennian', '你在哪。我过来。', '先打 12356，不用想好怎么说。我陪你。')
      return say(chat, 'mingche', '你在哪？别动，我现在过去', '先打 12356，或者分机 2141，都有人接')
    },
  },
  // ————— 结局后
  {
    chat: 'qinghe',
    when: (s) => f(s, 'ending'),
    match: () => true,
    run: (_m, s) => (f(s, 'replied') ? [] : [flag('replied')]),
  },
  {
    chat: 'three',
    when: (s) => f(s, 'ending'),
    match: () => true,
    run: (m, s) =>
      says(m, /谢/)
        ? once(s, 'end.thanks', [...say('three', 'mingche', '谢啥，下次有这种事还叫我', '算了还是别有下次'), ...say('three', 'shennian', '嗯。谢谢你们。')])
        : says(m, /等|来了|哪|位置|座/)
          ? once(s, 'end.wait', say('three', 'mingche', '快点快点，阿姨要收盘子了', '靠门第二桌，给你打了碗汤'))
          : once(s, 'end.any', say('three', 'mingche', '先吃饭先吃饭，边吃边说')),
  },
  {
    chat: 'shennian',
    when: (s) => f(s, 'ending'),
    match: () => true,
    run: (m, s) => once(s, 'end.s', says(m, /谢/) ? say(S, S, '我也是。', '……谢谢。') : say(S, S, '今天说了很多话，有点累。', '明天数分课上见。你坐第几排？'), once(s, 'end.s2', say(S, S, '好。'))),
  },
  {
    chat: 'mingche',
    when: (s) => f(s, 'ending'),
    match: () => true,
    run: (_m, s) => once(s, 'end.m', say('mingche', 'mingche', '我到现在腿还有点软', '你说陈屿那天晚上一个人怎么爬上来的'), once(s, 'end.m2', say('mingche', 'mingche', '中秋快乐啊'))),
  },
  {
    chat: 'counselor',
    when: (s) => f(s, 'ending'),
    match: (m) => says(m, /没了|退掉|取消|不见|消失|那门课|4102|CS1000/i),
    run: (_m, s) => once(s, 'end.c', say('counselor', 'counselor', '那就好。我就说系统抽风，过两天自己就好了。', '中秋快乐，早点休息。')),
  },
  {
    chat: 'office',
    when: (s) => f(s, 'ending'),
    match: (m) => says(m, /没了|退掉|取消|不见|消失|那门课|4102|CS1000/i),
    run: (_m, s) => once(s, 'end.o', f(s, 'ending') === 'HALT' ? say('office', 'office', '系统里本来就没有这门课。没了就好。') : say('office', 'office', '我这边刚看到，你名下多了一条通过记录，两个学分。', '开课单位那一栏是空的。算了，有学分总比没有强。')),
  },

  // ————— 点名问许清和本人的话，她先接
  {
    chat: 'group',
    when: (s) => early(s) || (f(s, 'ops') && !f(s, 'warned')),
    match: (m) => about(m, /ai|机器|真人|是谁|是人|假的|骗/i),
    run: (_m, s) => [
      ...say('group', 'qinghe', '哈哈怎么突然问这个，我像吗～'),
      ...(f(s, 'nian') ? once(s, 'hush', say(S, S, '先别当面说。看她想干什么。')) : []),
    ],
  },
  {
    chat: 'group',
    when: (s) => early(s) && s.fired.includes('shared'),
    match: (m) => about(m, /书|照片|架|东图|图书馆/),
    run: (_m, s) => [...say('group', 'qinghe', '诶是吗，我中午看到还在的呀'), ...once(s, 'hush', say(S, S, '先别说破。'))],
  },
  {
    chat: 'group',
    when: early,
    match: (m) => about(m, /学院|专业|学号|新生|大几|哪个班/),
    run: () => say('group', 'qinghe', '刚申请转到管院，学号还没编好呀'),
  },
  {
    chat: 'group',
    when: early,
    match: (m) => about(m, /住|宿舍|哪栋|在哪/),
    run: () => say('group', 'qinghe', '东区 228 旁边那片老宿舍～隔音不太好'),
  },

  // ————— 周一：人没齐、课名没出来之前，先把东西存着
  {
    chat: 'group',
    when: (s) => !f(s, 'shared') && early(s),
    match: (m, s) => tagged(m, 'course2014') || (has(s, 'course2014') && says(m, /控制论|林知远|反馈实验/)),
    run: (_m, s) => [flag('shared'), ...(f(s, 'nian') ? [] : say('group', 'mingche', '原来它有名字啊', '等第四个人进来一起看，你先去蓝鲸讨论区把群号发给人家，884102'))],
  },
  {
    chat: 'group',
    when: (s) => !f(s, 'got.receipt') && early(s),
    match: (m) => tagged(m, 'receipt') || says(m, /0?11400/),
    run: (_m, s) => [
      flag('got.receipt'),
      ...(f(s, 'shared')
        ? say('group', 'mingche', '哦对，就是这个号，D04 的')
        : [
            ...say('group', 'mingche', '011400？这是六位的，我们课号不长这样'),
            ...(f(s, 'nian') ? say('group', 'shennian', '2018 年以前的旧课号。评课驿站应该还留着老课。') : say('group', 'mingche', '评课驿站能搜老课，你拿这个号去搜搜')),
          ]),
    ],
  },
  {
    chat: 'group',
    when: (s) => early(s) && !f(s, 'nian'),
    match: (m) => any(m, FOUND),
    run: (_m, s) => once(s, 'keep.nian', say('group', 'mingche', '先存着，等第四个人进来一起看', '你先去蓝鲸讨论区把群号发给人家，884102'), say('group', 'mingche', '这个也存着，人齐了再说')),
  },
  {
    chat: 'group',
    when: (s) => early(s) && !f(s, 'shared'),
    match: (m) => any(m, FOUND),
    run: (_m, s) => once(s, 'keep.name', say('group', 'mingche', '看着有用，先存着', '可这课到底叫什么还没人知道，先把那个查出来'), say('group', 'mingche', '存了，先查课名')),
  },

  // ————— 周二：线 A
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.ip'),
    match: (m, s) => tagged(m, 'ip2014') || (has(s, 'ip2014') && says(m, /10\.4\.1/)),
    run: (_m, s) => [
      flag('got.ip'),
      ...(f(s, 'got.subnet')
        ? say('group', 'shennian', '10.4.1.22。和你发的子网对上了，就在那栋附楼里。')
        : say('group', 'shennian', '10.4.1.22。网信中心有子网登记表，查一下这一段在哪栋楼。')),
      ...say('group', 'mingche', '最后一次交作业是 11 月 13 号，然后就没了'),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.subnet') && !f(s, 'grid'),
    match: (m) => tagged(m, 'subnet'),
    run: (_m, s) => [
      flag('got.subnet'),
      ...say('group', 'shennian', '中区 4 号实验附楼。所以四教是真的有过。'),
      ...(has(s, 'survey')
        ? say('group', 'shennian', '黑板报上那次无线普查，测点就在它门口。')
        : [...say('group', 'mingche', '中区那么大一片，具体在哪？'), ...say('group', 'shennian', '开物社有运维黑板报，看看 2014 年有没有人在那附近测过信号。')]),
    ],
  },
  {
    // 种子里也有 M04，先认种子，再认格号
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'seedTold') && !f(s, 'ops'),
    match: (m) => says(m, /7\s*c\s*[83]\s*e/i),
    run: () => [flag('seedTold')],
  },
  {
    chat: ['group', 'mingche'],
    when: (s) => working(s) && !f(s, 'grid') && !f(s, 'pact'),
    match: (m, s) =>
      (m.text && cellIn(m.text) === CELL && (has(s, 'circles') || has(s, 'memo') || has(s, 'map2009'))) ||
      (m.text && isYes(m.text) && told(s, 'grid') >= 3 && has(s, 'circles')),
    // 登进后台以后才报的，不再安排他半夜骑车
    run: (_m, s) => (f(s, 'ops') ? [flag('grid'), ...say('mingche', 'mingche', '嗯，就是草坪那块，我们已经知道了')] : [flag('grid')]),
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'grid'),
    match: (m) => tagged(m, 'plot'),
    run: () => [...say('group', 'shennian', '三个圆交在同一格里。格号是多少？')],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'grid'),
    match: (m) => !!m.text && !!cellIn(m.text) && m.text.length <= 24,
    run: (m) =>
      cellIn(m.text!) === CELL
        ? say('group', 'mingche', '你怎么定的？截个图我看看，别让我白跑')
        : say('group', 'shennian', '你再对一下，我画出来不在那一格。'),
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'grid') && has(s, 'circles'),
    match: (m) => says(m, /东北角|中心绿地|草坪|绿地/),
    run: () => say('group', 'mingche', '东北角哪一格？报个号，我好找'),
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.survey'),
    match: (m) => tagged(m, 'survey'),
    run: (_m, s) => [
      flag('got.survey'),
      ...(has(s, 'circles') ? say('group', 'shennian', '和你画的圆是同一组数。') : say('group', 'shennian', '有坐标，有信号强度，就能反推距离。开物工具箱里有现成的估算工具。')),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.energy'),
    match: (m) => tagged(m, 'energy'),
    run: (_m, s) => [
      flag('got.energy'),
      ...say('group', 'mingche', '9 月 3 号凌晨从 0.4 跳到 2.1，之后再没下来过。这是有机器开起来了'),
      ...(f(s, 'got.job') ? say('group', 'shennian', '九月三号凌晨，和那个作业是同一个时间。') : say('group', 'shennian', '是谁把它叫醒的？一〇八平台的公共队列能看到学校在跑什么。')),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.job'),
    match: (m) => tagged(m, 'job'),
    run: (_m, s) => [
      flag('got.job'),
      ...say('group', 'shennian', 'sync_cs0114，从 9 月 3 号跑到现在。0114，011400。'),
      ...(f(s, 'got.energy') || f(s, 'plate') ? say('group', 'mingche', '所以是有个程序把地底下那台老机器叫醒了') : say('group', 'mingche', '跑了快三个礼拜？什么作业要跑三个礼拜')),
      ...say('group', 'qinghe', '学校系统迁移嘛，很正常的，过两天就会清掉啦'),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.ticket'),
    match: (m) => tagged(m, 'ticket'),
    run: () => [flag('got.ticket'), ...say('group', 'mingche', '未超告警阈值，暂缓。要冒烟了才算数是吧')],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.map'),
    match: (m) => tagged(m, 'map'),
    run: () => [flag('got.map'), ...say('group', 'mingche', '同一块地，2001 年是楼梯井，2009 年是附楼，现在是草坪'), ...say('group', 'shennian', '楼拆了，地下没说拆。')],
  },
  // ————— 周二：线 B
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.zero'),
    match: (m) => tagged(m, 'zeroindex'),
    run: (_m, s) => [
      flag('got.zero'),
      ...(f(s, 'got.staff') || has(s, 'memo')
        ? say('group', 'shennian', '就是陈屿。一样的口气。')
        : say('group', 'shennian', '他说讲义放在 CourseGit。能在 D04 看机房，又混开物社，协会历届负责人里应该有他。')),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.staff'),
    match: (m, s) => tagged(m, 'staff') || (has(s, 'staff') && says(m, /陈屿|cy_ops/i)),
    run: (_m, s) => [
      flag('got.staff'),
      ...say('group', 'mingche', '陈屿，CTO，兼 D04 学生运维。就是他了'),
      ...(has(s, 'memo') ? say('group', 'shennian', '备忘是他写的。') : say('group', 'shennian', '看看他的仓库。2014 年 11 月前后的提交。')),
    ],
  },
  {
    // 点对了那次提交，但没翻到备忘
    chat: 'group',
    when: (s) => f(s, 'nian') && !has(s, 'memo'),
    match: (m) => tagged(m, 'memo-near'),
    run: () => say('group', 'shennian', '就是这次提交。讲义下面还有一个文件，ops/b4-notes.md，点上面列表里的名字能直接跳过去。'),
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s) && !f(s, 'got.memo'),
    match: (m) => tagged(m, 'memo'),
    run: () => [
      flag('got.memo'),
      ...say('group', 'qinghe', '这是别人的密码吧……不太好诶，要不还是别用了'),
      ...say('group', 'shennian', '他三分钟就撤回了。撤回的东西，历史里还在。'),
      ...say('group', 'mingche', '先存着'),
    ],
  },
  {
    chat: 'group',
    when: (s) => working(s) && early(s),
    match: (m) => tagged(m, 'letter'),
    run: (_m, s) => once(s, 'letter', [...say('group', 'mingche', '一整段乱码，这啥'), ...say('group', 'shennian', '加密的信。钥匙不在我们手上，先记着。')]),
  },
  // ————— 实验 0
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'sheetSent') && !f(s, 'ops'),
    match: (m) => tagged(m, 'lab0'),
    run: () => [flag('sheetSent'), flag('seedTold')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'seedTold') && !f(s, 'mute:seed') && !f(s, 'ops'),
    match: (m) => !!m.text && !says(m, HELP),
    run: () => [flag('mute:seed'), ...say('group', 'shennian', '看实验 0 那一页最下面，会话种子的末四位。直接截图也行。')],
  },
  {
    chat: 'group',
    when: (s) => f(s, 'lab0') && !f(s, 'sheetSent') && f(s, 'seedTold') && !f(s, 'ops'),
    match: (m) => !!m.shot,
    run: () => say('group', 'shennian', '不是这张。实验 0 那一页，带右上角学号的。'),
  },

  // ————— 私下说她
  {
    chat: 'shennian',
    when: (s) => s.fired.includes('book') && !f(s, 'got.opac') && !f(s, 'ops'),
    match: (m, s) => tagged(m, 'opac') || (has(s, 'opac') && says(m, /密集|书库|2021|转走|移走|不开架|不在架/)),
    run: (m) => [flag('got.opac'), ...say(S, S, m.shot ? '2021 年就进了密集书库，不开架。' : '2021 年就进去了？', '那她中午拍的是什么？', '先别说破，看她想干什么。')],
  },
  {
    chat: P,
    when: (s) => !f(s, 'ops') && f(s, 'nian') && !f(s, 'said:same'),
    match: (m) => says(m, /(她|清和|群主).{0,10}(总|老|一直|每次|天天).{0,6}问|出来了吗/),
    run: () => [flag('said:same'), flag('suspect'), ...say(S, S, '对谁都是这一句。', '我也注意到了。')],
  },
  {
    chat: P,
    when: (s) => !f(s, 'ops') && f(s, 'nian') && !f(s, 'said:0030'),
    match: (m) => says(m, /(每天|每晚|天天|都是).{0,8}(晚安|零点|半夜|十二点半|0?0:30)|(晚安|动态).{0,10}(每天|一分不差|定时|同一|零点|0?0:30|机器)/),
    run: () => [flag('said:0030'), flag('suspect'), ...say(S, S, '零点三十分，一分不差。', '我以为只有我觉得怪。')],
  },
  {
    chat: P,
    when: (s) => !f(s, 'ops') && !f(s, 'suspect') && f(s, 'joined'),
    match: (m) => says(m, /(清和|她|群主).{0,14}(ai|机器|假|不对|可疑|奇怪|怪|人吗|不是人|真人|骗|有问题|照片)|(ai|机器人|假的|可疑|奇怪|怀疑|不对劲).{0,10}(清和|她|群主)/i),
    run: (_m, s, chat) => [
      flag('suspect'),
      ...(chat === 'mingche' ? say('mingche', 'mingche', '你也觉得？我还以为是我多想', '沈念也这么说') : []),
      ...(f(s, 'nian') ? say(S, S, '我也觉得不对。', '先别说破，看她想干什么。') : []),
    ],
  },
  {
    // 查到的东西发给了某一个人
    chat: P,
    when: (s) => early(s) && f(s, 'nian'),
    match: (m) => any(m, [...FOUND, 'course2014', 'receipt', 'lab0']),
    run: (_m, s, chat) =>
      chat === S
        ? once(s, 'dm.s', say(S, S, '有用。发群里，明彻也要看。'), say(S, S, '这张也发群里。'))
        : once(s, 'dm.m', say('mingche', 'mingche', '发群里发群里，沈念看得比我明白'), say('mingche', 'mingche', '也发群里')),
  },

  // ————— 周三凌晨：三问
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHY),
    run: (m, s, chat) => {
      const c = S
      if (f(s, 'why')) return say(c, c, '这个我知道了。')
      const body = tagged(m, 'r3')
        ? say(c, c, '每天零点三十分，给同一个人发同一句话。', '收件人是陈屿。那个邮箱 2016 年就注销了。', '她以为他还在下面。')
        : tagged(m, 'ir')
          ? say(c, c, '进四，出三。第四个是用运维钥匙从检修口下去的，陈屿。', '他自己没被数到。所以在她那边，底下一直还有一个人。')
          : say(c, c, '最后那句“在场 1”。', '他说了都出来了，她没有信，因为计数器上还差一个。')
      return [flag('why'), ...pass(chat), ...body, ...closing(s, 'why', c, c)]
    },
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHAT),
    run: (_m, s, chat) => {
      const c = S
      if (f(s, 'what')) return say(c, c, '规程我看过了。')
      return [
        flag('what'),
        ...pass(chat),
        ...say(c, c, '引导节点的第一条职责是促成到课。', '可她建的是退课群。', '实验 0 里她报的每一个数，照着填都连不上。她不想让我们签到。'),
        ...closing(s, 'what', c, c),
      ]
    },
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => any(m, WHO),
    run: (m, s, chat) => {
      const c = S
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
      return [flag('who'), ...pass(chat), ...body, ...closing(s, 'who', c, c)]
    },
  },
  {
    // 补选名单发得早：先记着
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => tagged(m, 'batch'),
    run: (_m, s) => once(s, 'batch.early', say(S, S, '下一批，三个人，十月一号。', '先记着，她的事弄清楚再说。'), say(S, S, '记着呢。')),
  },
  {
    chat: P,
    when: (s) => f(s, 'truth') && !f(s, 'batchTold'),
    match: (m) => tagged(m, 'batch'),
    run: () => [flag('batchTold')],
  },
  {
    chat: P,
    when: (s) => f(s, 'ops') && !f(s, 'truth'),
    match: (m) => !says(m, HELP) && says(m, /ai|机器|引导|guide|节点|程序|脚本|陈屿|出三|在场|促成|到课|每天|记录/i),
    run: () => say(S, S, '你在哪看到的？那一页截给我。'),
  },
  // 清场报告、清洗记录、封存令，各说各的
  {
    chat: [...P, 'three'],
    when: (s) => f(s, 'ops') && !f(s, 'got.seal') && !f(s, 'ending'),
    match: (m) => tagged(m, 'seal'),
    run: (_m, s, chat) => [flag('got.seal'), ...say(chat === 'three' ? 'three' : S, S, '最后一条，他知道记录被改过，没有追究。', ...(f(s, 'got.purge') ? ['他们俩谁都没告诉对方。'] : []))],
  },
  {
    chat: [...P, 'three'],
    when: (s) => f(s, 'ops') && !f(s, 'got.purge') && !f(s, 'ending'),
    match: (m) => tagged(m, 'purge'),
    run: (_m, s, chat) => [flag('got.purge'), ...say(chat === 'three' ? 'three' : S, S, '有人把告警删了，在早上七点二十。', 'cy_ops。是陈屿自己删的。', ...(f(s, 'got.seal') ? ['林老师知道。他们俩谁都没告诉对方。'] : []))],
  },
  {
    chat: [...P, 'three'],
    when: (s) => f(s, 'ops') && !f(s, 'got.report') && !f(s, 'ending'),
    match: (m) => tagged(m, 'report'),
    run: (_m, _s, chat) => [flag('got.report'), ...say(chat === 'three' ? 'three' : S, S, '公开的那份说没有人。机器自己记的是进四出三。')],
  },
  // 登进后台以后，在四个人的群里说这些都不合适
  {
    chat: 'group',
    when: (s) => f(s, 'ops') && !f(s, 'ending'),
    match: (m) => any(m, [...WHO, ...WHAT, ...WHY, 'batch', 'seal', 'purge', 'report']),
    run: (_m, s) => [
      ...once(s, 'wrong', say('group', 'qinghe', '这是什么呀，看不太懂诶～大家早点睡吧')),
      ...say(S, S, f(s, 'truth') ? '发错群了。发三个人那个。' : '群里不方便说，私聊发我。'),
    ],
  },

  // ————— 三个人的群
  {
    chat: 'three',
    when: (s) => f(s, 'truth') && !f(s, 'batchTold'),
    match: (m, s) => tagged(m, 'batch') || (has(s, 'batch') && says(m, /补选|下一批|下一组|下周|换.{0,4}人|别人|名单|新生|再拉|再找|10-01|十月一|国庆|三个/)),
    run: () => [flag('batchTold')],
  },
  {
    chat: 'three',
    when: (s) => f(s, 'warned') && !f(s, 'depart') && s.fired.includes('pact') && !s.queue.length,
    match: (m) => !!m.text,
    run: (m, s) =>
      isHere(m.text!)
        ? [flag('depart')]
        : says(m, HELP)
          ? once(s, 'wait.q', say('three', 'mingche', '电脑和网线，别的不用。到了喊一声'), say('three', 'mingche', '直接过来就行，中区草坪那个亭子，到了说一声“到了”'))
          : once(s, 'wait.n', say('three', 'shennian', '不急。七点前到就行。'), once(s, 'wait.n2', say('three', 'mingche', '我们等你，到了喊一声'))),
  },

  // ————— 她的私聊
  {
    chat: 'qinghe',
    when: (s) => f(s, 'warned'),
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
      if (says(m, /东区|西区|9 ?号楼|九号楼/)) return say(q, q, '那离食堂好近呀～晚上早点回去')
      if (says(m, /学号|专业|哪个院|学院/)) return say(q, q, '我刚申请转到管院，学号还没正式编好，名片上先写着待编啦')
      if (says(m, /见面|面基|一起吃|吃饭|奶茶|来找/)) return say(q, q, '这两天占座走不开诶，下次一定～')
      if (says(m, /书|照片|东图|图书馆/)) return say(q, q, '四楼靠窗那个位置光线特别好，你要来的话早点来，出来的时候跟我说一声')
      if (says(m, /周四|4102|那节课|退/)) return say(q, q, '我是觉得周四就别去啦，一个没有老师的课，去了也没人')
      if (says(m, /你好|在吗|hi|hello/i)) return say(q, q, '在的在的～')
      if (m.shot || m.file) return say(q, q, '这个你在哪看到的呀')
      const pool = ['嗯嗯', '你现在在哪呀，出来了吗', '早点休息～', '那就好', '这个我也不太清楚诶，要不问问沈念', '在外面的话记得早点回来']
      const n = num(s, 'q.idle')
      return [flag('q.idle', n + 1), ...say(q, q, pool[n % pool.length])]
    },
  },

  // ————— 4102 讨论组
  {
    chat: 'room',
    when: (s) => !f(s, 'lab.rolled'),
    match: (m) => says(m, HELP) || says(m, /^\s*(到|在|有|here)[了的]?[。.!！]*\s*$/i),
    run: () => say('room', S, ROLL),
  },
  {
    chat: 'room',
    when: (s) => f(s, 'lab.rolled') && !f(s, 'lab.checkout'),
    match: (m) => says(m, /出来|出去|走了|离开|没事|安全|陈屿|他/),
    run: (m, s) => [
      flag('lab.told', num(s, 'lab.told') + 1),
      ...say('room', 'guide_node', '我这边还是 1。'),
      ...(num(s, 'lab.told') === 0
        ? say('room', S, '她不认说法，只认凭证。跟我们当初对她一样。')
        : says(m, HELP) || says(m, /证明|凭证/)
          ? say('room', S, num(s, 'lab.rejects') > 1 ? EVIDENCE : '先敲 b4ctl checkout，看它要什么凭证。')
          : []),
    ],
  },
  {
    chat: 'room',
    when: (s) => !f(s, 'lab.checkout'),
    match: (m) => says(m, HELP),
    run: (_m, s) =>
      num(s, 'lab.rejects') === 0
        ? say('room', S, 'b4ctl --quorum-halt。')
        : num(s, 'lab.rejects') === 1
          ? [...say('room', S, '先敲 b4ctl checkout，看它要什么凭证。'), flag('lab.rejects', 2)]
          : say('room', S, EVIDENCE),
  },
  {
    chat: 'room',
    when: (s) => f(s, 'lab.checkout') && !f(s, 'lab.quorum'),
    match: (m) => says(m, HELP),
    run: () => say('room', S, AGAIN),
  },
  {
    // 停，还是留
    chat: 'room',
    when: (s) => f(s, 'lab.quorum') && !f(s, 'lab.choice'),
    match: () => true,
    run: (m, s) => {
      if (says(m, /清和|她|你想|guide/i) && !says(m, /你们/)) return once(s, 'pick.her', say('room', 'guide_node', '都可以。', '先上去。'), say('room', 'guide_node', '先上去。'))
      if (says(m, /信|解密|override|打不开/i)) return once(s, 'pick.letter', say('room', S, '左边能解。敲 OVERRIDE，看完再选也不迟。'))
      return once(
        s,
        'pick',
        [...say('room', 'mingche', '说实话我想停', '可停了就没人知道陈屿干过这事了'), ...say('room', S, '我想留着。', '你定，我不后悔。')],
        once(s, 'pick2', say('room', 'mingche', '真的，你敲哪个都行')),
      )
    },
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
    when: (s) => !f(s, 'office.clear') && !f(s, 'said:o.ticket'),
    match: (m) => says(m, /缓存|清了|清过|还在|没用|不行|试过|刷新/),
    run: () => [flag('office.clear'), ...say('office', 'office', '那我这边确实没办法，查不到就操作不了。', '你自己在系统里点一下退课试试，看它怎么说。')],
  },
  {
    chat: 'office',
    match: (m) => any(m, ['receipt', 'course2014']) || says(m, /工单|点了.{0,4}退课|退回|锁定期|D04|011400/i),
    run: (_m, s) =>
      once(
        s,
        'o.ticket',
        say('office', 'office', 'D04？这个单位早就没有了，我来的时候就没有。', '工单退回了我也没办法，你问问别的同学有没有。'),
        once(s, 'o.ticket2', say('office', 'office', '我把课号记下来了，下次开教务例会的时候提一句。', '你该上什么课还上什么课。')),
      ),
  },
  {
    chat: 'office',
    match: (m) => says(m, /旷课|缺勤|不去|学分|成绩|绩点/),
    run: (_m, s) => once(s, 'o.absent', say('office', 'office', '开课目录里没有的课，考核办法管不到它。', '有了成绩单上的变动你再来找我。')),
  },
  {
    chat: 'counselor',
    match: (m) => says(m, /旷课|缺勤|要去|去上课|不去|处分/),
    run: (_m, s) => once(s, 'c.absent', say('counselor', 'counselor', '系统里查不到的课，不会有人给你记旷课。', '先正常上别的课。')),
  },
  {
    chat: 'counselor',
    match: (m) => says(m, /留校|离校|回家|高铁|火车|飞机/),
    run: (m, s) => {
      const stay = says(m, /留校|不回/)
      return once(s, 'c.leave', [
        // 数字校园的离校登记里会多一条，写着“代录”
        flag('leave', { at: s.clock, kind: stay ? '留校' : '离校', where: stay ? '' : (m.text ?? '').slice(0, 40) }),
        ...(stay ? say('counselor', 'counselor', '好，留校登记上了。', '25 号晚上食堂一楼发月饼，记得去领。') : say('counselor', 'counselor', '登记了，路上注意安全。', '27 号晚上十点半前返校，宿舍要查寝。')),
      ])
    },
  },
  {
    chat: 'counselor',
    match: (m) => says(m, /教务|钱老师|问过|没用|查不到|退课|4102|CS1000/i) || any(m, ['receipt', 'course2014']),
    run: (_m, s) =>
      once(
        s,
        'c.course',
        say('counselor', 'counselor', '教务也查不到，那多半是系统的问题。', '你先别管它，我周五开会的时候问一下信息化那边。'),
        once(s, 'c.course2', say('counselor', 'counselor', '还没消息，有了我告诉你。')),
      ),
  },
  {
    chat: 'counselor',
    match: (m) => says(m, /睡不着|难受|压力|害怕|不想|想家|焦虑|哭/),
    run: (_m, s) => once(s, 'c.care', say('counselor', 'counselor', '怎么了？方便的话来我办公室坐坐，五教 5208，这会儿没人。', '不想说也没关系，先去吃点东西。')),
  },

  // ————— 新生广场群
  {
    chat: 'square',
    match: (m) => says(m, new RegExp(`多.{0,4}(一节|一门|课)|${COURSE.room}|${COURSE.code.slice(0, 6)}|四教`, 'i')),
    run: (_m, s) => once(s, 'sq.4102', [...say('square', '韦立', '没有诶'), ...say('square', '钟琳', '四教在哪', '你去茶馆搜搜，我好像刷到过')], once(s, 'sq.4102b', say('square', '林可欣', '你课表截图发出来看看？', '……真有啊'))),
  },
  {
    chat: 'square',
    match: (m) => says(m, /月饼|食堂|吃/),
    run: (_m, s) => once(s, 'sq.food', say('square', '林可欣', '东区二楼最左边，十一点半之前去')),
  },
  {
    chat: 'square',
    match: (m) => says(m, /3[ABC]|三教|教室|怎么走|哪栋/i),
    run: (_m, s) => once(s, 'sq.way', say('square', '郭宇航', '三教是吧，听我的，先下到一楼')),
  },
  {
    chat: 'square',
    match: (m) => says(m, /作业|数分|力学|高数|线代|程设/),
    run: (_m, s) => once(s, 'sq.hw', say('square', '韦立', '第几题', '我也不会，我就问问')),
  },
  {
    chat: 'square',
    match: (m) => says(m, /你好|大家好|新人|认识/),
    run: (_m, s) => once(s, 'sq.hi', say('square', '钟琳', '你好你好，改一下群名片，姓名加学号')),
  },
]

/** 发给明彻的，他转给沈念 */
function pass(chat: ChatId): QueueItem[] {
  return chat === 'mingche' ? say('mingche', 'mingche', '等下，我转给沈念') : []
}

/** 闲聊池。看图说的和听话说的分开 */
const TALK: Partial<Record<ChatId, string[]>> = {
  mingche: ['哈哈', '在骑车，等会儿看', '刚从力学习题课出来，人已经傻了', '你问问沈念，她肯定知道', '先不说了我要迟到了'],
  shennian: ['嗯。', '我在写数分。', '我想一下。', '群里说吧，明彻也能看到。'],
  counselor: ['好的，有问题再联系我。', '在开会，稍后回复。'],
  office: ['系统里没有的课，我这边操作不了。', '今天人比较多，你先自己查一查。'],
}
const LOOK: Partial<Record<ChatId, string[]>> = {
  mingche: ['这个我看不出啥，你问问沈念', '这张跟那课有关系吗'],
  shennian: ['这张和课应该没关系。', '看过了，没有新东西。'],
  counselor: ['收到，我看一下。'],
  office: ['图片我这边打不开，你用文字说。'],
}

/** 没有匹配到任何剧情时：求助给提示，闲聊给一句人话，再多就不回了 */
export function idle(chat: ChatId, m: Msg, s: Save): QueueItem[] {
  if (chat === 'square' || f(s, 'ending')) return []
  const h = hint(s)
  const helper = ['group', 'three', 'mingche', 'shennian', 'office'].includes(chat)
  // 连着两句没人接，就当是卡住了
  const mk = 'mute:' + chat
  const muted = num(s, mk) > 0 && !s.queue.length
  const mute = [flag(mk, num(s, mk) + 1)]
  if (helper && (says(m, HELP) || muted) && h.lines.length && (chat !== 'office' || h.chat === 'office')) {
    const n = told(s, h.id)
    const line = h.lines[Math.min(n, h.lines.length - 1)]
    const done = [flag(mk, 0), flag('ask:' + h.id, Math.min(n + 1, h.lines.length))]
    // 登进后台以后，她还在四个人的群里，正事换个地方说
    if (chat === 'group' && f(s, 'ops')) {
      const c: ChatId = h.chat === 'group' ? S : h.chat
      return [...done, ...once(s, 'away', say('group', S, '别在群里问。')), ...say(c, h.from, line)]
    }
    const who: PersonId = chat === 'mingche' || chat === 'shennian' ? chat : h.from
    return [...done, ...say(chat, who, line)]
  }
  if (chat === 'group' && m.shot) {
    const n = num(s, 'grp.shot')
    const pool = ['这张看不出啥', '跟 4102 有关系吗', '先放着']
    return [...mute, ...(n < pool.length ? [flag('grp.shot', n + 1), ...say('group', 'mingche', pool[n])] : [])]
  }
  const seeing = !!m.shot || !!m.file
  const pool = (seeing ? LOOK : TALK)[chat]
  if (!pool?.length) return mute
  const k = (seeing ? 'idle.look.' : 'idle.') + chat
  const n = num(s, k)
  return n < pool.length ? [flag(k, n + 1), ...(seeing ? mute : []), ...say(chat, chat, pool[n])] : mute
}
