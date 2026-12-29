import { of, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Page, Part } from '@/world/parts'
import type { Score } from './data'

/** 别人对玩家说的一句话，提问或点评发出去的时候就排好了 */
export interface Word {
  who: string
  at: number
  text: string
}
declare module '@/world/ledger' {
  interface ActMap {
    'rate.review': { code: string; name: string; teacher: string; term: string; score: Score; text: string; words: Word[]; votes: number[]; axed?: { at: number; why: string } }
    'rate.edit': { review: string; score: Score; text: string }
    'rate.delete': { item: string }
    /** 对一条点评说有用、没用；0 是收回 */
    'rate.vote': { review: string; v: 1 | -1 | 0 }
    'rate.comment': { review: string; code: string; name: string; text: string; words: Word[] }
    'rate.ask': { code: string; name: string; text: string; words: Word[] }
    'rate.answer': { ask: string; code: string; name: string; text: string }
    'rate.follow': { code: string; on: boolean }
    'rate.seen': { what: 'me' }
    'rate.set': { mail: boolean }
  }
}
export const RATE = 'rate.nwst.edu.cn'
export const mailing = (w: Pick<World, 'acts'>, at = Infinity) => of(w, 'rate.set').findLast((a) => a.at <= at)?.mail !== false

/** 提问有人答了、点评有人接话了，每件事只发第一封 */
function mails(w: World): Mail[] {
  const gone = new Map(of(w, 'rate.delete').map((a) => [a.item, a.at]))
  return of(w, 'rate.ask', 'rate.review', 'rate.comment').flatMap((a): Mail[] => {
    const first = [...a.words].sort((x, y) => x.at - y.at)[0]
    if (!first || first.at >= (gone.get(a.id) ?? Infinity) || !mailing(w, first.at)) return []
    return [
      {
        id: 'rate.' + a.id,
        at: first.at,
        from: addr('评课驿站', 'rate'),
        to: ME.mail,
        subject: a.k === 'rate.ask' ? `${first.who} 回答了你关于${a.name}的提问` : `${first.who} 在${a.name}下面回复了你`,
        body: `${first.text}\n\n[打开${a.name}](${RATE}/course/${a.code}${a.k === 'rate.ask' ? '?tab=ask' : ''})\n\n不想收的话，在[我的主页](${RATE}/me?tab=set)里关掉。`,
      },
    ]
  })
}

export default {
  mails,
  pages: async (): Promise<Page[]> => {
    const { COURSES } = await import('./model')
    // 011400 要在这个站里用旧课号查，不进校内搜索
    return COURSES.filter((c) => !/^\d/.test(c.code)).map((c) => ({ title: `${c.name} 点评`, url: `${RATE}/course/${c.code}`, text: `${c.code} ${c.teachers.join(' ')} ${c.say ?? ''} ${c.reviews.slice(0, 8).map((r) => r.text).join(' ')}`.slice(0, 600) }))
  },
} satisfies Part
