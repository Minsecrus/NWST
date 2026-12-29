import { toDate } from '@/kernel/clock'
import { cloneInto, gitCmd } from '@/kernel/git/cmd'
import { findRepo, loadRepos } from '@/kernel/git'
import { coreutils } from '@/kernel/sh/coreutils'
import { FREESHELL } from '@/kernel/sh/box'
import { ShellImpl, type Completer } from '@/kernel/sh/shell'
import { alive } from '@/kernel/sh/tmux'
import { asTty } from '@/kernel/sh/tty'
import { slurmCmds } from '@/kernel/sh/slurm'
import type { Cmd, ShellOpts, Vfs, VfsTree } from '@/kernel/sh/types'
import { defs, getopt } from '@/kernel/sh/util'
import { basename, MemFs, rebase, restore, revert, snapshot, type Snapshot } from '@/kernel/sh/vfs'
import { game } from '@/kernel/store'
import type { Io, Program } from '@/kernel/term'
import { DNS } from '@/sites/nic/data'
import { files, saveFile } from '@/world/files'
import { act, of, worldNow } from '@/world/ledger'
import { lab, sshCmds } from './ssh'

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

写好的东西要带走，敲 sz 文件名，它会出现在浏览器的“下载内容”里。
rz 反过来，把“下载内容”里的文件放到当前目录。
`),
  [`${HOME}/.bash_history`]: { content: ['ls', 'cat README', 'git clone https://git.lug.nwst.edu.cn/cy_ops/cs1002a-lab.git', 'cd cs1002a-lab', 'ls', ''].join('\n'), mode: 0o600, mtime: '2026-09-20T22:35:00+08:00' },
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
  '/etc/gitconfig': at('[init]\n\tdefaultBranch = main\n[credential "https://git.lug.nwst.edu.cn"]\n\thelper = /usr/local/bin/git-credential-nwst\n', '2025-02-16T23:50:00+08:00'),
  '/usr/local/bin/git-credential-nwst': { content: '\x7fELF\x02\x01\x01\0', mode: 0o755, mtime: '2025-02-16T23:48:00+08:00' },
  '/etc/fstab': at('/dev/vda1                /      ext4  errors=remount-ro  0 1\nnfs01:/freeshell/home    /home  nfs4  rw,hard,_netdev     0 0\n', '2025-02-16T21:12:00+08:00'),
  '/etc/shells': at('# /etc/shells: valid login shells\n/bin/sh\n/bin/bash\n/usr/bin/bash\n', '2024-08-11T10:20:00+08:00'),
  '/etc/timezone': at('Asia/Shanghai\n', '2013-03-16T21:02:00+08:00'),
  '/etc/profile': at('# /etc/profile: 登录时先读这里，再读 ~/.bashrc\nPATH="/usr/local/bin:/usr/bin:/bin"\nexport PATH\n', '2024-08-11T10:20:00+08:00'),
  '/etc/ssh/sshd_config': at('Port 22\nPermitRootLogin no\nPasswordAuthentication no\nGSSAPIAuthentication yes\nPrintMotd no\nMaxSessions 10\n', '2024-04-01T19:40:00+08:00'),
  '/etc/skel/.bashrc': at("alias ll='ls -alF'\nalias la='ls -A'\nalias l='ls -CF'\n", '2024-08-11T10:20:00+08:00'),
  '/proc/loadavg': at('0.21 0.17 0.11 1/212 20431\n'),
  '/etc/debian_version': at('12.12\n', '2026-01-10T18:00:00+08:00'),
  '/etc/passwd': at(
    ['root:x:0:0:root:/root:/bin/bash', 'nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin', 'sshd:x:104:65534::/run/sshd:/usr/sbin/nologin', ...admins.map((u, i) => `${u}:x:${1001 + i}:100::/home/${u}:/bin/bash`), ...FREESHELL.logins.map((l) => l[0]).filter((u) => !admins.includes(u)).map((u, i) => `${u}:x:${10873 + i * 61}:100::/home/${u}:/bin/bash`), `${USER}:x:11204:100::${HOME}:/bin/bash`, ''].join('\n'),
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
  ...Object.fromEntries(['/boot/', '/media/', '/mnt/', '/opt/', '/run/', '/srv/', '/sys/', '/usr/local/lib/', '/var/cache/', '/var/mail/', '/var/spool/cron/'].map((d) => [d, at('', '2024-08-11T10:20:00+08:00')])),
  ...Object.fromEntries([...new Set([...admins, ...FREESHELL.logins.map((l) => l[0])])].map((u) => [`/home/${u}/`, { content: '', mode: 0o700, mtime: '2026-09-18T21:40:00+08:00' }])),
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
    { mtime: OPENED, quota: 800_000 },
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
    if (--sessions > 0) return
    // tmux 里还有东西在跑，机器就不能换
    void shared?.then((vfs) => sessions === 0 && !alive(vfs) && (shared = null))
  }
}

/** 直接写 flags，不走 game().flag：敲命令不算剧情进展，不该重置卡关计时 */
const save = (patch: Record<string, unknown>) => game().set({ flags: { ...game().flags, ...patch } })
let saved = ''
/** 存档里此刻的那一份。对不上说明换了存档，内存里这台机器作废 */
let kept: unknown
function persist(vfs: Vfs) {
  const snap = snapshot(vfs)
  const text = JSON.stringify(snap)
  if (text === saved) return
  saved = text
  kept = snap
  save({ 'freeshell.vfs': snap })
}
const HIST = `${HOME}/.bash_history`
/** 敲过的命令随时写进 .bash_history，不等退出 */
function remember(sh: ShellImpl, from: number) {
  const fresh = sh.history.slice(from)
  if (!fresh.length) return
  try {
    const old = sh.vfs.stat(HIST) ? sh.vfs.read(HIST) : ''
    const all = (old + fresh.join('\n') + '\n').split('\n')
    sh.vfs.write(HIST, all.slice(-1001).join('\n'), { mode: 0o600 })
  } catch {
    /* 配额满了，或者被改成了目录 */
  }
}

const resetHome: Cmd = async (c) => {
  const a = await c.io.ask('家目录会变回刚开通的样子，你自己放进去的文件都会删掉。继续吗？[y/N] ')
  if (!/^\s*y(es)?\s*$/i.test(a)) return 1
  revert(c.sh.vfs)
  c.sh.cwd = HOME
}

/** 和浏览器的“下载内容”互相传文件 */
const zmodem = defs({
  sz(c) {
    const { rest } = getopt(c, 'bey', {}, 1)
    if (!rest.length) return c.err('用法: sz 文件...\n把文件存到浏览器的“下载内容”。整个目录先用 tar czf 打包。'), 1
    let code = 0
    for (const f of rest) {
      const p = c.sh.path(f)
      const st = c.sh.vfs.stat(p)
      const why = !st ? 'No such file or directory' : st.type === 'dir' ? 'Is a directory' : st.size > SEND ? `文件太大，一次最多 ${SEND >> 10}K` : ''
      if (why) {
        c.err(`sz: ${f}: ${why}`)
        code = 1
        continue
      }
      const kept = saveFile(worldNow(), basename(p), c.sh.vfs.read(p), 'Freeshell')
      c.out(`${f} 已存到“下载内容”${kept.name === basename(p) ? '' : `，名字是 ${kept.name}`}`)
    }
    return code
  },
  async rz(c) {
    const { o, rest } = getopt(c, 'bey', { overwrite: 'y' }, 1)
    const all = files(worldNow())
    if (!all.length) return c.err('rz: “下载内容”是空的'), 1
    let want = rest
    if (!want.length) {
      c.out(all.map((f) => f.name).join('\n'))
      const a = c.term ? await c.term.line('要哪个文件: ', { complete: (l) => ({ line: all.find((f) => f.name.startsWith(l))?.name ?? l }) }) : await c.io.ask('要哪个文件: ')
      if (!a?.trim()) return 1
      want = [a.trim()]
    }
    let code = 0
    for (const n of want) {
      const f = all.find((x) => x.name === n)
      if (!f) c.err(`rz: “下载内容”里没有 ${n}`), (code = 1)
      else if (c.sh.vfs.stat(c.sh.path(n)) && !o.y) c.err(`rz: ${n} 已经有了，要盖掉加 -y`), (code = 1)
      else c.sh.vfs.write(c.sh.path(n), f.text), c.out(`${n} 已放到当前目录`)
    }
    return code
  },
})
const SEND = 200_000
const cmds: Record<string, Cmd> = {
  ...slurmCmds, git: gitCmd, 'reset-home': resetHome, ...zmodem,
  rz: Object.assign(zmodem.rz.bind(null), { complete: ((_, cur) => files(worldNow()).map((f) => f.name).filter((n) => n.startsWith(cur))) satisfies Completer }),
}

export interface Seen {
  /** 命令行，带上所在的机器 */
  title: string
  output: string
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

/** 开一个登录 shell */
async function open({ report, moved, cols }: Hooks, vfs: Vfs, io: Io): Promise<ShellImpl> {
  let ready = false
  let told = 0
  let at = 0
  const far = { run: (p: string, l: string, output: string) => report({ title: p + l, output }), screen: (p: string, l: string, output: string) => report({ title: p + l, output }) }
  const sh: ShellImpl = new Sized(() => asTty(io)?.cols ?? cols(), {
    vfs,
    user: USER,
    host: HOST,
    home: HOME,
    now,
    cmds: { ...cmds, ...sshCmds(far) },
    onRun(line, output) {
      if (!ready) return
      remember(sh, told)
      told = sh.history.length
      persist(vfs)
      if (!line) return
      moved(sh.cwd === HOME ? '~' : sh.cwd.startsWith(HOME + '/') ? '~' + sh.cwd.slice(HOME.length) : sh.cwd)
      if (!/(^|[;&|])\s*(ssh|tmux)\b/.test(line)) report({ title: '$ ' + line.trim(), output })
    },
    onScreen(line, output) {
      // 编辑器里存过盘的，不等退出来就记下
      if (Date.now() - at > 2000) (at = Date.now()), persist(vfs)
      report({ title: '$ ' + line.trim(), output })
    },
    onScan(target) {
      if (!of(worldNow(), 'shell.scan').some((a) => a.at > worldNow().clock - 1440)) act('shell.scan', { target })
    },
    dial: (tty) => lab(tty, far),
  })
  sh.history.push(...(vfs.stat(HIST) ? vfs.read(HIST).split('\n').filter(Boolean) : []))
  told = sh.history.length
  if (vfs.stat(`${HOME}/.bashrc`)) await sh.run('. ~/.bashrc', io)
  sh.exiting = false
  ready = true
  return sh
}

export const session =
  (hooks: Hooks): Program =>
  async (io) => {
    if (sessions < 2 && kept !== game().flags['freeshell.vfs']) shared = null
    kept = game().flags['freeshell.vfs']
    const vfs = await (shared ??= build())
    while (!io.closed) {
      hooks.moved('~')
      // 站名已经写在页面顶上，这里从正文开始
      io.print(vfs.read('/etc/motd').replace(/^Freeshell.*\n+/, '').trimEnd())
      const sh = await open(hooks, vfs, io)
      const { output } = await sh.fork().run('test -x /etc/update-motd.d/50-tip && /etc/update-motd.d/50-tip', { print() {}, write() {}, ask: async () => '', clear() {}, sleep: async () => {}, closed: false })
      if (output.trim()) io.print('\n' + output.trim())
      await sh.repl(io)
      if (io.closed) return
      io.print('logout')
      await io.ask('连接已断开，按回车重新登录')
      io.clear()
    }
  }
