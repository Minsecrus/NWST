import { COURSE } from '@/kernel/facts'
import { monthDay, office, stamp } from '@/world/time'
import { awake } from './letters'
import { DUES, NEWS, TA } from './term'
import type { Echo } from './world'

// 讨论区里谁会接话、怎么接。认得出话题才有人回，认不出就没有人回。

type Who = string
interface Topic {
  id: string
  re: RegExp
  not?: RegExp
  /** 依次出现的回帖：谁、隔几分钟、说什么。老师按办公时间算 */
  say: [who: Who, mins: number, text: string][]
}
interface Ask {
  course: string
  title: string
  text: string
  at: number
  /** 在谁开的哪个帖子里，自己新开的不填 */
  thread?: string
  /** 这门课里已经有人答过我的话题 */
  seen?: Set<string>
}
const topic = (id: string, re: RegExp, ...say: Topic['say']): Topic => ({ id, re, say })

const M = '助教 江悦'
const P = '助教 程一诺'
const C = '助教 沙一鸣'
const I = '助教 应书瑶'
const HW: Record<string, RegExp> = { 1: /第\s*[1一]\s*题/, 2: /第\s*[2二]\s*题/, 3: /第\s*[3三]\s*题/, 4: /第\s*[4四]\s*题/, 5: /第\s*[5五]\s*题/ }
const or = (...re: RegExp[]) => new RegExp(re.map((r) => r.source).join('|'), 'i')

