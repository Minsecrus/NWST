type Handler = (payload: unknown) => void
const handlers: Record<string, Handler> = {}
/** 剧情侧注册 */
export const on = (name: string, f: Handler) => void (handlers[name] = f)
/**
 * 站点把玩家的动作告诉剧情：
 * - 'teahouse:join'         在茶馆点了加入群聊
 * - 'learn:reply'  string   在 CS1000A.00 讨论区发了回复
 */
export const emit = (name: string, payload?: unknown) => handlers[name]?.(payload)
