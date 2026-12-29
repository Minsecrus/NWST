// 真终端比 Io 多出来的那些：Ctrl+C、Ctrl+D、全屏。测试里的假终端没有这些，命令要能退回到 Io。
import type { AskOpts, Io } from '../term'

/** 按了 Ctrl+C */
export class Interrupt extends Error {}

export interface LineOpts extends AskOpts {
  /** 不回显，输密码、口令时用 */
  secret?: boolean
}
export interface Key {
  /** 字符本身，或键名：Enter Escape Backspace Delete Tab ArrowUp Home PageUp F6 C-x M-u */
  k: string
  /** k 是敲出来或粘贴进来的文字，可能不止一个字 */
  text?: boolean
}
export interface Screen {
  readonly rows: number
  readonly cols: number
  /** 画满一屏。行里可以有颜色码；cursor 是 [行, 第几个字] */
  draw(lines: string[], cursor?: [number, number] | null): void
  key(): Promise<Key>
  close(): void
}
export interface Tty extends Io {
  /** 读一行。Ctrl+D 返回 null，Ctrl+C 抛 Interrupt */
  line(prompt: string, o?: LineOpts): Promise<string | null>
  /** 按过几次 Ctrl+C。正在跑的命令隔一阵子看一眼 */
  readonly ints: number
  readonly cols: number
  readonly rows: number
  screen(): Screen
}
export const asTty = (io: Io): Tty | null => ('line' in io ? (io as Tty) : null)
