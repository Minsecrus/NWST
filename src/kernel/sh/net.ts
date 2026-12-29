import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { DNS, subnetOf } from '@/sites/nic/data'
import { strftime, UTC } from './fmt'
import type { Ctx } from './shell'
import { CmdError, defs, getopt } from './util'

/** Freeshell 所在机柜的网关、核心，以及各区汇聚。与网信中心在线诊断页一致 */
const GW = '10.1.8.1'
const CORE = '10.0.0.1'
const AGG: Record<string, string> = { '2': '10.0.0.6', '3': '10.0.0.10', '4': '10.0.0.14', '5': '10.0.0.14', '16': '10.0.0.6', '17': '10.0.0.10', '20': '10.0.0.18' }

const jitter = (seed: string) => {
  let h = 7
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 0x5bd1e995) ^ (h >>> 13)
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d)
  return ((h >>> 0) % 1000) / 1000
}
const isIp = (h: string) => /^\d+(\.\d+){3}$/.test(h) && h.split('.').every((x) => Number(x) < 256)

interface Route {
  ip: string
  via: string[]
  /** 目标有回应 */
  up: boolean
  /** 没有路由 */
  lost: boolean
  open: number[]
}
/** 域名或地址 → 沿途与目标状态；域名解析不了返回 null */
function route(host: string): Route | null {
  host = host.toLowerCase()
  if (host === 'localhost' || /^127\./.test(host)) return { ip: isIp(host) ? host : '127.0.0.1', via: [], up: true, lost: false, open: [22] }
  const ip = isIp(host) ? host : DNS[host] ?? (host === 'freeshell' ? DNS['shell.lug.nwst.edu.cn'] : undefined)
  if (!ip) return null
  const net = subnetOf(ip)
  const seg = ip.split('.')[1]
  const path = ip.startsWith('10.1.8.') ? [] : seg === '0' || seg === '1' ? [GW] : AGG[seg] ? [GW, CORE, AGG[seg]] : [GW, CORE]
  const gateway = !!net && ip === net.cidr.replace(/0\/\d+$/, '1')
  const lab = ip === LAB.host
  const site = Object.values(DNS).includes(ip)
  const up = lab ? game().flags['ending'] !== 'HALT' : site || gateway || [GW, CORE, ...Object.values(AGG)].includes(ip)
  return { ip, via: gateway ? path.slice(0, -1) : path, up, lost: !net, open: lab ? [LAB.port] : ip === DNS['shell.lug.nwst.edu.cn'] ? [22, 80, 443] : site ? [80, 443] : [] }
}

async function ping(c: Ctx) {
  const { o, rest } = getopt(c, 'c:i:W:w:s:nqt:46', {}, 2)
  if (!rest.length) throw new CmdError('usage error: Destination address required', 1)
  if (o.c !== undefined && !/^[1-9]\d*$/.test(o.c)) throw new CmdError(`invalid argument: '${o.c}'`, 1)
  const host = rest[0]
  const r = route(host)
  if (!r) throw new CmdError(`${host}: Name or service not known`, 2)
  const n = Math.min(Number(o.c ?? 4), 20)
  const gap = Math.max(0.2, Number(o.i ?? 1)) * 1000
  c.out(`PING ${host} (${r.ip}) 56(84) bytes of data.`)
  const times: number[] = []
  let sent = 0
  for (let i = 1; i <= n && !c.io.closed; i++) {
    if (i > 1) await c.io.sleep(Math.min(gap, 1000) * 0.6)
    sent++
    if (r.lost) c.out(`From ${CORE} icmp_seq=${i} Destination Net Unreachable`)
    else if (!r.up) await c.io.sleep(400)
    else {
      const t = (r.via.length ? 0.32 + r.via.length * 0.51 : r.ip.startsWith('127.') ? 0.04 : 0.28) * (0.86 + 0.34 * jitter(host + i + c.sh.now().getTime()))
      times.push(t)
      if (!o.q) c.out(`64 bytes from ${r.ip}: icmp_seq=${i} ttl=${64 - r.via.length} time=${t.toFixed(3)} ms`)
    }
  }
  // 真的 ping 要按 Ctrl+C 才停，没写 -c 时替玩家按一下
  if (o.c === undefined && c.tty) c.out('^C')
  c.out(`\n--- ${host} ping statistics ---`)
  const time = Math.round((sent - 1) * (gap + 6))
  c.out(`${sent} packets transmitted, ${times.length} received, ${r.lost ? `+${sent} errors, ` : ''}${Math.round((1 - times.length / sent) * 100)}% packet loss, time ${time}ms`)
  if (!times.length) return 1
  const avg = times.reduce((a, b) => a + b, 0) / times.length
  const dev = Math.sqrt(times.reduce((a, b) => a + (b - avg) ** 2, 0) / times.length)
  c.out(`rtt min/avg/max/mdev = ${[Math.min(...times), avg, Math.max(...times), dev].map((v) => v.toFixed(3)).join('/')} ms`)
}

