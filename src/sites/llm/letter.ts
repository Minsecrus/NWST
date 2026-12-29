// 起草：请假条、给老师的信、检讨、申请。能从话里听出来的都填上，听不出来的留一条横线。
import { ME } from '@/world/me'
import { COURSES } from './ask'
import { dateText, monthDay } from '@/world/time'
import { daysIn } from './when'

const LINE = '______'
const today = (clock: number) => { const [y, m, d] = dateText(clock).split('-').map(Number); return `${y} 年 ${m} 月 ${d} 日` }
const sign = (clock: number) => `${ME.name}\n${ME.college} ${ME.class}，${ME.id}\n${today(clock)}`

const REASON: [RegExp, string, string][] = [
  [/发烧|感冒|生病|不舒服|病假|拉肚子|胃|头疼|头痛|住院|受伤|扭伤|看病/, '病假', ''],
  [/家里|回家|奶奶|爷爷|外婆|外公|父亲|母亲|妈妈|爸爸|喜事|婚礼|丧/, '事假', '家中有事，需要回去一趟'],
  [/比赛|竞赛/, '事假', '参加比赛'],
  [/考试|驾照|证/, '事假', '参加考试'],
]
function leave(q: string, clock: number): string {
  const [, kind, base] = REASON.find(([re]) => re.test(q)) ?? [null, '事假', '']
  const sick = /发烧|感冒|拉肚子|胃疼|胃痛|头疼|头痛|住院|扭伤|受伤/.exec(q)?.[0]
  const why = kind === '病假' ? `因${sick ?? '身体不适'}需要休息${/医院|证明|病历/.test(q) ? '，附医院证明' : ''}` : base ? base : LINE
  const days = daysIn(q, clock)
  const span = !days.length ? `${LINE}（起止时间）` : days.length === 1 ? monthDay(days[0] * 1440) : `${monthDay(days[0] * 1440)}至 ${monthDay(days.at(-1)! * 1440)}`
  const course = COURSES.find((c) => c.re.test(q))
  const half = /晚上|今晚|明晚/.test(q) ? '晚上' : /上午|早上/.test(q) ? '上午' : /下午/.test(q) ? '下午' : ''
  const to = course && !/辅导员/.test(q) ? `${course.teacher}老师` : `${ME.counselor}老师`
  const n = days.length
  return `请假条\n\n${to}：\n\n我${why === LINE ? `因${LINE}` : why}，${span}${half}${course ? `的${course.name}课` : ''}不能到校上课，请${kind}${n > 1 ? ` ${n} 天` : ''}，望批准。${course ? '缺的内容我会自己补上。' : ''}\n\n${sign(clock)}`
}

function mail(q: string, clock: number): string | null {
  const course = COURSES.find((c) => c.re.test(q))
  const who = course ? `${course.teacher}老师` : /辅导员/.test(q) ? `${ME.counselor}老师` : /教学秘书|钱老师/.test(q) ? `${ME.secretary}老师` : `${LINE}老师`
  const c = course?.name ?? LINE
  const me = `我是${ME.class}的${ME.name}，学号 ${ME.id}`
  const pick: [RegExp, string, string][] = [
    [/延期|晚交|迟交|推迟|来不及/, `${c}作业申请延期`, `${me}。${c}这次作业我到现在做完了${LINE}，还差${LINE}，原因是${LINE}。\n\n想请您允许我在${LINE}之前补交。如果不行，我先把写完的部分交上来。`],
    [/没交|忘交|漏交/, `${c}作业没有按时交`, `${me}。${c}这次作业我忘了交，是我自己的疏忽。\n\n作业附在后面，按规定扣分我接受。以后不会再忘。`],
    [/旁听|蹭课/, `想旁听${c}`, `${me}。这门课没有选上，想来旁听，坐在后排，不占座位，也不需要成绩。不知道是否方便。`],
    [/请教|问题|不懂|答疑|问老师/, `请教一个${c}的问题`, `${me}。您在第${LINE}次课上讲到${LINE}，我自己推到${LINE}这一步，后面不知道为什么可以${LINE}。\n\n我试过${LINE}，得到的结果是${LINE}。不急，下次课间当面问您也行。`],
    [/成绩|分数|查分/, `想核对${c}的成绩`, `${me}。我的${c}成绩是${LINE}，自己估计在${LINE}左右，差别主要在${LINE}。\n\n不是要求加分，想知道哪里丢的分。麻烦您方便时看一下。`],
    [/课表|多了一门|退课|排错/, '核对课表里的一门课', `${me}。核对课表时发现${LINE}有一条不是我选的，课号${LINE}，教室${LINE}。系统里退不掉，工单号${LINE}。\n\n想请您帮忙看一下这条是哪个单位排的，我应该找谁。截图附在后面。`],
  ]
  const [, subject, body] = pick.find(([re]) => re.test(q)) ?? [null, '', '']
  if (!subject) return /邮件|写信/.test(q) ? `主题：${LINE}\n\n${who}您好：\n\n${me}。${LINE}\n\n谢谢您。\n\n${ME.name}` : null
  return `主题：${subject}\n\n${who}您好：\n\n${body}\n\n谢谢您。\n\n${ME.name}`
}

function sorry(q: string, clock: number): string {
  const what = /迟到/.test(q) ? '上课迟到' : /旷课|逃课|没去上课/.test(q) ? '没有请假就缺课' : /晚归/.test(q) ? '晚归' : /电器|跳闸/.test(q) ? '在宿舍使用违规电器' : LINE
  return `检讨书\n\n${ME.counselor}老师：\n\n${LINE}（时间），我${what}。原因是${LINE}。\n\n这件事影响了${LINE}。当时我想的是${LINE}，现在看是不对的。\n\n以后我会${LINE}。\n\n${sign(clock)}`
}

/** 要起草什么。不是要写东西就返回 null */
export function draft(q: string, clock: number): string | null {
  const wants = /(帮|替|给)我?.{0,6}(写|起草|拟|编)|(写|起草|拟)(一|个|封|份|张|条|篇)|怎么写|模板|范文|范例/.test(q)
  // “有没有人给我写信”是在查邮箱
  if (!wants || /校长|有没有|有人|了没|了吗|没有?[?？]?$/.test(q)) return null
  const tail = (t: string, why: string) => `\`\`\`\n${t}\n\`\`\`\n${why}`
  if (/请假条|假条|请假|病假|事假/.test(q)) {
    const t = leave(q, clock)
    return tail(t, `${t.includes(LINE) ? '横线的地方自己填。' : ''}三天以内交辅导员，三天以上要学院批。病假附校医院的证明。编的理由别写，销假的时候对不上更麻烦。`)
  }
  if (/检讨|检查书|反省/.test(q)) return tail(sorry(q, clock), '架子给你搭好了，横线里的话得你自己写。这种东西写得越具体越短越好，抄来的一眼就能看出来。')
  if (/邮件|写信|老师|秘书|申请/.test(q)) {
    const t = mail(q, clock)
    if (t) return tail(t, '横线的地方换成实际情况。写好以后从[学校邮箱](mail.nwst.edu.cn/write)发，老师的地址在蓝鲸的通讯录里。')
  }
  return null
}
