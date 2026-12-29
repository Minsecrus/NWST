import { say } from '@/story/kit'
import { taken, waits, type Taken } from '@/world/courses'
import { of, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { office, stamp } from '@/world/time'
import { byMail, plan } from './desk'
import { EXTRA } from './staff'

const SITE = 'jw.nwst.edu.cn'
const FROM = addr('综合教务系统', 'jw_help')
const HOME = `[我的课表](${SITE}/timetable)`

const when = (c: Taken) => c.slots.map((s) => `周${'一二三四五六日'[s.day - 1]} ${s.from}–${s.to} 节，${s.room}${s.weeks ? `（${s.weeks}）` : ''}`).join('；')
const letter = (id: string, at: number, subject: string, body: string): Mail => ({ id: 'jw.' + id, at, from: FROM, to: ME.mail, subject, body })
const course = (c: Pick<Taken, 'code' | 'name'>) => `[${c.code} ${c.name}](${SITE}/course/${c.code})`

function mails(w: World): Mail[] {
  const out: Mail[] = []
  for (const a of of(w, 'jw.add')) {
    const c = a as unknown as Taken
    out.push(letter('add.' + a.id, a.at + 1, `选课成功：${a.name}`, `${stamp(a.at)}，你选上了 ${course(a)}，任课教师${a.teacher}。\n\n${c.slots ? `${when(c)}。` : ''}已经排进${HOME}，本周起上课。\n\n9 月 27 日 24:00 以前可以在[我的选课](${SITE}/select/mine)里退掉，之后按中期退课办理。`))
  }
  for (const a of of(w, 'jw.drop')) out.push(letter('drop.' + a.id, a.at + 1, `已退课：${a.name}`, `${stamp(a.at)}，你退掉了 ${a.code} ${a.name}，名额已经放出。\n\n不是你本人操作的，请马上[提交工单](${SITE}/ticket/new)。`))
  for (const x of waits(w)) {
    if (x.gone || x.due === null) continue
    out.push(letter('wait.' + x.id, x.due, `候补成功：${x.name}`, `有人退课，你候补的 ${course(x)} 轮到了，已自动选上。任课教师${x.teacher}。\n\n${when(x)}。已经排进${HOME}。\n\n改了主意的，请在 9 月 27 日 24:00 以前到[我的选课](${SITE}/select/mine)里退掉，后面还有人在排。`))
  }
  for (const t of plan(w)) {
    t.steps.forEach((s, i) => {
      if (!['已办结', '已退回', '待补充材料'].includes(s.state)) return
      out.push(letter(`ticket.${t.id}.${i}`, s.at, `工单 ${t.no} ${s.state}：${t.title}`, `${s.text}\n\n${s.who}\n\n[查看工单](${SITE}/ticket/${t.no})${s.state === '待补充材料' ? '，材料在工单页面里补交。' : ''}`))
    })
  }
  return out
}

const LECTURER = new Map(EXTRA.map((x) => [x.mail, x]))
function answer(m: Mail, w: World): Mail[] | undefined {
  const text = `${m.subject}\n${m.body}`
  const reply = (from: Mail['from'], at: number, body: string): Mail[] => [
    { id: `re.${m.id}.${from.mail}`, at, from, to: ME.mail, re: m.id, subject: /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body },
  ]
  if (m.to === FROM.mail) return reply(addr('教务系统值班', 'jw_help'), office(m.at, 45), `同学你好。\n\n${byMail(text, m.at, w.flags)}\n\n邮件不留办理记录，需要跟进的请[提交工单](${SITE}/ticket/new)。\n\n教务系统值班`)
  const who = LECTURER.get(m.to)
  if (!who) return undefined
  const mine = taken(w).find((c) => c.teacher === who.name)
  const at = office(m.at, 60 + (who.mail.length * 17) % 120)
  if (/CS1000|4102|置课/.test(text)) return reply(addr(who.name, who.mail), at, `没有听说过这门课，你问问教务处。\n\n${who.name}`)
  if (/选|名额|满|旁听|蹭/.test(text)) return reply(addr(who.name, who.mail), at, mine ? `名单上已经有你了，按时来上课就行。\n\n${who.name}` : `名额在教务系统里，我加不了人。没选上可以先来听，坐后排，有人退课再补。\n\n${who.name}`)
  if (/请假|生病|去不了|缺课/.test(text)) return reply(addr(who.name, who.mail), at, mine ? `好，假条下次带来。缺的内容看教学网。\n\n${who.name}` : `你不在我的名单里，是不是发错人了？\n\n${who.name}`)
  return reply(addr(who.name, who.mail), at, mine ? `收到。课上的事下次课间来找我说，比写信快。\n\n${who.name}` : `你好，来信收到。你不是我班上的学生，请写明是哪门课的事。\n\n${who.name}`)
}

/** 抢手的课，选上的时候有名额，或者候补排到了 */
const lucky = (w: Pick<World, 'acts' | 'clock'>): Pick<Taken, 'code' | 'name'> | undefined =>
  waits(w).find((x) => x.got) ?? of(w, 'jw.add').find((a) => (a as unknown as { heat?: number }).heat === 3)

export default {
  mails,
  answer,
  beats: [
    {
      // 室友在同一个班上，明彻才知道
      id: 'jw.lucky',
      when: (s) => s.flags.joined && s.fired.includes('join') && !!lucky(s) && s.clock >= (waits(s).find((x) => x.got)?.due ?? of(s, 'jw.add').at(-1)!.at) + 20,
      run: (s) => {
        return say('mingche', 'mingche', `我室友说${lucky(s)!.name}的名单里有你`, '怎么抢到的，我每次点进去都是满的')
      },
    },
    {
      id: 'jw.dropping',
      when: (s) => plan(s).some((t) => t.kind === '退改选申请' && t.steps.some((x) => x.state === '已退回' && x.at + 30 <= s.clock)),
      run: (s) => {
        const t = plan(s).find((x) => x.kind === '退改选申请' && x.steps.some((y) => y.state === '已退回' && y.at + 30 <= s.clock))!
        return say('counselor', 'counselor', `钱老师说你交了${t.about}的退课申请。`, '是跟不上，还是有别的事？愿意说的话来办公室坐坐，五教 5208。')
      },
    },
  ],
  pages: () => import('./find').then((m) => m.pages()),
} satisfies Part
