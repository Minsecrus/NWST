import { clockOf } from '@/world/time'

/** 对外的服务，顺序按用的人多少 */
export const SERVICES = ['无线网络 NWST-WLAN', '学生公寓有线', '统一身份认证', '教务系统', '蓝鲸教学网', '邮箱', '图书馆检索与预约', '“一〇八”算力平台', '南梧大模型', 'VPN'] as const
export type Service = (typeof SERVICES)[number]
export interface Event {
  from: string
  to: string
  service: Service
  state: '中断' | '变慢' | '部分异常'
  text: string
}
/** 已经发生的。按时间出现，新的在前 */
export const EVENTS: Event[] = [
  { from: '2026-09-24 12:02', to: '2026-09-24 12:19', service: '“一〇八”算力平台', state: '中断', text: '登录节点内存耗尽后重启。有人在登录节点上直接跑了训练，已单独联系。排队和运行中的作业不受影响。' },
  { from: '2026-09-23 09:12', to: '2026-09-23 09:41', service: '无线网络 NWST-WLAN', state: '部分异常', text: '第三教学楼 B 座二层两个 AP 掉线。交换机电源插头被清洁车碰松，已插紧并加了卡扣。' },
  { from: '2026-09-22 13:20', to: '2026-09-22 13:52', service: '邮箱', state: '变慢', text: '收信延迟最多二十分钟。队列里堆了一封发给全校的带 40 MB 附件的邮件，已改成链接。' },
  { from: '2026-09-21 07:58', to: '2026-09-21 08:26', service: '教务系统', state: '变慢', text: '周一早上看课表的人集中，页面打开超过 5 秒。已临时加了一台应用服务器。' },
  { from: '2026-09-19 23:10', to: '2026-09-20 00:40', service: '学生公寓有线', state: '部分异常', text: '东区 6 号楼三至五层，自带路由器接错网口。' },
  { from: '2026-09-18 20:00', to: '2026-09-18 21:12', service: '教务系统', state: '变慢', text: '通识选修课补退选集中提交，部分操作没有完成。教务处已延长补退选时间。' },
  { from: '2026-09-13 21:55', to: '2026-09-13 22:35', service: '蓝鲸教学网', state: '变慢', text: '程序设计作业截止前一小时，评测排队四十分钟。' },
  { from: '2026-09-07 07:40', to: '2026-09-07 08:05', service: '无线网络 NWST-WLAN', state: '变慢', text: '第一天上课，二教一楼两百多人同时登录，认证排队。' },
]
export const PLANS: { from: string; to: string; service: string; text: string }[] = [
  { from: '2026-09-27 02:00', to: '2026-09-27 04:00', service: '邮箱', text: '更换磁盘，收发中断，来信恢复后补投。' },
  { from: '2026-10-03 00:00', to: '2026-10-03 06:00', service: '全校有线、无线', text: '核心设备升级，中断两到三次，每次不超过 20 分钟。' },
  { from: '2026-10-08 02:00', to: '2026-10-08 02:30', service: '邮箱', text: '统一切换本批次的邮箱前缀。' },
  { from: '2026-10-11 05:00', to: '2026-10-11 07:00', service: '无线网络 NWST-WLAN', text: '无线控制器升级，各楼依次重启，每栋约 5 分钟。' },
]
export const nowOf = (service: Service, clock: number) => EVENTS.find((e) => e.service === service && clockOf(e.from) <= clock && clockOf(e.to) > clock)
