import { of, type Act, type World } from '@/world/ledger'
import type { Part } from '@/world/parts'

// 对话记在流水账里。一次问答是一笔 llm.ask，prev 指向它接着的那一笔；
// 重新生成、改了问题重问，都是给同一个 prev 再添一笔，旧的那份还在，可以翻回去。
declare module '@/world/ledger' {
  interface ActMap {
    'llm.ask': { chat: string; prev: string; q: string; a: string; refs: string[]; src?: string[]; topic?: string }
    /** 没写完就按了停止，留下前 n 个字 */
    'llm.cut': { turn: string; n: number }
    /** 翻到同一问的另一份 */
    'llm.pick': { turn: string }
    'llm.name': { chat: string; name: string }
    'llm.del': { chat: string }
  }
}

type W = Pick<World, 'acts'>
export interface Turn {
  id: string
  at: number
  q: string
  /** 被停下的只有前半段 */
  a: string
  cut: boolean
  refs: string[]
  src?: string[]
  topic?: string
  /** 同一位置的几份，按先后；自己在里面排第几 */
  all: string[]
  nth: number
}
export interface Chat {
  id: string
  name: string
  /** 最后一次说话 */
  at: number
}

/** 对话列表，最近说过话的在前 */
export function chats(w: W): Chat[] {
  const gone = new Set(of(w, 'llm.del').map((a) => a.chat))
  const names = new Map(of(w, 'llm.name').map((a) => [a.chat, a.name]))
  const out = new Map<string, Chat>()
  for (const a of of(w, 'llm.ask')) {
    if (gone.has(a.chat)) continue
    const old = out.get(a.chat)
    out.delete(a.chat)
    out.set(a.chat, { id: a.chat, name: names.get(a.chat) ?? old?.name ?? title(a.q), at: a.at })
  }
  return [...out.values()].reverse()
}
const title = (q: string) => {
  const s = q.replace(/```[\s\S]*?(```|$)/g, ' ').replace(/\s+/g, ' ').trim() || '一段代码'
  return s.length > 22 ? s.slice(0, 22) + '…' : s
}

/** 一个对话里眼下看得到的那条线 */
export function thread(w: W, chat: string): Turn[] {
  const all = of(w, 'llm.ask').filter((a) => a.chat === chat)
  const cut = new Map(of(w, 'llm.cut').map((a) => [a.turn, a.n]))
  // 问新的一份和翻回旧的一份，后做的算数
  const order = new Map<string, number>()
  w.acts.forEach((a, i) => {
    if (a.k === 'llm.ask') order.set(a.id, i)
    else if (a.k === 'llm.pick') order.set((a as Act<'llm.pick'>).turn, i)
  })
  const out: Turn[] = []
  for (let prev = ''; ; ) {
    const row = all.filter((a) => a.prev === prev)
    if (!row.length) return out
    const a = row.reduce((x, y) => (order.get(y.id)! > order.get(x.id)! ? y : x))
    const n = cut.get(a.id)
    out.push({ id: a.id, at: a.at, q: a.q, a: n === undefined ? a.a : a.a.slice(0, n), cut: n !== undefined, refs: a.refs, src: a.src, topic: a.topic, all: row.map((x) => x.id), nth: row.indexOf(a) })
    prev = a.id
  }
}

export default {
  pages: async () => [
    { title: '南梧大模型', url: 'llm.nwst.edu.cn', text: '大模型 问答 AI 查课表 查作业 解释代码 改病句 请假条' },
    { title: '大模型公共平台使用须知', url: 'llm.nwst.edu.cn/about', text: '大模型 使用须知 能看到什么 对话记录 隐私 用在作业里' },
  ],
} satisfies Part
