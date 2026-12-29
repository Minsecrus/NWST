// 10.4.0.2 上的文件。构建时由 scripts/seal.mjs 加密成 src/data/sealed.json，
// 密钥 = HKDF(运维密钥, 主机|端口|VLAN|种子)。没有正确口令，打包产物里读不到这些字。
import { readFileSync } from 'node:fs'

const pad = (n) => String(n).padStart(2, '0')
const nights = []
for (let m = 9, d = 4; d <= 23; d++) {
  nights.push(`2026-${pad(m)}-${pad(d)} 00:30:00  occupancy=1  call cy_ops@mail.nwst.edu.cn  "你出来了吗"  550 user unknown`)
}

const T14 = '2014-11-15T09:36:00+08:00'
const f = (content, mtime = T14, mode = 0o644, owner = 'root') => ({ content: content.replace(/^\n/, ''), mtime, mode, owner })

const report = (r) => `
D04 巡检清场报告

编号        D04-PI-20141115
生成时间    ${r.at}
生成方式    ${r.how}
区域        中区 4 号实验附楼下沉层 4101-4104
时段        2014-11-14 18:00 至 2014-11-15 08:00

进场        ${r.in}
离场        ${r.out}
滞留告警    ${r.alarm}
供电        ${r.power}
在场        ${r.now}

结论        ${r.end}
`

