import { COURSE } from '@/kernel/facts'
import { dice, type Dice } from '@/sites/teahouse/engine/dice'
import { judge, MEAN, RULES } from '@/sites/teahouse/engine/judge'
import type { World } from '@/world/ledger'
import { office } from '@/world/time'
import { GRADE, LOAD, reviews, stat, type Course, type Item, type Score } from './model'
import type { Word } from './world'

/** 问的是哪方面。前面的先认 */
const FACETS: [key: string, ask: RegExp, hit: RegExp][] = [
  ['who', /哪个老师|哪位老师|选谁|选哪个|哪个班|老师.{0,4}(怎么样|好不好)|还是.{1,4}老师/, /老师/],
  ['grade', /给分|挂科|好过|几分|绩点|及格|优秀率|捞|调分/, /给分|总评|捞|\d\d 分|，\d\d[。，]|及格|挂/],
  ['roll', /点名|签到|考勤|逃课|翘|缺课|不去/, /点名|签到|缺课|翘|考勤|不能不去|缺/],
  ['load', /作业|多久|花时间|忙|累|轻松|工作量|水不水|水吗/, /作业|每周|小时|周末|通宵/],
  ['exam', /考试|期末|期中|开卷|闭卷|怎么考|考什么|往年|题型|小抄/, /期末|期中|考试|开卷|闭卷|小抄|考的|大题/],
  ['book', /教材|课本|什么书|哪本|资料|讲义|笔记/, /教材|课本|讲义|书/],
  ['lab', /实验|上机|报告|大作业|组队|小组|项目|设备/, /实验|上机|报告|大作业|组队|小组|组|设备|机房/],
  ['sit', /旁听|蹭/, /旁听|蹭|没选上/],
  ['seat', /抢|名额|选上|选得上|满了|候补|容量|补退选/, /抢|名额|捡到|补选/],
  ['base', /基础|跟得上|跟不上|难不难|难吗|很难|先学|预习|零基础|文科|数学要求/, /基础|跟得上|跟不上|难|预习|慢/],
]
const awake = (at: number) => {
  const h = (((at / 60) % 24) + 24) % 24
  return h >= 9 ? at : (Math.floor(at / 1440) * 24 + 9) * 60 + (at % 47)
}
/** 点评里说到这件事的那一句 */
const line = (text: string, re: RegExp) => text.split(/(?<=[。！？])/).find((s) => re.test(s) && [...s].length > 5)?.trim()

function reply(d: Dice, c: Course, facet: (typeof FACETS)[number] | undefined, r: Item, of: Item[], by?: string): string | undefined {
  const s = stat(by ? of.filter((x) => x.teacher === by) : of)
  const said = facet && line(r.text, facet[2])
  const quote = said && d.pick([`我那年是这样：${said}`, `${said}现在应该还差不多。`, `上面我写过，${said}`])
  switch (facet?.[0]) {
    case 'grade':
      return quote ?? (r.score ? `我那学期${GRADE[r.score[1]]}${s && Math.abs(s.avg[1] - r.score[1]) > 1.2 ? '，不过看别人写的跟我不太一样' : ''}` : undefined)
    case 'load':
      return quote ?? (r.score ? `${LOAD[r.score[2]]}，${['', '基本不占课外时间', '一周一两个小时', '一周三四个小时', '一周七八个小时，别拖到最后一天', '周末基本交代给它了'][r.score[2]]}` : undefined)
    case 'roll':
      return quote ?? d.pick(['我那年点得不勤，但是期末前那几次都点了', '抽着点，别赌'])
    case 'book':
      return c.book ? `${c.book}。${d.pick(['学长学姐手里收一本就行', '图书馆有，开学第一周就会被借光'])}` : quote
    case 'sit': {
      const cap = Math.max(0, ...c.now.map((o) => o.cap))
      return quote ?? (cap && cap <= 40 ? '小班，坐进去很显眼，先跟老师说一声' : '坐得下就行，没人查')
    }
    case 'seat':
      return quote ?? (c.kind === '通修' || c.kind === '专业' ? '必修不用抢，学院排好的' : '第二轮到 27 号 24 点，教务里自己盯着，满了可以候补')
    case 'who': {
      const rows = [...new Set(of.flatMap((x) => x.teacher ?? []))].flatMap((t) => { const v = stat(of.filter((x) => x.teacher === t)); return v && v.n > 1 ? [{ t, v }] : [] })
      if (rows.length < 2) return quote ?? '这门课就这一位老师，没得选'
      const best = [...rows].sort((a, b) => b.v.avg[0] - a.v.avg[0])[0]
      const easy = [...rows].sort((a, b) => a.v.avg[2] - b.v.avg[2])[0]
      return best.t === easy.t ? `${best.t}，讲得好，作业也不算多` : `想学东西选${best.t}，想省点时间选${easy.t}`
    }
    default:
      return quote
  }
}

