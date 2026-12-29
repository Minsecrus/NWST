import { toDate } from '@/kernel/clock'
import { BOARD_LINE, JOB, LAB, PLAYER } from '@/kernel/facts'
import { B4 } from '@/kernel/sh/box'
import { coreutils } from '@/kernel/sh/coreutils'
import { columns } from '@/kernel/sh/fmt'
import { createShell, ShellImpl } from '@/kernel/sh/shell'
import { makeSlurm } from '@/kernel/sh/slurm'
import type { Cmd, Shell, VfsTree } from '@/kernel/sh/types'
import { createVfs } from '@/kernel/sh/vfs'
import { game } from '@/kernel/store'
import type { Io, Program } from '@/kernel/term'
import type { Shot } from '@/kernel/types'
import { archive, openArchive } from './archive'

const HELP = `用法: b4ctl <命令>

  roster                     本组席位
  checkout                   查看未离场的人
  checkout --evidence FILE   凭记录补录离场
  --quorum-halt              三人到场，联合仲裁（仅本地控制台）
`
const flags = () => game().flags
/** 2014 年定格在进 4 出 3；三个人下井后变成进 7。补录离场后出 4。 */
const count = () => (flags()['ending'] ? { in: 7, out: 7 } : { in: game().net === 'lab' ? 7 : 4, out: flags()['lab.checkout'] ? 4 : 3 })

/** 在文件里找一条“本人账号、晚于断电”的记录 */
function findEvidence(text: string): 'ok' | 'who' | 'early' | 'none' {
  // r3_watch 每晚呼叫他，那是别人找他，不是他留下的
  text = text.replace(/^.*occupancy=.*$/gm, '')
  if (!/cy_ops|陈屿/.test(text)) return /\d{4}-\d\d-\d\d/.test(text) ? 'who' : 'none'
  const stamps = [...text.matchAll(/(\d{4})-(\d\d)-(\d\d)[ T]+(\d\d):(\d\d)/g)].map((m) => m.slice(1).join(''))
  if (!stamps.length) return 'none'
  return stamps.some((s) => s > '201411150030') ? 'ok' : 'early'
}

const CLIPS = '/media/clips'
const b4ctl = (local: boolean): Cmd => async (c) => {
  // 中文输入法会把两个减号打成破折号
  const [a, b, file] = c.args.map((x) => x.replace(/^[-–—－]+(?=[a-z]{2})/, '--'))
  if (a === 'roster') {
    c.out(c.sh.vfs.read('/srv/b4/roster.txt'))
    return 0
  }
  if (a === '--quorum-halt') {
    if (!local) {
      c.err('b4ctl: local console required\n')
      return 1
    }
    const n = count()
    const inside = n.in - n.out
    c.io.print(`应到   4    A  B  C  GUIDE\n在场   ${inside}    进 ${n.in} / 出 ${n.out}`)
    await c.io.sleep(900)
    if (inside >= 4) {
      c.io.print('\n引导节点有效，仲裁驳回。\n未离场 1，自 2014-11-15 00:10 起，见 b4ctl checkout')
      game().flag('lab.rejects', (Number(flags()['lab.rejects']) || 0) + 1)
      return 1
    }
    c.io.print('\n引导节点缺席。联合授权书 3 / 3。\n仲裁成立，处置权移交 4102。')
    game().flag('lab.quorum', true)
    return 0
  }
  if (a === 'checkout') {
    if (flags()['lab.checkout']) {
      c.out('没有未离场的人。\n')
      return 0
    }
    if (b !== '--evidence') {
      c.out(
        `进场   2014-11-15 00:10:41   检修口   cy_ops\n离场   无记录\n\n补录离场   b4ctl checkout --evidence FILE\n要求       本人账号留下的记录，时间晚于断电（2014-11-15 00:30:00）\n${local ? `你的截屏在 ${CLIPS}\n` : ''}`,
      )
      return 0
    }
    if (!local) {
      c.err('b4ctl: local console required\n')
      return 1
    }
    const isFile = (p: string) => c.sh.vfs.stat(p)?.type === 'file'
    // 只写了文件名，就到截屏里去找
    const path = file && [c.sh.vfs.resolve(c.sh.cwd, file, c.sh.opts.home), `${CLIPS}/${file}`].find(isFile)
    if (!path) {
      const clips = c.sh.vfs.stat(CLIPS)?.type === 'dir' ? c.sh.vfs.list(CLIPS) : []
      c.err(`b4ctl: ${file ? `${file}: 没有这个文件` : '--evidence 后面要跟文件'}\n`)
      if (clips.length) c.err(`\n${CLIPS} 里有\n${columns(clips, Number(c.sh.env.COLUMNS) || 80).join('\n')}\n`)
      // 已经在找凭证了，不用等再驳回一次
      if (flags()['lab.rejects'] === 1) game().flag('lab.rejects', 2)
      return file ? 1 : 2
    }
    c.io.print('核对账号与时间……')
    await c.io.sleep(1100)
    const r = findEvidence(c.sh.vfs.read(path))
    if (r !== 'ok') {
      c.err({ who: '不是 cy_ops 留下的记录。\n', early: '记录早于断电时刻，不能证明他已离场。\n', none: '文件里没有带时间的本人记录。\n' }[r])
      game().flag('lab.rejects', (Number(flags()['lab.rejects']) || 0) + 1)
      return 1
    }
    game().flag('lab.checkout', true)
    c.io.print(`补录离场 1。\n在场   3    进 7 / 出 4`)
    return 0
  }
  c.out(HELP)
  return a && a !== '--help' && a !== '-h' ? 2 : 0
}

