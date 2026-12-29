import type { Io } from '../term'
import type { ShellOpts, VfsTree } from './types'
import { ShellImpl, createShell } from './shell'
import { createVfs } from './vfs'

/** 测试用：建一台小机器，敲一行拿回屏幕上的文字 */
export const TREE: VfsTree = {
  '/etc/passwd': 'root:x:0:0:root:/root:/bin/bash\nxz_lu:x:11204:11204::/home/xz_lu:/bin/bash\n',
  '/etc/shadow': { content: 'secret', mode: 0o600 },
  '/root/note': 'x',
  '/tmp/other.txt': { content: 'hi\n', owner: 'hjchen' },
  '/home/xz_lu/a.txt': 'apple 3\nbanana 1\ncherry 2\n',
  '/home/xz_lu/b.txt': 'apple 3\nBanana 1\ncherry 2\ndate 9\n',
  '/home/xz_lu/.hidden': 'h\n',
  '/home/xz_lu/my file.txt': 'space\n',
  '/home/xz_lu/src/main.c': { content: 'int main(void) { return 0; }\n', mtime: '2014-11-15T09:31:00+08:00' },
  '/home/xz_lu/src/util.c': 'x\n',
  '/home/xz_lu/src/util.h': 'y\n',
}
export function machine(tree: VfsTree = TREE, opts: Partial<ShellOpts> = {}) {
  const vfs = createVfs(tree)
  const sh = createShell({ vfs, user: 'xz_lu', host: 'freeshell', home: '/home/xz_lu', now: () => new Date('2026-09-21T09:41:07+08:00'), ...opts }) as ShellImpl
  let screen = ''
  const io: Io = {
    print: (t = '') => void (screen += t + '\n'),
    write: (t) => void (screen += t),
    ask: async () => '',
    clear: () => void (screen = ''),
    sleep: async () => {},
    closed: false,
  }
  /** 带颜色码的原始屏幕内容 */
  const raw = async (line: string) => {
    screen = ''
    await sh.run(line, io)
    return screen
  }
  const run = async (line: string) => (await raw(line)).replace(/\x1b\[[0-9;]*m/g, '')
  return { sh, vfs, io, run, raw }
}
