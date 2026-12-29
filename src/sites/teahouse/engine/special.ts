import { CHENYU, COURSE, MINGCHE, QINGHE } from '@/kernel/facts'
import type { World } from '@/world/ledger'

const Q = QINGHE.bbs
const F = MINGCHE.bbs
type Say = [by: string, text: string, after?: number]

/** 新开的帖子在说那门课、那个教室、那几个人。能说的只有大家本来就知道的 */
export function aboutStory(w: World, text: string): [string, string][] | undefined {
  const over = w.flags.ending
  const joined = !!w.flags.joined
  const late = w.clock >= 2 * 1440
  if (new RegExp(`CS1000|${COURSE.room}|${COURSE.oldCode}`, 'i').test(text) || /多(了|出来?)(一|1) ?[节门]课|凭空.{0,6}课|空白的?课/.test(text)) {
    if (over === 'HALT') return [['喝粥不加糖', '那个帖子里说已经没了，你的还在吗？'], [F, '没了，放心，以后也不会有了'], ['干饭不积极', '所以到底是什么课，你们倒是说啊']]
    if (over) return [[F, '上完了，过了，别问了'], ['干饭不积极', '听说给了 P？这种课在哪儿选'], ['喝粥不加糖', '他们说不开了']]
    return [
      ['喝粥不加糖', '[这个帖子](/t/cs1000a)说的是不是同一件事？楼主早上发的，你去那边对一下'],
      ...(joined ? [] : ([[Q, '我也有。来我那个帖子里看一下吧，群号在上面，人多一点好说话。']] as [string, string][])),
      ['干饭不积极', '计算机的课号从 1001 开始，1000 是哪儿冒出来的，我大四了没见过'],
      ...(new RegExp(COURSE.room).test(text) ? ([['版聊终结者', '4 打头的教室？没有四教，每年九月都要说一遍，[自己看](/t/sijiao19)']] as [string, string][]) : []),
      joined ? [F, '群里说群里说，这帖子一会儿又歪了'] : [F, '！！！又来一个？快去那个帖子里进群'],
      ...(late ? [] : ([['夏天的风_', '清缓存了吗（我只会这一句）']] as [string, string][])),
    ]
  }
  if (/许清和|清和|qinghe/i.test(text)) {
    if (over === 'HALT') return [['小满不满', '她主页显示注销了 我想谢谢她来着 我室友那次多亏了她'], ['九栋东头', '半夜再发帖没人回了'], ['苏北小土豆', '谁知道她是哪个院的吗！！澡堂那次我都没好好谢！！']]
    if (over) return [['小满不满', '她好像不回帖了 希望她一切都好'], ['九栋东头', '半夜再发帖没人回了']]
    if (/ai|机器|假|不是人|可疑|奇怪|骗/i.test(text)) return [['显眼包本包', '她要是机器人，那她比我室友像人'], ['寒江雪', '有证据写证据，没证据是第 2 条。'], ['小满不满', '她帮过我 别这么说人家'], ['九栋东头', '半夜一点四十发帖，一点四十一就有人回。我当时没觉得奇怪，现在有一点']]
    return [['小满不满', '是不是 qinghe_26 我室友中暑那次就是她教我的 人很好'], ['苏北小土豆', '她是我恩人！！澡堂那次！！'], ['西区第一困', '凌晨四点还在教人配蟑螂药，作息比我还乱'], ['寒江雪', '真名别往上贴，有事发私信。']]
  }
  if (new RegExp(CHENYU.bbs, 'i').test(text)) return [['桌子不够长', '他讲义我们还在用。人 16 年就毕业了，论坛没再上过'], ['old_dog', '挖过一次坟，没等到人'], ['不挂科不改名', '他的 CSAPP 在我这儿，书边上全是字']]
  if (/林知远/.test(text)) return [['四又四分之三', '没听过，通讯录里搜过吗，可能早就不在这儿了'], ['老梧桐', '这个名字有点印象，做控制的？记不清了。']]
  if (/周明彻|沈念|陆行舟|周明澈/.test(text)) return [['寒江雪', '真名别往上贴，有事发私信。'], ['显眼包本包', '这是谁，考试第一名吗']]
  if (/嗡嗡|排风亭|草坪.{0,6}(响|声)|中区.{0,8}(响|声音)/.test(text)) return [['江西人不怕辣', over === 'HALT' ? '停了，昨天还有，现在一点声音都没有，我反而睡不着' : '我住 2 栋，天天听，[那个帖子](/t/weng26)里有人报过修，说没超标'], ['阿橙_2026', over === 'HALT' ? '真的停了，我把耳朵贴墙上听了半天' : '贴着枕头最明显，坐起来就没了'], ['糖醋小狗', '中区限定白噪音']]
}

