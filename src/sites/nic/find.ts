import { textOf } from '@/sites/www/rich'
import type { Page } from '@/world/parts'
import { clockOf } from '@/world/time'
import { HELP } from './help'
import { NOTICES } from './notices'

const H = 'nic.nwst.edu.cn'
/** 和主线有关的公告和登记表，不替玩家搜出来 */
const QUIET = new Set(['20250617', '20260923', '20260901'])
export const pages = (clock: number): Page[] => [
  ...NOTICES.filter((n) => clockOf(n.at) <= clock && !QUIET.has(n.id)).map((n) => ({ title: n.title, url: `${H}/notice/${n.id}`, text: textOf(n.body).join(' ') })),
  ...HELP.map((h) => ({ title: h.title, url: `${H}/help/${h.slug}`, text: textOf(h.body).join(' ') })),
  { title: '在线设备', url: `${H}/self`, text: '校园网自助服务 设备 下线 踢掉 5台 随机地址' },
  { title: '网络报修', url: `${H}/self/port`, text: '断网 没网 网口 报修 上门' },
  { title: 'VPN 开通', url: `${H}/self/vpn`, text: '校外访问 配置文件 下载 nwst.ovpn' },
  { title: '邮箱前缀变更', url: `${H}/self/mail`, text: '学生邮箱 改名 地址' },
  { title: '固定地址申请', url: `${H}/self/ip`, text: '静态IP 固定IP 服务器' },
  { title: '流量查询', url: `${H}/self/usage`, text: '校园网 流量 限速 用量' },
  { title: '服务状态', url: `${H}/status`, text: '故障 中断 维护计划 核心设备升级' },
  { title: '在线诊断', url: `${H}/diag`, text: 'ping traceroute nslookup 域名解析 端口' },
]
