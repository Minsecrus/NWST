import { T } from '@/kernel/clock'
import { COURSE } from '@/kernel/facts'
import { of, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { office } from '@/world/time'

// 工单和各类申请：谁来办、多久办、怎么答复。world.ts 要用它发邮件，会进首屏，只放文字和纯函数。

export interface Paper {
  name: string
  text: string
}
declare module '@/world/ledger' {
  interface ActMap {
    'jw.ticket': {
      kind: Matter
      text: string
      /** 针对哪一门课、哪一场考试、哪个学院 */
      about?: string
      code?: string
      /** 学籍信息更正用 */
      field?: '手机号' | '家庭住址'
      value?: string
      files?: Paper[]
    }
    'jw.more': { ticket: string; text: string; files?: Paper[] }
  }
}

/** 工单的类别 */
export const TOPICS = ['课表与选课', '成绩', '学籍信息', '教室与设备', '系统故障', '其他'] as const
/** 要填专门表格的申请 */
export const FORMS = ['退改选申请', '缓考申请', '免修申请', '成绩复核', '转专业咨询', '教室借用', '学籍信息更正'] as const
export type Matter = (typeof TOPICS)[number] | (typeof FORMS)[number]
export type State = '待受理' | '处理中' | '待补充材料' | '已办结' | '已退回' | '已撤回'

interface Ask {
  text: string
  files: Paper[]
  about: string
  code: string
  value: string
  field: string
  /** 第几次答复，从 0 起 */
  round: number
  /** 提交的时刻。答复只能依据当时的情况，不能随后来的事改口 */
  at: number
  /** 之前交过几次同样的 */
  prior: number
  flags: World['flags']
}
interface Say {
  state: State
  text: string
  who?: string
}
const done = (text: string, who?: string): Say => ({ state: '已办结', text, who })
const back = (text: string, who?: string): Say => ({ state: '已退回', text, who })
const need = (text: string, who?: string): Say => ({ state: '待补充材料', text, who })

const GHOST = new RegExp(`${COURSE.code.replace('.', '\\.')}|CS1000|${COURSE.room}|置课|(没有|没)(课名|名字|老师)|不是我选的|没选过`, 'i')
const SICK = /病|医院|手术|住院|骨折|扭伤|受伤|发烧|哮喘|心脏|过敏|抑郁|焦虑症/

/** 空白的申请表不算证明 */
const proof = (files: Paper[]) => files.some((f) => !/申请表/.test(f.name) && /证明|诊断|病历|病假/.test(f.name + f.text))

const SECRETARY = '计算机学院 钱玉琴'
const PICKING = '选课管理科 邢玉洁'
const EXAMS = '考务科 万芳'
const RECORD = '学籍管理科'
const DUTY = '系统值班'

/** 课表上那门谁也没选过的课，教务处能说的只有这些 */
function ghost({ at, flags }: Pick<Ask, 'at' | 'flags'>): Say {
  if (flags.ending === 'HALT' && at >= T(4, '21:08')) return done('经查，你的课表中没有这个课堂。', DUTY)
  if (at >= ((flags['jw.dropAt'] as number | undefined) ?? Infinity)) return back(`该课堂的退课已有工单 ${COURSE.ticket}，处理意见见原工单。同一事项不重复受理。`, DUTY)
  return back('经查，本学期开课目录中没有这个课堂，本处不能直接修改。请在该课堂页面点“退课”，由系统登记。', DUTY)
}

const STUDY: Record<string, string> = {
  MATH1001: '二教 2104 周一至周四晚上有数学答疑，不用预约。',
  PHYS1001A: '二教 2106 周一至周四晚上有力学答疑，不用预约。',
  CS1001A: '上机时间以外，5304 机房周末也开门，助教在教学网讨论区答疑。',
}

/** 退改选：补退选期已过，教学秘书逐条看理由，多半退回 */
function dropping({ text, files, about, code, prior }: Ask): Say {
  if (GHOST.test(text)) return back(`你申请的是${about}，理由写的却是另一门课。${COURSE.code} 不在本学期开课目录里，学院查不到，也没有权限处理。`)
  if (prior) return back('该课程此前已经答复过，没有新的情况，不再重复受理。')
  const s = text.trim()
  if ([...s].length < 8) return back('理由写得太简单，看不出实际困难。请写清楚情况再交。')
  if (SICK.test(s))
    return proof(files)
      ? done('证明收到。因病不能修读的，经学院批准可以缓修一次。缓修表须本人和辅导员签字，请带学生证到五教 5206 领取，签字以前照常上课。')
      : need('请补充校医院或二级以上医院的诊断证明。因病不能修读的可以申请缓修一次，不是退课，下次开课时仍须修读。')
  if (/转专业|换专业|转到|转院/.test(s)) return back('转专业须第一学期课程全部及格。现在退掉必修课，反而不符合报名条件。建议先修完，第二学期第八周再报名。')
  if (/学过|自学|竞赛|免修|已经会|\bN?OI\b|基础好|太简单/i.test(s)) return back('已经掌握的课程走免修，不走退课。请在“办事申请”中提交免修申请，由开课院系决定。')
  if (/冲突|撞/.test(s)) return back(`已核对你的课表，${about}与其他在读课程没有时间冲突。`)
  if (/难|跟不上|听不懂|学不会|挂科|不及格|压力|累|作业/.test(s)) return back(`学习困难不作为退课理由。第三周跟不上的同学不少，先不要急着退。${STUDY[code.split('.')[0]] ?? '可以先找任课教师谈一次。'}还是觉得吃力，找方晓岚老师，五教 5208。`)
  if (/早八|起不来|太早|老师|讲得|换班|换一个|课堂|时间不合适/.test(s)) return back('必修课各课堂之间的调整已于 9 月 20 日 24:00 截止，本学期不再受理。')
  return back(`${about}为培养方案规定的必修课程，补退选已于 9 月 20 日 24:00 结束，第一学年的必修课也不办理中期退课。你说明的情况不属于因病、因事不能修读，本学期请照常上课。`)
}

function deferring({ text, files, about }: Ask): Say {
  if (/体质/.test(about)) {
    if (proof(files)) return done('证明收到，同意缓测。你的体质健康测试改在 11 月 14 日补测，地点另行通知。', '体育教学部')
    if (files.length) return need('收到的材料里没有校医院的诊断证明，请补齐，10 月 9 日前有效。', '体育教学部')
    return SICK.test(text) ? need('请补充校医院证明，10 月 9 日前交齐。证明可以拍照上传。', '体育教学部') : back('缓测限因伤病不能参加的学生。没有准备好不是理由，离 10 月 12 日还有三周，现在开始跑来得及。', '体育教学部')
  }
  if (/期中/.test(about)) return back('期中考试由任课教师自行安排，不办理缓考。请直接和任课教师商量。', EXAMS)
  return back('期末考试安排在第 13 周公布。请在公布以后、考试之前提交，并附证明，现在没有可以缓考的场次。', EXAMS)
}

function exempting({ files, code, round }: Ask): Say {
  switch (code.split('.')[0]) {
    case 'ENGL1001': return back('入学英语分级考试 A 级可以免修。你的成绩为 B 级，不符合条件。', '外语教学中心')
    case 'CS1001A': return done('同意参加免修考试。10 月 9 日（周五）14:00–16:00，五教 5304，上机，四道题，85 分以上免修。考试以前照常上课，作业照常交。', SECRETARY)
    case 'PHYS1001A':
      if (files.length) return back('材料已看。力学 A 免修须全国中学生物理竞赛省级一等奖以上，所附材料不能证明，不同意免修。', '物理学院')
      return round ? back('只有说明，没有证明，不同意免修。', '物理学院') : need('力学 A 免修须全国中学生物理竞赛省级一等奖以上。请补充获奖证书。', '物理学院')
    case 'MATH1001': return back('数学分析 A1 不设免修。学过的可以向任课教师申请免听，考试照常参加。', '数学科学学院')
    case 'MARX1001': return back('思想政治理论课不得免修。', '马克思主义学院')
    case 'PE1001': return back('体育课不设免修。因伤病不能参加正常体育课的，可以凭校医院证明转入保健班。', '体育教学部')
    default: return back('该课程本学期不组织免修考试。', SECRETARY)
  }
}

const reviewing = ({ about }: Ask): Say =>
  /英语/.test(about)
    ? done('试卷已调出复核，各题计分、登分无误。听力 21，阅读 29，写作 18，合计 68 分，B 级。A 级为 80 分以上。', '外语教学中心')
    : /军事/.test(about)
      ? back('军事技能按两级制记载，没有分数可以复核。对结果有疑问的，申诉期已于 9 月 18 日结束。', '学生工作处')
      : back('该成绩由归档系统写入，本处没有卷面，不能复核。', EXAMS)

const MOVE: Record<string, string> = {
  数学科学学院: '今年春天转入 9 人，笔试，考数学分析和线性代数',
  物理学院: '今年春天转入 6 人，面试，会问你力学课上学了什么',
  化学与材料学院: '今年春天没有人报名，接收办法须向学院教学秘书询问',
  生命科学学院: '今年春天转入 3 人，面试',
  工程学院: '今年春天转入 4 人，面试',
  地球与空间学院: '今年春天转入 4 人，面试',
  信息学院: '今年春天转入 17 人，笔试加面试',
  网络空间安全学院: '今年春天转入 11 人，机试加面试',
  管理与人文学院: '今年春天转入 2 人，面试',
}
const moving = ({ about }: Ask): Say =>
  done(`转专业每学年办理一次，第二学期第八周报名，第一学期课程须全部及格。${about}${MOVE[about] ?? '的接收办法以当年公布为准'}。明年的名额和考核办法在报名前公布。9 月 28 日 19:00 五教 5102 有一场说明会，可以去听。`, RECORD)

const borrowing = ({ value }: Ask): Say =>
  back(`教室借用由社团或班级提出，个人申请不受理。以班级名义借用的，请班长到行政楼 105 领取申请单，提前三个工作日交回。${value ? `另外，${value}。` : ''}只是自习不用借，空着的教室可以直接用。`, PICKING)

const fixing = ({ field, value }: Ask): Say => done(`${field}已更正为 ${value}。`, RECORD)

/** 普通工单按说到的事答复，都没说到就按类别答 */
type Rule = [re: RegExp, say: Say]
const RULES: Record<(typeof TOPICS)[number], [...Rule[], Say]> = {
  课表与选课: [
    [/抢|选不上|满员|满了|名额|候补|加个?名额/, done('名额按先后分配，工作人员不能加名额。满员的课堂可以在“选课”中候补，有人退课时依次递补，结果发到你的邮箱。', PICKING)],
    [/体育|羽毛球|太极|乒乓|篮球|健美操/, back('体育项目调剂请在“办事申请”中选“体育项目调剂”，注明想调入的课堂。', '体育教学部')],
    [/退|不想上|改选/, back('通识选修课可以在“选课”中自行退课。必修课请提交退改选申请，由学院教学秘书审批。', PICKING)],
    [/中秋|国庆|放假|调休|补课|停课/, done('9 月 20 日已上 10 月 6 日的课，10 月 10 日上 10 月 7 日的课。中秋节当天的课由任课教师安排补课。课表翻到对应的周次可以看到。', PICKING)],
    [/冲突|撞/, back('已核对，你的在读课程之间没有时间冲突。如指习题课或上机课，请写明课堂号。', PICKING)],
    [/教室|换地方|地点/, done('教室以课表为准。临时换教室由任课教师当堂通知，长期更换的会更新到课表。', PICKING)],
    done('已核对你的课表，与各课堂名单一致。仍有疑问的，请补充课堂号和具体情况。', PICKING),
  ],
  成绩: [
    [/军训|军事/, done('军事技能 2 学分，记“通过”，9 月 8 日录入。两级制课程没有分数。', '学生工作处')],
    [/绩点|GPA|排名/i, done('两级制成绩不计入平均学分绩点。你目前没有百分制成绩，绩点为空是正常的，第一学期期末以后才会有。', EXAMS)],
    [/英语|分级/, back('要求复核分级考试卷面的，请在“办事申请”中提交成绩复核。', EXAMS)],
    done('成绩由任课教师录入。第一学期课程成绩在期末考试结束后两周内公布。', EXAMS),
  ],
  学籍信息: [
    [/照片|头像/, back('学籍照片沿用录取照片，在校期间不更换。照片张冠李戴的，请带身份证到行政楼 106。', RECORD)],
    [/手机|电话|住址|地址|搬家/, back('手机号和家庭住址请在“学籍信息”页面申请更正。', RECORD)],
    [/宿舍|寝室|床位/, back('宿舍信息由学生工作处维护，请找辅导员。', RECORD)],
    [/姓名|生僻字|身份证|生日|民族|籍贯/, need('更改姓名、证件号码、出生日期须以公安机关证明为准，请上传证明。原件带到行政楼 106 核对。', RECORD)],
    [/休学|退学|保留学籍/, done('休学以学期为单位，由本人申请、学院同意后办理。决定以前，请先和辅导员谈一次。', RECORD)],
    [/在读|证明/, done('在读证明在学生事务大厅自助终端打印，每学期前五份免费。', RECORD)],
    done('你的学籍状态为在籍在读，信息与录取档案一致。', RECORD),
  ],
  教室与设备: [
    [/话筒|投影|幕布|音响|电脑|讲台|网线/, done('已转现代教育技术中心。上课时间设备出了问题，直接打分机 2171，五分钟内有人到。', DUTY)],
    [/灯|空调|门|窗|桌|椅|漏|插座|电梯|厕所|卫生间/, back('不属于教务处维修范围。请在数字校园报修，写清楚楼号和房号。', DUTY)],
    [/借|活动|开会/, back('教室借用请在“办事申请”中提交。', DUTY)],
    done('已登记。请补充教室号，方便核实。', DUTY),
  ],
  系统故障: [
    [/漏洞|注入|XSS|F12|DOM|改(成绩|绩点)|绕过/i, done('发现漏洞请写信到 noc@nwst.edu.cn，学校有奖励办法。请不要在教务系统上继续测试。', DUTY)],
    [/慢|卡|打不开|超时|崩|白屏|响应/, done('9 月 18 日晚选课高峰时系统响应缓慢，次日已扩容。现在仍然慢的，换一个时段再试，并请记下时间告诉我们。', DUTY)],
    [/登录|密码|认证/, back('登录和密码由网络信息中心管理，请写信到 noc@nwst.edu.cn。', DUTY)],
    [/手机|浏览器|显示|乱码|错位/, done('本系统建议在电脑上使用。显示不正常的，请写明浏览器名称和版本。', DUTY)],
    need('请补充出错的页面、操作时间和提示文字，有截图的一并附上。', DUTY),
  ],
  其他: [
    [/四级|六级|四六级|CET/i, done('12 月的四六级考试 9 月 28 日开始报名，2026 级新生本次不能报考，明年 6 月起可以。', EXAMS)],
    [/教材|课本|书没到/, done('《数学分析教程》上册第 3 周到货，到后由班长统一领取。', PICKING)],
    [/谢谢|感谢|辛苦/, done('谢谢，收到。', DUTY)],
    done('已阅。具体事项请选择对应类别提交，会快一些。', DUTY),
  ],
}

function plain(kind: (typeof TOPICS)[number], text: string): Say {
  const list = RULES[kind]
  for (const r of list.slice(0, -1) as Rule[]) if (r[0].test(text)) return r[1]
  return list.at(-1) as Say
}

function judge(kind: Matter, a: Ask): Say {
  switch (kind) {
    case '退改选申请': return dropping(a)
    case '缓考申请': return deferring(a)
    case '免修申请': return exempting(a)
    case '成绩复核': return reviewing(a)
    case '转专业咨询': return moving(a)
    case '教室借用': return borrowing(a)
    case '学籍信息更正': return fixing(a)
  }
  if (GHOST.test(a.text)) return ghost(a)
  if ([...a.text.trim()].length < 4) return need('说明太短，看不出是什么事，请补充。', DUTY)
  if (a.round && a.files.length && kind === '系统故障') return done('截图收到，已交开发人员排查。修好以后不另行通知。', DUTY)
  return plain(kind, a.text)
}

/** 谁经手、办多久（办公分钟） */
const DESK: Record<Matter, [who: string, mins: number]> = {
  退改选申请: [SECRETARY, 190], 缓考申请: [EXAMS, 160], 免修申请: ['开课院系', 210], 成绩复核: [EXAMS, 330], 转专业咨询: [RECORD, 120], 教室借用: [PICKING, 90], 学籍信息更正: [RECORD, 70],
  课表与选课: [PICKING, 130], 成绩: [EXAMS, 140], 学籍信息: [RECORD, 110], 教室与设备: [DUTY, 60], 系统故障: [DUTY, 80], 其他: [DUTY, 150],
}

export interface Step {
  at: number
  who: string
  text: string
  state: State
  files?: Paper[]
}
export interface Ticket {
  id: string
  no: string
  kind: Matter | '体育项目调剂'
  title: string
  at: number
  text: string
  about?: string
  value?: string
  steps: Step[]
}

const number = (at: number, i: number) => `JW-202609-${405 + Math.floor((at - 580) / 16) + i}`

/** 所有工单，含将来的每一步 */
export function plan(w: Pick<World, 'acts' | 'clock' | 'flags'>): Ticket[] {
  const more = of(w, 'jw.more')
  const recall = of(w, 'jw.recall')
  return of(w, 'jw.ticket', 'jw.swap').map((t, i) => {
    const off = recall.find((x) => x.ticket === t.id)
    const steps: Step[] = [{ at: t.at, who: ME.name, text: '提交', state: '待受理' }]
    const base = { id: t.id, no: number(t.at, i), at: t.at, text: t.text }
    const settle = (reply: Step) => {
      if (off && off.at < reply.at) return void steps.push({ at: off.at, who: ME.name, text: '撤回', state: '已撤回' })
      steps.push(reply)
    }
    if (t.k === 'jw.swap') {
      const item = t.to.slots[0].note
      steps.push({ at: office(t.at, 15), who: '体育教学部', text: '受理', state: '处理中' })
      settle({
        at: t.due, who: '体育教学部', state: t.ok ? '已办结' : '已退回',
        text: t.ok ? `同意调剂至 ${t.to.code} ${item}，任课教师${t.to.teacher}，即日起到新课堂上课。每学期限调剂一次。` : `${t.to.code} ${item}没有空位，维持原选课结果。调剂 9 月 27 日截止，期间有人退出可以再提。`,
      })
      return { ...base, kind: '体育项目调剂', title: '体育项目调剂', about: `由${t.from.code} 调剂至 ${t.to.code} ${item}`, steps: tidy(steps, off?.at) }
    }
    const [who, mins] = DESK[t.kind]
    const adds = more.filter((m) => m.ticket === t.id)
    const prior = w.acts.slice(0, w.acts.findIndex((a) => a.id === t.id)).filter((a) => a.k === 'jw.ticket' && a.kind === t.kind && a.code === t.code && a.text === t.text).length
    const ask = (round: number, list: typeof adds): Ask => ({
      text: [t.text, ...list.map((m) => m.text)].join('\n'), files: [...(t.files ?? []), ...list.flatMap((m) => m.files ?? [])],
      about: t.about ?? '', code: t.code ?? '', field: t.field ?? '', value: t.value ?? '', round, at: t.at, prior, flags: w.flags,
    })
    const first = judge(t.kind, ask(0, []))
    steps.push({ at: office(t.at, 15), who: first.who ?? who, text: '受理', state: '处理中' })
    let due = office(t.at, mins)
    let round = 0
    let seen: typeof adds = []
    let said = ''
    const reply = () => {
      const r = judge(t.kind, ask(round, seen))
      const same = round > 0 && r.text === said
      said = r.text
      settle({ at: due, who: r.who ?? who, ...(same ? { state: r.state === '待补充材料' ? '已退回' : r.state, text: '补充说明已看，没有新的情况，维持原处理意见。' } : { state: r.state, text: r.text }) })
    }
    for (const m of adds) {
      const step: Step = { at: m.at, who: ME.name, text: m.text || '补充材料', state: '处理中', files: m.files }
      if (m.at >= due) {
        reply()
        round++
        due = office(m.at, 90)
      }
      seen = [...seen, m]
      steps.push(step)
    }
    reply()
    return { ...base, kind: t.kind, title: t.about && t.kind !== '学籍信息更正' ? `${t.kind}（${t.about}）` : t.kind, about: t.about, value: t.value, steps: tidy(steps, off?.at) }
  })
}
/** 按时间排，撤回以后的都不算 */
const tidy = (steps: Step[], off = Infinity) => steps.filter((s) => s.at <= off || s.state === '已撤回').sort((a, b) => a.at - b.at)

/** 到此刻为止的样子，新的在前 */
export const tickets = (w: Pick<World, 'acts' | 'clock' | 'flags'>) => plan(w).map((t) => ({ ...t, steps: t.steps.filter((s) => s.at <= w.clock) })).reverse()
export const stateOf = (t: Ticket): State => t.steps.at(-1)!.state
/** 答复过没有 */
export const answered = (t: Ticket) => t.steps.some((s) => !['待受理', '处理中'].includes(s.state))

/** 已经批下来、影响别的页面的 */
export const granted = (w: Pick<World, 'acts' | 'clock' | 'flags'>, kind: Matter) => tickets(w).filter((t) => t.kind === kind && stateOf(t) === '已办结')

/** 给教务系统值班写信，同样按内容答复 */
export function byMail(text: string, at: number, flags: World['flags']): string {
  if (GHOST.test(text)) return ghost({ at, flags }).text
  const topic: [RegExp, (typeof TOPICS)[number]][] = [[/打不开|登录|漏洞|报错|白屏|超时|系统.{0,4}(慢|卡|崩)/, '系统故障'], [/成绩|绩点|GPA|分数/i, '成绩'], [/学籍|手机号|住址|在读|休学|照片/, '学籍信息'], [/选课|退课|课表|抢课|候补|冲突|放假|补课/, '课表与选课'], [/投影|话筒|空调|教室/, '教室与设备']]
  return plain(topic.find(([re]) => re.test(text))?.[1] ?? '其他', text).text
}
