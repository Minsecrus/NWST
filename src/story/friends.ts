import type { Msg, Shot } from '@/kernel/types'
import { act, of, type World } from '@/world/ledger'
import { squareMembers } from './members'

declare module '@/world/ledger' {
  interface ActMap {
    /** 在群里点头像加好友 */
    'chat.add': { who: string }
    /** 发给新加的同学。剧情里那几位的会话不走这里 */
    'chat.dm': { who: string; text?: string; shot?: Shot; file?: { name: string; text: string } }
  }
}

type Rule = [RegExp, string[]]
interface Mate {
  hello: string[]
  rules: Rule[]
  /** 都没接上时，按顺序说，说完就不再回 */
  rest: string[]
}
/** 会通过好友申请的四位，都是广场群里常说话的 */
export const MATES: Record<string, Mate> = {
  郭宇航: {
    hello: ['兄弟你也找不到教室吗'],
    rules: [
      [/3[ABC]|三教|教室|怎么走|哪/i, ['三教我现在是专家', '3A 和 3C 中间有个连廊，3B 只能从一楼上', '别信二楼那个指示牌']],
      [/4102|四教|多.{0,4}课/, ['四教？', '你要是找到了告诉我怎么走，我肯定找不到']],
      [/体测|跑步|一千米/, ['我昨晚跑了一圈半', '剩下的下次再说']],
      [/作业|力学|数分/, ['我力学小测对了四道，一共五道，错的是送分题']],
    ],
    rest: ['哈哈哈哈', '我先走了，提前二十分钟出门比较稳'],
  },
  林可欣: {
    hello: ['嗨～是拼月饼的吗', '不是也没关系'],
    rules: [
      [/月饼|拼单|食堂|吃|饭/, ['鲜肉月饼每人限四个，我想要八个，你懂我意思吧', '东区二楼最左边，十一点半之前去']],
      [/4102|四教|多.{0,4}课/, ['我也是计院的，我课表上没有诶', '你截图问问教务？']],
      [/作业|数分|程设|程序|实验/, ['第 7 题先证有界', '后面我也不会']],
      [/社团|招新/, ['周末一起去看吗，听说开物社发贴纸']],
    ],
    rest: ['哈哈好', '我去上课啦'],
  },
  钟琳: {
    hello: ['你好，有事直接说就行'],
    rules: [
      [/高铁|回家|中秋|放假|返校/, ['周四下午走，周日回', '票是九月初抢的，现在只剩站票了']],
      [/4102|四教|多.{0,4}课/, ['茶馆有个帖子好像就是说这个的', '你往前翻翻']],
      [/伞/, ['已经有人领走了，谢谢']],
      [/作业|数分|题/, ['第三次作业第 7 题我做出来了', '先证单调有界，再对递推式两边取极限', '最好自己写一遍']],
    ],
    rest: ['嗯嗯', '我去图书馆了，晚点回你'],
  },
  韦立: {
    hello: ['+1'],
    rules: [
      [/早八|上课|迟到/, ['早八的教室里一半是人，一半是书包']],
      [/图书馆|东图|座位|占座/, ['四楼靠窗', '九点以后也有位置，因为大家都去写作业了，没人是来看书的']],
      [/4102|四教|多.{0,4}课/, ['没有。', '所以你比我多两个学分']],
      [/数学|数分|作业|题/, ['显然。', '开玩笑的，我也没写']],
    ],
    rest: ['行', '（对方正在写数分）'],
  },
}
const COMMON: Rule[] = [
  [/清和|待编|2616/, ['名片上写待编的那个？没见过真人']],
  [/你好|在吗|哈喽|hi|hello|嗨/i, ['在']],
  [/谢/, ['客气']],
  [/中秋/, ['中秋快乐']],
]

/** 好友申请：没提过、等对方通过、已经是好友 */
export function friendship(w: Pick<World, 'acts' | 'clock'>, who: string): 'none' | 'asked' | 'friend' {
  const a = of(w as World, 'chat.add').find((x) => x.who === who)
  return !a ? 'none' : who in MATES && w.clock >= a.at + 2 ? 'friend' : 'asked'
}
export const mates = (w: World) => Object.keys(MATES).filter((n) => friendship(w, n) === 'friend')
export const asked = (w: World) => of(w, 'chat.add').map((a) => a.who).filter((n) => friendship(w, n) === 'asked')

/** 这一句对方怎么回。同样的话第二次问就不再答一遍 */
function respond(who: string, mine: { text?: string; shot?: Shot; file?: unknown }[], i: number): string[] {
  const m = MATES[who]
  const rules = [...m.rules, ...COMMON]
  const hit = (t?: string) => (t ? rules.findIndex(([re]) => re.test(t)) : -1)
  const said = mine.slice(0, i)
  if (!mine[i].text) return said.some((x) => !x.text) ? [] : ['这是啥']
  const k = hit(mine[i].text)
  if (k >= 0 && !said.some((x) => hit(x.text) === k)) return rules[k][1]
  const idle = said.filter((x) => x.text && (hit(x.text) < 0 || said.slice(0, said.indexOf(x)).some((y) => hit(y.text) === hit(x.text)))).length
  return m.rest[idle] ? [m.rest[idle]] : []
}

/** 和这位同学的全部对话。时间到了的才有 */
export function thread(w: World, who: string): Msg[] {
  const add = of(w, 'chat.add').find((x) => x.who === who)
  if (!add || friendship(w, who) !== 'friend') return []
  const mine = of(w, 'chat.dm').filter((a) => a.who === who)
  const at = add.at + 2
  return [
    { id: add.id + '.ok', at, from: 'sys', text: `你们已经是好友了` },
    ...MATES[who].hello.map((text, k): Msg => ({ id: `${add.id}.${k}`, at, from: who, text })),
    ...mine.flatMap((a, i): Msg[] => [
      { id: a.id, at: a.at, from: 'me', ...(a.text ? { text: a.text } : {}), ...(a.shot ? { shot: a.shot } : {}), ...(a.file ? { file: a.file } : {}) },
      ...respond(who, mine, i).map((text, k): Msg => ({ id: `${a.id}.${k}`, at: a.at, from: who, text })),
    ]),
  ]
}

const COLLEGE: Record<string, string> = { '01': '数学科学学院', '02': '物理学院', '11': '计算机学院', '16': '管理学院' }
/** 群名片上能看到的，也就这些 */
export function classmate(name: string): [string, string][] {
  const id = squareMembers(false).find((m) => m.card.startsWith(name + '-'))?.card.split('-')[1]
  return id ? [['学号', id], ...(COLLEGE[id.slice(4, 6)] ? [['院系', COLLEGE[id.slice(4, 6)]] as [string, string]] : [])] : []
}
export const addFriend = (who: string) => act('chat.add', { who })
