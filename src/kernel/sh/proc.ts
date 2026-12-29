// 进程、负载、登录、服务、软件包：一切要问“这台机器怎么样”的命令
import { FREESHELL, type Proc } from './box'
import { CST, human, pad, padEnd, strftime, zone } from './fmt'
import { SHELL_PID, Signal, type Ctx } from './shell'
import { sendSignal, signalNo } from './sys'
import { CmdError, defs, getopt, msg, need } from './util'

const box = (c: Ctx) => c.sh.opts.box ?? FREESHELL
const since = (c: Ctx) => new Date(c.sh.now().getTime() - 9 * 60000)
const clip = (u: string, w = 8) => (u.length > w ? u.slice(0, w - 1) + '+' : u)
const root = (c: Ctx) => c.sh.opts.user === 'root'

/** 普通用户在共用机器上只看得到自己的进程；地下那台没设限 */
function processes(c: Ctx, cmd: string): (Proc & { tty: string; ppid: number })[] {
  const now = c.sh.now()
  const { user } = c.sh.opts
  const start = strftime('%H:%M', since(c), CST)
  const own = (pid: number, ppid: number, cmd: string, stat: string, rss: number, vsz: number, tty = 'pts/3', at = start) => ({ pid, ppid, user, cmd, stat, rss, vsz, tty, start: at, time: '0:00' })
  return [
    ...box(c).procs.map((p) => ({ stat: 'Ss', time: '0:00', ...p, tty: '?', ppid: p.pid === 1 ? 0 : 1 })),
    own(SHELL_PID - 26, SHELL_PID - 37, `sshd: ${user}@pts/3`, 'S', 6812, 17940, '?'),
    own(SHELL_PID, SHELL_PID - 26, '-bash', 'Ss', 5264, 8276),
    ...c.sh.jobs.filter((j) => j.state === 'Running').map((j) => own(j.pid, SHELL_PID, j.text, 'S', 2108, 6340, 'pts/3', strftime('%H:%M', now, CST))),
    own(21000 + (Math.floor(now.getTime() / 60000) % 900), SHELL_PID, cmd, 'R+', 3340, 11492, 'pts/3', strftime('%H:%M', now, CST)),
  ]
}

function ps(c: Ctx) {
  const a = c.args.join(' ')
  let all = processes(c, ['ps', ...c.args].join(' '))
  const total = box(c).mem[0]
  const only = /-p\s*(\d+)/.exec(a) ?? /-u\s*(\S+)/.exec(a)
  if (only) all = all.filter((p) => (/^\d+$/.test(only[1]) && a.includes('-p') ? p.pid === Number(only[1]) : p.user === only[1]))
  if (/(^|\s)-?[a-z]*u[a-z]*x|(^|\s)-?a[a-z]*u|(^|\s)u/.test(a)) {
    c.out('USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND')
    for (const p of all) c.out(`${clip(p.user).padEnd(8)} ${pad(p.pid, 7, ' ')}  0.0  ${((p.rss / total) * 100).toFixed(1)} ${pad(p.vsz, 6, ' ')} ${pad(p.rss, 5, ' ')} ${p.tty.padEnd(8)} ${p.stat!.padEnd(4)} ${p.start}   ${p.time} ${p.cmd}`)
  } else if (/-\w*f/.test(a)) {
    c.out('UID          PID    PPID  C STIME TTY          TIME CMD')
    for (const p of all) if (/-\w*[eAp]/.test(a) || only || (p.tty !== '?' && p.user === c.sh.opts.user)) c.out(`${clip(p.user).padEnd(8)} ${pad(p.pid, 7, ' ')} ${pad(p.ppid, 7, ' ')}  0 ${p.start} ${p.tty.padEnd(8)} 00:0${p.time} ${p.cmd}`)
  } else {
    c.out('    PID TTY          TIME CMD')
    for (const p of all) if (/-\w*[eA]/.test(a) || only || (p.tty !== '?' && p.user === c.sh.opts.user)) c.out(`${pad(p.pid, 7, ' ')} ${p.tty.padEnd(8)} 00:0${p.time} ${p.cmd.replace(/^-/, '').split(' ')[0].split('/').pop()}`)
  }
}
/** pgrep、pkill、killall、pidof 找进程 */
function match(c: Ctx, pattern: string, how: 'name' | 'full' | 'exact') {
  const re = new RegExp(how === 'exact' ? `^${pattern}$` : pattern)
  return processes(c, '').filter((p) => p.cmd && re.test(how === 'full' ? p.cmd : p.cmd.replace(/^-/, '').split(' ')[0].replace(/:$/, '').split('/').pop()!))
}

