import { of, type Act, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Page, Part, Txn } from '@/world/parts'
import { office } from '@/world/time'
import { say } from '@/story/kit'
import { frozenAt } from '@/sites/campus/world'
import type { Board } from './data/parse'

/** 站内的人说的一句话。to：'.' 指引出它的那一帖，数字指同一份计划里的第几句，其他是楼层的 key */
export interface Said {
  by: string
  at: number
  text: string
  to?: string | number
  /** 问了玩家一句，等着回答；值是台词库里那一句的编号 */
  ask?: string
}
export interface Offer {
  /** 帖子编号 */
  no: string
  title: string
  item: string
  price: number
  when: number
  place: string
}
export interface Letter {
  by: string
  at: number
  text: string
  offer?: Offer
}
export interface Ruling {
  at: number
  by: string
  /** 删掉、挪到别的版、解除禁言 */
  kind: 'remove' | 'move' | 'free'
  why: string
  board?: Board
  /** 禁言到什么时候 */
  until?: number
}
/** 玩家做了一件事之后，别人会怎么反应。发生的那一刻就全部排好，记进账里，之后不再变 */
export interface Plan {
  rows?: Said[]
  likes?: { by: string; at: number }[]
  letters?: Letter[]
  ruling?: Ruling
}
export type Pay = 'card' | 'cash'

declare module '@/world/ledger' {
  interface ActMap {
    'tea.thread': { no: string; board: Board; title: string; text: string; plan: Plan }
    /** title 是帖子标题，发通知时要用 */
    'tea.reply': { no: string; title: string; text: string; to?: string; plan: Plan }
    'tea.edit': { post: string; text: string; title?: string; plan?: Plan }
    'tea.delete': { post: string }
    'tea.like': { post: string; on: boolean }
    'tea.fav': { no: string; on: boolean }
    'tea.block': { user: string; on: boolean }
    'tea.report': { no: string; title: string; post: string; by: string; why: string; at2: number; ok: boolean; mod: string; text: string }
    /** 看过通知；看过和某人的私信 */
    'tea.seen': { what: string }
    'tea.pm': { with: string; text: string; plan: Plan }
    /** 约一笔买卖。answer 是对方的答复，alt 是对方还的条件 */
    'tea.deal': Offer & { with: string; side: 'buy' | 'sell'; pay: Pay; answer: { at: number; ok: boolean; text: string; alt?: Offer; after?: string } }
    'tea.dealoff': { no: string; with: string; plan: Plan }
    /** 自己手动标记卖掉了 */
    'tea.sold': { no: string; on: boolean }
    'tea.set': { mail?: boolean; sign?: string }
  }
}

export const TEA = 'teahouse.nwst.edu.cn'
/** 这时候的某个设置 */
export function setting<K extends 'mail' | 'sign'>(w: Pick<World, 'acts'>, k: K, at = Infinity) {
  return of(w, 'tea.set').findLast((a) => a[k] !== undefined && a.at <= at)?.[k]
}
export const blocked = (w: Pick<World, 'acts'>, at = Infinity) => {
  const out = new Set<string>()
  for (const a of of(w, 'tea.block')) if (a.at <= at) a.on ? out.add(a.user) : out.delete(a.user)
  return out
}

/** 一帖收到的第一个回复才发邮件，同一个帖子一天最多一封 */
function mails(w: World): Mail[] {
  const gone = new Map(of(w, 'tea.delete').map((a) => [a.post, a.at]))
  const best = new Map<string, Mail>()
  for (const a of of(w, 'tea.thread', 'tea.reply')) {
    const dead = Math.min(gone.get(a.id) ?? Infinity, a.plan.ruling?.kind === 'remove' ? a.plan.ruling.at : Infinity)
    const r = a.plan.rows?.filter((x) => x.to === '.' && x.at < dead && !blocked(w, x.at).has(x.by)).sort((x, y) => x.at - y.at)[0]
    if (!r || setting(w, 'mail', r.at) === false) continue
    const key = `tea.re.${a.no}.${Math.floor(r.at / 1440)}`
    if ((best.get(key)?.at ?? Infinity) <= r.at) continue
    best.set(key, {
      id: key,
      at: r.at,
      from: addr('南梧茶馆', 'teahouse'),
      to: ME.mail,
      subject: a.k === 'tea.thread' ? `${r.by} 回复了你的主题《${a.title}》` : `${r.by} 在《${a.title}》里回复了你`,
      body: `${r.text.replace(/\{join\}/g, '')}\n\n[打开这个帖子](${TEA}/t/${a.no}#${a.id})\n\n同一个帖子一天最多发一封。不想收的话，在[设置](${TEA}/u/${ME.user}?tab=set)里关掉。`,
    })
  }
  return [...best.values()]
}

