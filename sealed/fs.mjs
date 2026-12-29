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
`, '2014-11-12T22:10:00+08:00', 0o644, 'cy_ops'),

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
`, '2014-10-28T21:40:00+08:00', 0o644, 'cy_ops'),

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
}
export const passphrase = '4102-quorum-3of3-7f1c'
