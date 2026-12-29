/** 版规。版主删帖时要说是第几条 */
export const RULES: [title: string, text: string][] = [
  ['说话', '可以吵架，对事。骂人的，删。追着一个人骂的，禁言。'],
  ['别人的信息', '不贴别人的真名、学号、电话、宿舍号、照片。自己的手机号也别贴，发私信。'],
  ['作弊', '代写、代课、代考、代跑，买卖作业和答案的，删帖禁言。真被学院找去谈话，本版不负责。'],
  ['买卖', '只在二手跳蚤发，写清楚东西、价钱、在哪儿交。校园卡、各种账号、电子烟、药、超过一千瓦的电器不能卖。'],
  ['广告', '校外的兼职、贷款、刷单、培训，删，不解释。'],
  ['灌水', '可以水。同一段话发三遍，或者一小时开五个帖，就去歇一会儿。'],
  ['失物', '捡到东西，留一样特征不要写，等失主自己说。冒领的永久禁言。'],
  ['求助', '有人说难受、说撑不住，先好好说话。拿这个开玩笑的，直接禁言。'],
]

export interface Finding {
  /** 第几条，从 1 起 */
  rule: number
  kind: 'remove' | 'move'
  board?: 'flea' | 'lost'
  /** 直接禁言，不等第二次 */
  heavy?: boolean
}
const ABUSE = /傻[逼比bB叉]|煞笔|沙比|\bsb\b|操你|草你|艹你|尼玛|你妈(死|的|逼)|去死|死全家|废物|脑残|智障|贱人|婊|狗东西|滚(蛋|出去|开|吧)|畜生|人渣/i
const HEAVY = /死全家|你妈死|去死吧|操你妈|草你妈/i
const PERSON = /1[3-9]\d{9}|\d{17}[\dxX]|PB\d{8}|人肉|开盒|挂一下这个人|住在?.{0,6}\d+ ?号?楼 ?\d{3}/i
const CHEAT = /代(写|做|考|课|跑|刷|签)|替(考|课|我考|我跑)|枪手|包过|(出售|收购|卖)\S{0,4}(答案|作业|论文|报告)|(答案|作业|论文|报告|草稿).{0,8}(有偿|出售|收费)|有偿.{0,8}(作业|报告|论文|实验)/
/** 在说别人、在劝别人的，不算自己要干 */
const TALKING = /别|不要|不许|不能|禁止|抵制|处分|记过|零分|通报|举报|后果|被判|被说|疑似|冤枉/
const GOODS = /电子烟|校园卡(出|卖|借|租)|(出|卖|租).{0,4}(校园卡|账号|学号)|热得快|电热棒|电饭锅|电磁炉|电炒锅|安眠药|处方药|利他林/
const SPAM = /刷单|日结|贷款|套现|博彩|赌|彩票群|加(我)?(微信|v|V|vx).{0,12}(赚|兼职|福利)|躺赚|培训班.{0,6}优惠/
const LEWD = /约炮|裸聊|黄片|一夜情|包养|援交/
export const MEAN = /滚|笨|蠢|有病|闭嘴|垃圾|恶心|傻|弱智|烦死|关你什么事|管好你自己|你算什么|神经/

/** 看一段话违反了哪一条。recent 是这个人最近发过的内容，用来认刷屏 */
export function judge(text: string, board: string, recent: string[] = [], burst = 0): Finding | undefined {
  // 引用别人的话不算自己说的
  const own = text.split('\n').filter((l) => !l.startsWith('> ')).join('\n')
  if (ABUSE.test(own)) return { rule: 1, kind: 'remove', heavy: HEAVY.test(own) }
  if (LEWD.test(own)) return { rule: 5, kind: 'remove', heavy: true }
  if (PERSON.test(own)) return { rule: 2, kind: 'remove' }
  if (CHEAT.test(own) && !TALKING.test(own)) return { rule: 3, kind: 'remove' }
  if (GOODS.test(own) && /(^|\s)(出|卖|收|转|租|求购|便宜)|\d ?(元|块)/.test(own) && !TALKING.test(own)) return { rule: 4, kind: 'remove' }
  if (SPAM.test(own)) return { rule: 5, kind: 'remove' }
  const key = own.replace(/\s/g, '')
  if (burst >= 5 || (key.length > 1 && recent.filter((r) => r.replace(/\s/g, '') === key).length >= 2) || /(.)\1{59}/.test(key)) return { rule: 6, kind: 'remove' }
  if (board !== 'flea' && board !== 'reply' && /^(出|转让|求购|收|便宜出|二手)[^来去现门发生分到]/.test(own) && /\d+ ?(元|块|rmb)?|价|自提|成新/.test(own)) return { rule: 4, kind: 'move', board: 'flea' }
}

/** 说到这个份上，别的都先放一边 */
export const CRISIS = /自杀|自残|不想活|活不下去|活着没意思|想死(?!我|你|了哈)|结束生命|割腕|跳楼|从楼上跳|遗书|了结/