export interface Deal extends Offer {
  id: string
  with: string
  side: 'buy' | 'sell'
  pay: Pay
  state: 'wait' | 'no' | 'set' | 'done' | 'off'
  act: Act<'tea.deal'>
}
/** 每个帖子和每个人之间只算最后一次约定 */
export function deals(w: World): Deal[] {
  const out = new Map<string, Deal>()
  for (const a of of(w, 'tea.deal', 'tea.dealoff')) {
    const id = `${a.no}.${a.with}`
    const was = out.get(id)
    if (a.k === 'tea.dealoff') {
      // 见过面以后就不能反悔了
      if (was && !(was.act.answer.ok && was.when <= a.at)) out.set(id, { ...was, state: 'off' })
      continue
    }
    const { no, title, item, price, when, place, pay, side, answer } = a
    out.set(id, { id, no, title, item, price, when, place, pay, side, with: a.with, act: a, state: w.clock < answer.at ? 'wait' : !answer.ok ? 'no' : w.clock < when ? 'set' : 'done' })
  }
  return [...out.values()]
}

function txns(w: World): Txn[] {
  return deals(w)
    // 卡停用的时候当场付了现金，不进流水
    .filter((d) => d.state === 'done' && d.pay === 'card' && d.price > 0 && !frozenAt(w, d.when))
    .map((d) => ({ id: 'tea.deal.' + d.act.id, at: d.when, where: `茶馆二手 ${d.item}`, amount: d.side === 'buy' ? -d.price : d.price }))
}

function answer(m: Mail, w: World): Mail[] | undefined {
  if (m.to !== 'teahouse@nwst.edu.cn' && m.to !== 'rate@nwst.edu.cn') return
  const text = `${m.subject}\n${m.body}`
  const tea = m.to.startsWith('tea')
  const body = /通知|退订|别发|不想收/.test(text)
    ? tea
      ? `在茶馆的[设置](${TEA}/u/${ME.user}?tab=set)里可以自己关，关了立刻生效。`
      : '评课驿站只在有人回答你的提问、评论你的点评时发信。在[我的主页](rate.nwst.edu.cn/me?tab=set)里可以关。'
    : /禁言|解封|申诉|误删|删错/.test(text)
      ? `各版的事由版主定。先给删帖的那位发私信，说明情况，多数时候当天就能解决。版主和版规都在[这里](${TEA}/rules)。`
      : /改名|换.{0,3}(ID|用户名|昵称)|注销/i.test(text)
        ? '用户名就是邮箱前缀，改不了。真要改，先去网信中心改邮箱前缀，再来信告诉我们旧的和新的，我们手动迁移。'
        : /图片|图床/.test(text)
          ? '图片功能还没修好，旧图床 2021 年坏了以后一直没有钱换新的存储。目前只能发文字和链接。'
          : /删|隐私|下架|个人信息/.test(text)
            ? '请写明帖子或点评的地址，以及涉及哪一句。涉及个人信息的当天处理，其他的要看一下前后文。'
            : '收到了。这个邮箱我们几个轮流看，两三天看一次，急事请在茶馆私信“拾光信息社”。'
  return [{ id: `re.${m.id}.${m.to}`, at: office(m.at, 200), from: addr(tea ? '南梧茶馆' : '评课驿站', m.to), to: ME.mail, re: m.id, subject: `回复：${m.subject || '（无主题）'}`, body: `${body}\n\n拾光信息社` }]
}

/** 推进主线的几帖不进校内搜索，让人自己去茶馆里翻 */
const HIDE = ['cs1000a', 'yeban', 'tujian', 'sijiao19', 'dianbiao23', 'weng26', 'bainian18', 'qingcang', 'wuxian14']

export default {
  mails,
  txns,
  answer,
  beats: [
    {
      id: 'tea.op',
      when: (s) => s.flags.joined && !s.flags.truth && of(s, 'tea.thread').some((a) => a.at < s.clock - 5 && !a.plan.ruling),
      run: (s) => {
        const a = of(s, 'tea.thread').find((x) => !x.plan.ruling)!
        return say('group', 'mingche', `刚刷茶馆刷到个帖，“${[...a.title].slice(0, 16).join('')}”，是你发的吧行舟`, a.board === 'flea' ? '你也开始在二手版混了，小心变速器' : '给你顶了一下')
      },
    },
    {
      id: 'tea.deal',
      when: (s) => s.flags.joined && !s.flags.truth && deals(s as World).some((d) => d.state === 'done' && d.side === 'buy'),
      run: (s) => {
        const d = deals(s as World).find((x) => x.state === 'done' && x.side === 'buy')!
        return say('group', 'mingche', `茶馆那个${d.item}标已出了，该不会是你买的吧`, '是的话当场试过没，血的教训')
      },
    },
  ],
  pages: async (): Promise<Page[]> => {
    const { THREADS, noOf } = await import('./data')
    const { stamp } = await import('@/world/time')
    const { game } = await import('@/kernel/store')
    const now = stamp(game().clock)
    return THREADS.filter((t) => t.posts[0].at <= now && !HIDE.includes(t.id)).map((t) => ({
      title: t.title,
      url: `${TEA}/t/${noOf(t)}`,
      text: t.posts.filter((p) => p.at <= now).map((p) => p.text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')).join(' ').slice(0, 600),
    }))
  },
} satisfies Part
