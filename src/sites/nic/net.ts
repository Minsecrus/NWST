import { LAB } from '@/kernel/facts'
import { CNAME, DNS, MX, PORTS, subnetOf } from './data'

/** 诊断服务器在网信中心机柜里，和主页同一段 */
const HOME = '10.1.1.'
const GW = '10.1.1.1'
const CORE = '10.0.0.1'
const NS = '10.1.0.2'
/** 各区汇聚交换机，按第二段地址找 */
const AGG: Record<string, string> = { '2': '10.0.0.6', '3': '10.0.0.10', '4': '10.0.0.14', '5': '10.0.0.14', '7': '10.0.0.6', '12': '10.0.0.6', '16': '10.0.0.6', '17': '10.0.0.10', '20': '10.0.0.18', '21': '10.0.0.6', '22': '10.0.0.10', '31': '10.0.0.14' }

export type Tool = 'ping' | 'trace' | 'dns' | 'port'
export const TOOLS: [Tool, string][] = [['ping', 'Ping'], ['trace', 'Traceroute'], ['dns', '域名解析'], ['port', '端口探测']]
/** 一行输出，以及在它之前等多少毫秒 */
export type Line = [wait: number, text: string]

/** 确定性的小抖动，同一地址每次结果相近但不相同 */
const jitter = (seed: string, i: number) => {
  let h = 7
  for (const c of seed + i) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0
  h = Math.imul(h ^ (h >>> 15), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
const ms = (base: number, seed: string, i: number) => (base * (0.86 + 0.34 * jitter(seed, i))).toFixed(base < 1 ? 3 : 2)

interface Target {
  ip: string
  /** 沿途路由器 */
  via: string[]
  up: boolean
  /** 没有路由，核心直接回不可达 */
  lost: boolean
  open: number[]
}
function locate(ip: string, asleep: boolean): Target {
  const net = subnetOf(ip)
  const seg = ip.split('.')[1]
  const path = ip.startsWith(HOME) ? [] : seg === '1' || seg === '0' ? [GW] : AGG[seg] ? [GW, CORE, AGG[seg]] : [GW, CORE]
  // 各网段的 .1 就在最后一跳路由器上
  const gateway = !!net && ip === net.cidr.replace(/0\/\d+$/, '1')
  const lab = ip === LAB.host
  const site = Object.values(DNS).includes(ip)
  const router = [GW, CORE, ...Object.values(AGG)].includes(ip)
  return { ip, via: gateway ? path.slice(0, -1) : path, lost: !net, up: lab ? !asleep : site || router || gateway, open: PORTS[ip] ?? (site ? [80, 443] : []) }
}

function ping(name: string, t: Target): Line[] {
  const out: Line[] = [[200, `PING ${name} (${t.ip}) 56(84) bytes of data.`]]
  const base = 0.32 + t.via.length * 0.51
  const ttl = 64 - t.via.length
  const times: number[] = []
  for (let i = 1; i <= 4; i++) {
    if (t.lost) out.push([700, `From ${CORE} icmp_seq=${i} Destination Net Unreachable`])
    else if (!t.up) out.push([1000, `no answer yet for icmp_seq=${i}`])
    else {
      const v = ms(base, name, i)
      times.push(+v)
      out.push([700, `64 bytes from ${t.ip}: icmp_seq=${i} ttl=${ttl} time=${v} ms`])
    }
  }
  out.push([400, ''], [0, `--- ${name} ping statistics ---`])
  if (times.length) {
    const avg = times.reduce((a, b) => a + b) / 4
    const dev = Math.sqrt(times.reduce((a, b) => a + (b - avg) ** 2, 0) / 4)
    out.push(
      [0, '4 packets transmitted, 4 received, 0% packet loss, time 3005ms'],
      [0, `rtt min/avg/max/mdev = ${[Math.min(...times), avg, Math.max(...times), dev].map((v) => v.toFixed(3)).join('/')} ms`],
    )
  } else out.push([0, `4 packets transmitted, 0 received, ${t.lost ? '+4 errors, ' : ''}100% packet loss, time 3061ms`])
  return out
}

function trace(name: string, t: Target): Line[] {
  const max = 12
  const row = (i: number, who: string) => `${String(i).padStart(2)}  ${who}  ${[0, 1, 2].map((k) => ms(0.3 + i * 0.42, name + who, k) + ' ms').join('  ')}`
  const out: Line[] = [[200, `traceroute to ${name} (${t.ip}), ${max} hops max, 60 byte packets`]]
  const via = t.lost ? [GW, CORE] : t.via
  via.forEach((ip, i) => out.push([260, row(i + 1, ip)]))
  if (t.lost) {
    out[out.length - 1][1] = ` 2  ${CORE}  ${[0, 1, 2].map((k) => ms(1.1, name, k) + ' ms !N').join('  ')}`
    return out
  }
  if (t.up) out.push([260, row(via.length + 1, t.ip)])
  else for (let i = via.length + 1; i <= max; i++) out.push([420, `${String(i).padStart(2)}  * * *`])
  return out
}

function ports(name: string, t: Target, list: number[]): Line[] {
  const who = name === t.ip ? name : `${name} (${t.ip})`
  return list.flatMap((p): Line[] => {
    if (t.lost) return [[300, `nc: connect to ${who} port ${p} (tcp) failed: Network is unreachable`]]
    if (!t.up) return [[list.length > 1 ? 1200 : 3000, `nc: connect to ${who} port ${p} (tcp) timed out: Operation now in progress`], [0, `${p}/tcp  超时，无响应`]]
    return t.open.includes(p)
      ? [[400, `Connection to ${who} ${p} port [tcp/*] succeeded!`], [0, `${p}/tcp  开放`]]
      : [[400, `nc: connect to ${who} port ${p} (tcp) failed: Connection refused`], [0, `${p}/tcp  关闭，拒绝连接`]]
  })
}

function lookup(name: string, isIp: boolean): Line[] {
  const head: Line[] = [[250, `Server:         ${NS}`], [0, `Address:        ${NS}#53`], [0, '']]
  if (isIp) {
    const arpa = name.split('.').reverse().join('.') + '.in-addr.arpa'
    const names = Object.keys(DNS).filter((k) => DNS[k] === name && !CNAME[k] && k !== '4102.nwst.edu.cn')
    return [...head, ...(names.length ? names.map((n): Line => [0, `${arpa}     name = ${n}.`]) : [[0, `** server can't find ${arpa}: NXDOMAIN`] as Line])]
  }
  if (!DNS[name]) return [...head, [0, `** server can't find ${name}: NXDOMAIN`]]
  const real = CNAME[name]
  return [
    ...head,
    ...(real ? [[0, `${name}     canonical name = ${real}.`] as Line] : []),
    [0, `Name:   ${real ?? name}`],
    [0, `Address: ${DNS[name]}`],
    ...(MX[name] ? [[0, ''] as Line, [120, `${name}     mail exchanger = 10 ${MX[name]}.`] as Line] : []),
  ]
}

/** 校验并生成输出。返回字符串表示表单报错。 */
export function plan(tool: Tool, raw: string, p: string, asleep: boolean): string | Line[] {
  let host = raw.trim().toLowerCase().replace(/。/g, '.').replace(/：/g, ':').replace(/^[a-z]+:\/\//, '').replace(/[/?#].*$/, '')
  if (!host) return '请输入地址。'
  const m = /^(.*):(\d+)$/.exec(host)
  if (m) {
    host = m[1]
    if (!p.trim()) p = m[2]
  }
  if (!/^[a-z0-9.-]+$/.test(host)) return '地址格式不正确，只填 IP 或域名。'
  host = host.replace(/\.$/, '')
  const isIp = /^\d+(\.\d+){3}$/.test(host)
  if (isIp ? host.split('.').some((x) => +x > 255) : /^[\d.]+$/.test(host)) return '地址格式不正确，IP 应为四段，每段 0 至 255。'
  // 只写 jw 也认，和校内电脑上的搜索域一样
  if (!isIp && !host.includes('.') && DNS[`${host}.nwst.edu.cn`]) host += '.nwst.edu.cn'
  if (isIp ? !host.startsWith('10.') : host.includes('.') && !/(^|\.)nwst\.edu\.cn$/.test(host)) return '仅支持校内地址（10.0.0.0/8 及 nwst.edu.cn 域名）。'
  if (tool === 'dns') return lookup(host, isIp)
  const list = [...new Set(p.split(/[\s,，、]+/).filter(Boolean))]
  if (tool === 'port') {
    if (!list.length) return '请输入端口。'
    if (list.some((x) => !/^\d+$/.test(x) || +x < 1 || +x > 65535)) return '端口应为 1 至 65535 之间的数字，多个用逗号隔开。'
    if (list.length > 8) return '一次最多探测 8 个端口。'
  }
  const ip = isIp ? host : DNS[host]
  if (!ip) return [[600, `${tool === 'trace' ? 'traceroute' : tool === 'port' ? 'nc' : 'ping'}: ${host}: Name or service not known`]]
  const t = locate(ip, asleep)
  return tool === 'ping' ? ping(host, t) : tool === 'trace' ? trace(host, t) : ports(host, t, list.map(Number))
}