async function traceroute(c: Ctx) {
  const { o, rest } = getopt(c, 'nIm:q:w:T', {}, 2)
  if (!rest.length) throw new CmdError('用法: traceroute [-n] 主机', 2)
  const host = rest[0]
  const r = route(host)
  if (!r) throw new CmdError(`${host}: Name or service not known`, 2)
  const max = Math.min(30, Number(o.m ?? 30))
  c.out(`traceroute to ${host} (${r.ip}), ${max} hops max, 60 byte packets`)
  const row = (i: number, ip: string, tail = '') => `${String(i).padStart(2)}  ${o.n ? ip : `${ip} (${ip})`}  ${[0, 1, 2].map((k) => ((0.3 + i * 0.42) * (0.86 + 0.34 * jitter(host + ip + k))).toFixed(3) + ' ms' + tail).join('  ')}`
  const via = r.lost ? [GW, CORE] : r.via
  let hop = 0
  for (const ip of via) {
    await c.io.sleep(160)
    hop++
    c.out(row(hop, ip, r.lost && hop === via.length ? ' !N' : ''))
  }
  if (r.lost) return
  if (r.up) {
    await c.io.sleep(160)
    c.out(row(hop + 1, r.ip))
  } else
    for (hop++; hop <= Math.min(max, via.length + 6) && !c.io.closed; hop++) {
      await c.io.sleep(300)
      c.out(`${String(hop).padStart(2)}  * * *`)
    }
}

const SERVICE: Record<number, string> = { 22: 'ssh', 80: 'http', 443: 'https', 25: 'smtp', 53: 'domain', 21: 'ftp', 3306: 'mysql', 8080: 'http-alt' }

async function nc(c: Ctx) {
  const { o, rest } = getopt(c, 'vznw:u46lkN')
  if (o.l) throw new CmdError('Permission denied')
  const [host, spec] = rest
  if (!host || !spec) throw new CmdError('missing port number')
  const m = /^(\d+)(?:-(\d+))?$/.exec(spec)
  if (!m) throw new CmdError(`port number invalid: ${spec}`)
  const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])]
  if (a < 1 || b > 65535 || a > b) throw new CmdError(`port number ${a < 1 || a > b ? 'too small' : 'too large'}: ${spec}`)
  const r = route(host)
  if (!r) throw new CmdError(`getaddrinfo for host "${host}" port ${spec}: Name or service not known`)
  const who = host === r.ip ? host : `${host} (${r.ip})`
  let ok = false
  for (let p = a; p <= Math.min(b, a + 63) && !c.io.closed; p++) {
    if (r.lost || !r.up) {
      await c.io.sleep(r.lost ? 200 : 1500)
      if (o.v) c.err(`nc: connect to ${who} port ${p} (tcp) ${r.lost ? 'failed: Network is unreachable' : 'timed out: Operation now in progress'}`)
      if (b > a) break
    } else if (r.open.includes(p)) {
      ok = true
      if (o.v) c.err(`Connection to ${who} ${p} port [tcp/${SERVICE[p] ?? '*'}] succeeded!`)
    } else if (o.v) {
      c.err(`nc: connect to ${who} port ${p} (tcp) failed: Connection refused`)
      await c.io.sleep(40)
    }
  }
  return ok ? 0 : 1
}

