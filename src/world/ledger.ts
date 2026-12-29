import { useShallow } from 'zustand/react/shallow'
import { game, uid, useGame, type Save } from '@/kernel/store'

/**
 * 流水账。玩家在任何站点做的任何有后果的事，都记成一笔，只增不改。
 * 站点不存“当前状态”，而是每次从 基础数据 + 流水账 + 当前时间 推出来。
 * 这样一处改了，别的站自然跟着变；时间一跳，该到的通知也自己到。
 *
 * 每个站在自己的文件夹里声明自己会记哪些账：
 *   declare module '@/world/ledger' {
 *     interface ActMap { 'lib.renew': { copy: string } }
 *   }
 * 账目要自带显示所需的文字（比如书名），别的站才不用加载你的数据。
 */
export interface ActMap {
  /** 选上、退掉一门课 */
  'jw.add': { code: string; name: string; teacher: string }
  'jw.drop': { code: string; name: string; teacher: string }
  /** 下载或保存了一个文件，进“下载内容” */
  'file.save': { name: string; text: string; from: string }
  'file.remove': { file: string }
  /** 书签 */
  'mark.add': { url: string; title: string }
  'mark.remove': { url: string }
}
export type Kind = keyof ActMap
export type Act<K extends Kind = Kind> = { [P in K]: { id: string; at: number; k: P } & ActMap[P] }[K]

/** 推导状态所需的一切。纯函数都收它，好测试 */
export type World = Pick<Save, 'acts' | 'clock' | 'flags' | 'clues' | 'net'>

/** 记一笔，过一分钟。返回这笔账 */
export function act<K extends Kind>(k: K, data: ActMap[K]): Act<K> {
  const g = game()
  const a = { ...data, id: uid(), at: g.clock, k } as unknown as Act<K>
  g.set({ acts: [...g.acts, a as never] })
  g.tick()
  return a
}

/** 取某几类账，按发生先后 */
export const of = <K extends Kind>(w: Pick<World, 'acts'>, ...kinds: K[]): Act<K>[] =>
  w.acts.filter((a) => (kinds as string[]).includes(a.k)) as unknown as Act<K>[]

export const useWorld = (): World => useGame(useShallow((s) => ({ acts: s.acts, clock: s.clock, flags: s.flags, clues: s.clues, net: s.net })))
export const worldNow = (): World => {
  const { acts, clock, flags, clues, net } = game()
  return { acts, clock, flags, clues, net }
}
