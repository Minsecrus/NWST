import { toDate } from '@/kernel/clock'
import { cloneInto, gitCmd } from '@/kernel/git/cmd'
import { findRepo, loadRepos } from '@/kernel/git'
import { coreutils } from '@/kernel/sh/coreutils'
import { ShellImpl } from '@/kernel/sh/shell'
import { slurmCmds } from '@/kernel/sh/slurm'
import type { Cmd, ShellOpts, Vfs, VfsTree } from '@/kernel/sh/types'
import { MemFs, rebase, restore, revert, snapshot, type Snapshot } from '@/kernel/sh/vfs'
import { game } from '@/kernel/store'
import type { AskOpts, Io, Program } from '@/kernel/term'
import { DNS } from '@/sites/nic/data'
import { sshTo } from '@/story/lab/ssh'

export const USER = 'xz_lu'
export const HOST = 'freeshell'
const HOME = `/home/${USER}`
const OPENED = '2026-09-20T17:21:00+08:00'

const admins = ['shiyu', 'zhuangx', 'cuiyi', 'biran', 'youjia', 'azhe']
const at = (content: string, mtime = OPENED, mode?: number) => ({ content: content.replace(/^\n/, ''), mtime, mode })

const TREE: VfsTree = {
  [`${HOME}/`]: { content: '', mode: 0o700, mtime: '2026-09-20T22:16:00+08:00' },
  [`${HOME}/README`]: at(`
这是你的家目录，别的同学进不来。
弄坏了敲 reset-home，会变回刚开通的样子。
还是不行就周三晚上七点来东图三楼活动室。
`),
  [`${HOME}/.bashrc`]: at(`
# 每次登录时执行
alias ll='ls -alF'
alias la='ls -A'
alias l='ls -CF'
`),
  [`${HOME}/notes/linux.md`]: at(`
ls -la      点开头的也列出来
cd -        回到刚才的目录
Tab         补全，少打字
命令 | less  太长就这样看

## git

git log --oneline
git log --all      别的分支也算上
git show 前几位    看那一次改了什么
git tag
git branch -a

revert 不是删除，是再提交一次反过来的
`, '2026-09-20T22:31:00+08:00'),
  [`${HOME}/notes/c.md`]: at(`
- scanf 要写 &
- 编译一律加 -Wall，它会告诉你把 == 写成了 =
- 数组越界不报错，只是别的变量莫名其妙变了
- 段错误先看指针有没有指到东西
- 7 / 2 是 3，要 3.5 就写 7 / 2.0
`, '2026-09-19T15:08:00+08:00'),

  '/etc/hostname': at(`${HOST}\n`, '2013-03-16T21:02:00+08:00'),
  '/etc/hosts': at(`127.0.0.1\tlocalhost\n${DNS['shell.lug.nwst.edu.cn']}\t${HOST}\n`, '2024-08-11T10:20:00+08:00'),
  '/etc/resolv.conf': at('search nwst.edu.cn\nnameserver 10.1.0.2\nnameserver 10.1.0.3\n', '2024-08-11T10:20:00+08:00'),
  '/etc/os-release': at(`
PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"
NAME="Debian GNU/Linux"
VERSION_ID="12"
VERSION="12 (bookworm)"
VERSION_CODENAME=bookworm
ID=debian
HOME_URL="https://www.debian.org/"
`, '2026-01-10T18:00:00+08:00'),
  '/etc/debian_version': at('12.12\n', '2026-01-10T18:00:00+08:00'),
  '/etc/passwd': at(
    ['root:x:0:0:root:/root:/bin/bash', 'nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin', 'sshd:x:104:65534::/run/sshd:/usr/sbin/nologin', ...admins.map((u, i) => `${u}:x:${1001 + i}:100::/home/${u}:/bin/bash`), `${USER}:x:11204:100::${HOME}:/bin/bash`, ''].join('\n'),
  ),
  '/etc/group': at(`root:x:0:\nsudo:x:27:${admins.slice(0, 3).join(',')}\nusers:x:100:\nnogroup:x:65534:\n`),
  '/etc/shadow': at('', OPENED, 0o600),
  '/etc/sudoers': at('', '2024-08-11T10:20:00+08:00', 0o600),
  '/proc/version': at('Linux version 6.1.0-39-amd64 (debian-kernel@lists.debian.org) (gcc-12 (Debian 12.2.0-14+deb12u1) 12.2.0, GNU ld (GNU Binutils for Debian) 2.40) #1 SMP PREEMPT_DYNAMIC Debian 6.1.148-1 (2026-08-26)\n'),
  '/proc/meminfo': at('MemTotal:        2031616 kB\nMemFree:          731204 kB\nMemAvailable:    1258912 kB\nBuffers:           88120 kB\nCached:           599952 kB\nSwapTotal:             0 kB\nSwapFree:              0 kB\n'),
  '/proc/cpuinfo': at([0, 1].map((n) => `processor\t: ${n}\nvendor_id\t: AuthenticAMD\nmodel name\t: AMD EPYC 7282 16-Core Processor\ncpu MHz\t\t: 2794.750\ncache size\t: 512 KB\ncpu cores\t: 2\n`).join('\n')),
  '/var/log/auth.log': at('', '2026-09-21T09:30:00+08:00', 0o640),
  '/var/log/syslog': at('', '2026-09-21T09:30:00+08:00', 0o640),
  '/usr/share/doc/': at('', '2026-01-10T18:00:00+08:00'),
  '/tmp/': at('', OPENED, 0o1777),
  ...Object.fromEntries(admins.map((u) => [`/home/${u}/`, { content: '', mode: 0o700, mtime: '2026-09-18T21:40:00+08:00' }])),
}

