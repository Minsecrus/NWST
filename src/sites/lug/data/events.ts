import { clockOf } from '@/world/time'

export interface Event {
  slug: string
  title: string
  /** 起止，'2026-09-23 19:00' */
  from: string
  to: string
  place: string
  body: string
  /** 能说一声要来的。报名框里要不要问带什么 */
  join?: 'seat' | 'none'
}
const MEET = '东图三楼活动室'

export const EVENTS: Event[] = [
  { slug: '0909', title: '周三小聚：开学第一次', from: '2026-09-09 19:00', to: '2026-09-09 21:30', place: MEET, body: '来了 26 个人，凳子不够，后来的坐在机箱上。\n\n讲了协会都有哪些东西、谁在管，然后轮流说自己为什么来。说得最多的理由是“室友拉我来的”。' },
  { slug: '0916', title: '周三小聚：vim 半小时', from: '2026-09-16 19:00', to: '2026-09-16 21:30', place: MEET, body: '来了 19 个人。毕然讲怎么进去、怎么改、怎么出来，讲到“怎么出来”的时候大家都在记笔记。\n\n九点以后修了两台电脑，一台清灰，一台其实只是没插电。' },
  { slug: '0919', title: '软件自由日装机', from: '2026-09-19 10:00', to: '2026-09-19 16:30', place: '一教门口', body: '经手 34 台，记录在[公告](/news/20260919)里。' },
  { slug: '0923', title: '周三小聚：拆一台 2012 年的服务器', from: '2026-09-23 19:00', to: '2026-09-23 21:30', place: MEET, join: 'seat', body: '网信中心淘汰了一台 2U，归我们了。把它拆开，看看里面每块板子是干什么的，然后试着装回去。\n\n上次拆的那台装回去以后多出来三颗螺丝，至今运行正常。\n\n不用会 Linux。有十字螺丝刀的带一把，我们只有两把，其中一把已经滑丝了。' },
  { slug: '0930', title: '周三小聚：修电脑专场', from: '2026-09-30 19:00', to: '2026-09-30 21:30', place: MEET, join: 'seat', body: '国庆回家之前，把电脑带来看看。清灰、换硅脂、重装系统都行，修好不保证。\n\n先把资料备份到别的地方。' },
  { slug: '1011', title: 'Linux 101（一）：终端、文件、权限', from: '2026-10-11 14:30', to: '2026-10-11 16:30', place: '一教 1201', join: 'seat', body: '对应讲义的[前四节](/101)。带电脑，充满电，1201 能用的插座只有靠墙那一排。' },
  { slug: '1014', title: '周三小聚：键盘能换什么', from: '2026-10-14 19:00', to: '2026-10-14 21:30', place: MEET, join: 'seat', body: '有人要带六把键盘来。可以试，不要在别人说话的时候试青轴。' },
  { slug: '1017', title: '装机日', from: '2026-10-17 10:00', to: '2026-10-17 16:00', place: '一教门口', join: 'seat', body: '九月没装成的三台，欢迎再来。\n\n来之前先看[装双系统之前](/wiki/bitlocker)，把恢复密钥抄在纸上，资料备份好。' },
  { slug: '1018', title: 'Linux 101（二）：管道、文本处理、写第一个脚本', from: '2026-10-18 14:30', to: '2026-10-18 16:30', place: '一教 1201', join: 'seat', body: '对应[管道与 grep](/101/pipes)。' },
  { slug: '1025', title: 'Linux 101（三）：git', from: '2026-10-25 14:30', to: '2026-10-25 16:30', place: '一教 1201', join: 'seat', body: '以及怎么从 git 里活着出来。对应 [git，以及删不掉的东西](/101/git)。' },
  { slug: 'ctf', title: '信息安全赛', from: '2026-10-31 12:00', to: '2026-11-07 12:00', place: '线上', body: '一周，一队最多三个人，大一能参加。没做过的先拿[去年的题](git.lug.nwst.edu.cn/nwlug/ctf-2025)试试手，签到题人人会做。\n\n现在就可以找队友。还在征题，写好描述和解法，周三带过来。' },
  { slug: '1101', title: 'Linux 101（四）：ssh、服务器', from: '2026-11-01 14:30', to: '2026-11-01 16:30', place: '一教 1201', join: 'seat', body: '把作业跑在别人的机器上。对应 [ssh](/101/ssh)。' },
  { slug: '1115', title: '全员大会', from: '2026-11-15 19:00', to: '2026-11-15 21:00', place: MEET, join: 'seat', body: '选下一届，过一遍账，表决几件事。谁都能来听，会员能投票，也能被投票。\n\n提案在[这里](/members)，可以先投。' },
]
export const eventOf = (slug: string) => EVENTS.find((e) => e.slug === slug)
export const startOf = (e: Event) => clockOf(e.from)
export const endOf = (e: Event) => clockOf(e.to)

