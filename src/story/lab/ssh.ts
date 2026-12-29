import type { Io } from '@/kernel/term'
import { session } from './host'

type Seen = (prompt: string, line: string, text: string) => void
/** ssh -p 4102 10.4.0.2 接上去以后。返回时对面已经退出 */
export const labSession = (io: Io, onRun?: Seen, onScreen?: Seen): Promise<unknown> => Promise.resolve(session(onRun && ((l, out, prompt) => onRun(prompt, l, out)), onScreen && ((l, text, prompt) => onScreen(prompt, l, text)))(io))
