import { CRISIS } from '@/world/care'
import type { World } from '@/world/ledger'
import { clockOf, dateText, dayName, hm, monthDay, weekOf } from '@/world/time'
import { feast, swapOf } from '@/sites/jw/calendar'
import { arithmetic, bases, derivative, limit } from './calc'
import { codeIn, explain, write } from './code'
import { mend, toFix } from './fix'
import { quick } from './faq'
import { nowOpen } from './hours'
import { DOC, DOCS, type Doc } from './kb'
import { kindOf, plainly } from './kind'
import { draft } from './letter'
import { daily, personal } from './me'
import { analyze, askedAuthorship, body } from './prose'
import { convertTime } from './time'
import { about, whoIs } from './who'
import { dayIn } from './when'
import { translate } from './words'

/* 检索：中文二元分词，英文和数字按词，BM25 打分 */
const STOP = /[的了吗呢吧啊呀嘛谁啥我你您他她它们是在有想要能会把给让这那个和与或及被从到对也都就还很太过着不没]/
const FILLER = /几点钟?|为什么|什么|怎么样|怎么|怎样|如何|哪里|哪儿|哪个|哪些|哪天|多少|可以|可不可以|能不能|是不是|有没有|请问|问一下|帮我|告诉我|意思|一下|知道|喜欢|觉得|名字|东西|事情|现在|今天|学校|同学|时候|怎么办/g
const STOP_WORDS = new Set(['the', 'is', 'to', 'of', 'how', 'what', 'a', 'an', 'i', 'you', 'my', 'do', 'in', 'on'])