const slug = (s: Shot, n: number) => s.file ?? `clip-${String(n).padStart(2, '0')}.txt`
export const clipFiles = (shots: Shot[]): VfsTree => {
  const t: VfsTree = {}
  shots.forEach((s, i) => (t[`${CLIPS}/${slug(s, shots.length - i)}`] = [s.title, s.url, '', ...s.lines].join('\n') + '\n'))
  return t
}

/** 把新截的图放进 /media/clips。目录没有就建；玩家把它删了、弄坏了，控制台也不能跟着死 */
export function syncClips(sh: Shell) {
  try {
    sh.vfs.mkdir(CLIPS, true)
    for (const [p, text] of Object.entries(clipFiles(game().shots))) if (!sh.vfs.stat(p)) sh.vfs.write(p, text as string)
  } catch {
    // 下一条命令再试
  }
}

/** prompt 是敲下这一行时的提示符 */
type OnRun = (line: string, output: string, prompt: string) => void
/** 2010 年装的系统，后来的东西都没有 */
const OLD = ['python3', 'pip', 'pip3', 'nmap', 'systemctl', 'journalctl', 'timedatectl', 'unxz', 'chsh', 'tmux', 'gdb', 'nano']
const box = () => (flags()['ending'] ? { ...B4, procs: B4.procs.filter((p) => !/r3_watch|enroll_d|b4_exportd/.test(p.cmd)) } : B4)

/** 登录时那句“用浏览器开”里的网址 */
export const FILES = /((?:https?:\/\/)?10\.4\.0\.2:4102\/files[\w./-]*)/
export function openFiles(url: string): boolean {
  if (url.replace(/。$/, '').replace(FILES, '')) return false
  game().open(url.replace(/^https?:\/\/|。$/g, ''))
  return true
}

/** 远程运维终端 */
export async function opsShell(onRun?: OnRun, onScreen?: OnRun): Promise<Shell | null> {
  const a = await archive()
  if (!a) return null
  const sh = new ShellImpl({
    vfs: createVfs(a.tree, { owner: 'root' }),
    user: LAB.user,
    host: 'b4',
    home: '/home/svc_teach_old',
    cmds: { ...coreutils, ...makeSlurm({ privileged: true, me: JOB.user }), b4ctl: b4ctl(false) },
    now: () => toDate(game().clock),
    box: box(),
    without: OLD,
    onRun: onRun && ((l, out) => onRun(l, out, sh.asked)),
    onScreen: onScreen && ((l, text) => onScreen(l, text, sh.asked)),
    visit: openFiles,
  })
  sh.history.push(...sh.vfs.read('/home/svc_teach_old/.bash_history').trim().split('\n'))
  return sh
}

/** 4102 本地控制台 */
export async function consoleShell(): Promise<Shell | null> {
  const a = await archive()
  if (!a) return null
  const shots = game().shots
  const tree: VfsTree = { ...a.tree, ...clipFiles(shots), '/root/.keep': '' }
  const sh = createShell({
    vfs: createVfs(tree, { owner: 'root' }),
    user: 'root',
    host: '4102',
    home: '/root',
    cmds: { ...coreutils, ...makeSlurm({ privileged: true, me: JOB.user }), b4ctl: b4ctl(true) },
    now: () => toDate(game().clock),
    box: box(),
    without: OLD,
  })
  syncClips(sh)
  return sh
}

let fails = 0
const normVlan = (s: string) => (/^\d+$/.test(s.trim()) ? 'VLAN-' + s.trim() : s.trim().toUpperCase())

/** login 提示符。学生学号进签到，运维账号进后台；成功进入后台时返回 true。 */
export async function login(io: Io): Promise<boolean> {
  while (!io.closed) {
    if (fails >= 3) {
      io.print('尝试过多，15 秒后再试。')
      await io.sleep(15000)
      fails = 0
    }
    const user = (await io.ask('login: ')).trim()
    if (!user) continue
    const student = /^pb\d{8}$/i.test(user)
    if (!student && user !== LAB.user) {
      io.print('unknown user')
      fails++
      continue
    }
    if (student && user.toUpperCase() !== PLAYER.id) {
      io.print('只能为本人核验')
      continue
    }
    const vlan = normVlan(await io.ask('vlan: '))
    const seed = (await io.ask('seed: ')).trim().toUpperCase()
    const ops = student ? '' : (await io.ask('ops_key: ')).trim()
    await io.sleep(500)
    if (seed === LAB.oldSeed) {
      io.print('seed expired (issued 2014-11)\n')
      fails++
      continue
    }
    if (student) {
      if (vlan === LAB.vlan && seed === LAB.seed) {
        game().flag('signin', true)
        io.print(`\n${PLAYER.id} ${PLAYER.name}  课前核验完成\n2026-09-24 19:30  4102  现场点名\n`)
        fails = 0
      } else {
        io.print('token mismatch\n')
        fails++
      }
      continue
    }
    if (await openArchive(ops, { host: LAB.host, port: LAB.port, vlan, seed })) {
      fails = 0
      game().flag('ops', { key: ops, seed })
      return true
    }
    io.print('token mismatch\n')
    fails++
  }
  return false
}

/** 完整会话：需要时登录，然后进入 shell。浏览器页面和 ssh 共用。 */
export const session =
  (onRun?: OnRun, onScreen?: OnRun): Program =>
  async (io) => {
    if (!game().flags.ops) {
      io.print('D04  4102\n')
      if (!(await login(io))) return
    }
    const sh = await opsShell(onRun, onScreen)
    if (!sh) return
    io.print('Last login: Fri Nov 14 23:52:07 2014 from 10.4.1.9\n')
    io.print(sh.vfs.read('/etc/motd'))
    await sh.repl(io)
  }
export { BOARD_LINE }