const up = (c: Ctx) => {
  const now = c.sh.now()
  const b = box(c)
  const min = Math.max(0, Math.floor((now.getTime() - Date.parse(b.boot)) / 60000))
  const [d, h] = [Math.floor(min / 1440), Math.floor((min % 1440) / 60)]
  const users = b.logins.length + 1
  return ` ${strftime('%T', now, zone(c.sh.env.TZ, now))} up ${d ? `${d} day${d > 1 ? 's' : ''}, ` : ''}${h ? `${pad(h, 2, ' ')}:${pad(min % 60)}` : `${min % 60} min`},  ${users} user${users > 1 ? 's' : ''},  load average: ${b.load}`
}
const logins = (c: Ctx) => {
  const me = [c.sh.opts.user, 'pts/3', '10.35.8.142', strftime('%F %R', since(c), CST), '-bash']
  return [...box(c).logins, me].filter((l) => l[3] <= strftime('%F %R', c.sh.now(), CST))
}

/** 隔一会儿重画一屏，直到按 q。没有终端时只画一次 */
async function refresh(c: Ctx, every: number, draw: (rows: number, cols: number) => string[] | Promise<string[]>) {
  const s = c.screen()
  if (!s) return void c.out((await draw(200, 200)).join('\n'))
  try {
    let key = s.key()
    for (;;) {
      s.draw((await draw(s.rows, s.cols)).slice(0, s.rows))
      const k = await Promise.race([key, c.io.sleep(every).then(() => null)])
      if (k) {
        if (k.k === 'q' || k.k === 'C-c') return
        key = s.key()
      }
      if (c.io.closed) return
    }
  } finally {
    s.close()
  }
}

const topText = (c: Ctx) => {
  const b = box(c)
  const m = b.mem.map((k) => (k / 1024).toFixed(1).padStart(8))
  const ps = processes(c, 'top').reverse()
  const run = 1.3 + Math.random()
  return [
    `top -${up(c)}`,
    `Tasks: ${pad(ps.length, 3, ' ')} total,   1 running, ${pad(ps.length - 1, 3, ' ')} sleeping,   0 stopped,   0 zombie`,
    `%Cpu(s):  ${run.toFixed(1)} us,  0.7 sy,  0.0 ni, ${(99.2 - run).toFixed(1)} id,  0.0 wa,  0.0 hi,  0.1 si,  0.0 st`,
    `MiB Mem : ${m[0]} total, ${m[2]} free, ${m[1]} used, ${m[4]} buff/cache`,
    `MiB Swap:      0.0 total,      0.0 free,      0.0 used. ${m[5]} avail Mem`,
    '',
    '\x1b[7m    PID USER      PR  NI    VIRT    RES  %CPU  %MEM     TIME+ COMMAND            \x1b[0m',
    ...ps.map((p) => `${pad(p.pid, 7, ' ')} ${clip(p.user).padEnd(8)}  20   0 ${pad(p.vsz, 7, ' ')} ${pad(p.rss, 6, ' ')} ${p.cmd === 'top' ? '  0.3' : '  0.0'} ${((p.rss / b.mem[0]) * 100).toFixed(1).padStart(5)} ${p.time!.padStart(6)}.0${p.cmd === 'top' ? 1 : 3} ${p.cmd.replace(/^-|:.*/g, '').split(' ')[0].split('/').pop()}`),
  ]
}