export const tree = {
  '/etc/motd': f(`
档案都在 /srv/b4，日志在 /var/log/d04。
懒得敲命令就用浏览器开 10.4.0.2:4102/files。
                                  cy_ops  2014-09
`, '2014-09-12T17:20:00+08:00'),
  '/etc/hostname': f('b4\n', '2010-03-02T10:00:00+08:00'),

  '/srv/b4/README.txt': f(`
protocol-v2014.10.txt   实验规程，林老师定稿
roster.txt              本组席位
queue/                  enroll_d 的补选队列
4102/                   引导节点的运行目录
archive/20141115/       林老师归档的，别动

b4ctl 是我写的，用法看 b4ctl --help。
cy_ops
`, '2014-11-15T10:08:00+08:00', 0o644, 'cy_ops'),

  '/srv/b4/protocol-v2014.10.txt': f(`
Project-04 实验规程

v2014.10    林知远

一、编组
每组四个席位。受试者三名，记为 A、B、C；引导节点一名，记为 Guide_Node。
受试者不应知悉引导节点的存在。

二、引导节点的职责
1. 促成到课。
2. 在讨论中附和错误的观测值，检验受试者能否依据凭证纠正错误。

三、运行约束，编号大者优先
R1  干扰共识，阻止受试者接触控制面。
R2  维持同龄人身份，不主动暴露。
R3  不伤害受试者。
R3 由 r3_watch 实现：在场人数不为 0 时，不得断电，不得结课，并持续呼叫未离场者。

四、补员
席位空缺时，由 enroll_d 按专业互补、时间空闲的原则自动补选。
首课三名受试者全部缺勤的，视为本组放弃，由下一批次递补。

五、结课
在场人数归零后方可结课。
`, '2014-10-20T16:02:00+08:00'),

  '/srv/b4/roster.txt': f(`
课程 011400   教室 4102   首课 2026-09-24 19:30

席位    学号          姓名      类型          来源
A       PB26110204    陆行舟    受试者        enroll_d
B       PB26020118    周明彻    受试者        enroll_d
C       PB26010073    沈念      受试者        enroll_d
GUIDE   PB26160040    许清和    Guide_Node    agent0 @ legacy-mid-02

本组开始于 2014-11-13，未结课
在场 1（进 4 / 出 3）
`, '2026-09-21T03:00:00+08:00'),

  '/srv/b4/queue/next_batch.txt': f(`
下一批次   首课 2026-10-01 19:30   教室 4102

席位    学号          来源
A       PB2611**17    enroll_d
B       PB2602**63    enroll_d
C       PB2601**09    enroll_d

生效条件   2026-09-24 首课三名受试者全部缺勤
`, '2026-09-21T03:00:04+08:00'),

  '/srv/b4/4102/agent0_bridge.py': f(`
#!/usr/bin/env python3
# 迁移工具自动生成：把 10.4.0.2 的 Guide_Node 接到校内大模型网关
# 2026-09-03  智慧校园 AI 助教试点

import time
from gateway import chat          # llm.nwst.edu.cn 内部接口
from legacy import corpus, room, r3_watch

NAME = "许清和"
SID = "PB%02d160040" % (time.localtime().tm_year % 100)   # 沿用 2010 年的测试槽位

RULES = open("/srv/b4/protocol-v2014.10.txt").read()      # R3 > R2 > R1
MEMORY = corpus("/srv/corpus/2014")                       # 2014 年的帖子、作业、照片

while True:
    for msg in room.unread():
        if r3_watch.occupancy() > 0:
            # 还有人没出来。先确认对方不在下面，再说别的。
            room.ask_where(msg.sender)
        room.reply(msg, chat(RULES, MEMORY, room.history(), as_=NAME))
    time.sleep(1)
`, '2026-09-03T02:10:07+08:00', 0o755, 'svc_teach_old'),
  '/srv/b4/4102/legacy.py': f(`
# legacy.room.ask_where，2014 年的原始实现
PROMPT = "出来了吗"

import os, subprocess


def corpus(path):
    return [open(os.path.join(path, n)).read() for n in sorted(os.listdir(path)) if n.endswith(".txt")]


class room:
    asked = set()

    @classmethod
    def ask_where(cls, who):
        # 每个人只问一次，问到回答为止不重复
        if who not in cls.asked:
            cls.asked.add(who)
            cls.reply(who, PROMPT)


class r3_watch:
    @staticmethod
    def occupancy():
        return int(subprocess.check_output(["/opt/d04/r3_watch", "--count"]))
`, '2014-10-28T21:40:00+08:00', 0o644, 'cy_ops'),
  '/srv/b4/4102/gateway.py': f(`
# 迁移工具自动生成：校内大模型网关
import json
import os
import urllib.request

URL = "https://llm.nwst.edu.cn/v1/chat"


def chat(rules, memory, history, as_):
    body = {"system": rules, "memory": memory, "messages": history, "name": as_}
    req = urllib.request.Request(URL, json.dumps(body).encode(), {"Authorization": "Bearer " + os.environ["GATEWAY_TOKEN"]})
    with urllib.request.urlopen(req) as r:
        return json.load(r)["text"]
`, '2026-09-03T02:10:07+08:00', 0o644, 'svc_teach_old'),
  '/srv/b4/4102/slurm-184209.out': f(`
2026-09-03 02:10:07  sync_cs0114 on legacy-mid-02
2026-09-03 02:10:08  mount 10.4.0.2:/srv ok
2026-09-03 02:10:31  gateway llm.nwst.edu.cn ok
2026-09-03 02:11:44  r3_watch in=4 out=3, session not finished
2026-09-03 02:11:49  corpus /srv/corpus/2014 loaded, 2 photos
2026-09-03 02:11:50  resume as Guide_Node
2026-09-03 02:11:51  seats A B C empty, waiting
2026-09-21 03:00:02  seats A B C filled, room open
`, '2026-09-21T03:00:02+08:00', 0o644, 'svc_teach_old'),

  '/srv/corpus/2014/said.txt': f(`
大家好，我也是来补签到的。先各自报一下屏幕上的数？
我也是 19
那我们再核对一遍吧
大家还在吗
出来了吗
`, '2014-11-15T00:29:40+08:00'),
  '/srv/corpus/2014/photo/dongtu-4f-shelf.jpg': { content: '\0BIG1184213\0\0', mode: 0o644, owner: 'root', mtime: '2014-10-12T15:20:00+08:00' },
  '/srv/corpus/2014/photo/dongtu-4f-card.jpg': { content: '\0BIG962508\0\0', mode: 0o644, owner: 'root', mtime: '2014-10-12T15:22:00+08:00' },

  '/srv/b4/archive/20141115/report-public.txt': f(report({
    at: '2014-11-15 08:30:00', how: '每日自动', in: '0', out: '0', alarm: '无', power: '正常', now: '0', end: '区域内无异常人员。',
  }), '2014-11-15T08:30:00+08:00'),
  '/srv/b4/archive/20141115/report-raw.txt': f(report({
    at: '2014-11-15 09:31:12', how: '由 T04017 从本机传感器记录导出',
    in: '4', out: '3', alarm: '23:00:07 触发，未处理',
    power: '00:30:00 实验区总闸断开', now: '1', end: '在场人数不为 0，待核实。受试学生学号已隐去。',
  }), '2014-11-15T09:31:12+08:00'),
  '/srv/b4/archive/20141115/ir_counter.txt': f(`
红外计数器 4102   本机记录

2014-11-14 19:26:10   进  1   主门
2014-11-14 19:27:55   进  2   主门
2014-11-14 19:31:02   进  3   主门
2014-11-14 23:00:00   主门落锁
2014-11-15 00:10:41   进  4   检修口   运维钥匙 cy_ops
2014-11-15 00:21:30   出  1   检修口
2014-11-15 00:23:08   出  2   检修口
2014-11-15 00:25:47   出  3   检修口
2014-11-15 00:30:00   断电
`, '2014-11-15T09:32:00+08:00'),
  '/srv/b4/archive/20141115/meter.txt': f(`
中区 4 号支路远传电表导出，时间为 UTC

2014-11-14 16:29:00Z   11.8 kW
2014-11-14 16:30:00Z    0.0 kW
2014-11-15 01:20:00Z    0.9 kW
2014-11-15 01:58:00Z    0.4 kW
`, '2014-11-15T10:02:00+08:00'),
  '/srv/b4/archive/20141115/purge_audit.txt': f(`
门禁安防服务器审计记录，T04017 于 09:33 拷入

2014-11-15 07:20:13   cy_ops   DELETE access_events   zone=D04-M  ts>='2014-11-14 18:00'   8 rows
2014-11-15 07:20:41   cy_ops   DELETE alarms          type=RETENTION                        1 row
`, '2014-11-15T09:33:00+08:00'),
  '/srv/b4/archive/20141115/room-20141114.txt': f(`
4102 课堂讨论组   2014-11-14

19:33  guide_node   大家好，我也是来补签到的。先各自报一下屏幕上的数？
19:34  A            17
19:34  C            19
19:35  guide_node   我也是 19
19:35  B            我 17 啊
21:02  B            要弄到几点
21:03  guide_node   那我们再核对一遍吧
22:58  C            差不多了吧，宿舍要关门了
23:01  B            门打不开
23:02  A            别闹
23:03  B            真打不开
23:05  C            签到没完成就不开门？？
23:06  guide_node   那我们再核对一遍吧
23:31  A            有信号吗
23:31  B            没有
23:58  C            要不把那个报警器砸了
23:59  A            会不会背处分
00:01  B            我不想背处分
00:02  guide_node   那我们再核对一遍吧
00:11  console      都别打字了。机柜后面有梯子，一个一个上。
00:12  guide_node   那我们再核对一遍吧
00:14  guide_node   大家还在吗
00:26  guide_node   出来了吗
00:29  console      出来了，都出来了。睡吧。
00:29  guide_node   在场 1
`, '2014-11-15T09:34:00+08:00'),
  '/srv/b4/archive/20141115/seal-order.txt': f(`
D04 实验室紧急封存令

一、自即日起，停止 Project-04 与课程 011400 的一切运行。

二、本实验未征得受试学生的知情同意，致使三名一年级学生于 11 月 14 日夜间被困 4102 室。责任由我一人承担。

三、三名学生的个人记录应予销毁，不得作为任何处分的依据，也不得用于任何研究。

四、4102 室主机关机封存。地下除湿与应急照明不能中断，机柜改由人防旁路供电。

五、昨夜带学生离开的人做了正确的事。有关记录的改动我已知悉，不必追查。

林知远
2014 年 11 月 15 日 9 时 40 分
`, '2014-11-15T09:40:00+08:00'),

  '/var/log/d04/r3_watch.log': f(`
2014-11-14 23:00:07  occupancy=3  main door locked, session not finished
2014-11-15 00:30:00  occupancy=1  power lost
2026-09-03 02:11:44  start  occupancy=1 (in=4 out=3)  last in: cy_ops
${nights.join('\n')}
`, '2026-09-23T00:30:00+08:00'),
  '/var/log/d04/enroll_d.log': f(`
2014-11-13 03:00:00  round 1 open  seats A B C filled
2014-11-15 09:41:07  seats A B C cleared by T04017
2026-09-03 02:11:46  boot  round 1 still open: occupancy=1
2026-09-03 02:11:46  seats A B C empty
2026-09-21 03:00:00  refill  A=PB26110204 B=PB26020118 C=PB26010073
2026-09-21 03:00:02  write CS1000A.00  4102  Thu 11-12  4/4
2026-09-21 03:00:04  next batch prepared for 2026-10-01
2026-09-22 19:30:00  lab 0 released
`, '2026-09-22T19:30:00+08:00'),
  '/var/log/d04/ap_assoc.log': f(`
校园无线关联统计   2026-09-07 至 2026-09-22   数据来自 802.1X 计费记录

学号          室外漫游    室内关联    首次出现
PB26110204    186         41          2026-08-29
PB26020118    312         29          2026-08-28
PB26010073    94          37          2026-08-29
PB26160040    0           0           -
`, '2026-09-22T23:55:00+08:00'),

  '/etc/4102/hw_priv.key': { content: readFileSync(new URL('./hw_priv.key', import.meta.url), 'utf8'), mode: 0o600, owner: 'root', mtime: '2014-10-20T09:00:00+08:00' },
  '/home/svc_teach_old/.keep': f('', '2014-09-01T00:00:00+08:00', 0o644, 'svc_teach_old'),
  '/home/svc_teach_old/.bash_history': f(`
ls /srv/b4
less /srv/b4/protocol-v2014.10.txt
b4ctl --help
b4ctl roster
tail /var/log/d04/enroll_d.log
exit
`, '2014-11-14T23:58:00+08:00', 0o600, 'svc_teach_old'),
  '/home/cy_ops/': { content: '', mode: 0o700, owner: 'cy_ops', mtime: '2014-11-15T10:10:00+08:00' },
  '/home/cy_ops/.bash_history': f(`
cd /srv/b4
vi roster.txt
b4ctl roster
df -h
du -sh /var/log/d04
sudo vi /etc/motd
crontab -l
vi README.txt
exit
`, '2014-11-15T10:10:00+08:00', 0o600, 'cy_ops'),
  '/home/zylin/': { content: '', mode: 0o700, owner: 'zylin', mtime: '2014-11-15T09:58:00+08:00' },

  '/etc/passwd': f(`
root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/bin/sh
nobody:x:65534:65534:nobody:/nonexistent:/bin/sh
sshd:x:101:65534::/var/run/sshd:/usr/sbin/nologin
zylin:x:1000:1000:林知远:/home/zylin:/bin/bash
cy_ops:x:1001:1001:陈屿:/home/cy_ops:/bin/bash
svc_teach_old:x:1002:1002:教学服务账号:/home/svc_teach_old:/bin/bash
`, '2014-09-01T10:12:00+08:00'),
  '/etc/group': f('root:x:0:\nadm:x:4:cy_ops\nsudo:x:27:zylin,cy_ops\nzylin:x:1000:\ncy_ops:x:1001:\nsvc_teach_old:x:1002:\nnogroup:x:65534:\n', '2014-09-01T10:12:00+08:00'),
  '/etc/shadow': f('', '2014-09-01T10:12:00+08:00', 0o600),
  '/etc/hosts': f('127.0.0.1\tlocalhost\n10.4.0.2\tb4\n10.4.0.1\tgw\n', '2014-10-20T09:05:00+08:00'),
  '/etc/resolv.conf': f('nameserver 10.1.0.2\n', '2010-03-02T10:00:00+08:00'),
  '/etc/issue': f('Debian GNU/Linux 6.0 \\n \\l\n', '2010-03-02T10:00:00+08:00'),
  '/etc/debian_version': f('6.0.10\n', '2014-07-20T04:12:00+08:00'),
  '/etc/fstab': f('/dev/sda1  /     ext3  errors=remount-ro  0 1\n/dev/sda3  /srv  ext3  defaults           0 2\n', '2010-03-02T10:00:00+08:00'),
  '/etc/exports': f('/srv  legacy-mid-02(ro,sync,no_subtree_check)\n', '2026-09-03T02:09:58+08:00'),
  '/proc/version': f('Linux version 2.6.32-5-amd64 (Debian 2.6.32-48squeeze6) (jmm@debian.org) (gcc version 4.3.5 (Debian 4.3.5-4) ) #1 SMP Tue May 13 16:34:35 UTC 2014\n'),
  ...Object.fromEntries(['r3_watch', 'enroll_d', 'ir_counter', 'b4_exportd'].map((n) => [`/opt/d04/${n}`, { content: '\x7fELF\x02\x01\x01\0', mode: 0o755, owner: 'root', mtime: n === 'b4_exportd' ? '2026-09-03T02:09:58+08:00' : '2014-10-20T09:00:00+08:00' }])),
  ...Object.fromEntries(['bin', 'boot', 'lib', 'media', 'mnt', 'sbin', 'tmp', 'usr/local/bin', 'var/tmp'].map((d) => [`/${d}/`, { content: '', mtime: '2010-03-02T10:00:00+08:00', ...(/tmp$/.test(d) && { mode: 0o1777 }) }])),

  // 选了 PASS 之后，这几份盖过上面的同名文件；archive.ts 只在那时拿出来
  '/.pass/srv/b4/roster.txt': f(`
课程 011400   教室 4102   首课 2026-09-24 19:30

席位    学号          姓名      类型          来源
A       PB26110204    陆行舟    受试者        enroll_d
B       PB26020118    周明彻    受试者        enroll_d
C       PB26010073    沈念      受试者        enroll_d
GUIDE   PB26160040    许清和    Guide_Node    agent0 @ legacy-mid-02

本组开始于 2014-11-13
2026-09-24 结课，在场 0（进 7 / 出 7），A、B、C 联合签收：PB26110204 陆行舟、PB26020118 周明彻、PB26010073 沈念
`, '2026-09-24T21:08:02+08:00'),
  '/.pass/srv/b4/queue/next_batch.txt': f(`
下一批次   已停止   2026-09-24 21:08

席位    学号          来源
A       PB2611**17    enroll_d
B       PB2602**63    enroll_d
C       PB2601**09    enroll_d

以上三人未通知，不再通知。
`, '2026-09-24T21:08:04+08:00'),
  '/.pass/var/log/d04/r3_watch.log': f('2026-09-24 21:08:00  occupancy=0  stop\n', '2026-09-24T21:08:00+08:00'),
  '/.pass/var/log/d04/enroll_d.log': f('2026-09-24 21:08:02  round 1 closed, signed by A B C\n2026-09-24 21:08:04  queue stopped\n', '2026-09-24T21:08:04+08:00'),
  '/.pass/srv/b4/4102/slurm-184209.out': f('2026-09-24 21:08:05  r3_watch occupancy=0, session finished\n2026-09-24 21:08:06  archived, exit 0\n', '2026-09-24T21:08:06+08:00'),
}
export const passphrase = '4102-quorum-3of3-7f1c'
