import { landed } from '@/sites/git/world'
import { of, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { clockOf, dayName, monthDay } from '@/world/time'

declare module '@/world/ledger' {
  interface ActMap {
    /** 说一声要来；带上时间，到点就算来过 */
    'lug.join': { event: string; title: string; on: boolean; from: string; to: string; place: string; note?: string }
    'lug.done': { ex: string; on: boolean }
    'lug.team': { name: string; want: string }
    'lug.ask': { team: string; name: string; captain: string; text: string; ok: boolean; reply: string }
    'lug.take': { who: string; ok: boolean }
    'lug.leave': { team: string }
    'lug.vote': { motion: string; option: number }
  }
}

const LUG = addr('开物开源协会', 'lug@nwst.edu.cn')
const BIRAN = addr('毕然', 'biran@mail.nwst.edu.cn')

/** 做完打了勾的练习 */
export function done(w: Pick<World, 'acts'>): Set<string> {
  const out = new Set<string>()
  for (const a of of(w, 'lug.done')) a.on ? out.add(a.ex) : out.delete(a.ex)
  return out
}
/** 说过要来、没有取消的活动 */
export function joined(w: Pick<World, 'acts'>) {
  const out = new Map<string, ReturnType<typeof of<'lug.join'>>[number]>()
  for (const a of of(w, 'lug.join')) a.on ? out.set(a.event, a) : out.delete(a.event)
  return out
}
export interface Visit {
  at: number
  what: string
  href: string
}
/**
 * 签到本上我的那几行：说了要来而且到了时间的活动，和合进协会仓库的改动。
 * 来过三次算会员，帮着改好一处也算一次。
 */
export function visits(w: World): Visit[] {
  const been = [...joined(w).values()].filter((a) => clockOf(a.to) <= w.clock).map((a): Visit => ({ at: clockOf(a.from), what: a.title, href: `/events/${a.event}` }))
  const fixed = landed(w, 'nwlug/').map((m): Visit => ({ at: m.at, what: `改好了 ${m.repo}：${m.title}`, href: `git.lug.nwst.edu.cn/${m.repo}/pull/${m.n}` }))
  return [...been, ...fixed].sort((a, b) => a.at - b.at)
}
export const isMember = (w: World) => visits(w).length >= 3

const note = (id: string, at: number, from: Mail['from'], subject: string, body: string): Mail => ({ id: 'lug.' + id, at, from, to: ME.mail, subject, body })
const reply = (m: Mail, from: Mail['from'], wait: number, body: string): Mail[] => {
  // 半夜写的信，第二天上午再回
  const t = (((m.at + wait) % 1440) + 1440) % 1440
  const at = t < 560 && t > 40 ? m.at + wait - t + 580 : m.at + wait
  return [{ id: `re.${m.id}.${from.mail}`, at, from, to: ME.mail, re: m.id, subject: /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body }]
}

/** 写给协会公共邮箱的信，谁管的事谁来回 */
function desk(m: Mail): Mail[] {
  const s = `${m.subject}\n${m.body}`
  const shiyu = addr('宋时雨', 'shiyu@mail.nwst.edu.cn')
  const zhuangx = addr('庄晓', 'zhuangx@mail.nwst.edu.cn')
  if (/镜像|同步|mirrors|iso/i.test(s)) return reply(m, zhuangx, 90, '同步情况看[这里](mirrors.lug.nwst.edu.cn/status)。\n\n有具体的目录和时间，在 [nwlug/services](git.lug.nwst.edu.cn/nwlug/services/issues) 开个议题，我对日志比回邮件快。\n\n庄晓')
  if (/freeshell|coursegit|仓库|密码|令牌|登录/i.test(s)) return reply(m, shiyu, 110, 'Freeshell 和 CourseGit 都是统一认证登录，没有单独的密码。\n\n别的问题麻烦开个[议题](git.lug.nwst.edu.cn/nwlug/services/issues)，写清楚敲了什么、回了什么。邮件里说过的事，下一个遇到的人看不见。\n\n宋时雨')
  if (/赞助|捐|服务器|硬盘|显示器/.test(s)) return reply(m, addr('尤佳', 'youjia@mail.nwst.edu.cn'), 160, '机器和零件都收，钱不收，收了要做账。\n\n周三晚七点以后送到东图三楼就行，搬不动说一声，我们来搬。\n\n尤佳')
  if (/信安|ctf|比赛|组队|征题/i.test(s)) return reply(m, BIRAN, 80, '10 月 31 日中午十二点开始，一队最多三个人，找队友在[这里](lug.nwst.edu.cn/events/ctf)。\n\n有题目的话直接附上来，或者周三带过来。\n\n毕然')
  if (/会员|加入|入会|报名|面试|会费|活动|小聚|周三/.test(s)) return reply(m, BIRAN, 70, '没有报名表，没有面试，没有会费。周三晚七点，东图三楼活动室，推门进来就行。\n\n来过三次就算会员了，帮着改好一处 Wiki 或者讲义也算一次，记在[签到本](lug.nwst.edu.cn/members)上。\n\n毕然')
  if (/电脑|开不了机|蓝屏|重装|系统/.test(s)) return reply(m, BIRAN, 90, '周三晚上带过来看看吧，隔着邮件不好猜。来之前先把要紧的东西拷出来。\n\n修好不保证，修坏了我们会很难过。\n\n毕然')
  return reply(m, BIRAN, 120, '收到啦。周三晚七点我们都在东图三楼活动室，当面说最快。\n\n毕然')
}

export default {
  mails(w) {
    const out: Mail[] = []
    for (const [slug, a] of joined(w)) {
      const from = clockOf(a.from)
      const to = clockOf(a.to)
      const meet = /^周三小聚/.test(a.title)
      out.push(note(`join.${a.id}`, a.at + 1, LUG, `记下了：${a.title}`, `${monthDay(from)} ${dayName(from)} ${a.from.slice(11)}，${a.place}。\n\n${meet ? '不来也没关系，不用请假。只是我们会少搬一张凳子。' : '临时来不了的话，在活动页上点一下“不去了”。'}\n\n[活动页](lug.nwst.edu.cn/events/${slug})`))
      if (from - a.at > 240) out.push(note(`soon.${a.id}`, from - 130, LUG, `今天${from % 1440 >= 1080 ? '晚上' : '下午'}：${a.title}`, `${a.from.slice(11)}，${a.place}。${a.note ? `\n\n你说你会带${a.note}。` : ''}${meet ? '\n\n门是开着的，直接进来。找不到就顺着笑声走。' : ''}`))
      if (slug === '0923') out.push(note(`been.${a.id}`, to + 750, BIRAN, '昨晚的合影和那两颗螺丝', '昨晚来了 21 个人，签到本上你是第 14 个，字挺好认的。\n\n服务器装回去了，能开机，多出来两颗螺丝，比上次少一颗。照片里站在最左边、举着风扇的就是你。\n\n下周三修电脑专场，有想清灰的带过来。\n\n毕然'))
    }
    // 第三次来过的那一刻
    const v = visits(w)
    if (v.length >= 3) out.push(note('member', v[2].at + 35, LUG, '来过三次了', `签到本上你的名字出现了三次：\n\n${v.slice(0, 3).map((x) => `- ${x.what}`).join('\n')}\n\n所以你现在是会员了。没有会员卡，也没有会费。11 月 15 日的全员大会上可以投票，也可以被投票；几件要表决的事已经挂出来了，[可以先投](lug.nwst.edu.cn/members)。`))
    for (const a of of(w, 'lug.ask')) out.push(note(`team.${a.id}`, teamReplyAt(a) + 1, LUG, a.ok ? `“${a.name}”收下你了` : `“${a.name}”回了你`, `${a.captain}：${a.reply}\n\n[找队友](lug.nwst.edu.cn/events/ctf)`))
    return out
  },
  answer(m) {
    if (m.to === LUG.mail) return desk(m)
    const one: Record<string, [name: string, body: string]> = {
      'yuxia@mail.nwst.edu.cn': ['贺予夏', '看到了。这事得问具体管的人，我转给他们，你也可以直接写给 lug@nwst.edu.cn，那个邮箱大家都看。\n\n贺予夏'],
      'jane@mail.nwst.edu.cn': ['简宁', '活动室钥匙在我这里。周三晚上门是开的，别的时间要用提前一天说，我把钥匙放在一楼总服务台。\n\n简宁'],
    }
    const hit = one[m.to]
    if (hit) return reply(m, addr(hit[0], m.to), 130, hit[1])
    return /^(biran|shiyu|zhuangx|youjia)@mail\.nwst\.edu\.cn$/.test(m.to) ? desk(m) : undefined
  },
  async pages() {
    const [{ LINUX101 }, { NEWS }, { LOG, SURVEY_AT, slugOf }, { EVENTS }, { loadRepos, findRepo }, { BOARD_LINE }] = await Promise.all([
      import('./data/linux101'), import('./data/news'), import('./data/log'), import('./data/events'), import('@/kernel/git'), import('@/kernel/facts'),
    ])
    const { plain } = await import('./md')
    const wiki = findRepo(await loadRepos(), 'nwlug/wiki')!
    const tree = wiki.commits[wiki.branches[wiki.head]].tree
    const text = (s: string) => plain(s).join(' ')
    return [
      ...LINUX101.map((d) => ({ title: `Linux 101：${d.title}`, url: `lug.nwst.edu.cn/101/${d.slug}`, text: text(d.body) })),
      ...Object.keys(tree).filter((p) => p.endsWith('.md') && p !== 'README.md').map((p) => {
        const s = wiki.blobs[tree[p]]
        return { title: s.split('\n')[0].replace(/^# /, ''), url: `lug.nwst.edu.cn/wiki/${p.slice(0, -3)}`, text: text(s.split('\n').slice(1).join('\n')) }
      }),
      ...NEWS.map((d) => ({ title: d.title, url: `lug.nwst.edu.cn/news/${d.slug}`, text: text(d.body) })),
      ...EVENTS.map((e) => ({ title: e.title, url: `lug.nwst.edu.cn/events/${e.slug}`, text: `${e.from} ${e.place} ${text(e.body)}` })),
      // 和主线有关的几条不进搜索
      ...LOG.filter((l) => l.at !== SURVEY_AT && l.at !== BOARD_LINE.at && !/10\.4|中区|排风亭|抖动/.test(l.title + l.body)).map((l) => ({ title: l.title, url: `lug.nwst.edu.cn/servers-log/${slugOf(l)}`, text: text(l.body) })),
    ]
  },
} satisfies Part

/** 队长什么时候回：一两个小时，半夜的算第二天 */
export function teamReplyAt(a: { at: number; id: string }) {
  const c = a.at + 40 + ([...a.id].reduce((h, x) => (h * 31 + x.charCodeAt(0)) % 997, 7) % 90)
  const t = c % 1440
  return t > 60 && t < 560 ? c - t + 600 : c
}
