import type { Io, Program } from '../term'
import type { Box } from './box'

export interface FileInit {
  content: string
  /** 八进制权限，缺省 0o644 / 目录 0o755 */
  mode?: number
  /** ISO 时间，如 2014-11-15T09:31:00+08:00 */
  mtime?: string
  owner?: string
}
export interface Stat {
  type: 'file' | 'dir'
  /** 符号链接指向哪里。只有 lstat 会给 */
  link?: string
  /** 硬链接数 */
  links?: number
  mode: number
  mtime: Date
  owner: string
  size: number
}
/** 内存文件系统。路径均为绝对路径；读写目标不存在或权限不足时抛出 VfsError。 */
export interface Vfs {
  read(path: string): string
  write(path: string, content: string, opts?: { append?: boolean; mode?: number; mtime?: Date; owner?: string }): void
  list(path: string): string[]
  stat(path: string): Stat | null
  /** 同 stat，但最后一段是符号链接时不跟过去 */
  lstat(path: string): Stat | null
  link(target: string, path: string, soft: boolean): void
  mkdir(path: string, recursive?: boolean): void
  remove(path: string, recursive?: boolean): void
  rename(from: string, to: string): void
  chmod(path: string, mode: number): void
  /** 相对路径、~、.、.. 归一化 */
  resolve(cwd: string, path: string, home?: string): string
}
export type VfsTree = Record<string, string | FileInit>

export interface CmdCtx {
  sh: Shell
  /** 不含命令名 */
  args: string[]
  /** 管道传入的内容，没有则为空串 */
  stdin: string
  piped: boolean
  out(text: string): void
  err(text: string): void
  /** 需要交互或逐行输出时用；处于管道中时 print 仍计入输出 */
  io: Io
}
/** 返回退出码，缺省 0 */
export type Cmd = (c: CmdCtx) => number | void | Promise<number | void>

export interface ShellOpts {
  vfs: Vfs
  user: string
  host: string
  home: string
  env?: Record<string, string>
  /** 追加或覆盖命令 */
  cmds?: Record<string, Cmd>
  /** 只允许这些命令（只读运维账号用） */
  allow?: string[]
  /** 缺省是 Freeshell 那台 */
  box?: Box
  /** 这台机器上没装的 */
  without?: string[]
  /** 自定义提示符 */
  prompt?(sh: Shell): string
  /** 每条命令执行完的回调，剧情和截屏靠它 */
  onRun?(line: string, output: string, code: number): void
  /** 全屏程序（less、vim）每画一屏报告一次屏幕上的字，截屏和线索也靠它 */
  onScreen?(line: string, text: string): void
  /** 扫了别人的端口或网段 */
  onScan?(target: string): void
  /** 把网址当命令敲了进来。认得就去打开它，返回 true */
  visit?(url: string): boolean
  /** nc 接上 10.4.0.2:4102 */
  dial?(io: Io): Promise<unknown>
  /** 游戏内时间 */
  now?(): Date
}
export interface Shell {
  readonly opts: ShellOpts
  vfs: Vfs
  cwd: string
  env: Record<string, string>
  history: string[]
  status: number
  /** 执行一行（含管道、重定向、&&、||、;），输出打印到 io，返回纯文本输出 */
  run(line: string, io: Io): Promise<{ output: string; code: number }>
  complete(line: string): { line: string; list?: string[] }
  /** 交互循环，输入 exit / logout 结束 */
  repl: Program
}
