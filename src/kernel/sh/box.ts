// 每台机器自己的底细：内核、内存、磁盘、网卡、常驻进程。命令只从这里取，不写死是哪一台。
export interface Proc {
  pid: number
  user: string
  cmd: string
  stat?: string
  /** 启动日期，如 Sep03 */
  start: string
  time?: string
  rss: number
  vsz: number
}
export interface Box {
  release: string
  version: string
  /** apt、dpkg、gcc 报的版本 */
  bash: string
  gcc: string
  apt: string
  /** 开机时间 */
  boot: string
  load: string
  cpu: string
  cpus: number
  /** 总量、已用、空闲、共享、缓存、可用，单位 KiB */
  mem: number[]
  /** 设备 总量 已用 可用 挂载点 类型，单位 KiB */
  disks: [string, number, number, number, string, string][]
  /** 除自己以外登录着的人：用户 终端 来自 登录时间 在干什么 */
  logins: [string, string, string, string, string][]
  /** ps 里看得到的别人的进程 */
  procs: Proc[]
  dev: string
  ip: string
  bits: number
  mac: string
  gw: string
}

export const FREESHELL: Box = {
  release: '6.1.0-39-amd64', version: '#1 SMP PREEMPT_DYNAMIC Debian 6.1.148-1 (2026-08-26)',
  bash: '5.2.15(1)-release (x86_64-pc-linux-gnu)', gcc: '(Debian 12.2.0-14+deb12u1) 12.2.0', apt: '2.6.1',
  boot: '2026-08-28T03:12:00+08:00', load: '0.21, 0.17, 0.11', cpu: 'AMD EPYC 7282 16-Core Processor', cpus: 2,
  mem: [2031616, 612340, 731204, 2184, 688072, 1258912],
  disks: [['/dev/vda1', 41152812, 17904388, 21129056, '/', 'ext4'], ['tmpfs', 1015820, 0, 1015820, '/dev/shm', 'tmpfs'], ['nfs01:/freeshell/home', 524288000, 301726720, 222561280, '/home', 'nfs4']],
  logins: [
    ['shiyu', 'pts/0', '10.36.12.80', '2026-09-20 21:14', 'tmux attach -t ops'], ['lumian', 'pts/1', '10.16.7.33', '2026-09-20 23:40', 'vim report.tex'], ['zhuangx', 'pts/2', '10.33.90.4', '2026-09-21 08:52', '-bash'],
    ['tzh', 'pts/4', '10.35.20.117', '2026-09-21 09:03', './a.out'], ['qsy233', 'pts/5', '10.17.41.9', '2026-09-21 09:20', 'less main.c'],
  ],
  procs: [],
  dev: 'ens18', ip: '10.1.8.6', bits: 24, mac: '52:54:00:8b:1f:06', gw: '10.1.8.1',
}

/** 地下那台 2010 年的机器，9 月 3 日凌晨被唤醒 */
export const B4: Box = {
  release: '2.6.32-5-amd64', version: '#1 SMP Fri May 10 08:43:19 UTC 2013',
  bash: '4.1.5(1)-release (x86_64-pc-linux-gnu)', gcc: '(Debian 4.4.5-8) 4.4.5', apt: '0.8.10.3',
  boot: '2026-09-03T02:09:00+08:00', load: '1.02, 1.00, 1.00', cpu: 'Intel(R) Xeon(R) CPU           E5504  @ 2.00GHz', cpus: 4,
  mem: [6123520, 402116, 5338204, 128, 383200, 5601100],
  disks: [['/dev/sda1', 19223252, 2961844, 15284936, '/', 'ext3'], ['tmpfs', 3061760, 0, 3061760, '/dev/shm', 'tmpfs'], ['/dev/sda3', 211382368, 38402216, 162242544, '/srv', 'ext3']],
  logins: [],
  procs: [
    { pid: 1, user: 'root', cmd: 'init [2]', start: 'Sep03', time: '0:02', rss: 820, vsz: 8396 },
    { pid: 947, user: 'root', cmd: '/usr/sbin/rsyslogd -c4', stat: 'Sl', start: 'Sep03', time: '0:09', rss: 1640, vsz: 54296 },
    { pid: 1012, user: 'root', cmd: '/usr/sbin/sshd -p 4102', start: 'Sep03', rss: 1196, vsz: 49168 },
    { pid: 1044, user: 'root', cmd: '/opt/d04/ir_counter --tty /dev/ttyS0', start: 'Sep03', time: '1:51', rss: 1024, vsz: 11300 },
    { pid: 1101, user: 'root', cmd: '/opt/d04/r3_watch --hold --call cy_ops', start: 'Sep03', time: '4:26', rss: 2212, vsz: 20184 },
    { pid: 1108, user: 'root', cmd: '/opt/d04/enroll_d --round 1', start: 'Sep03', time: '2:03', rss: 3108, vsz: 24440 },
    { pid: 1187, user: 'svc_teach_old', cmd: '/opt/d04/b4_exportd --peer legacy-mid-02 /srv/b4', start: 'Sep03', time: '0:41', rss: 2760, vsz: 23012 },
  ],
  dev: 'eth0', ip: '10.4.0.2', bits: 24, mac: '00:1b:21:4a:0e:02', gw: '10.4.0.1',
}