/** 在 CS1000A 那一帖里说话。qinghe_26 和 fermi_bike 会接 */
export function inCsThread(w: World, text: string, to: string | undefined, used: Set<string>): Say[] {
  const over = w.flags.ending
  const joined = !!w.flags.joined
  const pick = (...xs: string[]) => xs.find((x) => !used.has(x))
  const out: Say[] = []
  const say = (by: string, line: string | undefined, after?: number) => void (line && out.push([by, line, after]))
  if (over) {
    if (/怎么|退|课|后来|什么/.test(text)) say(F, pick(over === 'HALT' ? '你还问我，你坐在键盘前面的' : '成绩你自己不是看得见吗', '回去睡觉，明天放假'))
    say('喝粥不加糖', pick('楼主好像不在了，那我就当你们都没事了', '好的，不蹲了'))
    return out
  }
  if (/ai|机器人|真人|不是人|你是谁/i.test(text) && (to === Q || !to)) {
    say(Q, pick('怎么突然说这个呀。你先别急，群里人多，来群里说吧。', '我就是管院的，早上看见课表吓了一跳，才发的帖。你吃饭了吗？', '嗯嗯。那你今天早点回去，到了说一声。'))
    if (!joined) say('显眼包本包', pick('这年头发个帖还要先证明自己是人'))
    return out
  }
  if (/在哪|哪栋|4102|四教|教室/.test(text)) {
    say(F, pick('我骑车绕了东区一圈，没有一栋楼的门牌是 4 开头的', '还没找到，找到了群里说'))
    say(Q, pick('没有的教室就不用找啦，周四别去就是了。'))
    return out
  }
  if (/多少分|学分|不去|旷|缺勤|周四/.test(text)) {
    say(Q, pick('别去就好了，我们几个说好一起当没有这节课。'))
    say(F, pick('两个学分呢，不去算缺勤，我现在就卡在这儿'))
    return out
  }
  if (/没有|没多|正常/.test(text) && /我(的|也)?.{0,4}没有|我没|正常/.test(text)) {
    say(Q, pick('没有就好，安心上课去吧。'))
    return out
  }
  if (/怎么(退|办)|退了|退掉|退不|工单|提示/.test(text)) {
    say(F, pick('你点几次了？我三次三个说法，你跟我对一下是不是一样的', '第二次会给你一张工单，存一下，别关'))
    if (!joined) say(Q, pick('那你也进群吧，群号在上面。我们把提示放在一起看。'))
    return out
  }
  if (joined) {
    say(F, pick('你不是在群里吗，怎么又回这儿来了', '群里回我啊', '你在这儿发我还以为又多一个人'))
    if (to === Q) say(Q, pick('群里说吧，这边我看得慢。', '看到啦，群里回你。'))
    return out
  }
  say(Q, pick('那你也进群吧，群号在上面。', '群号在 6 楼，点一下就能进来，不用怕。', '在呢。进群说吧，这里一会儿就翻过去了。'), to === F ? 6 : 3)
  say(F, pick('第三个！！快进群，就差一个了', '进群啊，愣着干嘛', '你先进群，我刚骑到三教，到了回你'), to === F ? 2 : 7)
  if (!used.size) say('西区第一困', '人越来越多了，听着有点吓人', 40)
  return out
}
