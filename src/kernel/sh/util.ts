import type { Cmd } from './types'
import type { Ctx } from './shell'
import { VfsError } from './vfs'

/** 命令自己报的错，消息前会加上命令名，code 是退出码 */
export class CmdError extends VfsError {
  constructor(
    message: string,
    public code = 1,
  ) {
    super(message)
  }
}

/** 内置命令都按 Ctx 写，对外仍是 Cmd */
export const defs = (table: Record<string, (c: Ctx) => number | void | Promise<number | void>>) => table as unknown as Record<string, Cmd>

/**
 * 解析选项。spec 里带冒号的要一个值，如 'n:rv'；long 把长选项映射到短选项。
 * 选项与文件名可以混排，-- 之后全是文件名。
 */
export function getopt(c: Ctx, spec: string, long: Record<string, string> = {}, code = 1) {
  const o: Record<string, string> = {}
  const rest: string[] = []
  const takes = (f: string) => spec[spec.indexOf(f) + 1] === ':'
  const { args } = c
  for (let i = 0; i < args.length; i++) {
    const a = args[i]
    if (a === '--') {
      rest.push(...args.slice(i + 1))
      break
    }
    if (a.startsWith('--')) {
      const [name, v] = a.slice(2).split(/=(.*)/s)
      const f = long[name] ?? Object.entries(long).find(([k]) => k.startsWith(name))?.[1]
      if (f === undefined) throw new CmdError(`unrecognized option '${a}'`, code)
      if (f === '') continue
      if (takes(f)) {
        const val = v ?? args[++i]
        if (val === undefined) throw new CmdError(`option '--${name}' requires an argument`, code)
        o[f] = val
      } else o[f] = v ?? '1'
    } else if (a.length > 1 && a.startsWith('-')) {
      for (let j = 1; j < a.length; j++) {
        const f = a[j]
        if (f === ':' || !spec.includes(f)) throw new CmdError(`invalid option -- '${f}'`, code)
        if (!takes(f)) {
          o[f] = '1'
          continue
        }
        const val = a.slice(j + 1) || args[++i]
        if (val === undefined) throw new CmdError(`option requires an argument -- '${f}'`, code)
        o[f] = val
        break
      }
    } else rest.push(a)
  }
  return { o, rest }
}

/** 读入参数里的文件，没有参数或写了 - 时读标准输入。读不到的报错并跳过 */
export function inputs(c: Ctx, names: string[], cmd: string): { list: { name: string; text: string }[]; code: number } {
  // 接着键盘时，取 stdin 会让 shell 先去收齐输入再重来一遍，所以要在有输出之前取
  if (!names.length) return { list: [{ name: '', text: c.stdin }], code: 0 }
  if (names.includes('-')) void c.stdin
  let code = 0
  const list = names.flatMap((name) => {
    if (name === '-') return [{ name: '-', text: c.stdin }]
    try {
      return [{ name, text: c.sh.vfs.read(c.sh.path(name)) }]
    } catch (e) {
      c.err(`${cmd}: ${name}: ${(e as Error).message}`)
      code = 1
      return []
    }
  })
  return { list, code }
}

/** 按行切开，忽略末尾那个换行 */
export const lines = (text: string) => (text === '' ? [] : text.replace(/\n$/, '').split('\n'))

/** 存在则返回信息，不存在或进不去则抛出真实原因 */
export function need(c: Ctx, name: string) {
  const path = c.sh.path(name)
  const st = c.sh.vfs.stat(path)
  if (st) return st
  c.sh.vfs.read(path)
  throw new VfsError('No such file or directory')
}
export const isDir = (c: Ctx, name: string) => c.sh.vfs.stat(c.sh.path(name))?.type === 'dir'
export const msg = (e: unknown) => {
  if (!(e instanceof VfsError)) throw e
  return e.message
}

/** grep / sed / awk 的正则 → JS 正则。ere 为扩展语法 */
export function posixRegex(src: string, ere: boolean, flags = ''): RegExp {
  let re = ''
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (ch === '\\') {
      const n = src[++i]
      if (n === undefined) throw new CmdError('Trailing backslash', 2)
      if ('(){}|+?'.includes(n)) re += ere ? '\\' + n : n
      else if (n === '<') re += '\\b(?=\\w)'
      else if (n === '>') re += '\\b(?<=\\w)'
      else if (/[1-9wWsSbBn t]/.test(n)) re += n === ' ' ? ' ' : '\\' + n
      else re += /[.*^$[\]/\\]/.test(n) ? '\\' + n : n.replace(/[-]/, '\\-')
    } else if (ch === '[') {
      const m = /^\[(\^?)(\]?(?:\[:\w+:\]|[^\]])*)\]/.exec(src.slice(i))
      if (!m) throw new CmdError('Unmatched [, [^, [:, [., or [=', 2)
      const cls: Record<string, string> = { digit: '0-9', alpha: 'A-Za-z', alnum: 'A-Za-z0-9', upper: 'A-Z', lower: 'a-z', space: '\\s', blank: ' \\t', punct: '!-\\/:-@\\[-`{-~', xdigit: '0-9A-Fa-f' }
      re += '[' + m[1] + m[2].split(/(\[:\w+:\])/).map((x) => (/^\[:/.test(x) ? (cls[x.slice(2, -2)] ?? '') : x.replace(/[\\[\]]/g, '\\$&').replace(/\\\\([nt])/g, '\\$1'))).join('') + ']'
      i += m[0].length - 1
    } else if ('(){}|+?'.includes(ch)) re += ere ? ch : '\\' + ch
    else if (ch === '*' && (re === '' || /(^|[^\\])[(|^]$/.test(re))) re += '\\*'
    else if (ch === '^' && !ere && re !== '' && !/[(|]$/.test(re)) re += '\\^'
    else if (ch === '$' && !ere && i < src.length - 1 && !/^\\[)|]/.test(src.slice(i + 1))) re += '\\$'
    else re += ch === '/' ? '\\/' : ch
  }
  try {
    return new RegExp(re, flags)
  } catch {
    throw new CmdError(/\([^)]*$/.test(re) ? 'Unmatched ( or \\(' : 'Invalid regular expression', 2)
  }
}
