import { of, worldNow, type Act, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { clockOf, office, stamp } from '@/world/time'

export type Symptom = '没有反应' | '上不了网' | '时断时续' | '网口坏了' | '无线太弱'
declare module '@/world/ledger' {
  interface ActMap {
    /** 让一台设备下线 */
    'nic.kick': { dev: string }
    'nic.alias': { dev: string; name: string }
    /** 网络报修。visit 是约定的上门时段起点 */
    'nic.fault': { no: string; place: string; port: string; what: Symptom; since: string; note: string; visit: string }
    'nic.unfault': { fault: string }
    /** 修完以后的评价。good 为否表示没修好，会再派一次 */
    'nic.rate': { fault: string; good: boolean; note: string }
    'nic.vpn': { on: boolean; use: string; serial: string }
    'nic.prefix': { to: string }
    'nic.unprefix': { prefix: string }
    'nic.ip': { use: string; place: string; mac: string; until: string; teacher: string }
    'nic.unip': { ip: string }
  }
}
const SITE = 'nic.nwst.edu.cn'
const NIC = addr('网络信息中心', 'noc')
const cn = (t: number) => {
  const [d, h] = stamp(t).split(' ')
  return `${+d.slice(5, 7)}月${+d.slice(8)}日 ${h}`
}
const hash = (s: string) => {
  let h = 2166136261
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  h ^= h >>> 13
  return Math.imul(h, 2246822519) >>> 0
}

// ———————————————— 报修

export type Fault = Act<'nic.fault'>
export interface Step {
  at: number
  who: string
  what: string
}
export type FaultState = '待受理' | '已受理' | '已派工' | '已完成' | '已撤销' | '已关闭'
/** 能在机房里解决的，不上门 */
const REMOTE = new Set<Symptom>(['上不了网'])
const RESULT: Record<Symptom, string> = {
  没有反应: '墙内水晶头氧化，重新压接，测速 940 Mbps',
  上不了网: '端口还绑着上一届住户的设备，已解绑。请把网线拔下来等十秒再插',
  时断时续: '交换机侧光纤弯折过度，已更换跳线，连续观察一小时没有丢包',
  网口坏了: '更换网口模块和面板，标签已重贴',
  无线太弱: '现场测得 −74 dBm，走廊 AP 被消防柜挡住，已移位两米，复测 −58 dBm',
}
/** 一张单从头到尾的流转，含还没发生的 */
function course(w: World, a: Fault): Step[] {
  const desk = office(a.at, 18)
  const steps: Step[] = [{ at: a.at, who: ME.name, what: '提交' }]
  if (REMOTE.has(a.what)) {
    steps.push({ at: desk, who: '网络运行部 路远', what: '受理。远程查看端口状态' }, { at: office(a.at, 55), who: '网络运行部 路远', what: RESULT[a.what] })
  } else {
    const go = Math.max(clockOf(a.visit), office(a.at, 60)) + 5 + (hash(a.id) % 25)
    steps.push(
      { at: desk, who: '网络运行部 路远', what: a.what === '没有反应' ? '受理。远程查看，端口无链路' : '受理' },
      { at: office(a.at, 45), who: '网络运行部', what: `派工：冉师傅，${cn(clockOf(a.visit))}起上门` },
      { at: go, who: '冉师傅', what: '到场' },
      { at: go + 25, who: '冉师傅', what: RESULT[a.what] },
    )
  }
  const bad = of(w, 'nic.rate').find((r) => r.fault === a.id && !r.good)
  if (bad) {
    const back = office(bad.at, 240)
    steps.push({ at: bad.at, who: ME.name, what: `没有修好${bad.note ? '：' + bad.note : ''}` }, { at: office(bad.at, 20), who: '网络运行部 路远', what: '重新派工：路远本人上门' }, { at: back, who: '网络运行部 路远', what: '到场。换了整段网线和交换机端口，当面测试正常' })
  }
  return steps.sort((x, y) => x.at - y.at)
}
export function faultOf(w: World, a: Fault): { steps: Step[]; state: FaultState; done: number; rated?: Act<'nic.rate'> } {
  const off = of(w, 'nic.unfault').find((x) => x.fault === a.id)
  const all = course(w, a)
  const done = all[all.length - 1].at
  const rated = of(w, 'nic.rate').filter((r) => r.fault === a.id).at(-1)
  if (off && off.at < done) return { steps: [...all.filter((s) => s.at <= off.at), { at: off.at, who: ME.name, what: '撤销' }], state: '已撤销', done }
  const steps = all.filter((s) => s.at <= w.clock)
  const state = done <= w.clock ? (rated?.good ? '已关闭' : '已完成') : steps.length >= 3 ? '已派工' : steps.length === 2 ? '已受理' : '待受理'
  return { steps, state, done, rated }
}
export const openFault = (w: World, place: string, port: string) =>
  of(w, 'nic.fault').find((a) => a.place === place && a.port === port && ['待受理', '已受理', '已派工'].includes(faultOf(w, a).state))
/** WL20260921 加当天第几张，全校的单子一起排 */
export const faultNo = (w: World, day: string) => `WL${day.replace(/-/g, '')}${String(11 + of(w, 'nic.fault').length * 4).padStart(3, '0')}`

function faultMails(w: World): Mail[] {
  return of(w, 'nic.fault').flatMap((a): Mail[] => {
    const off = of(w, 'nic.unfault').find((x) => x.fault === a.id)?.at ?? Infinity
    const page = `[工单 ${a.no}](${SITE}/self/port/${a.no})`
    const where = `${a.place}，网口 ${a.port}，${a.what}`
    const all = course(w, a)
    const put = (id: string, at: number, subject: string, body: string): Mail[] => (at < off ? [{ id: `nic.fault.${id}.${a.id}`, at, from: NIC, to: ME.mail, subject, body }] : [])
    const out = [...put('got', a.at, `报修已提交：${a.no}`, `${where}。\n\n工作时间内一般半小时受理，进度见${page}。`)]
    if (!REMOTE.has(a.what)) out.push(...put('go', all[2].at, `报修已派工：${a.no}`, `冉师傅，${cn(clockOf(a.visit))}起上门，会先敲门，没有人就改约。请把网口前面的东西挪开。\n\n不需要了请在${page}里撤销。`))
    const end = all.find((s) => s.what === RESULT[a.what])!
    out.push(...put('end', end.at, `报修已完成：${a.no}`, `${end.what}。\n\n如果还有问题，请在${page}里点“没有修好”，我们再派人。`))
    const bad = all.find((s) => s.what.startsWith('重新派工'))
    if (bad) out.push(...put('again', bad.at, `重新派工：${a.no}`, `对不起，没有一次修好。这次我自己过去，${cn(all[all.length - 1].at)}前到。\n\n路远`))
    if (off < Infinity) out.push({ id: 'nic.fault.off.' + a.id, at: off, from: NIC, to: ME.mail, subject: `报修已撤销：${a.no}`, body: `${where}。` })
    return out
  })
}

// ———————————————— VPN

/** 现在能用的那张证书 */
export function vpnOf(w: Pick<World, 'acts'>) {
  const last = of(w, 'nic.vpn').at(-1)
  return last?.on ? last : undefined
}
export const serialFor = (n: number) => (hash(`vpn${ME.id}${n}`).toString(16).padStart(8, '0') + hash(`${n}nwst`).toString(16).padStart(8, '0')).toUpperCase()
/** Linux、安卓通用的 OpenVPN 配置 */
export function ovpn(serial: string) {
  const line = (k: string, i: number) => Array.from({ length: 4 }, (_, j) => btoa(String.fromCharCode(...[24, 16, 8, 0].map((b) => (hash(serial + k + i + j) >>> b) & 255), ...[24, 16, 8, 0].map((b) => (hash(k + j + i + serial) >>> b) & 255), ...[24, 16, 8, 0].map((b) => (hash(i + serial + j + k) >>> b) & 255)))).join('')
  const pem = (name: string, k: string, n: number) => `-----BEGIN ${name}-----\n${Array.from({ length: n }, (_, i) => line(k, i)).join('\n')}\n-----END ${name}-----`
  return `# 南梧科学技术大学校园 VPN
# ${ME.name} ${ME.id}  证书序列号 ${serial}
# 有效期至 2027-09-30。不要发给别人：用它做的事都记在你名下。
client
dev tun
proto udp
remote vpn.nwst.edu.cn 1194
resolv-retry infinite
nobind
persist-key
persist-tun
remote-cert-tls server
auth-user-pass
cipher AES-256-GCM
# 只有校内地址走 VPN，看视频不会变慢
route-nopull
route 10.0.0.0 255.0.0.0
verb 3
<ca>
${pem('CERTIFICATE', 'ca', 9)}
</ca>
<cert>
${pem('CERTIFICATE', 'crt', 8)}
</cert>
`
}
function vpnMails(w: World): Mail[] {
  return of(w, 'nic.vpn').map((a, i, all): Mail =>
    a.on
      ? { id: 'nic.vpn.' + a.id, at: a.at, from: NIC, to: ME.mail, subject: all.slice(0, i).some((x) => x.on) ? 'VPN 证书已重新签发' : 'VPN 已开通', body: `用途：${a.use}。\n\n配置文件在附件里，导入客户端以后用学号和统一身份认证的密码登录。各系统怎么导入见[使用帮助](${SITE}/help/vpn)。\n\n证书序列号 ${a.serial}，有效期至 2027 年 9 月 30 日。${all.slice(0, i).some((x) => x.on) ? '旧证书已经作废。' : ''}`, files: [{ name: 'nwst.ovpn', text: ovpn(a.serial) }] }
      : { id: 'nic.vpn.' + a.id, at: a.at, from: NIC, to: ME.mail, subject: 'VPN 已停用', body: '证书已作废，手里的配置文件不能再用。需要的时候重新申请即可。' },
  )
}

// ———————————————— 邮箱前缀

export const SWITCH = '10月8日 2:00'
/** 正在走的那次变更。每人一次，撤回了可以重来 */
export function prefixOf(w: World) {
  const off = new Set(of(w, 'nic.unprefix').map((a) => a.prefix))
  const a = of(w, 'nic.prefix').find((x) => !off.has(x.id))
  return a && { act: a, passed: office(a.at, 240) }
}
function prefixMails(w: World): Mail[] {
  return of(w, 'nic.prefix').flatMap((a): Mail[] => {
    const off = of(w, 'nic.unprefix').find((x) => x.prefix === a.id)?.at ?? Infinity
    const to = `${a.to}@mail.nwst.edu.cn`
    const ok = office(a.at, 240)
    return [
      { id: 'nic.prefix.got.' + a.id, at: a.at, from: NIC, to: ME.mail, subject: '已收到邮箱前缀变更申请', body: `${ME.mail} 改为 ${to}。\n\n每人只能改一次。审核通过后统一在${SWITCH}切换，在那之前可以[撤回](${SITE}/self/mail)。` },
      ...(ok < off ? [{ id: 'nic.prefix.ok.' + a.id, at: ok, from: NIC, to: ME.mail, subject: '邮箱前缀变更已通过', body: `${SWITCH}起，你的邮箱地址是 ${to}，旧地址同时失效，发到旧地址的信会被退回。\n\n切换以前，把用旧地址注册过的茶馆、CourseGit 等账号先换过来。已有的邮件不受影响。` }] : []),
      ...(off < Infinity ? [{ id: 'nic.prefix.off.' + a.id, at: off, from: NIC, to: ME.mail, subject: '已撤回邮箱前缀变更', body: `邮箱地址仍然是 ${ME.mail}。这次撤回不占用变更机会。` }] : []),
    ]
  })
}

// ———————————————— 固定地址

export type IpAsk = Act<'nic.ip'>
export const USES = ['课程项目或科研', '社团服务器', '宿舍电脑'] as const
export function verdict(a: IpAsk): { at: number; ip?: string; text: string } {
  const at = office(a.at, 210)
  if (a.use === '宿舍电脑') return { at, text: '学生公寓不分配固定地址。只是想从外面连回宿舍的电脑，用 VPN 加动态域名就行，见使用帮助。' }
  if (!/@nwst\.edu\.cn$/i.test(a.teacher)) return { at, text: '没有填指导教师的教工邮箱，无法核实用途。补上以后重新提交。' }
  return { at, ip: `10.2.38.${100 + (hash(a.id) % 120)}`, text: '已登记。' }
}
export const ipsOf = (w: World) => {
  const off = new Set(of(w, 'nic.unip').map((a) => a.ip))
  return of(w, 'nic.ip').map((a) => ({ a, v: verdict(a), off: off.has(a.id) }))
}
function ipMails(w: World): Mail[] {
  return ipsOf(w).filter((x) => !x.off).flatMap(({ a, v }): Mail[] => [
    { id: 'nic.ip.got.' + a.id, at: a.at, from: NIC, to: ME.mail, subject: '已收到固定地址申请', body: `${a.use}，${a.place}，${a.mac}。\n\n一个工作日内答复。` },
    v.ip
      ? { id: 'nic.ip.ok.' + a.id, at: v.at, from: NIC, to: ME.mail, subject: `固定地址已分配：${v.ip}`, body: `地址 ${v.ip}\n掩码 255.255.248.0\n网关 10.2.32.1\n域名服务器 10.1.0.2、10.1.0.3\n\n用到${a.until}，到期前两周会提醒续期。这台机器对校内开放什么、出了什么事，由申请人和指导教师负责。` }
      : { id: 'nic.ip.no.' + a.id, at: v.at, from: NIC, to: ME.mail, subject: '固定地址申请未通过', body: v.text },
  ])
}

export default {
  mails: (w) => [...faultMails(w), ...vpnMails(w), ...prefixMails(w), ...ipMails(w)],
  pages: () => import('./find').then((m) => m.pages(worldNow().clock)),
} satisfies Part