const OLD = new Set(['jw.nwst.edu.cn', 'lib.nwst.edu.cn', 'campus.nwst.edu.cn', 'nic.nwst.edu.cn', 'www.nwst.edu.cn', 'nwst.edu.cn'])
const TITLES: Record<string, string> = {
  'www.nwst.edu.cn': '南梧科学技术大学', 'nwst.edu.cn': '南梧科学技术大学', 'jw.nwst.edu.cn': '综合教务系统', 'nic.nwst.edu.cn': '网络信息中心', 'campus.nwst.edu.cn': '数字校园', 'lib.nwst.edu.cn': '南梧科学技术大学图书馆',
  'learn.nwst.edu.cn': '蓝鲸教学网', 'llm.nwst.edu.cn': '南梧大模型', 'lug.nwst.edu.cn': '开物开源协会', 'mirrors.lug.nwst.edu.cn': '开源软件镜像站', 'tools.lug.nwst.edu.cn': '开物工具箱', 'git.lug.nwst.edu.cn': 'CourseGit',
  'shell.lug.nwst.edu.cn': 'Freeshell', 'teahouse.nwst.edu.cn': '南梧茶馆', 'rate.nwst.edu.cn': '评课驿站', 'next.108.nwst.edu.cn': '一〇八', '4102.nwst.edu.cn': '418',
}
const page = (title: string, body: string) => `<html>\n<head><title>${title}</title></head>\n<body>\n<center><h1>${title}</h1></center>\n<hr><center>${body}</center>\n</body>\n</html>\n`

/** 校内各站首页的响应。单页应用本来就只返回一个空壳 */
function respond(host: string, path: string, https: boolean): [string, Record<string, string>, string] {
  if (host === '4102.nwst.edu.cn') return ["418 I'm a teapot", { Server: 'nginx/1.22.1', 'Content-Type': 'text/plain; charset=utf-8' }, "I'm a teapot.\n"]
  if (host === 'mirrors.lug.nwst.edu.cn' && path.startsWith('/b4-archive')) return ['403 Forbidden', { Server: 'nginx/1.22.1', 'Content-Type': 'text/html' }, page('403 Forbidden', 'nginx/1.22.1')]
  const old = OLD.has(host)
  if (!https && !old) return ['301 Moved Permanently', { Server: 'nginx/1.22.1', 'Content-Type': 'text/html', Location: `https://${host}${path}` }, page('301 Moved Permanently', 'nginx/1.22.1')]
  const title = TITLES[host]
  const html = old
    ? `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n<html>\n<head>\n<title>${title}</title>\n</head>\n<body>\n<noscript>请启用 JavaScript 后访问本系统。</noscript>\n</body>\n</html>\n`
    : `<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<script type="module" src="/assets/index.js"></script>\n</head>\n<body><div id="root"></div></body>\n</html>\n`
  return ['200 OK', { Server: old ? 'Apache/2.4.25 (Unix)' : 'nginx/1.22.1', 'Content-Type': 'text/html; charset=utf-8' }, html]
}

