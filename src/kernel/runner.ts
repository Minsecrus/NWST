import { curUrl, game, useGame } from './store'
import type { ChatId, PersonId, QueueItem } from './types'

/** 开发与自动试玩时可调快，正式版恒为 1 */
export const speed = { factor: 1 }

let timer: ReturnType<typeof setTimeout> | null = null
let typingListeners = new Set<() => void>()
let typing: { chat: ChatId; from: PersonId } | null = null
const setTyping = (v: typeof typing) => {
  typing = v
  typingListeners.forEach((f) => f())
}
export const typingStore = {
  subscribe: (f: () => void) => (typingListeners.add(f), () => void typingListeners.delete(f)),
  get: () => typing,
}

const cost = (q: QueueItem) => (q.t === 'msg' ? q.wait : q.t === 'pause' ? q.ms : 0) * speed.factor

function apply(q: QueueItem) {
  const g = game()
  switch (q.t) {
    case 'msg':
      g.push(q.chat, q.msg)
      if (q.msg.shot && q.msg.from !== 'me') g.set({ shots: [q.msg.shot, ...g.shots] })
      g.tick()
      break
    case 'clock':
      if (q.to > g.clock) g.set({ clock: q.to, cap: Math.max(g.cap, q.to) })
      break
    case 'cap':
      g.set({ cap: q.to })
      break
    case 'flag':
      g.flag(q.k, q.v)
      break
    case 'clue':
      g.clue(q.id)
      break
    case 'net':
      g.set({ net: q.to })
      break
    case 'shot':
      g.set({ shots: [q.shot, ...g.shots] })
      break
    case 'open': {
      // 已经开着这一页就切过去，不再开第二个
      const t = g.tabs.find((x) => curUrl(x) === q.url)
      if (t) g.activate(t.id)
      else g.open(q.url)
      break
    }
  }
}

function step() {
  timer = null
  const [head] = game().queue
  if (!head) return
  if (head.t === 'msg' && head.msg.from !== 'sys' && head.msg.from !== 'me' && head.wait > 0) setTyping({ chat: head.chat, from: head.msg.from })
  timer = setTimeout(() => {
    setTyping(null)
    const rest = game().queue.slice(1)
    useGame.setState({ queue: rest })
    apply(head)
    step()
  }, cost(head))
}

/** 队列有新东西时继续播放；刷新页面后从断点接着播 */
export function startRunner() {
  if (!timer) step()
  return useGame.subscribe((s, p) => {
    if (s.queue !== p.queue && s.queue.length && !timer) step()
  })
}