let last = { clock: -1, at: 0 }
/** 游戏内时间只走到分，秒数按现实时间往前数，免得同一分钟里的文件分不出先后 */
const now = () => {
  const { clock } = game()
  if (clock !== last.clock) last = { clock, at: Date.now() }
  return new Date(toDate(clock).getTime() + Math.min(59, 7 + Math.floor((Date.now() - last.at) / 1000)) * 1000)
}

/** 登录提示在 CourseGit 的 nwlug/freeshell-motd 里维护，这里取当前版本 */
async function motd() {
  const repo = findRepo(await loadRepos(), 'nwlug/freeshell-motd')
  const file = (f: string) => {
    const h = repo?.commits[repo.branches[repo.head]].tree[f]
    return h ? repo!.blobs[h] : ''
  }
  return { motd: file('motd') || 'Freeshell - NWLUG\n', tips: file('tips.txt'), tip: file('50-tip.sh'), quota: file('60-quota.sh') }
}

async function build(): Promise<Vfs> {
  const m = await motd()
  const bins = Object.keys({ ...coreutils, ...cmds }).filter((n) => /^[a-z][\w-]*$/.test(n))
  const elf = { content: '\x7fELF\x02\x01\x01\0', mode: 0o755, mtime: '2026-01-10T18:00:00+08:00' }
  const vfs = new MemFs(
    {
      ...TREE,
      '/etc/motd': at(m.motd, '2026-09-20T17:30:00+08:00'),
      ...(m.tips && { '/usr/share/freeshell-motd/tips.txt': at(m.tips), '/etc/update-motd.d/50-tip': at(m.tip, OPENED, 0o755), '/etc/update-motd.d/60-quota': at(m.quota, OPENED, 0o755) }),
      ...Object.fromEntries(bins.flatMap((n) => [[`/usr/bin/${n}`, elf], [`/bin/${n}`, elf]])),
    },
    { mtime: OPENED, quota: 1_500_000 },
  )
  // 周日晚上克隆的那一份
  vfs.user = USER
  vfs.now = () => new Date('2026-09-20T22:16:00+08:00')
  try {
    await cloneInto(vfs, 'cy_ops/cs1002a-lab', `${HOME}/cs1002a-lab`, USER, HOST)
  } catch (e) {
    console.error(e)
  }
  rebase(vfs)
  restore(vfs, game().flags['freeshell.vfs'] as Snapshot | undefined)
  return vfs
}

/** 同时开着的几个标签页登录的是同一台机器；全关掉以后，下次从存档重建 */
let shared: Promise<Vfs> | null = null
let sessions = 0
export function attach() {
  sessions++
  return () => {
    if (--sessions === 0) shared = null
  }
}

const HISTORY = ['ls', 'cat README', 'git clone https://git.lug.nwst.edu.cn/cy_ops/cs1002a-lab.git', 'cd cs1002a-lab', 'ls']
/** 直接写 flags，不走 game().flag：敲命令不算剧情进展，不该重置卡关计时 */
const save = (patch: Record<string, unknown>) => game().set({ flags: { ...game().flags, ...patch } })
let saved = ''
function persist(sh: ShellImpl) {
  const snap = snapshot(sh.vfs)
  const text = JSON.stringify(snap)
  save({ 'freeshell.hist': sh.history.slice(-200), ...(text !== saved && { 'freeshell.vfs': snap }) })
  saved = text
}

