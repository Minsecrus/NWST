import { T } from '@/kernel/clock'
import { of, worldNow, type Act, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { clockOf, office } from '@/world/time'

export type Desk = 'hall' | 'counsel' | 'vaccine'
declare module '@/world/ledger' {
  interface ActMap {
    /** 报名讲座。wait 是候补，spare 是候补名额放出来的时刻，notes 表示会后有资料 */
    'www.sign': { lecture: string; title: string; date: string; from: string; to: string; room: string; wait?: boolean; spare?: string; notes?: boolean }
    'www.unsign': { lecture: string }
    /** 预约窗口、咨询、疫苗 */
    'www.book': { desk: Desk; name: string; what: string; date: string; from: string; to: string; place: string; tip: string }
    'www.unbook': { book: string }
    /** 校长信箱来信；kind 为“信息公开申请”的走公开程序 */
    'www.letter': { no: string; kind: string; title: string; body: string; open: boolean }
    /** 开具电子在读证明 */
    'www.cert': { no: string; lang: '中文' | '英文' }
  }
}
const SITE = 'www.nwst.edu.cn'
const cn = (d: string) => `${+d.slice(5, 7)}月${+d.slice(8, 10)}日`

// ———————————————— 讲座

export type Sign = Act<'www.sign'>
/** 现在还算数的那次报名 */
export function signOf(w: Pick<World, 'acts'>, lecture: string): Sign | undefined {
  const last = of(w, 'www.sign', 'www.unsign').filter((a) => a.lecture === lecture).at(-1)
  return last?.k === 'www.sign' ? (last as Sign) : undefined
}
/** 候补是否已经转正 */
export const seated = (a: Sign, now: number) => !a.wait || (!!a.spare && clockOf(a.spare) > a.at && clockOf(a.spare) <= now)
/** 取消的时刻；没有取消过是无穷大 */
const left = (w: World, a: Sign) => of(w, 'www.unsign').find((x) => x.lecture === a.lecture && x.at >= a.at)?.at ?? Infinity

/** 日历文件，邮箱和手机都能导入 */
export function ics(x: { id: string; title: string; date: string; from: string; to: string; place: string }) {
  const t = (h: string) => x.date.replace(/-/g, '') + 'T' + h.replace(':', '').padStart(4, '0') + '00'
  return `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//NWST//www//CN\r\nBEGIN:VEVENT\r\nUID:${x.id}@www.nwst.edu.cn\r\nDTSTART;TZID=Asia/Shanghai:${t(x.from)}\r\nDTEND;TZID=Asia/Shanghai:${t(x.to)}\r\nSUMMARY:${x.title}\r\nLOCATION:${x.place}\r\nBEGIN:VALARM\r\nTRIGGER:-PT30M\r\nACTION:DISPLAY\r\nEND:VALARM\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n`
}

const LECTURE = addr('讲座与活动', 'jiangzuo')
function signMails(w: World): Mail[] {
  const out: Mail[] = []
  for (const a of of(w, 'www.sign')) {
    const gone = left(w, a)
    const when = `${cn(a.date)} ${a.from}–${a.to}，${a.room}`
    const page = `[讲座页面](${SITE}/lectures/${a.lecture})`
    const file = [{ name: `${a.title}.ics`, text: ics({ id: a.id, title: a.title, date: a.date, from: a.from, to: a.to, place: a.room }) }]
    const put = (id: string, at: number, subject: string, body: string, files?: Mail['files']) => at < gone && out.push({ id: `www.sign.${id}.${a.id}`, at, from: LECTURE, to: ME.mail, subject, body, files })
    if (a.wait) {
      put('wait', a.at, `已列入候补：${a.title}`, `${when}。\n\n名额已满，你在候补名单里。有人取消就按先后递补，补上了会再发一封邮件。不想等了可以在${page}取消。`)
      if (a.spare && clockOf(a.spare) > a.at) put('seat', clockOf(a.spare), `候补成功：${a.title}`, `有同学取消了，名额给你留好了。\n\n${when}。\n\n来不了请尽早在${page}取消，后面还有人排着。`, file)
    } else put('ok', a.at, `报名成功：${a.title}`, `${when}。\n\n凭校园卡签到，开始后十分钟仍未到的，座位让给现场的同学。来不了请在${page}取消。`, file)
    const start = clockOf(`${a.date} ${a.from}`)
    if (seated(a, start) && a.at < start - 120) put('soon', start - 120, `今天 ${a.from}：${a.title}`, `${a.room}，${a.from} 开始。\n\n来不了的话，现在取消还来得及，${page}。`)
    if (a.notes && seated(a, start)) put('notes', clockOf(`${a.date} ${a.to}`) + 95, `讲座资料：${a.title}`, `主讲人留下的资料已经放在${page}上，没赶上的同学可以看看。`)
    if (gone < start) out.push({ id: `www.unsign.${a.id}`, at: gone, from: LECTURE, to: ME.mail, subject: `已取消报名：${a.title}`, body: `${when}。名额已经放出去了。` })
  }
  return out
}

// ———————————————— 预约

export type Book = Act<'www.book'>
export function bookings(w: Pick<World, 'acts'>): Book[] {
  const gone = new Set(of(w, 'www.unbook').map((a) => a.book))
  return of(w, 'www.book').filter((a) => !gone.has(a.id))
}
/** 还没到的那次预约。一个窗口同时只能有一个 */
export const booked = (w: World, desk: Desk) => bookings(w).find((b) => b.desk === desk && clockOf(`${b.date} ${b.from}`) > w.clock)
const DESK: Record<Desk, Mail['from']> = {
  hall: addr('学生事务大厅', 'xsc'),
  counsel: addr('心理健康教育中心', 'xinli'),
  vaccine: addr('校医院', 'xyy'),
}
function bookMails(w: World): Mail[] {
  const out: Mail[] = []
  for (const a of of(w, 'www.book')) {
    const gone = of(w, 'www.unbook').find((x) => x.book === a.id)?.at ?? Infinity
    const when = `${cn(a.date)} ${a.from}–${a.to}，${a.place}`
    const page = `[我的预约](${SITE}/book?d=${a.desk})`
    const from = DESK[a.desk]
    out.push({
      id: 'www.book.' + a.id, at: a.at, from, to: ME.mail, subject: `预约成功：${a.name}`, body: `${a.what}\n\n${when}。\n\n${a.tip}\n\n改时间或者不来了，请在${page}里取消。`,
      files: [{ name: `${a.name}.ics`, text: ics({ id: a.id, title: a.name, date: a.date, from: a.from, to: a.to, place: a.place }) }],
    })
    const start = clockOf(`${a.date} ${a.from}`)
    if (gone < Infinity) out.push({ id: 'www.unbook.' + a.id, at: gone, from, to: ME.mail, subject: `已取消预约：${a.name}`, body: `${when}。需要的时候再约。` })
    else if (a.at < start - 180) out.push({ id: 'www.book.soon.' + a.id, at: start - 120, from, to: ME.mail, subject: `今天 ${a.from}：${a.name}`, body: `${when}。\n\n${a.tip}` })
  }
  return out
}

// ———————————————— 校长信箱

interface Rule {
  re: RegExp
  dept: string
  /** 从交办到答复的办公分钟数 */
  mins: number
  text: string | ((w: World, at: number) => string)
}
const CRISIS = /想死|不想活|自杀|自残|活不下去|撑不下去|撑不住/
const GONE = /附楼|四教|第四教学楼|4102|D04|信息与系统|联合实验|人防/i
const RULES: Rule[] = [
  {
    re: /4102|CS1000|课表.{0,10}(多|不对|错)|(没有|没).{0,4}(课名|老师).{0,6}课/i, dept: '教务处', mins: 300,
    text: '你反映的课堂，教务处查过了，本学期开课目录里没有。学校现有公共教学楼四栋，编号一、二、三、五，也没有4字开头的教室。\n\n课表显示异常的，请在教务系统提交工单，由系统管理员核实。\n\n教务处另外请我们转告一句：弄清楚之前，不要按这条课表到不认识的地方去上课。',
  },
  { re: /陈屿|林知远/, dept: '党政办公室', mins: 200, text: '来信问到具体的人。学校不通过校长信箱提供在校或离校人员的联系方式和人事情况，请谅解。' },
  { re: /四教|第四教学楼|4号?教学楼/, dept: '党政办公室', mins: 260, text: '学校现有公共教学楼四栋，编号一、二、三、五。\n\n为什么没有四，每年九月都有同学来信问。我们请档案馆查过1954年以来的基建目录，没有找到说明原因的文件，也没有找到这栋楼。' },
  {
    re: /嗡|噪声|噪音|排风|风机|中心绿地/, dept: '总务基建处', mins: 360,
    text: (w, at) => (w.flags.ticketBooked && at >= T(3, '16:05') ? '中区4号排风亭的风机，运行科已经约好9月24日19:00上门检查，工单号WX20260906014，结果会写在工单里。' : '中区4号排风亭的风机，有同学和绿化养护的师傅报过，工单号WX20260906014。运行科核对了电表，功率没有超过告警值，所以排在后面。\n\n如果影响到休息，请补充具体的时间和楼栋，我们再催一次。'),
  },
  { re: /热水|淋浴|洗澡|水房/, dept: '总务基建处', mins: 360, text: '你说的情况属实。东区9号楼的回水循环泵时好时坏，厂家的配件在路上，修好以前每晚20:30由值班人员手动启动一次。\n\n东区公寓的热水系统是2003年装的，整体改造已经列入2027年预算。给大家添麻烦了。' },
  { re: /断网|网速|校园网|wi-?fi|掉线|信号/i, dept: '网络信息中心', mins: 240, text: '单个宿舍的网络故障，请在网信中心自助服务里报修，写清楚墙上网口的编号，一般第二天有人上门，比写信快得多。\n\n如果是整层或者整栋楼的问题，请回信告诉我们楼号和开始的时间。' },
  { re: /食堂|饭菜|窗口|餐厅|月饼|涨价/, dept: '总务基建处', mins: 300, text: '意见已经转给三个食堂的经理。\n\n菜价每学期由伙食委员会核一次成本，委员会里有六名学生代表，每月第一个周三下午在东区食堂二楼开会，任何同学都可以旁听，也可以当场提。' },
  { re: /班车|校车/, dept: '总务基建处', mins: 300, text: '现在的时刻表是按九月第一周的刷卡人数排的。7:30那班确实坐不下，车队计划国庆以后在这一班加一辆车，先试一个月。' },
  { re: /单车|停车|调度费|自行车/, dept: '保卫处', mins: 300, text: '校长办公会9月16日刚要求我们，先把停车框画够，再谈处罚。东、西区新增的四十一处停车框国庆前画完。\n\n中区中心绿地下面有管线，不设停车框，请停到体育馆或者生活服务楼门口。' },
  { re: /图书馆|占座|闭馆|东图|座位/, dept: '图书馆', mins: 280, text: '用东西占座的，工作人员每天上午、下午各清理一次，收走的物品在一楼服务台。看到长时间没人的座位，可以直接告诉当层值班员，不用自己去挪别人的东西。\n\n延长开馆时间的建议，期末前六周会试行到24:00。' },
  { re: /选课|退课|绩点|考试|成绩|抢课|转专业/, dept: '教务处', mins: 300, text: '教务方面的事，本学院教学秘书能看到你的具体情况，请先找他们。如果已经找过，对答复不满意，请回信写明时间和经过，教务处会直接给你打电话。' },
  { re: /宿舍|寝室|室友|空调|蟑螂|洗衣机|门禁|晚归/, dept: '学生工作处', mins: 320, text: '宿舍里设备坏了，在数字校园报修最快。和同住的人合不来，先跟辅导员说，不用等到吵起来再说。\n\n公寓管理的意见我们记下了，每月和各楼学生代表碰头时会逐条过一遍。' },
  { re: /老师|上课|听不懂|作业|教室|话筒|投影/, dept: '教务处', mins: 340, text: '谢谢你写得这么具体。涉及某一位老师的，教务处不会把你的信直接转给他，只会由督导组去听课。\n\n教室设备的问题已经转给现代教育技术中心，上课时遇到可以直接打分机2171。' },
]
const REST: Rule = { re: /^/, dept: '党政办公室', mins: 450, text: '来信收到，我们读了两遍。\n\n这件事不属于哪一个部门单独能办的，已经列入下一次校长办公会前的意见汇总。办成了会回信告诉你，办不成也会。' }

export type Letter = Act<'www.letter'>
export interface Reply {
  dept: string
  /** 转交承办部门的时刻 */
  passed: number
  at: number
  text: string
}
export function replyTo(w: World, a: Pick<Letter, 'at' | 'kind' | 'title' | 'body'>): Reply {
  const s = `${a.title}\n${a.body}`
  if (CRISIS.test(s)) return { dept: '心理健康教育中心', passed: a.at, at: a.at, text: '你的信一到就转给我了，我是心理健康教育中心的蒲若兰。\n\n现在就可以打分机2141，或者全国心理援助热线12356，夜里都有人。也可以直接过来，校医院三层，从东侧小门上，不用挂号，不用登记。如果身边有人，先让他陪你坐一会儿。\n\n不想说话也没有关系，回这封信就行，我一直看着。' }
  const passed = office(a.at, 40)
  if (a.kind === '信息公开申请') {
    if (GONE.test(s)) return { dept: '党政办公室', passed, at: office(a.at, 700), text: '你申请公开的内容，经档案馆、总务基建处检索，答复如下。\n\n一、现存竣工档案中，没有以该名称登记的建设项目。\n\n二、2018年以前并撤单位的文书档案尚未整理完毕，整理期间不提供查阅。\n\n对本答复有异议的，可以在六十日内向学校申请复核。' }
    return { dept: '党政办公室', passed, at: office(a.at, 420), text: `你申请公开的内容，已经公布的部分见[信息公开](${SITE}/open)。\n\n没有公布的部分正在向有关部门征求意见，按规定二十个工作日内答复，最晚10月22日。` }
  }
  const r = RULES.find((x) => x.re.test(s)) ?? REST
  return { dept: r.dept, passed, at: office(a.at, r.mins), text: typeof r.text === 'string' ? r.text : r.text(w, a.at) }
}
const BOX = addr('校长信箱', 'xiaozhang')
function letterMails(w: World): Mail[] {
  return of(w, 'www.letter').flatMap((a): Mail[] => {
    const r = replyTo(w, a)
    const see = `[${a.no}](${SITE}/letters/mine)`
    return [
      { id: 'www.letter.got.' + a.id, at: a.at, from: BOX, to: ME.mail, subject: `已收到：${a.title}`, body: `编号 ${a.no}。\n\n信箱每个工作日上午九点、下午三点各取一次，转到承办部门后五个工作日内答复。办到哪一步可以在${see}里看。` },
      { id: 'www.letter.re.' + a.id, at: r.at, from: BOX, to: ME.mail, subject: `答复：${a.title}`, body: `${r.text}\n\n${r.dept}\n\n编号 ${a.no}。需要补充的，直接回复这封邮件。` },
    ]
  })
}

/** 编号里的序号：全校一天的来信不止你这一封 */
export function letterNo(w: World, day: string, prefix = 'XZ') {
  const n = of(w, 'www.letter').length
  return `${prefix}${day.replace(/-/g, '')}${String(4 + n * 3).padStart(3, '0')}`
}

// ———————————————— 写给各部门的信

/** 机构页上列出的邮箱：前缀 姓名 角色。h 负责人，s 外院教学秘书，t 外院辅导员，p 教师和办事人员 */
const PEOPLE = `
jpluo 罗建平 h
lyzeng 曾令仪 h
wjruan 阮文静 s
pfji 季鹏飞 t
zqtang 唐志强 h
lxyan 严立新 h
hygong 龚海燕 s
ybai 白杨 t
gdyu 俞国栋 h
mli 黎敏 h
jyou 尤佳 s
ynjiao 焦永年 t
ysxia 夏雨生 h
xtguan 管晓彤 s
qliu 柳青 t
ztyue 岳中天 h
qymi 宓秋云 h
zypu 蒲志勇 s
xteng 滕欣 t
qyyu 庾清源 h
slzhen 甄淑兰 s
aluo 骆安 t
yzcen 岑远志 h
hmji 计红梅 h
xymai 麦秀英 s
hzong 宗昊 t
whe 贺维 h
zxan 安知夏 h
fyin 尹凡 t
rhguan 关若海 h
qyxian 冼秋月 s
zqchu 褚子谦 t
yqdai 戴永强 h
rhwen 温如海 h
sqiao 乔珊 s
hduan 段宏 t
myxi 郗明远 h
suqi 祁素 p
qlzhu 竺青岚 h
qsjin 金秋实 h
lsqi 祁连山 h
wshi 施雯 p
glei 雷刚 h
clfu 傅长林 h
xjteng 滕小军 p
zmsha 沙志明 h
ylu 路远 p
xdren 任晓东 p
jjke 柯俊杰 h
sylai 赖诗雨 p
shsgeng 耿树声 h
mzhuang 庄敏 p
hfei 费慧 p
qbai 柏青 h
xlhu 胡秀兰 h
zyliao 廖志远 p
jjwu 武建军 h
dyqiu 仇大勇 p
lkang 康丽 p
xni 倪雪 h
jfeng 冯婧 p
dhart Daniel_Hart p
xqfang 房学勤 h`
const ROLE: Record<string, [mins: number, text: string]> = {
  h: [260, '来信收到。\n\n学生的具体事情，请先找辅导员或者教学秘书，他们办不了的会报给我。如果已经找过而没有结果，回信告诉我找的是谁、什么时候，我来问。'],
  s: [150, '同学你好。\n\n从学号看你是计算机学院的，选课、成绩方面的事请找本院钱玉琴老师，五教5206。想选我们学院开的通识课，在教务系统里看容量和限制就行，不用事先联系我。'],
  t: [120, '你好。你的辅导员是方晓岚老师，五教5208，她回信很快。\n\n真有急事又找不到她，直接到我办公室来，哪个学院的都一样。'],
  p: [180, '收到。你说的事我记下了，这周内给你答复。\n\n急的话打我办公室分机，号码在学校主页的机构设置里。'],
}
/** 部门公用邮箱：名称、办公分钟、回信 */
const DESKS: Record<string, [name: string, mins: number, text: string]> = {
  sxy: ['数学科学学院', 200, '来信收到。二教2104每周一到周四晚上有数学答疑，问题写在纸上带过去，比邮件快。'],
  wlxy: ['物理学院', 200, '来信收到，已转相关老师。实验课的事请写明课堂号和台号。'],
  hcxy: ['化学与材料学院', 200, '来信收到。参观实验室须有老师带领，请先说明来意和人数。'],
  smxy: ['生命科学学院', 200, '来信收到。标本馆在生物楼一层，周三下午开放，不用预约。'],
  gcxy: ['工程学院', 200, '来信收到。想用工程训练中心设备的外院同学，请先参加安全培训，每月第二个周六上午一次。'],
  dkxy: ['地球与空间学院', 200, '来信收到。天文观测台每月第一个周五晚上开放，看天气，当天下午四点楼门口贴条子。'],
  xxxy: ['信息学院', 200, '来信收到。\n\n如询问2015年以前并入单位的旧事，本院没有接收相关资料，请联系档案馆。'],
  jsjxy: ['计算机学院', 160, '来信收到。学生事务请直接写给钱玉琴老师（教务）或方晓岚老师（学生工作），公用邮箱每天只看一次。'],
  wakyxy: ['网络空间安全学院', 200, '来信收到。报告漏洞请写清楚系统、步骤和影响，不要附带任何人的个人信息。'],
  grxy: ['管理与人文学院', 200, '来信收到，已转有关老师。'],
  dzb: ['党政办公室', 240, '来信收到。反映问题请用校长信箱，有编号，能查到办到哪一步。'],
  xcb: ['党委宣传部', 260, '来稿收到。用不用两周内都会回信。\n\n如果是反映问题，请写到校长信箱，那边有编号，跑不掉。'],
  jw_help: ['教务系统值班', 90, '系统问题请附上截图、课堂号和出现的时间。\n\n课表里有自己没选过的课，先在系统里点一次退课，会自动生成工单，工单上写着该找谁。'],
  xsc: ['学生工作处', 200, '来信收到。奖助、贷款到大厅2号窗口，证件到1号窗口，校园卡到3号窗口，都可以在学校主页预约时间，中午不开。'],
  bwc_zb: ['保卫处值班室', 25, '收到。紧急情况不要写邮件，直接打2110。\n\n报失物请写明时间、地点和特征，找到了会联系你。'],
  xinli: ['心理健康教育中心', 45, '来信收到，谢谢你愿意写。\n\n可以在学校主页预约时间，也可以直接来校医院三层。夜里值班电话是分机2141，一直有人。\n\n信里说到的内容只有咨询师看得到。'],
  energy: ['能源管理科', 280, '来信收到。各楼用电数据在数字校园能耗监控里公开，每十分钟更新。对某条支路有疑问的，请写明支路编号，我们去核对电表。'],
  xyy: ['校医院', 60, '来信收到。身体不舒服不要等邮件，直接来，急诊24小时。\n\n化验单在一层自助机打印。'],
  mkszy: ['马克思主义学院', 240, '来信收到，已转任课教师。'],
  tyb: ['体育教学部', 200, '来信收到。免测、缓测申请表须附校医院证明，10月9日前交齐，材料没有问题的不另行回复。'],
  wyzx: ['外语教学中心', 200, '来信收到。写作辅导室周二、周四下午开放，带打印稿来3C308。'],
  dag: ['档案馆', 300, '来信收到。本人学籍、成绩档案凭身份证查阅，工作日8:30–11:30、14:30–17:00。\n\n2018年以前撤并单位的卷宗还没有整理完，暂不提供查阅。'],
  jiangzuo: ['讲座与活动', 120, '报名和取消请在讲座页面办理。想办讲座的，写清楚主讲人、题目和人数，我们来找教室。'],
}
export const CONTACTS = new Set([...Object.keys(DESKS), 'xiaozhang', ...PEOPLE.trim().split('\n').map((l) => l.split(' ')[0])])
const CARD = new Map(PEOPLE.trim().split('\n').map((l) => l.split(' ') as [string, string, string]).map(([m, n, r]) => [m, [n.replace('_', ' '), r] as const]))

function answer(m: Mail, w: World): Mail[] | undefined {
  const [user, host] = m.to.split('@')
  if (host !== 'nwst.edu.cn' || !CONTACTS.has(user)) return undefined
  const subject = /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`
  const back = (name: string, at: number, body: string): Mail[] => [{ id: `re.${m.id}.${user}`, at, from: addr(name, user), to: ME.mail, re: m.id, subject, body }]
  const text = `${m.subject}\n${m.body}`
  if (user === 'xiaozhang' || CRISIS.test(text)) {
    const r = replyTo(w, { at: m.at, kind: '', title: m.subject, body: m.body })
    return back(user === 'xiaozhang' ? '校长信箱' : CARD.get(user)?.[0] ?? DESKS[user][0], r.at, `${r.text}\n\n${r.dept}`)
  }
  const desk = DESKS[user]
  if (desk) return back(desk[0], office(m.at, desk[1]), desk[2])
  const [name, role] = CARD.get(user)!
  return back(name, office(m.at, ROLE[role][0]), `${ROLE[role][1]}\n\n${name}`)
}

export default {
  mails: (w) => [...signMails(w), ...bookMails(w), ...letterMails(w)],
  answer,
  pages: () => import('./find').then((m) => m.pages(worldNow().clock)),
} satisfies Part