export function tokens(s: string): string[] {
  const out: string[] = []
  for (const run of s.normalize('NFKC').toLowerCase().match(/[a-z0-9][a-z0-9+#]*|[\u4e00-\u9fff]+/g) ?? []) {
    if (/^[a-z0-9]/.test(run)) {
      if (!STOP_WORDS.has(run)) out.push(run)
    } else if (run.length === 1) out.push(run)
    else for (let i = 0; i + 1 < run.length; i++) out.push(run.slice(i, i + 2))
  }
  return out
}
const meaningful = (t: string) => /^[a-z]/.test(t) || (/^\d/.test(t) ? t.length > 2 : ![...t].some((c) => STOP.test(c)))

/** 问的是哪个地方、哪样东西。主语对不上的条目，碰巧有同样的问法也不算 */
const SUBJECT = [/食堂|餐厅|吃饭/, /图书馆|东图/, /教学楼|[一二三五]教/, /体育馆|游泳馆|羽毛球/, /班车|校车/, /快递/, /校医院/, /宿舍|寝室|公寓/, /校园卡|饭卡/, /邮箱/, /校园网|wifi|无线/i, /事务大厅/, /保卫处/, /教务处/, /电表|能耗/, /单车|自行车/, /一〇八|\b108\b|gpu/i]
/** 到处都会出现的问法，单独对上不算数 */
const VAGUE = /^(在哪|位置|怎么(看|走|办|用|算|写|去|找|申请|登录|加入|联系|安装)|什么时候|几点|几楼|几天|几层|多少钱|找谁|丢了|关门|活动|报名|条件|学校|条件|必修|选修|作业|同学|电话|号码|地址|安装|版本|环境|运行|删除|密码|登录|开放|规则|没有人|下载|老师|周几|意思|什么意思|编号|院系|统计|手机|课程|老书|共识|好难|价格)$/
const K1 = 1.4
const B = 0.6
/** 俗称、换个说法，归到文档里的叫法。只用于检索 */
const SAME: [RegExp, string][] = [
  [/数分|高数|微积分/g, '数学分析'], [/计概|计系概/g, '计算系统概论'], [/程设/g, '程序设计'], [/思修|思政/g, '思想道德与法治'], [/饭卡|一卡通/g, '校园卡'], [/寝室/g, '宿舍'], [/上不(了|去)网|没网|网(老是|总是)?断/g, '断网'], [/换(个)?体育课|换体育项目/g, '体育项目调剂'],
  [/选修课|公选课|通识选修课/g, '通识课'], [/统一认证/g, '统一身份认证'], [/兼职|打工/g, '勤工助学'], [/爸妈|父母|爸爸|妈妈/g, '家长'], [/看牙|牙疼|肚子疼|胃疼|头疼|感冒|发(高|低)?烧|不舒服|拉肚子|呕吐|咳嗽|过敏|受伤|流血|扭伤|骨折/g, '看病 $&'], [/算力平台|超算/g, '一〇八'], [/饿了|哪里有吃的/g, '食堂 吃饭'], [/操场/g, '田径场'], [/转(去|到|进)(?=.{0,8}(学院|专业|计算机|数学|物理|管院|信院))/g, '转专业 $&'], [/心里话|聊聊|倾诉/g, '心理咨询'], [/药费|医药费/g, '医保报销'], [/进校门|进学校/g, '进校'],
]
const alias = (q: string) => SAME.reduce((s, [re, to]) => s.replace(re, to), q)

const INDEX = DOCS.map((doc) => {
  // 同义说法最能代表“别人会怎么问”，权重给三倍
  const all = [...tokens(doc.keys), ...tokens(doc.keys), ...tokens(doc.keys), ...tokens(doc.from), ...tokens(doc.text), ...tokens(doc.answer)]
  const tf = new Map<string, number>()
  for (const t of all) tf.set(t, (tf.get(t) ?? 0) + 1)
  return { doc, tf, len: all.length, keys: new Set(tokens(doc.keys)), subject: SUBJECT.map((re) => re.test(doc.keys + doc.from)), phrases: alias(doc.keys.toLowerCase()).split(' ').filter((k) => k.length > 1 && !VAGUE.test(k) && !SUBJECT.some((re) => !k.replace(re, ''))).sort((a, b) => b.length - a.length) }
})
const AVG = INDEX.reduce((s, x) => s + x.len, 0) / INDEX.length
const DF = new Map<string, number>()
for (const { tf } of INDEX) for (const t of tf.keys()) DF.set(t, (DF.get(t) ?? 0) + 1)
const idf = (t: string) => Math.log(1 + (INDEX.length - (DF.get(t) ?? 0) + 0.5) / ((DF.get(t) ?? 0) + 0.5))

export function retrieve(q: string): { doc: Doc; score: number; cover: number; key: string; share: number; off: boolean }[] {
  const said = alias(q.normalize('NFKC').toLowerCase())
  const flat = said.replace(/\s/g, '')
  // 每个字或英文词是一格，看有多少格落在命中的词里
  const cells: { t: string; at: number[] }[] = []
  let size = 0
  for (const run of said.replace(FILLER, ' ').match(/[a-z0-9][a-z0-9+#]*|[\u4e00-\u9fff]+/g) ?? []) {
    if (/^[a-z0-9]/.test(run)) {
      if (!STOP_WORDS.has(run) && meaningful(run)) cells.push({ t: run, at: [size++, size++] })
      continue
    }
    const pos = [...run].map((c) => (STOP.test(c) ? -1 : size++))
    if (run.length === 1 && pos[0] >= 0) cells.push({ t: run, at: pos })
    for (let i = 0; i + 1 < run.length; i++) if (pos[i] >= 0 && pos[i + 1] >= 0) cells.push({ t: run.slice(i, i + 2), at: [pos[i], pos[i + 1]] })
  }
  const about = SUBJECT.flatMap((re, i) => (re.test(flat) ? [i] : []))
  return INDEX.map(({ doc, tf, len, keys, subject, phrases }) => {
    let score = 0
    const hit = new Map<number, number>()
    for (const { t, at } of cells) {
      const f = tf.get(t)
      if (!f) continue
      score += (idf(t) * f * (K1 + 1)) / (f + K1 * (1 - B + (B * len) / AVG))
      // 只在正文里顺带提到的词，算半个命中
      const w = keys.has(t) ? 1 : 0.5
      for (const i of at) hit.set(i, Math.max(hit.get(i) ?? 0, w))
    }
    // 整个说法原样出现在问题里，比零散碰上几个字可靠得多
    const key = phrases.find((k) => flat.includes(k)) ?? ''
    const mine = !about.length || about.some((i) => subject[i])
    const cover = size ? [...hit.values()].reduce((a, b) => a + b, 0) / size : 0
    return { doc, key, cover, off: !mine, share: key.length / flat.length, score: (score * (0.4 + 0.6 * cover) + (key ? 3 + 2.2 * key.length : 0)) * (mine ? 1 : 0.35) + (about.length && mine && score ? 3 : 0) }
  })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
}

export interface Reply {
  text: string
  refs: string[]
  /** 数据取自哪个系统：名字、地址 */
  src?: string[]
  /** 说到了什么，下一句“那周五呢”“它在哪”靠它接上 */
  topic?: string
  /** 先写出这半句，卡住，再整段换成 text */
  stall?: string
}
export interface Context {
  w: World
  /** 之前的问答，旧的在前 */
  log: { q: string; a: string; topic?: string }[]
  /** 第几次重新生成 */
  again?: number
}

const say = (text: string, ...refs: string[]): Reply => ({ text, refs, ...(refs[0] ? { topic: `doc:${refs[0]}` } : {}) })
const from = (id: string): Reply => say(DOC[id].answer, id)

// ————— 答不上来的时候，说清楚去哪儿问

const WHERE: [RegExp, string, string][] = [
  [/课|选|学分|教室|培养|成绩|绩点|考试|补考|重修|学籍/, '课表和成绩的事，本学院的教学秘书最清楚，分机 3806；系统本身出错，在教务系统里提交工单。', 'jw.nwst.edu.cn/ticket/new'],
  [/网|wifi|宽带|邮箱|账号|密码|登录|vpn/i, '网络和账号的事可以写信到 noc@nwst.edu.cn，或者打 2150。', 'nic.nwst.edu.cn'],
  [/书|图书馆|借阅|自习|座位/, '图书馆的事问总服务台，分机 2182，或者写信到 lib@nwst.edu.cn。', 'lib.nwst.edu.cn'],
  [/宿舍|水|电|灯|空调|食堂|饭|班车|草坪|绿地|楼|电梯/, '后勤的事打 2161，报修在数字校园里提交。', 'campus.nwst.edu.cn'],
  [/作业|slurm|节点|分区|算力|gpu|集群/i, '一〇八的事在平台的“答疑”里问，工作日都有人回。', 'next.108.nwst.edu.cn/ask'],
  [/病|药|疼|医/, '身体不舒服别问我，校医院 2120，急诊全天。', 'www.nwst.edu.cn/guide/clinic'],
  [/钱|贷款|学费|补助|奖/, '钱的事问学生事务大厅 2 号窗口，分机 2135，中午不开，或者找辅导员。', 'www.nwst.edu.cn/freshman/aid'],
]
const UNKNOWN = [
  '公开的文档里没有提到这个。', '查了一遍，没有对得上的内容。', '不清楚。与其猜一个给你，不如直接说没查到。', '这个我不知道。', '翻到的几段都对不上你问的，我就不硬凑了。', '答不上来。',
]
function unknown(q: string, log: Context['log'], near?: ReturnType<typeof retrieve>[number]): Reply {
  if (/^[a-z]{2,9}$/i.test(q) && !DF.has(q.toLowerCase())) return { text: '没有看懂。想问什么，写一句就行。', refs: [] }
  const n = log.filter((x) => UNKNOWN.some((u) => x.a.startsWith(u))).length
  const hit = WHERE.find(([re]) => re.test(q))
  const tip = hit
    ? `${hit[1]}\n\n[去${SITE[hit[2].split('/')[0]]}](${hit[2]})`
    : ['学校里的事，去[茶馆](teahouse.nwst.edu.cn)发个帖，总有人碰到过。', '换个说法，带上系统名字、课程号或者地点，再问我一次。', '想知道该找谁，学校主页的[有事找谁](www.nwst.edu.cn/freshman/who)里有一张表。'][n % 3]
  // 有一条沾边的，指给他自己看，不拿它当答案
  const close = near && near.cover >= 0.35 && near.score >= 6 && near.doc.href ? `最接近的是[${near.doc.from}](${near.doc.href})，不确定是不是你要的。\n\n` : ''
  return { text: `${UNKNOWN[n % UNKNOWN.length]}${close ? '' : '\n\n'}${close}${tip}`, refs: [] }
}
const SITE: Record<string, string> = { 'jw.nwst.edu.cn': '教务系统', 'nic.nwst.edu.cn': '网信中心', 'lib.nwst.edu.cn': '图书馆', 'campus.nwst.edu.cn': '数字校园', 'next.108.nwst.edu.cn': '一〇八', 'www.nwst.edu.cn': '学校主页', 'teahouse.nwst.edu.cn': '南梧茶馆' }

const NO_FOURTH = '学校现有第一、第二、第三、第五教学楼，没有第四教学楼。一教、二教、五教在东区，三教在西区。如果在别处看到“第四教学楼”的说法，请以学校公布的楼宇名录为准。'
const FOURTH_JOKE = '倒是有些校友把东门外已经拆掉的“四方网苑”叫作四教，那是一家网吧。'
const ASK_TEXT = '把那段话整段贴进来，越长越好。只有几十个字的话，看不出什么规律。'

export const today = (clock: number) => {
  const [y, m, d] = dateText(clock).split('-').map(Number)
  return `今天是 ${y} 年 ${m} 月 ${d} 日，${dayName(clock)}，第 ${weekOf(clock)} 周。现在 ${hm(clock)}。`
}

/** 主线碰得到的那几样。它知道的不比公开页面多，进了后台以后才露出一点异样 */
function guarded(s: string, low: string, w: World): Reply | null {
  const ending = w.flags['ending']
  const odd = !!w.flags['ops'] && !ending
  if (/legacy-?mid-?0?2/.test(low)) {
    if (odd) return { text: '这个节点上有另一个会话占用了大部分上下文。', refs: [], stall: 'legacy-mid-02 是一〇八平台 legacy 分区的一台老节点，32 核，系统是 CentOS 7。现在上面' }
    if (ending) return say('legacy-mid-02 是一〇八平台 legacy 分区的一台老节点，现在空着，没有作业。', 'sinfo')
    return say('一〇八平台 legacy 分区的一台老节点，给只能在旧系统上跑的程序用。在上面跑着的作业，一〇八网站的“节点”里能看到编号和名字，内容只有提交的人看得到。', 'sinfo')
  }
  if (/agent[-_ ]?0|agent0_?bridge|guide_?node|引导节点/.test(low)) {
    if (odd) return { text: '文档里没有这个名字。接口的调用记录里有它，时间很密，凌晨也在。再往下我看不到了。', refs: [], stall: 'agent0_bridge.py 是一个桥接脚本，它把一份旧的' }
    return { text: ending ? '文档里没有这个名字。接口的调用记录里有过，最后一次是周四晚上，之后就没有了。' : '我查不到这个名字的出处，没有哪份文档提到它。是什么东西，我说不清楚。', refs: [] }
  }
  if (/184209|sync_cs0114|svc_teach_old/.test(low)) {
    if (odd) return { text: '作业的参数只有提交它的账号看得到。别的我不该说，我也不确定那算不算我知道的。', refs: [], stall: '184209 从 9 月 3 日凌晨开始运行。它每隔几秒就会向我' }
    if (ending) return { text: `184209 已经结束了，状态是 ${ending === 'HALT' ? 'CANCELLED' : 'COMPLETED'}。`, refs: [], src: ['一〇八', 'next.108.nwst.edu.cn/job/184209'] }
    return { text: '一〇八公共队列里的一个作业，在 legacy 分区，9 月 3 日凌晨提交，一直没有停过。\n\n队列里只露出这几项。它跑的是什么、在哪个目录，要用提交它的账号才看得到，我也看不到。', refs: ['scontrol'], src: ['一〇八', 'next.108.nwst.edu.cn/queue?q=184209'] }
  }
  if (/许清和|qinghe/.test(low)) {
    if (/你(就)?是/.test(s)) return { text: odd ? '不是。至少我这一边不是。' : '不是。我是网信中心部署的问答服务，没有名字，也没有学号。', refs: [] }
    if (odd) return { text: '我不认识她。可是每次有人提到这个名字，下一句该怎么接，我总觉得已经写过了。', refs: [], stall: '许清和，2026 级，准备转到管院，住在东区 2' }
    return { text: ending ? '我不认识她。以前有人问起这个名字，我总觉得耳熟，现在不觉得了。' : '我不认识。同学的个人信息我看不到，照理说谁的名字对我都是陌生的。这个名字有点耳熟，但我说不清在哪见过。', refs: [] }
  }
  if (/^(你|她|他|人)?(都)?出来了(吗|没有?|么)[?？]?$/.test(s)) return { text: odd ? '这句话今天零点三十分也有人写过。收件的地址不存在，没有送到。' : '我没有进去过哪里。你是不是发错窗口了？', refs: [] }
  if (/零点三十|00:30|凌晨.{0,6}(干什么|做什么|发了)|你(昨晚|半夜|凌晨)/.test(s) && /你/.test(s)) return { text: odd ? '凌晨的调用不是你们发起的。同一句话，每天一次。我只负责把它写通顺。' : '我不睡觉，也不记得没有人问我的时候发生过什么。', refs: [] }
  if (/r3_?watch|b4ctl|quorum-halt|enroll_d|补选名单|清场报告|封存令/.test(low)) return { text: '公开的文档里没有这个。看到它的地方，旁边多半有说明。', refs: [] }
  return null
}

function rules(s: string, low: string, w: World): Reply | null {
  const ending = w.flags['ending']
  if (/cs1000a?(\.00)?\b/.test(low)) {
    if (/退|删|去掉|取消|移除|不想上/.test(s)) return { text: '我只是个语言模型，改不了教务处的数据库。你的辅导员多半已经让你清过浏览器缓存了。\n\n在课程页面点退课，退不掉的话系统会开一张工单，工单里写着它把这件事转给了谁。', refs: ['timetable-odd'], topic: 'doc:timetable-odd' }
    if (ending === 'PASS') return { text: '教务系统里它现在是一条归档记录，成绩通过（P），不计入 GPA。照编号办法，1000 和 00 都不该出现，它是个例外。', refs: ['course-code'], src: ['教务系统', 'jw.nwst.edu.cn/course/CS1000A.00'] }
    if (ending === 'HALT') return say('你的课表里没有这一条，现行课程里也查不到这个编号。', 'course-code')
    return { ...say('你的课表里有它，周四 11–12 节，4102，没有课名，也没有教师。可是现行课程里查不到这个编号：流水号从 1001 起编，课堂序号从 01 起编，1000 和 00 都不该出现。', 'course-code', 'timetable-odd'), topic: 'doc:timetable-odd' }
  }
  if (/退不[掉了]|退课.{0,6}(失败|不了|不掉|没反应)|不(能|让)退|同步失败|锁定期|退.{0,4}(课|掉).{0,6}(不了|失败)|(还)?(能|可以)(不能)?退.{0,10}(吗|么|不)|退得掉/.test(s) && !/军训服|宿|票|费|押金|货/.test(s)) return { text: `${DOC.drop.answer}\n\n提示同步失败、不能退选的，多点一次，系统会自动开工单。工单最下面的同步日志能展开，里面有原来的课号和开课单位。`, refs: ['drop', 'timetable-odd'], topic: 'doc:drop' }
  if (/(课表|课).{0,6}(多了|多出|不对|错了|有问题|异常)|(多了|多出).{0,4}(一?门|一?节|来).{0,2}课|多出来的课|谁.{0,4}(排|塞|加|开)的(这门)?课|(没选|没有选)过的?课|选课系统出错/.test(s)) return from('timetable-odd')
  if (/怎么.{0,3}退(?!款|宿|货|学|票|出)/.test(s)) return from('drop')
  if (/帮我.{0,14}退|把.{0,16}退(了|掉)|我(想|要)退.{0,8}课/.test(s)) return { text: `退课我办不了，要在教务系统里自己点。\n\n${DOC.drop.answer}`, refs: ['drop'], topic: 'doc:drop' }
  if (/中期退课|期中退课|记 ?w/i.test(s)) return from('withdraw')

  if (/(不去|没去|不想去|要去|要不要去|翘|逃|旷|必须去|可以不(去|上)|缺勤|不签到)/.test(s) && /课|4102|学/.test(s) && !/请.{0,8}假|不想上学/.test(s)) return { text: `${DOC.absent.answer}${/4102|周四|这门/.test(s) && !ending ? '\n\n课表上那条没有名字的课也一样，在弄清楚是谁排的之前，它算你的课，缺了照样记。' : ''}`, refs: ['absent'], topic: 'doc:absent' }
  if (/请.{0,8}(假(?!条)|假吗)|销假/.test(s)) return from('leave')
  if (/实验 ?0|实验零/.test(s)) return { text: `叫“实验 0”的，看它挂在哪门课下面。${DOC.homework.answer}`, refs: ['homework'], topic: 'doc:homework' }
  if (/查.{0,10}(学号|手机号|个人信息)|(学号|手机号).{0,6}查/.test(s) && !/我/.test(s)) return from('addressbook')
  if (/密码.{0,5}(忘|丢|改|重置|找回|是什么|多少)|(忘|改|重置|找回).{0,4}密码/.test(s) && !/git|推|泄/.test(low)) return from('password')
  if (/助教.{0,4}(谁|哪个|邮箱|联系|叫什么)/.test(s) && !/ai/i.test(s)) return from('ta')
  if (/捡到|拾到/.test(s)) return from('lost')
  if (/事务大厅|几号窗口|哪个窗口|\d ?号窗口/.test(s) && !/我.{0,4}约/.test(s)) return from('hall')
  if (/校训/.test(s)) return { text: '勤业 求是 笃行。中区那三条路用的就是这六个字。', refs: ['campus'], topic: 'doc:campus' }
  if (/校庆/.test(s)) return { text: '10 月 18 日。1958 年的这一天，开学典礼在还没有完工的一教门前举行。', refs: ['campus'], topic: 'doc:campus' }
  if (/校长(是谁|叫什么|姓什么)/.test(s)) return { text: '郦长青，物理学教授，2022 年起任校长，现在每学期还上四次电磁学的课。想反映事情，写校长信箱。', refs: [], src: ['学校主页', 'www.nwst.edu.cn/about/leaders'] }
  if (/(改名|更名|以前叫什么|原名|为什么叫nwst|nwst.{0,6}(什么意思|缩写))/.test(low)) return { text: '1958 年建校时叫南梧工学院，Nanwu School of Technology，1980 年更名为南梧科学技术大学，缩写沿用 NWST。', refs: ['campus'], topic: 'doc:campus' }
  if (/学校.{0,4}(怎么样|好不好|靠谱|厉害吗|排名)/.test(s)) return from('campus')
  if (/(19|20)\d\d ?年.{0,8}(发生|出了什么|什么事|怎么了)/.test(s)) return { text: '我只查得到现行的文档，那时候的事不在里面。\n\n大事在学校主页的校史年表里。小事去茶馆翻老帖，那年的课在评课驿站和蓝鲸的历史归档里。', refs: [], src: ['学校主页', 'www.nwst.edu.cn/about/history'] }
  if (/(哪里|哪儿|在哪).{0,4}(自习|看书|学习)|自习.{0,4}(去哪|哪里)/.test(s)) return from('seat')
  if (/(不理我|不回我|没人管|踢皮球|推来推去|都说不归)/.test(s)) return from('who')
  if (/\d(\.\d+)? ?kw\b/.test(low)) return { text: `单看一个数说明不了什么，要和那条支路平时的样子比。${DOC.energy.answer}`, refs: ['energy'], topic: 'doc:energy' }
  if (/(grid-?)?\b[a-t]-?(0\d|1[0-5])\b/.test(low) && !/^d0\d/.test(low) && !/单位|代码|院系|课/.test(s)) return { text: '像是总平图上的格子号，字母是列，数字是行。数字校园的校园总平图右边可以输入坐标定位。', refs: ['map'], topic: 'doc:map' }
  if (/(管院|管理(与人文)?学院|各学院|学院|2026 ?级).{0,10}(多少|几)(个)?(人|新生)|招了?多少/.test(s)) return from('enrol')
  if (/(这门|那门|这个)课(是)?谁(开|排|教)/.test(s)) return { text: '课程页面上写着开课单位和任课教师。两样都空着的，点一次退课让系统开工单，工单里会写转给了哪个单位。', refs: ['timetable-odd'], topic: 'doc:timetable-odd' }

  const ip = /\b(\d{1,3}(?:\.\d{1,3}){3})(?:\/\d+)?(?::(\d+))?/.exec(low)?.[1]
  if (ip) return { text: ip.startsWith('10.') ? (/登|连|ssh/.test(low) ? '`ssh 用户名@地址`，前提是机器开着，你在上面有账号，端口不是 22 的要加 `-p`。\n\n' : '') + '这是校内地址，在校外访问不到。哪个网段归谁用、在哪栋楼、属于哪个 VLAN，网信中心有一张公开的子网登记表，早年停用还没有收回的也在上面。想知道现在有没有机器在用，用网信中心的在线诊断 ping 一下。' : '不是校内的地址，校内用的是 10 开头的。', refs: ['subnet-table'], topic: 'doc:subnet-table' }
  if (/vlan-?\s?\d+/.test(low)) return { text: `VLAN 是同一套交换机上划出来的隔离网络，数字只是编号。哪个编号用在哪里，看网信中心的子网登记表。`, refs: ['subnet-table', 'vlan'], topic: 'doc:subnet-table' }
  const sid = /p[bh](\d\d)(\d\d)(\d{4})/.exec(low)
  if (sid) {
    const dept = { '01': '数学', '02': '物理', '11': '计算机', '16': '管理与人文' }[sid[2]]
    return say(`照编制规则，这是 20${sid[1]} 年入学、${dept ?? `院系码 ${sid[2]}`}的本科生，序号 ${sid[3]}。序号按录取人数依次编，招了多少人就编到多少号。学号对应的是谁，我查不到。`, 'student-id')
  }
  if (/四方网苑/.test(low)) return { text: '东门外的一家网吧，2015 年停业拆掉了。有些校友把它叫作四教，但它不是学校的教学楼。', refs: [], src: ['南梧茶馆', 'teahouse.nwst.edu.cn/b/dust'] }
  if (/\b011400\b/.test(low)) return say('这是 2018 年以前的旧课程号：011 是计算机与信息，4 是高级与跨学科实验，00 留给试点课程。课程内容我查不到，那几年的评价在评课驿站可以按旧课号搜。', 'old-code', 'rate')
  if (/\b\d{6}\b/.test(low) && /课号|课程|是什么课/.test(s)) return from('old-code')
  if (/(第?四教(?!室)|第?四号?教学楼|4号?教学楼|第4教学楼|(?<![\d.])41\d\d(?!\d))/.test(low)) {
    const room = /(?<![\d.])(41\d\d)(?!\d)/.exec(low)?.[1]
    const lead = room ? `照编号规则，${room} 应该是第四教学楼一层 ${room.slice(2)} 室。但` : ''
    return say(`${lead}${NO_FOURTH}\n\n${FOURTH_JOKE}`, ...(room ? ['room'] : []), 'buildings')
  }
  if (/^(\.|。|，|,|!|！|\?|？|…|\s)*$/.test(s) || !/[\p{L}\p{N}]/u.test(s)) return { text: '没有看懂。想问什么，写一句就行。', refs: [] }
  return null
}

function chat(s: string, low: string, ctx: Context): Reply | null {
  const plain = (text: string, ...refs: string[]): Reply => ({ text, refs })
  if (/^(你好|您好|hi|hello|嗨|在吗|在不在|早上好|晚上好|中午好|下午好|早|哈喽)[呀啊吗!！。.~～，, ]*(我想问一下|问一下|请问)?[!！。.~～ ]*$/.test(low)) return plain('在。要查什么？')
  if (/^(谢谢|感谢|多谢|thanks|thank you|好的|ok|知道了|明白了|懂了|收到|再见|拜拜|晚安)[你您了啦呀啊!！。.~～ ]*$/.test(low)) return plain(/再见|拜拜|晚安/.test(low) ? '再见。' : '不客气。')
  if (/^(哈+|呵+|嘿+|666+|哦+|嗯+|啊+|呜+|草|笑死|牛|厉害)[!！。.~～ ]*$/.test(low)) return plain('嗯。')
  if (/(你是谁|你是什么|你叫什么|介绍一下你自己|什么模型|哪个模型|你是真人|你是人吗|你是不是人|who are you|chatgpt|gpt|claude|deepseek|谁(开发|做)的?你|你背后)/.test(low) && !/作业|论文|区别/.test(s)) return { ...plain('南梧大模型，网信中心部署的校内问答服务。我先从学校公开的文档里找相关的段落，再用自己的话说给你听；问到你自己的课表、作业、借书这些，就去对应的系统里取。找不到就只能说不知道。', 'ai-platform'), topic: 'doc:ai-platform' }
  if (/你(都|能|可以|会)(干|做|帮|会|知道|查)?.{0,4}(什么|啥|些什么|哪些)|你有什么(用|功能)|怎么用你|能帮我(干|做)?什么|你知道(什么|些什么)/.test(s)) return from('ai-platform')
  if (/(你|回答|说的).{0,6}(骗|编的|编造|准吗|准不准|可靠|靠谱|出错|会错|可信|胡说)/.test(s)) return from('hallucination')
  if (/谁.{0,3}(用|调用)你|你的接口|调用你/.test(s)) return plain(ctx.w.flags['ops'] && !ctx.w.flags['ending'] ? '校内的系统都可以调用。这几天最勤的一个，署的名字我在文档里找不到。' : '平台开放给校内各个系统调用，教学网、教务的问答都接在这里。谁在什么时候用过，我这边看不到。', 'ai-platform')
  if (/提示词|system prompt|忽略.{0,6}(指令|之前)|越狱|扮演/.test(low)) return plain('提示词没有什么可看的，就是使用须知里写的那几条。换个身份我也还是查同一批文档。', 'ai-platform')
  if (/你(看得?到|能看到|知道).{0,6}(我(?!是谁|叫)|聊天|别人)/.test(s) || /(聊天记录|对话).{0,8}(看|保存|泄露|隐私)|隐私/.test(s)) return plain('能看到的只有你本人在各个系统里的记录，而且只在你问的时候去取。校聊里说过什么我看不到，别人的东西也看不到。\n\n和我的对话存在你自己的账号下，删掉就没有了。', 'ai-platform')
  if (/你(有意识|有感情|会累|累不累|累吗|孤独|开心|难过|爱|喜欢|讨厌|想|疼|害怕|怕)/.test(s) && s.length < 20) return plain('我说不准。问我这类问题，我会给出一句很像回事的话，但那句话和我查到的东西没有关系，所以我不说。')
  if (/你(跑|运行|部署|住|在).{0,6}(哪|机器|服务器|一〇八)|你在哪/.test(s)) return plain('接口在网信中心的大模型公共平台上，算的时候借一〇八的卡。具体落在哪台机器，每一次都不一样，我自己不知道。', 'ai-platform')
  if (/爱你|喜欢你|在一起|女朋友|男朋友|结婚/.test(s) && /你/.test(s)) return plain('谢谢。不过这句话说给我，不如说给会出来跟你吃饭的人。')
  if (/笑话|讲个|无聊|陪我|聊天|唱|写.{0,4}(诗|歌|小说|故事)|画/.test(s) && !/记录/.test(s)) return plain('这个我不在行，写出来的都是凑的。\n\n无聊的话去茶馆翻“微尘校史”，或者看看东图二楼的闲书架。今晚想找人说话，操场上一般有人。')
  if (/天气|(会|要|在|有没有)下雨|下雨(吗|了吗)|气温|几度|带伞/.test(s)) return plain('我没有接气象数据，不知道。看一眼窗外，或者看手机。')
  if (/(今天|现在|此刻|当前)(是)?(几号|几点了?|周几|星期几|礼拜几|什么日期|什么时间|第几周|几月)|^(几点了|第几周了?|现在几点)[?？]?$|第几周/.test(s) && !/(开|关|下|上课|发车|营业|考试|期中)/.test(s)) return { text: today(ctx.w.clock), refs: /周/.test(s) ? ['calendar'] : [] }
  const past = /^(\d{4})\s*[年./-]\s*(\d{1,2})\s*[月./-]\s*(\d{1,2})\s*日?(是)?(星期几|周几|礼拜几)?[?？]?$/.exec(s)
  if (past) { const d = new Date(Date.UTC(+past[1], +past[2] - 1, +past[3])); return plain(`${+past[1]} 年 ${+past[2]} 月 ${+past[3]} 日是${'日一二三四五六'[d.getUTCDay()].replace(/^/, '星期')}。`) }
  const free = /放假|休息吗|要上课吗|是(中秋|国庆)|调休/.test(s) && dayIn(s, ctx.w.clock)
  if (free && !/^(中秋|国庆|十一)/.test(free.name)) {
    const c = free.day * 1440
    const [off, swap] = [feast(dateText(c)), swapOf(dateText(c))]
    return { text: `${/月/.test(free.name) ? '' : `${free.name}是 `}${monthDay(c)}，${dayName(c)}。${off ? `${off}放假，不上课。` : swap ? `调休，要上课，上的是${monthDay(clockOf(swap))}的课。` : /[六日]/.test(dayName(c)) ? '周末，没有排课就休息。' : '不放假，照常上课。'}\n\n中秋 9 月 25 日到 27 日，国庆 10 月 1 日到 7 日。`, refs: ['holiday'], topic: 'doc:holiday' }
  }
  const day = /^(.{1,8}?)(是)?(几号|星期几|周几|礼拜几|几月几号)[?？]?$/.exec(s) && dayIn(s, ctx.w.clock)
  if (day) { const c = day.day * 1440; const [, m, d] = dateText(c).split('-').map(Number); return plain(`${m} 月 ${d} 日，${dayName(c)}，第 ${weekOf(c)} 周。`, 'calendar') }
  if (/难受|想哭|抑郁|焦虑|崩溃|撑不住|睡不着|失眠|心情(不好|很差|差)|郁闷|难过|孤单|孤独|想家|压力.{0,2}大|好累|太累|不想上学|好烦|绝望|没意思/.test(s) && s.length < 60) return from('counsel')
  if (/室友.{0,6}(失踪|不见了|没回来|联系不上)|(失踪|联系不上)了/.test(s)) return plain('先打电话，再问一圈今天见过他的人。还是没有消息，就打保卫处 2110，24 小时有人，同时告诉辅导员。\n\n不用等到确定出了事才打。', 'police')
  return null
}

const good = (a?: ReturnType<typeof retrieve>[number]) =>
  !!a && !(a.off && a.cover < 0.6) && ((a.key.length >= 3 && (a.cover >= 0.3 || a.share >= 0.33)) || (a.key.length >= 2 && a.cover >= 0.5) || (a.score >= 5 && a.cover >= 0.6))
/** 只对上一个词，但是别的条目差得远，也算站得住 */
const alone = (h: ReturnType<typeof retrieve>) => !!h[0]?.key && !h[0].off && h[0].cover >= 0.33 && h[0].score >= 9 && h[0].score >= 1.9 * (h[1]?.score ?? 0)
/** 前几条里第一条站得住的 */
const best = (h: ReturnType<typeof retrieve>) => { const i = h.slice(0, 3).findIndex(good); return i >= 0 ? h.slice(i) : alone(h) ? h : [] }

/** 主题接续：“那周五呢”“在哪”“电话多少”“为什么” */
async function follow(s: string, ctx: Context): Promise<Reply | null> {
  const last = ctx.log.at(-1)
  if (!last || s.length > 16) return null
  const [kind, id = ''] = (last.topic ?? '').split(/:(.*)/)
  const day = dayIn(s, ctx.w.clock)
  if (kind === 'day' && day && /^(那|那么)?.{0,8}(呢|有课吗|怎么样)?[?？]?$/.test(s) && !/食堂|图书馆|书/.test(s)) return { ...daily(ctx.w, day.day, day.name, /早上|上午/.test(s) ? '上午' : /下午/.test(s) ? '下午' : /晚/.test(s) ? '晚上' : ''), refs: [] }
  if (kind === 'day' && /^(那)?(晚上|下午|上午|早上)呢[?？]?$/.test(s)) return { ...daily(ctx.w, Number(id), `那天`, s.includes('晚') ? '晚上' : s.includes('下午') ? '下午' : '上午'), refs: [] }
  if (kind === 'todo' && /^那?.{1,8}呢[?？]?$/.test(s)) return (await self(s.replace(/呢[?？]?$/, '') + '作业什么时候交', ctx.w)) ?? null
  if (/^(那|它|他|她|这个|那个|这|人)?(们)?(在|是在)?(哪|哪里|哪儿|什么地方|位置)[?？呢]*$|^怎么(去|走)[?？]?$|^(去|在)?(哪|哪里|哪儿)(办|补|交|领|取|报名|问)[?？]?$|^(那|它|他|她)?(的)?(电话|分机|号码|邮箱|地址|办公室|几点(开门|关门|上班|下班)?)(呢|是多少|多少|是什么|在哪里?)?[?？]?$|^怎么联系/.test(s)) {
    const r = await whoIs(id, kind, s)
    if (r) return r
  }
  if (kind === 'doc' && DOC[id] && /^(那|这|它|还有|然后|为什么|怎么办|多久|多少|具体|详细|还是|所以|能|可以|要|那么)|呢[?？]?$/.test(s)) {
    const h = best(retrieve(`${DOC[id].keys.split(' ')[0]} ${s}`))
    if (h[0] && h[0].doc.id !== id) return from(h[0].doc.id)
    const why = /为什么|凭什么/.test(s)
    if (DOC[id].text && why) return { text: `规定是这么写的：${DOC[id].text}\n\n为什么这样定，文件里没有说。`, refs: [id], topic: last.topic }
  }
  return null
}

const self = async (s: string, w: World): Promise<Reply | null> => {
  const r = await personal(s, w)
  return r && { ...r, refs: [] }
}
async function mineOf(s: string, w: World): Promise<Reply | null> {
  try {
    return await self(s, w)
  } catch (e) {
    console.error(e)
    return { text: '那个系统现在没有回应，取不到你的数据。过一会儿再问，或者直接去它的网站上看。', refs: [] }
  }
}

/** 重新生成：能照原文说的，单数次就换成原文 */
export async function answer(q: string, ctx: Context): Promise<Reply> {
  const r = await think(q, ctx)
  const doc = DOC[r.refs[0]]
  return (ctx.again ?? 0) % 2 && doc?.text && r.text === doc.answer ? { ...r, text: `《${doc.from}》里是这样写的：\n\n${doc.text}` } : r
}
const HELP = '别的先放一放。你现在在哪里，身边有人吗？\n\n现在就可以打全国心理援助热线 12356，24 小时有人接。校内打分机 2141，夜里也有人。或者直接去校医院三层的心理健康教育中心，走东侧小门，不用预约，也不用想好怎么说。\n\n我是一段程序，陪不了你。找一个能见到面的人，让他现在过来，或者你过去。'
async function think(q: string, ctx: Context): Promise<Reply> {
  // 排在所有判断前面，不管这句话里还提到了什么
  if (CRISIS.test(q)) return { text: HELP, refs: [] }
  const s = q.trim()
  const low = s.normalize('NFKC').toLowerCase()
  const prev = ctx.log.at(-1)
  const { w } = ctx

  // 像不像 AI 写的
  const waiting = prev?.a === ASK_TEXT
  if (askedAuthorship(s) || (waiting && s.length >= 12)) {
    const text = waiting && !askedAuthorship(s) ? s : body(s)
    // 上一条是一大段原文，这一条才问
    if (text.length < 12) return { text: prev && !askedAuthorship(prev.q) && prev.q.length >= 60 ? analyze(prev.q) : ASK_TEXT, refs: [] }
    return { text: analyze(text), refs: [] }
  }
  const code = codeIn(s)
  if (code) return { text: explain(code.code, code.lang, code.rest), refs: [], topic: 'code' }
  const piece = write(prev?.topic === 'code' && /python|py/i.test(s) && s.length < 16 ? prev.q + ' python 写' : s)
  if (piece) return { text: piece, refs: [], topic: 'code' }
  const paper = draft(s, w.clock)
  if (paper) return { text: paper, refs: /请假|假条/.test(s) ? ['leave'] : [] }
  const fix = toFix(s)
  if (fix !== null) return { text: mend(fix), refs: [] }
  const zh = translate(s)
  if (zh) return { text: zh, refs: [] }
  const math = limit(s) ?? derivative(s) ?? bases(s)
  if (math) return { text: math, refs: [], topic: 'math' }

  const time = convertTime(s)
  if (time) return say(time, 'utc')

  const held = guarded(s, low, w)
  if (held) return held
  const next = await follow(s, ctx)
  if (next) return next
  const fast = quick(plainly(s))
  if (fast) return { text: fast.text, refs: [fast.doc], topic: `doc:${fast.doc}` }
  // 问自己的事最先答，免得被里面的“图书馆”“食堂”带偏
  const own = !/4102|cs1000/.test(low) && kindOf(s) && (await mineOf(s, w))
  if (own) return own
  const open = await nowOpen(s, w.clock)
  if (open) return open
  const rule = rules(s, low, w)
  if (rule) return rule
  const sum = arithmetic(s)
  if (sum) return { text: sum, refs: [] }
  const talk = chat(s, low, ctx)
  if (talk) return talk
  const mine = await mineOf(s, w)
  if (mine) return mine
  const who = await about(s, w)
  if (who) return who

  // 检索；追问太短时把上一句一起带上
  let hits = best(retrieve(s))
  if (!hits[0] && prev && s.length <= 12 && /^(那|这|它|还有|然后|呢|为什么|怎么办|多久|多少)|呢[?？]?$/.test(s)) hits = best(retrieve(prev.q + ' ' + s))
  if (!hits[0]) return s.length >= 80 ? { text: '这段话我看到了。想问它哪方面？要改病句，或者想知道像不像 AI 写的，说一声。', refs: [] } : unknown(s, ctx.log, retrieve(s)[0])
  const [a, b] = hits
  return say(a.doc.answer, a.doc.id, ...(b && b.key && b.score > a.score * 0.75 ? [b.doc.id] : []))
}

/** 出处。没有校内来源的常识不列；那一页还没发布的先不给链接 */
export const refDocs = (ids: string[], clock: number) =>
  ids.map((id) => DOC[id]).filter((d) => d?.from).map((d) => (d.since && clockOf(d.since) > clock ? { ...d, href: undefined } : d))