/** apt 仓库里大家会想装的 */
const PACKAGES: Record<string, string> = {
  htop: 'interactive processes viewer', neofetch: 'Shows Linux System Information with Distribution Logo', nodejs: 'evented I/O for V8 javascript - runtime executable', 'g++': 'GNU C++ compiler', gdb: 'GNU Debugger', valgrind: 'instrumentation framework for building dynamic analysis tools',
  cmake: 'cross-platform, open-source make system', docker: 'transitional package', 'docker.io': 'Linux container runtime', clang: 'C, C++ and Objective-C compiler (LLVM based)', nginx: 'small, powerful, scalable web/proxy server', emacs: 'GNU Emacs editor (metapackage)', zsh: 'shell with lots of features', fish: 'friendly interactive shell',
  'net-tools': 'NET-3 networking toolkit', telnet: 'transitional dummy package for inetutils-telnet default switch', figlet: 'make large character ASCII banners out of ordinary text', lolcat: 'colorful `cat`', cmatrix: 'simulates the display from "The Matrix"', mysql: 'MySQL database', ffmpeg: 'Tools for transcoding, streaming and playing of multimedia files', texlive: 'TeX Live: A decent selection of the TeX Live packages', 'python3-pip': 'Python package installer',
}
const INSTALLED = 'apt base-files bash bind9-dnsutils bsdextrautils bzip2 coreutils cowsay cron curl diffutils fakeroot findutils fortune-mod gawk gcc git gnupg grep gzip hostname iproute2 iputils-ping less libc6 lrzsz make man-db mawk mount nano ncurses-bin netcat-openbsd nmap openssh-client openssh-server passwd perl-base procps python3 python3-minimal sed slurm-client sudo tar tmux traceroute tree unzip util-linux vim wget xxd xz-utils zip'.split(' ')
const LOCK = 'E: Could not open lock file /var/lib/dpkg/lock-frontend - open (13: Permission denied)\nE: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?'

async function apt(c: Ctx) {
  const [verb = '', ...rest] = c.args.filter((a) => !a.startsWith('-'))
  const old = box(c).apt.startsWith('0')
  if (/^(install|remove|purge|update|upgrade|autoremove|full-upgrade|dist-upgrade|clean)$/.test(verb)) {
    if (!root(c)) return c.err(old ? LOCK.replace(/ frontend| -frontend|-frontend/g, '') : LOCK), 100
    // 只有 4102 的控制台有 root，而那里没有外网
    await c.io.sleep(1200)
    c.err('Err http://mirrors.lug.nwst.edu.cn squeeze Release.gpg\n  Temporary failure resolving \'mirrors.lug.nwst.edu.cn\'\nE: Some index files failed to download, they have been ignored, or old ones used instead.')
    return 100
  }
  if (verb === 'search') {
    const re = new RegExp(rest[0] ?? '.', 'i')
    const hit = Object.entries(PACKAGES).filter(([n, d]) => re.test(n) || re.test(d))
    c.out('Sorting... Done\nFull Text Search... Done')
    return hit.forEach(([n, d]) => c.out(`${n}/stable 12 amd64\n  ${d}\n`))
  }
  if (verb === 'list') {
    c.out('Listing... Done')
    return [...INSTALLED.map((n) => `${n}/stable,now 12 amd64 [installed]`), ...(c.args.includes('--installed') ? [] : Object.keys(PACKAGES).map((n) => `${n}/stable 12 amd64`))].sort().filter((l) => !rest[0] || l.startsWith(rest[0])).forEach((l) => c.out(l))
  }
  if (verb === 'show' || verb === 'policy') {
    const n = rest[0] ?? ''
    const have = INSTALLED.includes(n)
    if (!have && !PACKAGES[n]) return c.err(`N: Unable to locate package ${n}\nE: No packages found`), 100
    return c.out(verb === 'policy' ? `${n}:\n  Installed: ${have ? '12' : '(none)'}\n  Candidate: 12` : `Package: ${n}\nVersion: 12\n${have ? 'Status: install ok installed\n' : ''}Description: ${PACKAGES[n] ?? n}`)
  }
  if (verb) return c.err(`E: Invalid operation ${verb}`), 100
  c.out(`apt ${box(c).apt} (amd64)\nUsage: apt [options] command`)
}

