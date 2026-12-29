import { START, taken, type Taken } from '@/world/courses'
import { of, type Act, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { clockOf, monthDay, stamp } from '@/world/time'
import { say } from '@/story/kit'
import { answer } from './letters'
import type { Verdict } from './judge'
import { DUES, NEWS, RETURNED, TA, type Due } from './term'

/** 到了时间会出现的一条回帖 */
export interface Echo {
  at: number
  who: string
  text: string
  /** 同一个话题不答两遍 */
  topic?: string
}
export interface Mark {
  n: string
  got: number
  full: number
  say: string
}
export interface Doc {
  name: string
  text: string
}
interface Where {
  course: string
  name: string
}

declare module '@/world/ledger' {
  interface ActMap {
    /** 交一次书面作业或报告。批语在交的时候就按内容写好，到 back 那一刻才看得见 */
    'learn.submit': Where & { item: string; title: string; text: string[]; files: Doc[]; late: number; by: string; back: number; score: number; full: number; marks: Mark[]; remark: string; aside: string }
    /** 交一次代码 */
    'learn.run': Where & { problem: string; title: string; code: string; v: Verdict; warnings: number; log: string; cases: { v: Verdict; got: string; note?: string }[]; score: number; late?: boolean }
    'learn.thread': Where & { title: string; text: string; replies: Echo[] }
    'learn.reply': Where & { thread: string; title: string; text: string; replies: Echo[] }
    'learn.edit': { post: string; text: string }
    'learn.delete': { post: string }
    'learn.quiz': Where & { item: string; title: string; picks: string[]; score: number; full: number }
    /** 实验分组：ask 请求加入或邀请，quit 退出。对方什么时候、怎么答，一并记下 */
    'learn.team': { op: 'ask' | 'quit'; team: string; mate: string; reply?: { at: number; ok: boolean; text: string } }
    'learn.pref': { key: Pref; on: boolean }
    'learn.read': { ids: string[] }
  }
}
export type Pref = 'due' | 'grade' | 'reply' | 'notice'
export const PREFS: Record<Pref, string> = { due: '每天早上八点，列出两天内截止、还没有交的', grade: '作业批改完', reply: '有人回复我的帖子', notice: '老师发布课程通知' }
export const pref = (w: Pick<World, 'acts'>, key: Pref) => of(w, 'learn.pref').filter((a) => a.key === key).at(-1)?.on ?? true

export type Submit = Act<'learn.submit'>
export const submits = (w: Pick<World, 'acts'>, course: string, item: string): Submit[] => of(w, 'learn.submit').filter((a) => a.course === course && a.item === item)
/** 重交会盖掉还没批的那一次；已经批过的照样留着分数，等新的批完再换 */
export const graded = (w: World, course: string, item: string): Submit | undefined => {
  const all = submits(w, course, item)
  return all.filter((a, i) => a.back <= w.clock && !(all[i + 1] && all[i + 1].at < a.back)).at(-1)
}
export const runs = (w: Pick<World, 'acts'>, problem: string): Act<'learn.run'>[] => of(w, 'learn.run').filter((a) => a.problem === problem)
export const quizDone = (w: Pick<World, 'acts'>, course: string, item: string) => of(w, 'learn.quiz').find((a) => a.course === course && a.item === item)

/** 我的实验 3 分组：已经定下的，或者还在等答复的 */
export function team(w: World): { team: string; mate: string; since: number; ok: boolean } | undefined {
  const last = of(w, 'learn.team').at(-1)
  if (!last || last.op === 'quit' || (last.reply && last.reply.at <= w.clock && !last.reply.ok)) return
  return { team: last.team, mate: last.mate, since: last.at, ok: !!last.reply && last.reply.at <= w.clock }
}

/** 这一项此刻交了没有。week3 之前的程序作业都已经交过 */
export function handed(w: World, d: Pick<Due, 'course' | 'item'>, now = w.clock): boolean {
  if (RETURNED.some((r) => r.course === d.course && r.item === d.item && r.handed <= now)) return true
  if (d.item.startsWith('quiz')) return of(w, 'learn.quiz').some((a) => a.course === d.course && a.item === d.item && a.at <= now)
  if (d.item === 'team') return team(w)?.ok ?? false
  if (d.course === 'CS1001A.02') {
    const n = d.item.slice(2)
    if (n < '3') return true
    return CODE_ITEMS.every((p) => of(w, 'learn.run').some((a) => a.problem === p && a.v === '通过' && a.at <= now)) && submits(w, d.course, d.item).some((a) => a.at <= now)
  }
  return submits(w, d.course, d.item).some((a) => a.at <= now)
}
/** 名单什么时候变的。候补排到、体育调剂不记选课的账，所以拿每个时刻的 taken 前后比出来 */
export function changes(w: Pick<World, 'acts' | 'clock'>): { at: number; add: boolean; c: Taken }[] {
  const jw = w.acts.filter((a) => a.k.startsWith('jw.'))
  const times = [...new Set(jw.flatMap((a) => [a.at, typeof a.due === 'number' ? a.due : a.at]))].filter((t) => t <= w.clock).sort((a, b) => a - b)
  let was = START
  return times.flatMap((at) => {
    const is = taken({ acts: w.acts.filter((a) => a.at <= at), clock: at })
    const has = (list: Taken[], c: Taken) => list.some((x) => x.code === c.code)
    const out = [...was.filter((c) => !has(is, c)).map((c) => ({ at, add: false, c })), ...is.filter((c) => !has(was, c)).map((c) => ({ at, add: true, c }))]
    was = is
    return out
  })
}

/** 第 3 周要评测的三道题 */
export const CODE_ITEMS = ['3-1', '3-2', '3-3']

/** 选着的课里还没交的，按截止先后 */
export const todo = (w: World, now = w.clock): Due[] => {
  const mine = new Set(taken(w).map((c) => c.code))
  return DUES.filter((d) => mine.has(d.course) && d.due > now && (d.open ?? 0) <= now && !handed(w, d, now))
}

const LEARN = addr('蓝鲸教学网', 'learn')
const SITE = 'learn.nwst.edu.cn'
const size = (s: string) => [...s.replace(/\s/g, '')].length
const num = (n: number) => String(Math.round(n * 10) / 10)

function digest(w: World): Mail[] {
  if (!pref(w, 'due')) return []
  const out: Mail[] = []
  for (let day = 1; day <= 9; day++) {
    const at = day * 1440 + 480
    // 只推到眼前这一天，后面的还没定
    if (at > w.clock) break
    const list = todo(w, at).filter((d) => d.due - at <= 2 * 1440)
    if (!list.length) continue
    out.push({
      id: `learn.due.${day}`, at, from: LEARN, to: ME.mail,
      subject: list.length === 1 ? `还没有交：${list[0].name} ${list[0].title}` : `有 ${list.length} 项快截止了`,
      body: list.map((d) => `${d.name}，[${d.title}](${SITE}${d.href})，${monthDay(d.due)} ${stamp(d.due).slice(11)} 截止。`).join('\n\n') + `\n\n不想收到这封信，可以在[提醒设置](${SITE}/notices/settings)里关掉。`,
    })
  }
  return out
}

/** 过了时间没交，助教会来问一句 */
const CHASE: [course: string, item: string, when: string, body: string][] = [
  ['PHYS1001A.01', 'hw2', '2026-09-24 12:40', '今早纸盒里和网上都没有你的第 2 次作业。\n\n现在交还算，按八折。秦老师说八折就八折，不用写理由，写了也是八折。生病的话去校医院开条子。\n\n程一诺'],
  ['CS1002A.01', 'hw2', '2026-09-24 13:15', '作业 2 没收到你的，是忘了还是卡住了？\n\n迟一天扣一成，一周之内都可以交。卡在哪一题可以直接回信问我，第 4 题问的人最多。\n\n应书瑶'],
]
function chase(w: World): Mail[] {
  return CHASE.flatMap(([course, item, when, body]) => {
    const d = DUES.find((x) => x.course === course && x.item === item)!
    if (!taken(w).some((c) => c.code === course) || handed(w, d, clockOf(when))) return []
    const ta = TA[course]
    return [{ id: `learn.chase.${course}.${item}`, at: clockOf(when), from: ta, to: ME.mail, subject: `${d.name} ${d.title}`, body }]
  })
}

function mails(w: World): Mail[] {
  const mine = new Map(taken(w).map((c) => [c.code, c]))
  const out: Mail[] = [...digest(w), ...chase(w)]
  const post = (id: string, at: number, subject: string, body: string) => out.push({ id: 'learn.' + id, at, from: LEARN, to: ME.mail, subject, body })

  for (const a of of(w, 'learn.submit')) {
    const what = `${a.name} ${a.title}`
    const words = a.text.reduce((n, t) => n + size(t), 0)
    post(
      'got.' + a.id, a.at, `已收到：${what}`,
      `${stamp(a.at)} 收到你提交的${a.title}。\n\n${words ? `文字 ${words} 字。` : '没有填写文字。'}${a.files.length ? `附件 ${a.files.map((f) => f.name + (f.text.trim() ? '' : '（空文件）')).join('、')}。` : ''}\n\n${a.late ? '这次提交已经过了截止时间，按课程的迟交规则计分。' : '截止前可以重新提交，以最后一次为准。'}[查看提交](${SITE}/course/${a.course}/${a.item.startsWith('lab') ? 'lab' : 'hw'}/${a.item.replace(/\D/g, '')})`,
    )
  }
  if (pref(w, 'grade')) {
    const all = of(w, 'learn.submit')
    all.forEach((a, i) => {
      if (all.slice(i + 1).some((b) => b.course === a.course && b.item === a.item && b.at < a.back)) return
      post('mark.' + a.id, a.back, `已批改：${a.name} ${a.title}`, `${a.by}批改了你的${a.title}，${num(a.score)} / ${a.full}。\n\n${a.remark}\n\n[逐题批语](${SITE}/course/${a.course}/${a.item.startsWith('lab') ? 'lab' : 'hw'}/${a.item.replace(/\D/g, '')})`)
    })
    for (const r of RETURNED) {
      const d = DUES.find((x) => x.course === r.course && x.item === r.item)!
      if (r.by && r.at >= clockOf('2026-09-18') && mine.has(r.course)) post(`back.${r.course}.${r.item}`, r.at, `已批改：${d.name} ${d.title}`, `${r.by}批改了你的${d.title}，${r.score} / ${r.full}。\n\n${r.remark}\n\n[查看](${SITE}${d.href})`)
    }
  }
  if (pref(w, 'notice'))
    for (const n of NEWS) {
      const c = mine.get(n.course)
      if (c && n.at >= clockOf('2026-09-20')) post(`news.${n.course}.${n.at}`, n.at, `课程通知：${c.name}`, `${n.text}\n\n${n.who}`)
    }
  if (pref(w, 'reply')) {
    const gone = new Set(of(w, 'learn.delete').map((d) => d.post))
    for (const a of of(w, 'learn.thread', 'learn.reply')) {
      if (gone.has(a.id)) continue
      const id = a.k === 'learn.thread' ? a.id : a.thread
      a.replies.forEach((r, i) => post(`echo.${a.id}.${i}`, r.at, `${r.who} 回复了你：${a.title}`, `${r.text}\n\n[打开帖子](${SITE}/course/${a.course}/talk/${id})`))
    }
  }
  for (const a of of(w, 'learn.team'))
    if (a.op === 'ask' && a.reply) post('team.' + a.id, a.reply.at, a.reply.ok ? `实验 3 分组：${a.mate} 同意了` : `实验 3 分组：${a.mate} 没有同意`, `${a.mate}：${a.reply.text}\n\n[实验分组](${SITE}/course/CS1002A.01/group)`)
  // 选课、退课、候补排到、体育调剂，名单都从教务同步过来
  for (const { at, add, c } of changes(w))
    post(
      `sync.${at}.${c.code}.${add ? 1 : 0}`, at + 3, add ? `你已加入课程：${c.name}` : `你已退出课程：${c.name}`,
      add ? `教务系统的选课名单已经同步。${c.code} ${c.name}，${c.teacher}。\n\n之前的通知和资料都在[课程主页](${SITE}/course/${c.code})里，请先看通知。` : `教务系统的选课名单已经同步，${c.code} ${c.name} 不再出现在你的课程里。交过的作业教学网保留到学期末，重新选上会恢复。`,
    )
  return out
}

/** 交过某次作业，又过了一会儿 */
const did = (s: Pick<World, 'acts' | 'clock'>, course: string, item: string) => submits(s, course, item).some((a) => a.at + 5 <= s.clock)

export default {
  mails,
  answer,
  beats: [
    {
      // 明彻在物理学院，力学是另一个班，作业差不多
      id: 'learn.rope',
      when: (s) => s.fired.includes('join') && s.clock < clockOf('2026-09-24 07:50') && did(s, 'PHYS1001A.01', 'hw2'),
      run: () => say('mingche', 'mingche', '你力学第二次写完了？', '绕绳子那题我算出来 2.44 圈', '0.44 圈怎么绕，我拿耳机线试了半天'),
    },
    {
      id: 'learn.subseq',
      when: (s) => s.fired.includes('nian') && did(s, 'MATH1001.03', 'hw3'),
      run: () => say('shennian', 'shennian', '数分第 5 题，第二个子列你从哪里取的。', '……', '想通了，当我没问。'),
    },
  ],
  pages: () => import('./find').then((m) => m.pages()),
} satisfies Part
