import { of, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { ASKERS } from './data/events'
import { teamReplyAt } from './world'

export interface Squad {
  /** 我自己建的队 */
  own: { name: string; want: string; at: number; people: string[] } | null
  /** 收下我的队 */
  inside: string | null
  /** 来问能不能加入、我还没有回的 */
  askers: typeof ASKERS
}
/** 信安赛组队到哪一步了。建队、申请、收人、退出按先后重放一遍，同一时间只能在一个队里 */
export function squad(w: Pick<World, 'acts' | 'clock'>): Squad {
  const s: Squad = { own: null, inside: null, askers: [] }
  let told: string[] = []
  for (const a of of(w, 'lug.team', 'lug.leave', 'lug.ask', 'lug.take')) {
    if (a.k === 'lug.team') {
      s.own = { name: a.name, want: a.want, at: a.at, people: [ME.user] }
      told = []
    } else if (a.k === 'lug.leave') s[a.team === 'own' ? 'own' : 'inside'] = null
    else if (a.k === 'lug.ask') {
      if (a.ok && teamReplyAt(a) <= w.clock) s.inside = a.team
    } else {
      told.push(a.who)
      if (a.ok) s.own?.people.push(a.who)
    }
  }
  const { own } = s
  if (!own) return s
  return { own, inside: null, askers: own.people.length < 3 ? ASKERS.filter(([who, , wait]) => !told.includes(who) && own.at + wait <= w.clock) : [] }
}