async function curl(c: Ctx) {
  const { o, rest } = getopt(c, 'IisSLkfvo:OX:H:d:A:m:u:', { head: 'I', include: 'i', silent: 's', location: 'L', insecure: 'k', fail: 'f', verbose: 'v', output: 'o', request: 'X', header: 'H', data: 'd', 'user-agent': 'A', 'max-time': 'm', 'connect-timeout': 'm', url: 'U' }, 2)
  if (!rest.length) {
    c.err("curl: try 'curl --help' or 'curl --manual' for more information")
    return 2
  }
  const say = (n: number, m: string) => {
    if (!o.s || o.S) c.err(`curl: (${n}) ${m}`)
    return n
  }
  const m = /^(?:([a-z]+):\/\/)?([^/:?#]+)(?::(\d+))?([/?][^#]*)?/i.exec(rest[0])
  if (!m) return say(3, 'URL rejected: Malformed input to a URL function')
  let proto = (m[1] ?? 'http').toLowerCase()
  if (!/^https?$/.test(proto)) return say(1, `Protocol "${proto}" not supported`)
  const host = m[2].toLowerCase()
  const port = Number(m[3] ?? (proto === 'https' ? 443 : 80))
  let path = m[4] ?? '/'
  if (path[0] === '?') path = '/' + path
  const r = route(host)
  if (!r) return say(6, `Could not resolve host: ${host}`)
  await c.io.sleep(r.up ? 120 : 2500)
  if (r.lost) return say(7, `Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server`)
  if (!r.up) return say(28, `Failed to connect to ${host} port ${port} after 133214 ms: Couldn't connect to server`)
  if (!r.open.includes(port) || port === 22) return say(7, `Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server`)
  // 实验主机只认签到页那套握手，普通请求会被直接断开
  if (r.ip === LAB.host) return say(52, 'Empty reply from server')
  const known = TITLES[host]
  let out = ''
  let failed = false
  for (;;) {
    const [status, head, body] = known ? respond(host, path, proto === 'https') : ['404 Not Found', { Server: 'nginx/1.22.1', 'Content-Type': 'text/html' }, page('404 Not Found', 'nginx/1.22.1')] as const
    const v = proto === 'https' ? 'HTTP/2 ' + status.replace(/ .*/, ' ') : 'HTTP/1.1 ' + status
    const heads = [v, ...Object.entries({ Date: strftime('%a, %d %b %Y %H:%M:%S GMT', c.sh.now(), UTC), ...head, 'Content-Length': new TextEncoder().encode(body).length }).map(([k, x]) => `${proto === 'https' ? k.toLowerCase() : k}: ${x}`)].join('\n')
    if (o.v) c.err(`* Connected to ${host} (${r.ip}) port ${proto === 'https' ? 443 : port}\n> ${o.X ?? (o.I ? 'HEAD' : 'GET')} ${path} ${proto === 'https' ? 'HTTP/2' : 'HTTP/1.1'}\n> Host: ${host}\n> User-Agent: curl/7.88.1\n> Accept: */*\n>\n${heads.split('\n').map((l) => '< ' + l).join('\n')}\n<`)
    if (o.I || o.i) out += heads + '\n\n'
    if (o.L && 'Location' in head) {
      proto = 'https'
      continue
    }
    failed = !!o.f && /^4/.test(status)
    if (failed) say(22, `The requested URL returned error: ${status.slice(0, 3)}`)
    else if (!o.I) out += body
    break
  }
  const file = o.o ?? (o.O ? path.split('/').pop() : undefined)
  if (o.O && !file) return say(23, 'Remote file name has no length!')
  if (file && file !== '-') {
    try {
      c.sh.vfs.write(c.sh.path(file), out)
    } catch (e) {
      return say(23, `Failure writing output to destination: ${(e as Error).message}`)
    }
  } else c.io.write(out)
  return failed ? 22 : 0
}

export const net = defs({
  ping,
  traceroute,
  tracepath: traceroute,
  nc,
  netcat: nc,
  curl,
  async wget(c) {
    const url = c.args.find((a) => !a.startsWith('-'))
    if (!url) throw new CmdError('missing URL\nUsage: wget [OPTION]... [URL]...')
    const name = url.replace(/^[a-z]+:\/\//, '').split('/').slice(1).join('/').split('/').pop() || 'index.html'
    const code = await c.sh.exec(['curl', '-sSLf', '-o', name, url], c.fds)
    if (!code) c.err(`‘${name}’ saved`)
    return code ? 4 : 0
  },
  async nslookup(c) {
    const host = c.args[0]
    if (!host) throw new CmdError('用法: nslookup 域名')
    const r = route(host)
    c.out(`Server:\t\t10.1.0.2\nAddress:\t10.1.0.2#53\n`)
    if (!r) {
      c.out(`** server can't find ${host}: NXDOMAIN`)
      return 1
    }
    c.out(`Name:\t${host}\nAddress: ${r.ip}`)
  },
})
