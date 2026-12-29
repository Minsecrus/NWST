/** 终端里跑的一切都是 Program。Terminal 组件提供 Io。 */
export interface Io {
  /** 打印一段文字并换行。支持 \x1b[31m 这类基本颜色码。 */
  print(text?: string): void
  /** 打印但不换行 */
  write(text: string): void
  /** 等玩家输入一行 */
  ask(prompt: string, opts?: AskOpts): Promise<string>
  clear(): void
  sleep(ms: number): Promise<void>
  /** 组件卸载时变为 true，长循环应检查它 */
  readonly closed: boolean
}
export interface AskOpts {
  history?: string[]
  /** 返回补全后的整行；无法补全时可通过 list 给出候选 */
  complete?(line: string): { line: string; list?: string[] }
}
export type Program = (io: Io) => Promise<void>