const ssh =
  (watch: (io: Io) => Io): Cmd =>
  async (c) => {
    let [user, port, target] = [USER, 22, '']
    const a = [...c.args]
    while (a.length) {
      const x = a.shift()!
      if (x === '-V') return c.err('OpenSSH_9.2p1 Debian-2+deb12u7, OpenSSL 3.0.17 1 Jul 2025')
      if (/^-[plioFLRDJ]/.test(x)) {
        const v = x.slice(2) || a.shift()
        if (v === undefined) return c.err(`ssh: option requires an argument -- ${x[1]}`), 255
        if (x[1] === 'l') user = v
        if (x[1] === 'p') {
          port = Number(v)
          if (!Number.isInteger(port) || port < 1 || port > 65535) return c.err(`Bad port '${v}'`), 255
        }
      } else if (!x.startsWith('-')) {
        target = x
        // 主机名后面如果还是选项就接着读，否则是要在远端执行的命令
        if (!a[0]?.startsWith('-')) break
      }
    }
    if (!target) {
      c.err('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-l login_name] [-p port] destination [command]')
      return 255
    }
    const url = /^ssh:\/\/(.*?)\/?$/.exec(target)
    if (url) target = url[1]
    const m = /^(?:(.*)@)?([^@]*)$/.exec(target)!
    if (m[1]) user = m[1]
    let host = m[2].toLowerCase()
    if (url) {
      const hp = /^(.*):(\d+)$/.exec(host)
      if (hp) [host, port] = [hp[1], Number(hp[2])]
    }
    if (!/^\d+(\.\d+){3}$/.test(host) && !(host in DNS)) {
      c.err(`ssh: Could not resolve hostname ${host}: Name or service not known`)
      return 255
    }
    // 对面的登录提示会一直问下去，给一条退路：~. 是 ssh 自己的断开键，敲 exit 也行
    const io = watch(c.io)
    const line = Object.create(io, {
      ask: {
        async value(p: string, o?: AskOpts) {
          const l = await io.ask(p, o)
          if (l === '~.' || (/^login: ?$/.test(p) && /^\s*(exit|quit|logout)\s*$/.test(l))) throw new Hangup()
          return l
        },
      },
    }) as Io
    try {
      return await sshTo(line, user, host, port)
    } catch (e) {
      if (!(e instanceof Hangup)) throw e
      c.err(`Connection to ${host} closed.`)
      return 255
    }
  }
class Hangup {}

const resetHome: Cmd = async (c) => {
  const a = await c.io.ask('家目录会变回刚开通的样子，你自己放进去的文件都会删掉。继续吗？[y/N] ')
  if (!/^\s*y(es)?\s*$/i.test(a)) return 1
  revert(c.sh.vfs)
  c.sh.cwd = HOME
}

const cmds: Record<string, Cmd> = { ...slurmCmds, git: gitCmd, ssh: ssh((io) => io), 'reset-home': resetHome }

export interface Seen {
  /** 命令行，带上所在的机器 */
  title: string
  output: string
}

/** 把 ssh 进去以后敲的每条命令也报告出来 */
const watcher =
  (report: (s: Seen) => void) =>
  (io: Io): Io => {
    let line = ''
    let prompt = ''
    let buf = ''
    const flush = () => {
      if (line.trim() && buf.trim()) report({ title: prompt + line, output: buf })
      line = buf = ''
    }
    const plain = (t: string) => t.replace(/\x1b\[[0-9;]*m/g, '')
    return {
      print: (t = '') => ((buf += plain(t).replace(/\n$/, '') + '\n'), io.print(t)),
      write: (t) => ((buf += plain(t)), io.write(t)),
      async ask(p, o) {
        flush()
        const l = await io.ask(p, o)
        // 登录时问的那几样不是命令
        if (/[$#] $/.test(plain(p))) [prompt, line] = [plain(p), l]
        return l
      },
      clear: () => io.clear(),
      sleep: (ms) => io.sleep(ms),
      get closed() {
        return io.closed
      },
    }
  }

/** ls 分栏要知道屏幕有多宽，每次出提示符时量一下 */
class Sized extends ShellImpl {
  constructor(
    private cols: () => number,
    opts: ShellOpts,
  ) {
    super(opts)
  }
  prompt() {
    this.set('COLUMNS', String(this.cols()))
    return super.prompt()
  }
}

export interface Hooks {
  report(s: Seen): void
  /** 当前目录变了，标签页标题要跟着变 */
  moved(where: string): void
  /** 屏幕能放下多少列 */
  cols(): number
}

export const session =
  ({ report, moved, cols }: Hooks): Program =>
  async (io) => {
    const vfs = await (shared ??= build())
    while (!io.closed) {
      let ready = false
      const sh: ShellImpl = new Sized(cols, {
        vfs,
        user: USER,
        host: HOST,
        home: HOME,
        now,
        cmds: { ...cmds, ssh: ssh(watcher(report)) },
        onRun(line, output) {
          if (!ready) return
          persist(sh)
          moved(sh.cwd === HOME ? '~' : sh.cwd.startsWith(HOME + '/') ? '~' + sh.cwd.slice(HOME.length) : sh.cwd)
          if (!/(^|[;&|])\s*ssh\b/.test(line)) report({ title: '$ ' + line.trim(), output })
        },
      })
      sh.history.push(...((game().flags['freeshell.hist'] as string[] | undefined) ?? HISTORY))
      moved('~')
      // 站名已经写在页面顶上，这里从正文开始
      io.print(vfs.read('/etc/motd').replace(/^Freeshell.*\n+/, '').trimEnd())
      const { output } = await sh.run('test -x /etc/update-motd.d/50-tip && /etc/update-motd.d/50-tip', { ...io, closed: false, print() {}, write() {} })
      if (output.trim()) io.print('\n' + output.trim())
      if (vfs.stat(`${HOME}/.bashrc`)) await sh.run('. ~/.bashrc', io)
      sh.exiting = false
      ready = true
      await sh.repl(io)
      if (io.closed) return
      io.print('logout')
      await io.ask('连接已断开，按回车重新登录')
      io.clear()
    }
  }