export interface Team {
  id: string
  name: string
  people: string[]
  want: string
  /** 队长什么脾气：看重什么词，收到申请怎么回 */
  care: RegExp
  yes: string
  no: string
  at: string
}
/** 信安赛找队友。会里已经有的几队 */
export const TEAMS: Team[] = [
  { id: 'yiba', name: '一把梭', people: ['nieyu', 'fengyl'], want: '缺一个会看二进制的，或者愿意现学的。我们俩都只会网页题。', care: /二进制|汇编|反汇编|gdb|逆向|c 语言|学|lc-?3/i, yes: '来！周三小聚见，先一起把去年的“他说他删掉了”做一遍。', no: '谢谢，我们想先找个能看汇编的。愿意现学也算，你要是愿意就再说一声。', at: '2026-09-08 21:30' },
  { id: 'qiandao', name: '只做签到题', people: ['jiayifan', 'zhujh'], want: '两个大一，会一点 C。目标是做出两道题。谁都行，能一起熬夜就好。', care: /./, yes: '欢迎！我们建了个群，晚上拉你', no: '', at: '2026-09-14 19:12' },
  { id: 'shenye', name: '深夜食堂', people: ['xuanyi'], want: '晚上十二点以后最清醒的人。题型不限。', care: /晚|夜|熬|睡|困|凌晨/, yes: '看你发消息的时间就知道是自己人，来！', no: '我们都是半夜活动的，你作息太好了会很痛苦……要是真能熬，再来找我', at: '2026-09-16 01:48' },
  { id: 'cuowei', name: '差一位', people: ['tankx', 'chean', 'huazimo'], want: '满了。', care: /$^/, yes: '', no: '', at: '2026-09-18 22:40' },
]
/** 我建了队以后会来问的人 */
export const ASKERS: [who: string, text: string, wait: number][] = [
  ['yuwb', '数院的，不会写代码，但是会推公式。密码学那种题我可以试试。', 140],
  ['bailu', '去年自己打的，签到题加日志题。今年想找队，不想再一个人对着屏幕了。', 420],
  ['dingyt', '可以加入吗？我只会一点 Python，但是周末都有空。', 900],
]

/** 全员大会的提案，会员能先投 */
export interface Motion {
  id: string
  title: string
  by: string
  body: string
  options: string[]
  /** 已经投了的 */
  votes: number[]
}
export const MOTIONS: Motion[] = [
  { id: 'board', title: '白板摔了一个角，要不要换', by: 'jane', body: '换一块 1.8 米的 640 元，账上现在有 1912 元。不换的话，那个角可以贴贴纸挡住。', options: ['换', '不换，贴贴纸'], votes: [9, 14] },
  { id: 'fan', title: '活动室电风扇归谁修', by: 'youjia', body: '去年记了三次账都写“已修”，其实没有人修。要么定一个人，要么承认它坏了。', options: ['定一个人', '承认它坏了'], votes: [6, 17] },
  { id: 'mirror', title: '镜像站停掉三个没有人用的源', by: 'zhuangx', body: 'termux、videolan-ftp、freebsd-pkg，过去半年平均每天不到 5 次请求，一共占 1.9T。停之前会在首页挂三个月通知。', options: ['停', '留着'], votes: [12, 8] },
]
