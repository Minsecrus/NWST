import { stamp } from '@/world/time'

export type State = '待派单' | '已派单' | '处理中' | '已完成' | '已转出' | '已撤销'
/** 流转记录：时间、经手人、内容，走到这一步时的状态和处理意见。后两项不写就沿用上一步；写着“派单”的自动算已派单 */
export type Step = [at: string, who: string, what: string, state?: State, reply?: string]
export interface TicketRow {
  no: string
  place: string
  title: string
  /** 报修人填的原话 */
  text: string
  by: string
  steps: Step[]
}
export type Shown = TicketRow & { state: State; reply: string }

export const VENT_TICKET = 'WX20260906014'

/** 流转到 now 为止的样子。还没提交的返回 undefined */
export function shown(t: TicketRow, now: number): Shown | undefined {
  const at = stamp(now)
  const steps = t.steps.filter((s) => s[0] <= at)
  if (!steps.length) return
  let state: State = '待派单'
  let reply = ''
  for (const [, , what, st, re] of steps) {
    state = st ?? (/^派单/.test(what) ? '已派单' : state)
    reply = re ?? reply
  }
  return { ...t, steps, state, reply }
}