/** 问了一个问题，上过这门课的人会来答 */
export function planAsk(w: World, c: Course, text: string): Word[] {
  const d = dice(`${c.code}|${text}|${w.clock}`)
  if (judge(text, 'reply')) return []
  const all = reviews(w, c).filter((r) => !r.mine)
  const by = c.teachers.find((t) => text.includes(t) || new RegExp(`${t[0]}(老师|班)`).test(text))
  const facet = FACETS.find(([, ask]) => ask.test(text))
  const near = all.filter((r) => !r.old && w.clock - r.at < 1440 * 365 * 2.6 && (!by || r.teacher === by))
  // 点评里正好说过这件事的人先来
  const able = near.map((r) => ({ r, n: (facet && line(r.text, facet[2]) ? 2 : 0) + d() * 1.5 })).sort((a, b) => b.n - a.n).map((x) => x.r)
  const out: Word[] = []
  let at = w.clock + d.int(15, 90)
  for (const r of able) {
    if (out.length >= (d.hit(0.45) ? 2 : 1)) break
    const s = reply(d, c, facet, r, all, by)
    if (!s || out.some((x) => x.text === s)) continue
    out.push({ who: r.who, at: awake(at), text: s })
    at += d.int(40, 420)
  }
  // 问得太偏，偶尔有人说一声不知道
  if (!out.length && able.length && d.hit(0.55)) out.push({ who: able[0].who, at: awake(at + 120), text: d.pick(['这个我没注意，去教务看一眼课堂说明', '不确定，我那年和现在可能不一样了，等个今年在上的来答', '没听老师说过，要不直接写邮件问他']) })
  return out.sort((a, b) => a.at - b.at)
}

/** 在别人的点评下面说了一句 */
export function planComment(w: World, c: Course, r: Item, text: string): Word[] {
  const d = dice(`${r.id}|${text}|${w.clock}`)
  if (r.mine || judge(text, 'reply') || w.clock - r.at > 1440 * 365 * 3.5 || !d.hit(0.75)) return []
  const facet = FACETS.find(([, ask]) => ask.test(text))
  const asking = /[?？]|吗|怎么|多少|哪/.test(text)
  const s = MEAN.test(text)
    ? d.pick(['你可以写一条自己的', '行，你说得对'])
    : /谢/.test(text)
      ? d.pick(['不客气，选上了好好上', '能帮上就好'])
      : asking
        ? reply(d, c, facet, r, reviews(w, c)) ?? d.pick(['记不太清了，反正过了', '每年不太一样，你问问今年在上的'])
        : d.pick(['是吧，我就知道不止我一个', '握手', '哈哈，过来人都懂', '上完再回来看你会改主意的'])
  return [{ who: r.who, at: awake(w.clock + d.int(20, 260)), text: s }]
}

/** 发了一条点评：谁会来接话，多少人说有用，有没有违规 */
export function planReview(w: World, c: Course, score: Score, text: string): { words: Word[]; votes: number[]; axed?: { at: number; why: string } } {
  const at = w.clock
  const d = dice(`${c.code}|${text}|${score}|${at}`)
  const bad = judge(text, 'reply')
  if (bad) {
    const [head, rule] = RULES[bad.rule - 1]
    return { words: [], votes: [], axed: { at: office(at, 30), why: `你写的点评删掉了，和茶馆同一套规矩，第 ${bad.rule} 条，${head}。${rule}说课怎么样都行，说人就不行。` } }
  }
  const votes = Array.from({ length: Math.min(24, Math.floor([...text].length / 12) + d.int(0, 5)) }, () => Math.round(at + 20 + d() ** 2 * 4000)).sort((a, b) => a - b)
  if (c.code === COURSE.oldCode)
    return {
      votes,
      words: [
        { who: '晚自习钉子户', at: at + 38, text: '还真有下一届啊。教室找到了吗，我们那时候第一次去全迟到。' },
        { who: '铁皮暖瓶', at: at + 96, text: '十二年了，收到通知我还以为是垃圾邮件。你也觉得他有点轴吧。' },
      ],
    }
  const lines: [RegExp, string, string][] = [
    [/鞋垫|脚|水泡|磨/, '晒成分界线', '对吧，鞋垫两层，每年都有人不信'],
    [/晒|黑|防晒/, '左右不分', '我现在手表印子还在'],
    [/拉练|夜/, '逃过拉练', '你们那届走成了？羡慕，我练了十二天的包'],
    [/教官|走的那天|舍不得/, '报数', '看到这句想起我们那年火车站'],
    [/吃饭|食堂|饿/, '炊事班卧底', '十分钟，我现在吃饭还是十分钟'],
    [/被子|军姿|站/, '站军姿想事情', '七年了，我又开始叠被子了，因为当爹了'],
  ]
  const hit = lines.find(([re]) => re.test(text))
  const words: Word[] = hit ? [{ who: hit[1], at: awake(at + d.int(25, 240)), text: hit[2] }] : d.hit(0.5) ? [{ who: '嗓子还没好', at: awake(at + d.int(40, 300)), text: score[0] >= 4 ? '你心态真好' : '握手，我的嗓子也才回来' }] : []
  return { words, votes }
}
