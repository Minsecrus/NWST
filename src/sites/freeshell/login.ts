// 一〇八的登录节点。家目录和网页上的“文件”是同一份：敲命令前把那边新写出来的拿过来，敲完把改动记回去。
import { toDate } from '@/kernel/clock'
import { gitCmd } from '@/kernel/git/cmd'
import type { Box } from '@/kernel/sh/box'
import { coreutils } from '@/kernel/sh/coreutils'
import { python3 } from '@/kernel/sh/python'
import { ShellImpl, type Ctx } from '@/kernel/sh/shell'
import { makeSlurm } from '@/kernel/sh/slurm'
import type { Cmd, ShellOpts, Vfs } from '@/kernel/sh/types'
import { defs } from '@/kernel/sh/util'
import { MemFs } from '@/kernel/sh/vfs'
import type { Io } from '@/kernel/term'
import { clusterCmds, HOME, tree, USER } from '@/sites/hpc/node'
import { home } from '@/sites/hpc/world'
import { act, worldNow } from '@/world/ledger'

const BOX: Box = {
  release: '5.14.0-503.el9_5.x86_64', version: '#1 SMP PREEMPT_DYNAMIC Tue Nov 26 09:12:17 EST 2024',
  bash: '5.1.8(1)-release (x86_64-redhat-linux-gnu)', gcc: '(GCC) 11.5.0 20240719 (Red Hat 11.5.0-2)', apt: '',
  boot: '2026-08-20T09:30:00+08:00', load: '3.18, 2.94, 2.77', cpu: 'AMD EPYC 7763 64-Core Processor', cpus: 128,
  mem: [528093184, 71023616, 301989888, 1048576, 155079680, 455081984],
  disks: [['/dev/nvme0n1p3', 936741888, 118273024, 818468864, '/', 'xfs'], ['tmpfs', 264046592, 131072, 263915520, '/dev/shm', 'tmpfs'], ['fs01:/home', 214748364800, 143881404416, 70866960384, '/home', 'nfs4'], ['fs01:/public', 21474836480, 9663676416, 11811160064, '/public', 'nfs4']],
  logins: [
    ['weilin', 'pts/0', '10.7.14.60', '2026-09-20 15:02', 'tmux attach'], ['liuhc_chem', 'pts/3', '10.5.11.28', '2026-09-21 08:31', 'vim INCAR'], ['pb23020117', 'pts/4', '10.35.9.71', '2026-09-21 09:12', '-bash'],
    ['bio_shen', 'pts/7', '10.6.2.133', '2026-09-21 09:26', 'tail -f slurm.out'],
  ],
  procs: [],
  dev: 'eno1', ip: '10.1.20.5', bits: 24, mac: '04:3f:72:c8:10:5e', gw: '10.1.20.1',
}

const stampOf = (at: number) => toDate(at).toISOString()

class Node extends ShellImpl {
  /** 上一次两边一致时的样子 */
  private synced: Record<string, string> = {}
  constructor(opts: ShellOpts) {
    super(opts)
    this.synced = Object.fromEntries(Object.entries(home(worldNow())).map(([p, f]) => [p, f.text]))
  }
  /** 作业写出来的、网页上改过的 */
  private pull() {
    const now = home(worldNow())
    for (const [p, f] of Object.entries(now)) {
      if (this.synced[p] === f.text) continue
      const path = `${HOME}/${p}`
      this.vfs.mkdir(path.slice(0, path.lastIndexOf('/')), true)
      this.vfs.write(path, f.text, { mtime: toDate(f.at) })
      this.synced[p] = f.text
    }
    for (const p of Object.keys(this.synced)) {
      if (p in now) continue
      if (this.vfs.stat(`${HOME}/${p}`)) this.vfs.remove(`${HOME}/${p}`)
      delete this.synced[p]
    }
  }
  push() {
    const seen = new Set<string>()
    const walk = (dir: string) => {
      for (const n of this.vfs.list(dir)) {
        const path = `${dir}/${n}`
        const st = this.vfs.lstat(path)
        if (!st || st.link !== undefined) continue
        if (st.type === 'dir') {
          walk(path)
          continue
        }
        const p = path.slice(HOME.length + 1)
        seen.add(p)
        const text = (this.vfs as MemFs).peek(path)
        if (this.synced[p] === text) continue
        this.synced[p] = text
        act('hpc.put', { path: p, text })
      }
    }
    walk(HOME)
    for (const p of Object.keys(this.synced)) if (!seen.has(p)) act('hpc.rm', { path: p }), delete this.synced[p]
  }
  async run(line: string, io: Io) {
    this.pull()
    try {
      return await super.run(line, io)
    } finally {
      this.push()
    }
  }
}

const cluster = clusterCmds(null)
const version = (c: Ctx) => ({ 'python/3.12': '3.12.4', 'python/3.10': '3.10.14' })[(c.sh.env.LOADEDMODULES ?? '').split(':').find((x) => x.startsWith('python/')) ?? ''] ?? '3.9.21'
const cmds: Record<string, Cmd> = {
  ...coreutils,
  ...makeSlurm({ privileged: false, me: USER }),
  ...cluster,
  ...defs({
    python3: (c) => python3(c, version(c)),
    python: (c) => (version(c) === '3.9.21' ? c.sh.cmds['__python'](c as never) : python3(c, version(c))),
    __python: cluster.python as never,
  }),
  git: gitCmd,
}

/** 登录上去。开了账号才能调用 */
export function loginNode(o: Pick<ShellOpts, 'onRun' | 'onScreen' | 'now'>): Node {
  const files = Object.fromEntries(Object.entries(home(worldNow())).map(([p, f]) => [p, { text: f.text, at: stampOf(f.at) }]))
  const vfs: Vfs = new MemFs(
    { ...tree(files, 'login01'), '/etc/motd': '登录节点只用来编辑文件、编译和提交作业，直接在上面跑计算的进程会被清掉。\n', '/etc/resolv.conf': 'search nwst.edu.cn\nnameserver 10.1.0.2\nnameserver 10.1.0.3\n' },
    { quota: 400_000 },
  )
  return new Node({ ...o, vfs, user: USER, host: 'login01', home: HOME, cmds, box: BOX, without: ['apt', 'apt-get', 'dpkg', 'reset-home'] })
}
