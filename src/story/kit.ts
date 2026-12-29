import { T } from '@/kernel/clock'
import type { ChatId, Msg, PersonId, QueueItem, Shot } from '@/kernel/types'
import type { Save } from '@/kernel/store'

/** 一句话读着像真人打出来的停顿 */
const typing = (text: string) => Math.min(3000, 550 + [...text].length * 62)

export const say = (chat: ChatId, from: PersonId, ...lines: string[]): QueueItem[] =>
  lines.map((text) => ({ t: 'msg', chat, msg: { from, text }, wait: typing(text) }))
export const pic = (chat: ChatId, from: PersonId, scene: string): QueueItem => ({ t: 'msg', chat, msg: { from, scene }, wait: 1500 })
export const card = (chat: ChatId, from: PersonId, shot: Shot): QueueItem => ({ t: 'msg', chat, msg: { from, shot }, wait: 1500 })
/** 时钟跳过去的那段时间里，别处已经说过的话 */
export const past = (chat: ChatId, day: 1 | 2 | 3 | 4 | 5, hm: string, from: PersonId, ...lines: string[]): QueueItem[] =>
  lines.map((text) => ({ t: 'msg', chat, msg: { from, text, at: T(day, hm) }, wait: 0 }))
export const sys = (chat: ChatId, text: string): QueueItem => ({ t: 'msg', chat, msg: { from: 'sys', text }, wait: 500 })
export const at = (day: 1 | 2 | 3 | 4 | 5, hm: string): QueueItem => ({ t: 'clock', to: T(day, hm) })
export const cap = (day: 1 | 2 | 3 | 4 | 5, hm: string): QueueItem => ({ t: 'cap', to: T(day, hm) })
export const flag = (k: string, v: unknown = true): QueueItem => ({ t: 'flag', k, v })
export const pause = (ms: number): QueueItem => ({ t: 'pause', ms })
export const net = (to: 'wlan' | 'lab'): QueueItem => ({ t: 'net', to })
export const open = (url: string): QueueItem => ({ t: 'open', url })

export const f = (s: Save, k: string) => s.flags[k]
export const has = (s: Save, clue: string) => !!s.clues[clue]
export const tagged = (m: Msg, tag: string) => !!m.shot?.tag?.split(' ').includes(tag)
export const says = (m: Msg, re: RegExp) => !!m.text && re.test(m.text)

export interface Beat {
  id: string
  /** 缺省只在队列空闲时触发，避免两段对话交错 */
  eager?: boolean
  when(s: Save): unknown
  run(s: Save): QueueItem[]
}
export interface Reply {
  chat: ChatId | ChatId[]
  when?(s: Save): unknown
  match(m: Msg, s: Save): unknown
  run(m: Msg, s: Save, chat: ChatId): QueueItem[]
}