const CRON = (c: Ctx) => `/var/spool/cron/crontabs/${c.sh.opts.user}`

export const proc = defs({
  ps,
  top: (c) => refresh(c, 3000, () => topText(c)),
  async watch(c) {
    let every = 2
    const args = [...c.args]
    while (/^-/.test(args[0] ?? '')) {
      const a = args.shift()!
      if (/^-n/.test(a)) every = Number(a.slice(2) || args.shift())
      else if (!/^-[tdegcx]+$/.test(a)) throw new CmdError(`invalid option -- '${a.slice(1)}'`)
    }
    if (!args.length) return c.err('Usage:\n watch [options] command'), 1
    const cmd = args.join(' ')
    await refresh(c, Math.max(0.5, every || 2) * 1000, async (_, cols) => {
      const head = `Every ${(every || 2).toFixed(1)}s: ${cmd}`
      const right = `${c.sh.opts.host}: ${strftime('%a %b %e %H:%M:%S %Y', c.sh.now(), CST)}`
      return [padEnd(head, Math.max(head.length + 1, cols - right.length)) + right, '', ...(await c.sh.capture(cmd, { ...c.fds, feed: { text: '' } })).split('\n')]
    })
  },
  pgrep(c) {
    const hit = match(c, c.args.filter((a) => !a.startsWith('-'))[0] ?? '', c.args.includes('-f') ? 'full' : 'name')
    hit.forEach((p) => c.out(String(p.pid) + (c.args.some((a) => /^-\w*[al]/.test(a)) ? ' ' + p.cmd : '')))
    return hit.length ? 0 : 1
  },
  pidof(c) {
    const hit = c.args.flatMap((a) => match(c, a, 'exact'))
    if (hit.length) c.out(hit.map((p) => p.pid).join(' '))
    return hit.length ? 0 : 1
  },
  pkill: (c) => slay(c, 'pkill'),
  killall: (c) => slay(c, 'killall'),
  uptime(c) {
    if (c.args[0] === '-p') return c.out('up ' + up(c).replace(/^.*? up +| +\d+ users?.*$/g, '').replace(/,?\s*$/, ''))
    if (c.args[0] === '-s') return c.out(strftime('%F %T', new Date(box(c).boot), CST))
    c.out(up(c))
  },
  who(c) {
    if (c.args.join(' ') === 'am i') return c.out(`${c.sh.opts.user.padEnd(8)} pts/3        ${strftime('%F %R', since(c), CST)} (10.35.8.142)`)
    for (const [u, t, ip, at] of logins(c)) c.out(`${u.padEnd(8)} ${t.padEnd(12)} ${at} (${ip})`)
  },
  w(c) {
    c.out(`${up(c)}\nUSER     TTY      FROM             LOGIN@   IDLE   JCPU   PCPU WHAT`)
    const today = strftime('%F', c.sh.now(), CST)
    for (const [i, [u, t, ip, at, what]] of logins(c).entries()) {
      const me = t === 'pts/3'
      const day = at.slice(0, 10) === today ? at.slice(11) : strftime('%a%H', new Date(at.replace(' ', 'T') + '+08:00'), CST)
      c.out(`${clip(u).padEnd(8)} ${t.padEnd(8)} ${ip.padEnd(16)} ${day.padEnd(7)} ${(me ? '1.00s' : `${2 + i * 7}:${pad((i * 17 + 9) % 60)}`).padStart(6)}  0.0${3 + i}s  0.0${i}s ${me ? 'w' : what}`)
    }
  },
  last(c) {
    const n = Number(/^-n?(\d+)$/.exec(c.args.join(''))?.[1] ?? 30)
    const rows = logins(c).reverse().map(([u, t, ip, at]) => `${clip(u).padEnd(8)} ${t.padEnd(12)} ${ip.padEnd(16)} ${strftime('%a %b %e %H:%M', new Date(at.replace(' ', 'T') + '+08:00'), CST)}   still logged in`)
    const boot = new Date(box(c).boot)
    c.out([...rows, `reboot   system boot  ${clip(box(c).release, 16).padEnd(16)} ${strftime('%a %b %e %H:%M', boot, CST)}   still running`].slice(0, n).join('\n'))
    c.out(`\nwtmp begins ${strftime('%a %b %e %H:%M:%S %Y', boot, CST)}`)
  },
  free(c) {
    const { o } = getopt(c, 'hmgkbtws:', { human: 'h', mebi: 'm', gibi: 'g' })
    const f = (k: number) => (o.h ? (k ? human(k * 1024) + 'i' : '0B') : String(Math.floor(o.m ? k / 1024 : o.g ? k / 1048576 : k))).padStart(12)
    c.out('               total        used        free      shared  buff/cache   available')
    c.out(`Mem:    ${box(c).mem.map(f).join('')}\nSwap:   ${[0, 0, 0].map(f).join('')}`)
  },
  df(c) {
    const { o, rest } = getopt(c, 'hTikma', { 'human-readable': 'h', 'print-type': 'T' })
    let rows = box(c).disks
    if (rest.length) rows = rest.map((n) => (need(c, n), [...rows].sort((a, b) => b[4].length - a[4].length).find((d) => c.sh.path(n).startsWith(d[4]))!))
    const cell = (k: number) => (o.h ? (k ? human(k * 1024) : '0') : String(o.m ? Math.ceil(k / 1024) : k))
    const table = [['Filesystem', ...(o.T ? ['Type'] : []), o.h ? 'Size' : o.m ? '1M-blocks' : '1K-blocks', 'Used', o.h ? 'Avail' : 'Available', 'Use%', 'Mounted on'], ...rows.map(([fs, t, u, a, at, type]) => [fs, ...(o.T ? [type] : []), cell(t), cell(u), cell(a), Math.ceil((u / (u + a)) * 100) + '%', at])]
    const w = table[0].map((_, i) => Math.max(...table.map((r) => r[i].length)))
    const left = o.T ? 2 : 1
    c.out(table.map((r) => r.map((x, i) => (i === r.length - 1 ? x : i < left ? x.padEnd(w[i]) : x.padStart(w[i]))).join(' ')).join('\n'))
  },
  mount(c) {
    if (c.args.length) return c.err(root(c) ? `mount: ${c.args[0]}: can't find in /etc/fstab.` : 'mount: only root can do that'), 1
    for (const [dev, , , , at, type] of box(c).disks) c.out(`${dev} on ${at} type ${type} (rw,relatime${type === 'nfs4' ? ',vers=4.2,hard' : ''})`)
  },
  umount: (c) => (c.err(`umount: ${c.args[0] ?? ''}: must be superuser to unmount.`), 32),
  lsblk(c) {
    c.out('NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS')
    const real = box(c).disks.filter((d) => d[0].startsWith('/dev/'))
    const name = real[0][0].slice(5).replace(/\d+$/, '')
    c.out(`${name.padEnd(6)} 254:0    0 ${human(real.reduce((n, d) => n + d[1], 0) * 1024).padStart(5)}  0 disk`)
    real.forEach((d, i) => c.out(`${(i === real.length - 1 ? '└─' : '├─') + d[0].slice(5)} 254:${i + 1}    0 ${human(d[1] * 1024).padStart(5)}  0 part ${d[4]}`))
  },
  lscpu(c) {
    const b = box(c)
    c.out(`Architecture:            x86_64\n  CPU op-mode(s):        32-bit, 64-bit\n  Byte Order:            Little Endian\nCPU(s):                  ${b.cpus}\n  On-line CPU(s) list:   0-${b.cpus - 1}\nVendor ID:               ${b.cpu.startsWith('AMD') ? 'AuthenticAMD' : 'GenuineIntel'}\n  Model name:            ${b.cpu.replace(/ +/g, ' ')}\n    Thread(s) per core:  1\n    Core(s) per socket:  ${b.cpus}\n    Socket(s):           1`)
  },
  dmesg: (c) => {
    if (!root(c)) return c.err('dmesg: read kernel buffer failed: Operation not permitted'), 1
    c.out(`[    0.000000] Linux version ${box(c).release} ${box(c).version}\n[    0.412093] CPU0: ${box(c).cpu.replace(/ +/g, ' ')}\n[    3.118874] ${box(c).dev}: link up, 1000 Mbps, full-duplex`)
  },
  systemctl(c) {
    if (box(c).bash.startsWith('4')) return c.err('bash: systemctl: command not found'), 127
    const [verb = 'list-units', unit] = c.args.filter((a) => !a.startsWith('-'))
    if (c.args.includes('--user')) return c.err('Failed to connect to bus: No medium found'), 1
    if (/^(start|stop|restart|reload|enable|disable|mask|reboot|poweroff)$/.test(verb)) return c.err(`Failed to ${verb} ${unit ?? 'system'}${unit && !unit.includes('.') ? '.service' : ''}: Access denied\nSee system logs and 'systemctl status ${unit ?? ''}' for details.`), 4
    const units: Record<string, string> = { cron: 'Regular background program processing daemon', ssh: 'OpenBSD Secure Shell server', autofs: 'Automounts filesystems on demand', sssd: 'System Security Services Daemon', munge: 'MUNGE authentication service', nfs: 'NFS client services' }
    const at = strftime('%a %F %T %Z', new Date(box(c).boot), CST)
    if (verb === 'status' && unit) {
      const n = unit.replace(/\.service$/, '').replace(/^sshd$/, 'ssh')
      if (!units[n]) return c.err(`Unit ${n}.service could not be found.`), 4
      return c.out(`\x1b[1;32m●\x1b[0m ${n}.service - ${units[n]}\n     Loaded: loaded (/lib/systemd/system/${n}.service; enabled; preset: enabled)\n     Active: \x1b[1;32mactive (running)\x1b[0m since ${at}\n\nWarning: some journal files were not opened due to insufficient permissions.`)
    }
    if (verb === 'is-active') return c.out(units[unit?.replace(/\.service$/, '')] ? 'active' : 'inactive')
    c.out('  UNIT            LOAD   ACTIVE SUB     DESCRIPTION')
    for (const [n, d] of Object.entries(units).sort()) c.out(`  ${(n + '.service').padEnd(15)} loaded active running ${d}`)
  },
  service: (c) => (c.args[1] === 'status' ? c.sh.exec(['systemctl', 'status', c.args[0]], c.fds) : (c.err(`${c.args[0] ?? 'service'}: Access denied`), 4)),
  journalctl: (c) => c.err('Hint: You are currently not seeing messages from other users and the system.\n      Users in groups \'adm\', \'systemd-journal\' can see all messages.\n      Pass -q to turn off this notice.\n-- No entries --'),
  async nohup(c) {
    if (!c.args.length) throw new CmdError('missing operand', 125)
    if (!c.tty) return c.sh.exec(c.args, c.fds)
    c.err("nohup: ignoring input and appending output to 'nohup.out'")
    const text = await c.sh.capture(c.args.map((a) => `'${a.replace(/'/g, "'\\''")}'`).join(' '), { ...c.fds, feed: { text: '' } })
    c.sh.vfs.write(c.sh.path('nohup.out'), text, { append: true })
  },
  async timeout(c) {
    const args = [...c.args]
    while (/^-/.test(args[0] ?? '')) if (/^-[sk]$/.test(args.shift()!)) args.shift()
    const m = /^(\d*\.?\d+)([smhd]?)$/.exec(args.shift() ?? '')
    if (!m || !args.length) throw new CmdError("missing operand\nTry 'timeout --help' for more information.", 125)
    const ms = Number(m[1]) * { '': 1, s: 1, m: 60, h: 3600, d: 86400 }[m[2]]! * 1000
    const kid = c.sh.fork()
    const job = kid.exec(args, c.fds).catch((e) => {
      if (e instanceof Signal) return e.n
      throw e
    })
    let done = false
    void job.finally(() => (done = true))
    for (let left = ms; !done; left -= 50) {
      if (left <= 0) {
        kid.killed = 15
        await job
        return 124
      }
      await c.io.sleep(50)
    }
    return job
  },
  nice: (c) => {
    const a = c.args[0] === '-n' ? c.args.slice(2) : c.args.filter((x, i) => i || !x.startsWith('-'))
    return a.length ? c.sh.exec(a, c.fds) : c.out('0')
  },
  renice: (c) => (c.err(`renice: failed to set priority for ${c.args[c.args.length - 1] ?? ''} (process ID): Permission denied`), 1),
  async crontab(c) {
    const f = CRON(c)
    const { vfs } = c.sh
    const now = () => (vfs.stat(f) ? c.sh.vfs.read(f) : null)
    const a = c.args[0]
    if (a === '-l') return now() === null ? (c.err(`no crontab for ${c.sh.opts.user}`), 1) : c.io.write(now()!)
    if (a === '-r') return now() === null ? (c.err(`no crontab for ${c.sh.opts.user}`), 1) : vfs.remove(f)
    if (a === '-e') {
      const old = now()
      if (old === null) {
        c.err(`no crontab for ${c.sh.opts.user} - using an empty one`)
        vfs.write(f, '# m h  dom mon dow   command\n', { mode: 0o600 })
      }
      const code = await c.sh.exec([c.sh.env.VISUAL ?? c.sh.env.EDITOR ?? 'nano', f], c.fds)
      if (code) return code
      const text = now() ?? ''
      const bad = text.split('\n').findIndex((l) => l.trim() && !/^\s*(#|\w+\s*=|@(reboot|hourly|daily|weekly|monthly|yearly)\s+\S|([\d*,/-]+\s+){5}\S)/.test(l))
      if (bad >= 0) {
        c.err(`"/tmp/crontab.edit/crontab":${bad + 1}: bad minute\nerrors in crontab file, can't install.`)
        if (old === null) vfs.remove(f)
        else vfs.write(f, old)
        return 1
      }
      if (text === old || (old === null && text === '# m h  dom mon dow   command\n')) {
        if (old === null) vfs.remove(f)
        return c.err('No modification made')
      }
      return c.err('crontab: installing new crontab')
    }
    if (a && !a.startsWith('-')) return vfs.write(f, vfs.read(c.sh.path(a)), { mode: 0o600 })
    if (!a || a === '-') return vfs.write(f, c.stdin, { mode: 0o600 })
    return c.err(`crontab: invalid option -- '${a.slice(1)}'\ncrontab: usage error: unrecognized option\nusage:\tcrontab [ -u user ] file\n\tcrontab [ -u user ] { -e | -l | -r }`), 1
  },
  passwd(c) {
    if (c.args[0] && c.args[0] !== c.sh.opts.user && !root(c)) return c.err(`passwd: You may not view or modify password information for ${c.args[0]}.`), 1
    c.err('passwd: Authentication token manipulation error\npasswd: password unchanged')
    return 10
  },
  chsh: (c) => (c.err('chsh: Permission denied'), 1),
  tty: (c) => c.out('/dev/pts/3'),
  stty: (c) => (c.args[0] === 'size' ? c.out(`${c.term?.rows ?? 24} ${c.sh.env.COLUMNS ?? 80}`) : c.args.length ? undefined : c.out('speed 38400 baud; line = 0;\n-brkint -imaxbel iutf8')),
  lsof(c) {
    c.out(`COMMAND   PID ${padEnd('USER', Math.max(5, c.sh.opts.user.length))}   FD   TYPE DEVICE SIZE/OFF    NODE NAME\nbash    ${SHELL_PID} ${c.sh.opts.user}  cwd    DIR   0,47     4096 1310720 ${c.sh.cwd}\nbash    ${SHELL_PID} ${c.sh.opts.user}    0u   CHR  136,3      0t0       6 /dev/pts/3`)
  },
  vmstat(c) {
    const m = box(c).mem
    c.out(`procs -----------memory---------- ---swap-- -----io---- -system-- ------cpu-----\n r  b   swpd   free   buff  cache   si   so    bi    bo   in   cs us sy id wa st\n 1  0      0 ${pad(m[2], 6, ' ')}  88120 ${pad(m[4], 6, ' ')}    0    0     3    11   62  118  1  1 98  0  0`)
  },
  async sudo(c) {
    const args = [...c.args]
    while (/^-/.test(args[0] ?? '')) if (/^-[ug]$/.test(args.shift()!)) args.shift()
    if (!c.args.length || (root(c) && !args.length)) {
      c.err('usage: sudo -h | -K | -k | -V\nusage: sudo [-u user] [VAR=value] [command [arg ...]]')
      return 1
    }
    if (root(c)) return c.sh.exec(args, c.fds)
    c.err(`${c.sh.opts.user} is not in the sudoers file.  This incident will be reported.`)
    return 1
  },
  su(c) {
    if (root(c)) {
      const who = c.args.filter((a) => !a.startsWith('-'))[0]
      if (who && who !== 'root') return c.err(`su: user ${who} does not exist`), 1
      return
    }
    c.err('su: Authentication failure')
    return 1
  },
  apt,
  'apt-get': apt,
  'apt-cache': apt,
  dpkg(c) {
    if (c.args[0] === '-l' || c.args[0] === '--list') {
      c.out('Desired=Unknown/Install/Remove/Purge/Hold\n||/ Name                 Version      Architecture Description\n+++-====================-============-============-=================')
      return INSTALLED.filter((n) => !c.args[1] || n === c.args[1]).forEach((n) => c.out(`ii  ${n.padEnd(20)} 12           amd64`))
    }
    if (c.args[0] === '-i') return c.err('dpkg: error: requested operation requires superuser privilege'), 2
    if (c.args[0] === '-S') {
      const n = (c.args[1] ?? '').split('/').pop()!
      return c.sh.has(n) ? c.out(`${INSTALLED.includes(n) ? n : 'coreutils'}: /usr/bin/${n}`) : (c.err(`dpkg-query: no path found matching pattern ${c.args[1]}`), 1)
    }
    c.err('dpkg: error: need an action option')
    return 2
  },
  ...Object.fromEntries(['reboot', 'shutdown', 'poweroff', 'halt'].map((n) => [n, (c: Ctx) => {
    // 主机的去留只能由处置终端决定
    c.err(root(c) ? `${n}: 课堂会话未结束` : `${n}: Operation not permitted`)
    return 1
  }])),
  getent(c) {
    const [db, key] = c.args
    const f = { passwd: '/etc/passwd', group: '/etc/group', hosts: '/etc/hosts' }[db ?? '']
    if (!f) return c.err(`Unknown database: ${db ?? ''}`), 1
    let text = ''
    try {
      text = c.sh.vfs.read(f)
    } catch (e) {
      return c.err(`getent: ${msg(e)}`), 2
    }
    const hit = text.trim().split('\n').filter((l) => !key || l.split(/[:\s]+/).includes(key))
    hit.forEach((l) => c.out(l))
    return hit.length ? 0 : 2
  },
  lsb_release: (c) => c.out(box(c).bash.startsWith('4') ? 'Distributor ID:\tDebian\nDescription:\tDebian GNU/Linux 6.0.10 (squeeze)\nRelease:\t6.0.10\nCodename:\tsqueeze' : 'Distributor ID:\tDebian\nDescription:\tDebian GNU/Linux 12 (bookworm)\nRelease:\t12\nCodename:\tbookworm'),
})

function slay(c: Ctx, name: string) {
  let sig = 15
  const names: string[] = []
  for (const a of c.args) {
    if (/^-(\d+|[A-Z]\w*)$/.test(a)) sig = signalNo(a.slice(1))
    else if (!a.startsWith('-')) names.push(a)
  }
  let code = 1
  for (const n of names) {
    const hit = match(c, n, c.args.includes('-f') ? 'full' : name === 'killall' ? 'exact' : 'name')
    if (!hit.length && name === 'killall') c.err(`${n}: no process found`)
    for (const p of hit) {
      const why = sendSignal(c, String(p.pid), sig)
      if (why) c.err(name === 'pkill' ? `pkill: killing pid ${p.pid} failed: Operation not permitted` : `${n}${why.replace(' - ', ': ')}`)
      else code = 0
    }
  }
  return code
}