const MATH: Topic[] = [
  topic('m.sub', or(HW[5], /子列|B-?W|bolzano/), [M, 11, '第 5 题楼里有个帖子刚讲过，“第二个子列从哪来”那个。关键是对留在 a 外面的那些项再用一次。']),
  topic('m.p', or(HW[4], /固定.{0,6}p\b|n\s*\+\s*p/), ['竺青', 4, '我写的不能，例子用的调和级数。'], [M, 13, '楼上对。记得把“对每个固定的 p 差趋于 0”这件事也验证一下，光说发散只有一半分。']),
  topic('m.gold', or(HW[3], /0\.618|黄金|1\/\(1\s*\+\s*x|斐波那契/), ['裘实', 5, '前几项 1，1/2，2/3，3/5，5/8，一看就是斐波那契'], [M, 14, '极限谁都会算，这题分数在 q 上。先证每一项都不小于 1/2，再看 (1+xₙ)(1+xₙ₋₁) 至少是多少。']),
  topic('m.q', or(HW[2], /压缩|等比/), [M, 12, '先只写一步：|a₃ − a₂| ≤ q|a₂ − a₁|。再写一步。第三步你就会了。']),
  topic('m.sin', or(HW[1], /sin\s*k|cauchy|柯西/), ['宁采薇', 6, 'sin 直接放成 1 就行，别去想它的值'], [M, 15, '放成 1 之后就是等比级数的尾巴。N 用 log 表示，不用算出来，写“取 N 使 1/2ᴺ < ε”就可以。']),
  topic('m.diff', /求导|导数|洛必达|泰勒/, [M, 9, '没讲的不能用。这周还请大家继续假装不会求导。'], ['郁文彬', 13, '已经假装两周了。']),
  topic('m.lec', /课件|没听懂|听不懂|跟不上/, ['丁语桐', 5, '同，周日习题课去坐前三排，江悦讲得比较慢。'], [M, 16, '卡在哪一页？说出来我周日多讲十分钟。']),
  topic('m.exam', /期中|考试|往年|范围/, ['卞思齐', 6, '第 10 周，还早。但是我已经开始怕了'], [M, 14, '范围到微分中值定理之前，五道大题。没有往年卷可以发，顾老师不让。']),
  topic('m.book', /教材|课本|上册|电子版/, ['季扬', 5, '教材科今天到了一批，下午三点前去，带学生证。'], [M, 18, '题号以教学网为准，别按书上的写。电子版的链接请不要发在这里。']),
]
const PHYS: Topic[] = [
  topic('p.rope', or(HW[1], /绳|绕|圆柱|圈/), ['毕海洋', 4, '2.44 圈，ln100 除以 0.3 再除以 2π。'], [P, 13, '别忘了写推导，光有圈数只给一半。']),
  topic('p.drag', or(HW[2], /上抛|落回|终极速度|阻力/), ['丁语桐', 6, '上去和下来各写一个方程，分母一个是加一个是减，两边高度相等。'], [P, 15, '秦老师今天发的通知里也说了，分两段。']),
  topic('p.wedge', or(HW[3], /斜面|滑块/), [P, 11, '四个未知数，四个方程：滑块两个，斜面一个，再加“滑块贴着斜面走”。最后代 M 很大检查一下。']),
  topic('p.leaf', or(HW[4], /梧桐|叶子|钥匙|估算|楼高/), ['贾一帆', 3, '叶子数据我贴过，随便用。楼高我数了，四层，层高在资料里那张表上有。'], [P, 17, '写清楚数据哪来的。40 秒那种答案我每年都要见一次。']),
  topic('p.late', /迟交|八折|晚交|补交|没写完/, ['曲鸣', 4, '八折，别问，问就是八折。'], [P, 12, '是。没写完也先交，空着的题反正不会因为晚交长出来。']),
  topic('p.bead', /圆环|小珠|平衡位置/, [P, 14, '在转动系里画受力，多一个离心力，沿切向平衡就行。稳不稳定，往旁边挪一点看它回不回来。']),
  topic('p.cor', /科里奥利|铁轨|火车|偏东|漩涡/, ['毕海洋', 5, '我现在坐高铁都在想压的是哪边。'], [P, 16, '往前进方向的右边，北半球都是。大小用 sin 纬度。']),
  topic('p.balloon', /气球/, ['贾一帆', 3, '请看我的实验报告。']),
  topic('p.exam', /期中|考试|A4/, ['季扬', 7, '一张 A4，手写，别想着打印。'], [P, 15, '第 9 周。题目像作业，考前把作业重做一遍。']),
  topic('p.qa', /答疑|秦老师在/, [P, 8, '周二晚上七点到九点，3B205。']),
]
const PROG: Topic[] = [
  topic('c.cal', or(HW[3], /月历|周几|蔡勒|格式错误|行末/), ['车以安', 3, '格式错误九成是周日后面多了一个空格。'], [C, 9, '或者月底正好是周日，多换了一行。用 2026 年 2 月和 2027 年 2 月各测一次。']),
  topic('c.fac', or(HW[1], /质因数|分解|星号|超时|TLE/), ['吴迪', 4, 'i * i <= n，别写到 n。'], [C, 10, '还有一个坑：循环结束后剩下的 n 如果大于 1，它自己就是最后一个质因数。']),
  topic('c.col', or(HW[2], /3n|步数|负数|溢出/), ['谭可欣', 4, 'long long，然后 printf 也要 %lld，别问我怎么知道的。'], [C, 11, 'n 等于 1 的时候输出 0 1，单独想一下你的循环会不会多走一轮。']),
  topic('c.inv', or(HW[4], /不变式|power|快速幂/), [C, 12, '一句话：r 乘 x 的 n 次方不变。然后说奇数偶数各怎么保持的，次数是 log 级别。写三行就满分。']),
  topic('c.code', /#include|int\s+main|scanf|printf|for\s*\(/, ['李博文', 6, '缩进先弄好，别人才愿意看。'], [C, 13, '开 -Wall 编译一遍，把警告贴上来。没有警告的话，把它在哪个输入上出错写出来。']),
  topic('c.env', /gcc|环境|安装|wsl|vscode|vs ?code|dev-?c|编译器/i, ['车以安', 4, '开物社的 Freeshell，打开网页就有 gcc，不用装。'], [C, 15, '电脑上也装一个，机考用的是命令行。']),
  topic('c.ai', /大模型|AI|gpt|豆包|抄|查重/i, ['华子墨', 5, '查重真的能查出来，我室友的室友被叫去喝茶了。'], ['魏承中', 60, '来 5304，自带代码，一行一行讲给我听。讲得出来就不算抄。']),
  topic('c.judge', /评测|测试点|排队|WA|答案错误/, [C, 10, '现在每个点都给看输入输出，先自己对一遍。对完还不明白，把输入和你的输出贴上来。']),
  topic('c.exam', /机考|期中|考试/, ['祝嘉豪', 5, '断网，只有一本 K&R，建议现在就开始背目录。'], [C, 14, '第一道是作业原题。每年都有人不信。']),
  topic('c.big', /大作业|贪吃蛇|小游戏/, ['林书豪', 6, '贪吃蛇不行，那贪吃牛呢'], ['魏承中', 90, '也不行。']),
]
const ICS: Topic[] = [
  topic('i.team', /组队|队友|一组|分组|搭档/, ['赵子龙', 3, '我还没有队友！你在分组页点我一下，我随时在。'], [I, 12, '实验 3 分组周日 22:00 截止，对方同意才算数。']),
  topic('i.lab2', /logisim|加法器|实验\s*2|红色|sub/i, ['牛犇', 4, '先查有没有连接点多出来，我红了四次都是这个。'], [I, 13, '一位先做对，再复制四份。减法线除了接四个异或门，还要接 c0。']),
  topic('i.report', /报告|四页|模板/, ['李星河', 5, '波形图不算页数，安老师亲口说的。'], [I, 15, '模板在“资料”里，照着四个标题写就行。']),
  topic('i.hex', or(HW[1], /6\.75|十六进制|C0D8/), ['毕思源', 5, '我算出来开头是 C0，你呢'], [I, 12, '算完反着解码一次，能回到 −6.75 就对了。符号位别忘。']),
  topic('i.gap', or(HW[2], /间隔|相邻|16777217/), [I, 11, '有效数字 24 位。2²⁴ 到 2²⁵ 这一段，最低一位的权是 2。往上每翻一倍，间隔也翻一倍。']),
  topic('i.loop', or(HW[3], /float|循环|1\.0000/), ['祝嘉豪', 2, '1.000000119，它从 1 旁边走过去了。'], [I, 14, '把前 12 行贴在作业里，再说一句它在哪儿跨过去的。']),
  topic('i.ulp', or(HW[4], /相对误差|舍入/), ['车以安', 5, '分子往大估，分母往小估，e 就约掉了。'], [I, 16, '楼上说的就是全部了，写的时候把“最多半个刻度”这句补上。']),
  topic('i.root', or(HW[5], /有理化|√|根号/), [I, 12, '乘上共轭那一项再除回来。写完想一想，以后还有哪些式子会这样丢掉精度。安老师会看这一题。']),
  topic('i.vote', /表决|全加器|与非|锁存/, ['车以安', 6, '我在那个帖子里激动过了，先列真值表。'], [I, 17, '下周四之前不用急，这份作业 10 月 8 日才交。']),
  topic('i.exam', /期中|考试|汇编/, ['李佳蔚', 6, '学姐说最后一道大题是手翻汇编，现在还一个字没学呢。'], [I, 15, '第 9 周，不用计算器。期末那道大题等学到再说。']),
  topic('i.old', /指导书|旧版|2014|cs1002a-lab/i, ['华子墨', 4, '在 CourseGit 上，搜 cs1002a-lab。'], [I, 18, '可以看，实验内容以今年发的为准。']),
]

const HELPERS: Record<string, { ta: string; topics: Topic[]; prof: string }> = {
  'MATH1001.03': { ta: M, topics: MATH, prof: '顾怀谨' },
  'PHYS1001A.01': { ta: P, topics: PHYS, prof: '秦越' },
  'CS1001A.02': { ta: C, topics: PROG, prof: '魏承中' },
  'CS1002A.01': { ta: I, topics: ICS, prof: '安知夏' },
}

const GHOST = new RegExp(`${COURSE.code.replace('.', '\\.')}|CS1000|${COURSE.room}|多了?一(门|节)课|置课|退不掉`, 'i')
const DUE = /截止|什么时候交|几号交|哪天交|ddl|deadline|还能交/i
const GRADE = /成绩|出分|什么时候(改|批|发)|批改|多少分/
const BEG = /求答案|答案(发|给|借)|借(我)?抄|抄一下|有没有答案|代写/
/** 谁都可能接的话。按课换人 */
const COMMON: Topic[] = [
  topic('x.moon', /中秋|月饼|回家|放假/, ['a', 4, '食堂一楼有卖散装的，五仁剩得最多。'], ['b', 9, '我买的。']),
  topic('x.early', /早八|起不来|好困|好累|困死/, ['a', 3, '第二排靠窗那位就是我，请踢醒我。']),
  topic('x.food', /食堂|吃什么|饿|奶茶/, ['a', 5, '二食堂的牛肉面，十一点五十之前去。']),
  topic('x.quit', /崩溃|学不会|太难|不想学|劝退|好难/, ['a', 6, '第三周都这样，我室友上周说要退学，昨天又去图书馆占座了。'], ['b', 11, '是我，占到了。']),
  topic('x.hi', /^(大家好|有人吗|冒个泡|hello|hi|报到|打卡)/i, ['a', 4, '有。']),
]
const MATES: Record<string, [string, string]> = { 'MATH1001.03': ['裘实', '季扬'], 'PHYS1001A.01': ['曲鸣', '梅雨辰'], 'CS1001A.02': ['甘霖', '汤圆'], 'CS1002A.01': ['甘霖', '李星河'] }

const PROF = new Set(['顾怀谨', '秦越', '魏承中', '安知夏'])
const when = (at: number, who: string, mins: number) => (PROF.has(who) ? office(at, mins) : awake(at, mins))

export function respond({ course, title, text, at, thread, seen = new Set() }: Ask): Echo[] {
  const all = thread ? text : `${title}\n${text}`
  const h = HELPERS[course]
  const echo = (id: string, ...say: Topic['say']): Echo[] => (seen.has(id) ? [] : say.map(([who, mins, t]) => ({ at: when(at, who, mins), who, text: t, topic: id })))
  if (!h) return elective(course, all, at, echo)
  const [a, b] = MATES[course]
  if (GHOST.test(all)) return echo('ghost', [a, 5, '没有啊，我课表就正常那几门。你截图问问辅导员？'], [b, 12, '我也没有。'])
  if (BEG.test(all)) return echo('beg', [h.ta, 8, '这里不发答案。写到哪一步了？贴出来，我看看差在哪。'], ...(course === 'CS1001A.02' ? ([['魏承中', 30, '这条我看见了。']] as Topic['say']) : []))
  if (DUE.test(all)) {
    const n = /(?:作业|实验|小测)\s*([1-3一二三])/.exec(all)?.[1]
    const kind = /实验|报告/.test(all) ? 'lab' : /小测|测验/.test(all) ? 'quiz' : /分组/.test(all) ? 'team' : 'hw'
    const k = n ? '一二三'.indexOf(n) + 1 || Number(n) : 0
    const list = DUES.filter((d) => d.course === course)
    const d = list.find((x) => x.item === kind + k) ?? list.find((x) => x.due > at && x.item.startsWith(kind)) ?? list.find((x) => x.due > at)
    if (d) return echo('due.' + d.item, [h.ta, 7, d.due > at ? `${d.title}，${monthDay(d.due)} ${stamp(d.due).slice(11)}。日历里都有。` : `${d.title}已经截止了，${monthDay(d.due)}的。`])
  }
  const own = h.topics.find((t) => t.re.test(all) && !t.not?.test(all) && !seen.has(t.id))
  if (own) return echo(own.id, ...own.say)
  if (GRADE.test(all)) return echo('grade', [h.ta, 9, course === 'CS1001A.02' ? '代码当场出分，书面题我每天晚上九点看。' : '网上交的当天晚上改，纸上交的要等收齐，两三天。'])
  const chat = COMMON.find((t) => t.re.test(all) && !seen.has(t.id))
  if (chat) return echo(chat.id, ...chat.say.map(([who, m, t]) => [who === 'a' ? a : b, m, t] as [string, number, string]))
  if (/@?助教|老师/.test(all)) return echo('call', [h.ta, 10, '在。写具体一点，哪一题，卡在哪一步？'])
  return []
}

/** 别的课只有老师自己看，隔天在办公时间回 */
function elective(course: string, text: string, at: number, echo: (id: string, ...say: Topic['say']) => Echo[]): Echo[] {
  const prof = course.includes('|') ? course.split('|')[1] : ''
  if (!prof) return []
  const say = (id: string, t: string): Echo[] => echo(id, [prof, 0, t]).map((e) => ({ ...e, at: office(at, 90) }))
  if (BEG.test(text)) return say('beg', '没有标准答案，写你自己的。')
  if (DUE.test(text)) return say('due', '以作业页上写的时间为准，迟交一天扣一成。')
  if (/字数|格式|多少字|手写|打印|pdf|word/i.test(text)) return say('form', '作业页上写了字数，多一点少一点没有关系。格式不限，看得清就行。')
  if (/考试|期末|考核|给分|点名|签到/.test(text)) return say('exam', '考核办法第一次课讲过，平时作业和期末各占一半左右。课来听就好，不突然点名。')
  if (/补选|第二轮|刚选|落下|前两周|补课/.test(text)) return say('join', '第二轮进来的同学不用慌，前两次课借同学的笔记翻一遍，来听第三次就能接上。')
  if (/教材|参考书|哪本/.test(text)) return say('book', '不指定教材。考核办法和要读的东西都写在资料页上。')
  return []
}

/** 讨论区里别人说过的话里，已经发出来的老师通知条数。新帖不重复问通知里写过的事 */
export const newsOf = (course: string, now: number) => NEWS.filter((n) => n.course === course && n.at <= now).sort((a, b) => b.at - a.at)
export const taName = (course: string) => (TA[course] ? `助教 ${TA[course].name}` : '')
