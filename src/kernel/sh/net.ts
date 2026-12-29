import { toDate } from '@/kernel/clock'
import { LAB } from '@/kernel/facts'
import { game } from '@/kernel/store'
import { findRepo, loadRepos } from '@/kernel/git'
import { CNAME, DNS, MX, PORTS, subnetOf } from '@/sites/nic/data'
import { worldNow } from '@/world/ledger'
import { FREESHELL, type Box } from './box'
import { CST, UTC, human, strftime } from './fmt'
import type { Ctx } from './shell'
import { CmdError, defs, getopt } from './util'
import { byteLength, hollow, isBinary } from './vfs'

const CORE = '10.0.0.1'
/** 各区汇聚交换机，按第二段地址找。与网信中心在线诊断页一致 */
const AGG: Record<string, string> = { '2': '10.0.0.6', '3': '10.0.0.10', '4': '10.0.0.14', '5': '10.0.0.14', '7': '10.0.0.6', '12': '10.0.0.6', '16': '10.0.0.6', '17': '10.0.0.10', '20': '10.0.0.18', '21': '10.0.0.6', '22': '10.0.0.10', '31': '10.0.0.14' }

const box = (c: Ctx): Box => c.sh.opts.box ?? FREESHELL
const jitter = (seed: string) => {
  let h = 7
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 0x5bd1e995) ^ (h >>> 13)
  h = Math.imul(h ^ (h >>> 15), 0x27d4eb2d)
  return ((h >>> 0) % 1000) / 1000
}
const isIp = (h: string) => /^\d+(\.\d+){3}$/.test(h) && h.split('.').every((x) => Number(x) < 256)
/** 校内的 IPv6 地址，按 IPv4 的后三段排 */
export const v6 = (ip: string) => `2001:db8:${ip.split('.').slice(1, 3).join(':')}::${Number(ip.split('.')[3]).toString(16)}`
/** 下到 4102 以后只剩地下那一段 */
const cut = () => game().net === 'lab'

interface Route {
  ip: string
  /** 正式的名字 */
  name: string
  via: string[]
  /** 目标有回应 */
  up: boolean
  /** 没有路由 */
  lost: boolean
  open: number[]
}
/** 域名 → 地址。/etc/hosts 优先，短名字补上 nwst.edu.cn */
export function resolve(c: Ctx, host: string): { ip: string; name: string } | 'none' | 'down' {
  const h = host.toLowerCase().replace(/\.$/, '')
  if (isIp(h)) return { ip: h, name: h }
  try {
    for (const l of c.sh.vfs.read('/etc/hosts').split('\n')) {
      const [ip, ...names] = l.replace(/#.*/, '').trim().split(/\s+/)
      if (names.includes(h)) return { ip, name: h }
    }
  } catch {
    /* 没有这个文件 */
  }
  if (h === 'localhost') return { ip: '127.0.0.1', name: h }
  if (cut()) return 'down'
  const full = h in DNS ? h : `${h}.nwst.edu.cn` in DNS && !h.includes('.nwst.edu.cn') ? `${h}.nwst.edu.cn` : null
  if (full) return { ip: DNS[full], name: CNAME[full] ?? full }
  // 这个网段的 DNS 不替人查校外的名字
  return h.includes('.') && !h.endsWith('nwst.edu.cn') ? 'down' : 'none'
}
const reach = (c: Ctx, ip: string, name = ip): Route => {
  const b = box(c)
  if (ip.startsWith('127.') || ip === b.ip) return { ip, name, via: [], up: true, lost: false, open: b.ip === LAB.host ? [LAB.port] : (PORTS[b.ip] ?? [22]) }
  const net = subnetOf(ip)
  const seg = ip.split('.')[1]
  const near = ip.split('.').slice(0, 3).join('.') === b.ip.split('.').slice(0, 3).join('.')
  const path = near ? [] : seg === b.ip.split('.')[1] && seg !== '4' ? [b.gw] : AGG[seg] ? [b.gw, CORE, AGG[seg]] : [b.gw, CORE]
  if (cut() && !/^10\.4\.[01]\./.test(ip)) return { ip, name, via: [b.gw], up: false, lost: false, open: [] }
  const gateway = !!net && ip === net.cidr.replace(/0\/\d+$/, '1')
  const lab = ip === LAB.host
  const site = Object.values(DNS).includes(ip)
  const up = lab ? game().flags['ending'] !== 'HALT' : site || gateway || [b.gw, CORE, ...Object.values(AGG)].includes(ip) || (cut() && ip === LAB.oldIp)
  return { ip, name, via: gateway ? path.slice(0, -1) : path, up, lost: !net, open: PORTS[ip] ?? (site ? [80, 443] : []) }
}
function route(c: Ctx, host: string): Route | 'none' | 'down' {
  const r = resolve(c, host)
  return typeof r === 'string' ? r : reach(c, r.ip, r.name)
}
/** 给 ssh、scp 用 */
export const probe = route
const lookup = (host: string, r: 'none' | 'down') => `${host}: ${r === 'down' ? 'Temporary failure in name resolution' : 'Name or service not known'}`

async function ping(c: Ctx) {
  const { o, rest } = getopt(c, 'c:i:W:w:s:nqt:46', {}, 2)
  if (!rest.length) throw new CmdError('usage error: Destination address required', 1)
  if (o.c !== undefined && !/^[1-9]\d*$/.test(o.c)) throw new CmdError(`invalid argument: '${o.c}'`, 1)
  const host = rest[0]
  const r = route(c, host)
  if (typeof r === 'string') throw new CmdError(lookup(host, r), 2)
  const six = !!o['6']
  const at = six ? v6(r.ip) : r.ip
  const who = isIp(host) || six ? at : `${r.name === host ? host : r.name} (${at})`
  // 没有终端可以按 Ctrl+C 时只发四个
  const n = o.c ? Number(o.c) : c.term && c.tty ? Infinity : 4
  const gap = Math.max(0.2, Number(o.i ?? 1)) * 1000
  c.out(`PING ${r.name}${six ? '' : ' '}(${at}) 56${six ? '' : '(84)'} ${six ? 'data bytes' : 'bytes of data.'}`)
  const times: number[] = []
  let sent = 0
  const stat = () => {
    c.out(`\n--- ${r.name} ping statistics ---`)
    const time = Math.round(Math.max(0, sent - 1) * (gap + 6))
    c.out(`${sent} packets transmitted, ${times.length} received, ${r.lost ? `+${sent} errors, ` : ''}${sent ? Math.round((1 - times.length / sent) * 100) : 0}% packet loss, time ${time}ms`)
    if (!times.length) return
    const avg = times.reduce((a, b) => a + b, 0) / times.length
    const dev = Math.sqrt(times.reduce((a, b) => a + (b - avg) ** 2, 0) / times.length)
    c.out(`rtt min/avg/max/mdev = ${[Math.min(...times), avg, Math.max(...times), dev].map((v) => v.toFixed(3)).join('/')} ms`)
  }
  try {
    for (let i = 1; i <= n && !c.io.closed; i++) {
      if (i > 1) await c.io.sleep(gap)
      sent++
      if (r.lost) c.out(`From ${CORE} icmp_seq=${i} Destination Net Unreachable`)
      else if (!r.up) await c.io.sleep(400)
      else {
        const t = (r.via.length ? 0.32 + r.via.length * 0.51 : r.ip.startsWith('127.') || r.ip === box(c).ip ? 0.04 : 0.28) * (0.86 + 0.34 * jitter(host + i + c.sh.now().getTime()))
        times.push(t)
        if (!o.q) c.out(`64 bytes from ${who}: icmp_seq=${i} ttl=${64 - r.via.length} time=${t.toFixed(3)} ms`)
      }
    }
  } catch (e) {
    // 按 Ctrl+C 停下时也要报一遍统计
    stat()
    throw e
  }
  stat()
  return times.length ? 0 : 1
}

async function traceroute(c: Ctx) {
  const { o, rest } = getopt(c, 'nIm:q:w:T46', {}, 2)
  if (!rest.length) throw new CmdError('用法: traceroute [-n] 主机', 2)
  const host = rest[0]
  const r = route(c, host)
  if (typeof r === 'string') throw new CmdError(lookup(host, r), 2)
  const max = Math.min(30, Number(o.m ?? 30))
  c.out(`traceroute to ${host} (${r.ip}), ${max} hops max, 60 byte packets`)
  const row = (i: number, ip: string, tail = '') => `${String(i).padStart(2)}  ${o.n ? ip : `${ip} (${ip})`}  ${[0, 1, 2].map((k) => ((0.3 + i * 0.42) * (0.86 + 0.34 * jitter(host + ip + k))).toFixed(3) + ' ms' + tail).join('  ')}`
  const via = r.lost ? [box(c).gw, CORE] : r.via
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
    for (hop++; hop <= max && !c.io.closed; hop++) {
      await c.io.sleep(300)
      c.out(`${String(hop).padStart(2)}  * * *`)
    }
}

const SERVICE: Record<number, string> = { 22: 'ssh', 80: 'http', 443: 'https', 25: 'smtp', 53: 'domain', 21: 'ftp', 465: 'submissions', 993: 'imaps', 3306: 'mysql', 8080: 'http-alt' }

async function nc(c: Ctx) {
  const { o, rest } = getopt(c, 'vznw:u46lkNp:')
  if (o.l) {
    // 监听，等到按 Ctrl+C
    const port = Number(o.p ?? rest[0])
    if (!port) throw new CmdError('missing port number')
    if (port < 1024) throw new CmdError('Permission denied')
    if (o.v) c.err(`Listening on 0.0.0.0 ${port}`)
    for (;;) await c.io.sleep(60_000)
  }
  const [host, spec] = rest
  if (!host || !spec) throw new CmdError('missing port number')
  const m = /^(\d+)(?:-(\d+))?$/.exec(spec)
  if (!m) throw new CmdError(`port number invalid: ${spec}`)
  const [a, b] = [Number(m[1]), Number(m[2] ?? m[1])]
  if (a < 1 || b > 65535 || a > b) throw new CmdError(`port number ${a < 1 || a > b ? 'too small' : 'too large'}: ${spec}`)
  const r = route(c, host)
  if (typeof r === 'string') throw new CmdError(`getaddrinfo for host "${host}" port ${spec}: ${lookup('', r).slice(2)}`)
  const who = host === r.ip ? host : `${host} (${r.ip})`
  let ok = false
  if (b - a > 20) c.sh.opts.onScan?.(r.ip)
  for (let p = a; p <= b && !c.io.closed; p++) {
    if (r.lost || !r.up) {
      await c.io.sleep(r.lost ? 200 : Number(o.w ?? 10) * 1000)
      if (o.v || !o.z) c.err(`nc: connect to ${who} port ${p} (tcp) ${r.lost ? 'failed: Network is unreachable' : 'timed out: Operation now in progress'}`)
      if (b > a) break
    } else if (r.open.includes(p) || (r.ip === LAB.host && p > 4100 && p < 4109)) {
      // 4101 到 4108 都有东西在听，只有签到单上那个会答话
      ok = true
      if (o.v) c.err(`Connection to ${who} ${p} port [tcp/${SERVICE[p] ?? '*'}] succeeded!`)
      if (!o.z && a === b) await talk(c, r, p)
    } else if (o.v) {
      c.err(`nc: connect to ${who} port ${p} (tcp) failed: Connection refused`)
      await c.io.sleep(4)
    }
  }
  return ok ? 0 : 1
}
/** nc 连上以后和对面说话 */
async function talk(c: Ctx, r: Route, port: number) {
  if (r.ip === LAB.host) return port === LAB.port && c.fds.feed.tty ? c.sh.opts.dial?.(c.io) : undefined
  if (port === 22) c.out('SSH-2.0-OpenSSH_9.2p1 Debian-2+deb12u7')
  if (port === 25) c.out('220 mx1.mail.nwst.edu.cn ESMTP')
  let req = ''
  for await (const l of c.chunks()) {
    req += l
    if (port === 22) return c.out('Invalid SSH identification string.')
    if (port === 25) {
      if (/^quit/i.test(l)) return c.out('221 2.0.0 Bye')
      c.out(/^(helo|ehlo)/i.test(l) ? '250 mx1.mail.nwst.edu.cn' : '530 5.7.0 Must issue a STARTTLS command first')
    }
    if ((port === 80 || port === 443) && /\n\s*\n/.test(req)) {
      const m = /^(\S+)\s+(\S+)/.exec(req)
      if (port === 443 || !m) return c.out('HTTP/1.1 400 Bad Request\nServer: nginx/1.22.1\nConnection: close\n')
      const host = /^host:\s*(\S+)/im.exec(req)?.[1] ?? r.name
      const [status, head, body] = await respond(c, host.toLowerCase(), m[2], false)
      c.io.write(`HTTP/1.1 ${status}\n${Object.entries(head).map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${body}`)
      return
    }
  }
}

async function nmap(c: Ctx) {
  const { o, rest } = getopt(c, 's:T:p:nvPFAO', {}, 255)
  if (!rest.length) return c.out('Nmap 7.93 ( https://nmap.org )\nUsage: nmap [Scan Type(s)] [Options] {target specification}'), 255
  const at = strftime('%F %R %Z', c.sh.now(), CST)
  c.out(`Starting Nmap 7.93 ( https://nmap.org ) at ${at}`)
  const only = o.s === 'n' || o.s === 'P'
  let [total, live] = [0, 0]
  for (const t of rest) {
    const net = /^(\d+\.\d+\.\d+)\.\d+\/(\d+)$/.exec(t)
    if (net && Number(net[2]) < 24) throw new CmdError('这台机器上一次最多扫一个 /24', 1)
    const list = net ? Array.from({ length: 256 }, (_, i) => `${net[1]}.${i}`) : [t]
    if (net && net[1] !== box(c).ip.split('.').slice(0, 3).join('.')) c.sh.opts.onScan?.(t)
    for (const h of list) {
      total++
      if (total % 32 === 0) await c.io.sleep(200)
      const r = route(c, h)
      if (typeof r === 'string') {
        c.err(`Failed to resolve "${h}".`)
        continue
      }
      if (!r.up) continue
      live++
      const name = r.name !== r.ip ? r.name : Object.entries(DNS).find(([n, ip]) => ip === r.ip && !CNAME[n])?.[0]
      c.out(`Nmap scan report for ${name ? `${name} (${r.ip})` : r.ip}\nHost is up (${(0.0003 + r.via.length * 0.0005).toFixed(4)}s latency).`)
      if (only) continue
      if (!net) c.sh.opts.onScan?.(t)
      await c.io.sleep(400)
      // 不加 -p 只看一千个常见端口，4102 不在里面
      const all = r.ip === LAB.host ? [4101, 4102, 4103, 4104, 4105, 4106, 4107, 4108] : r.open
      const want = (p: number) => {
        if (!o.p) return p !== LAB.port && (p < 1024 || p === 8080)
        return o.p === '-' || o.p.split(',').some((x) => ((i, j) => p >= Number(i) && p <= Number(j ?? i))(...(x.split('-') as [string, string?])))
      }
      const seen = all.filter(want)
      const n = o.p ? (o.p === '-' ? 65535 : o.p.split(',').reduce((k, x) => k + ((i, j) => Number(j ?? i) - Number(i) + 1)(...(x.split('-') as [string, string?])), 0)) : 1000
      if (n > seen.length) c.out(`Not shown: ${n - seen.length} closed tcp ports (conn-refused)`)
      if (seen.length) c.out(['PORT     STATE SERVICE', ...seen.map((p) => `${`${p}/tcp`.padEnd(8)} open  ${SERVICE[p] ?? 'unknown'}`)].join('\n'))
      c.out('')
    }
  }
  if (!live && total === 1) c.out('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn')
  c.out(`Nmap done: ${total} IP address${total === 1 ? '' : 'es'} (${live} host${live === 1 ? '' : 's'} up) scanned in ${(0.05 + total * 0.011 + live * 0.02).toFixed(2)} seconds`)
}

const OLD = new Set(['jw.nwst.edu.cn', 'lib.nwst.edu.cn', 'campus.nwst.edu.cn', 'nic.nwst.edu.cn', 'www.nwst.edu.cn', 'nwst.edu.cn'])
const TITLES: Record<string, string> = {
  'www.nwst.edu.cn': '南梧科学技术大学', 'nwst.edu.cn': '南梧科学技术大学', 'jw.nwst.edu.cn': '综合教务系统', 'nic.nwst.edu.cn': '网络信息中心', 'campus.nwst.edu.cn': '数字校园', 'lib.nwst.edu.cn': '南梧科学技术大学图书馆',
  'learn.nwst.edu.cn': '蓝鲸教学网', 'llm.nwst.edu.cn': '南梧大模型', 'lug.nwst.edu.cn': '开物开源协会', 'mirrors.lug.nwst.edu.cn': '开源软件镜像站', 'tools.lug.nwst.edu.cn': '开物工具箱', 'git.lug.nwst.edu.cn': 'CourseGit',
  'shell.lug.nwst.edu.cn': 'Freeshell', 'teahouse.nwst.edu.cn': '南梧茶馆', 'mail.nwst.edu.cn': '学生邮箱', 'so.nwst.edu.cn': '校内搜索', 'vpn.nwst.edu.cn': 'WebVPN', '108.nwst.edu.cn': '一〇八', 'rate.nwst.edu.cn': '评课驿站', 'next.108.nwst.edu.cn': '一〇八', '4102.nwst.edu.cn': '418',
}
const page = (title: string, body: string) => `<html>\n<head><title>${title}</title></head>\n<body>\n<center><h1>${title}</h1></center>\n<hr><center>${body}</center>\n</body>\n</html>\n`


type Reply = [status: string, head: Record<string, string>, body: string]
const NGINX = { Server: 'nginx/1.22.1', 'Content-Type': 'text/html' }
const plainText = (body: string): Reply => ['200 OK', { Server: 'nginx/1.22.1', 'Content-Type': 'text/plain; charset=utf-8' }, body]
const missing = (): Reply => ['404 Not Found', NGINX, page('404 Not Found', 'nginx/1.22.1')]
const MIME: Record<string, string> = { iso: 'application/x-iso9660-image', gz: 'application/gzip', tgz: 'application/gzip', xz: 'application/x-xz', zst: 'application/zstd', bz2: 'application/x-bzip2', deb: 'application/vnd.debian.binary-package', rpm: 'application/x-rpm', zip: 'application/zip', whl: 'application/zip', json: 'application/json', xml: 'text/xml', html: 'text/html', exe: 'application/octet-stream' }
/** 镜像站的目录和文件，和网页上看到的是同一份 */
async function mirror(at: string): Promise<Reply | null> {
  const { fetchFile, isDir, list, sumOf } = await import('@/sites/mirrors/tree')
  const w = worldNow()
  const repos = at.startsWith('/coursegit-files') ? (await import('@/sites/git/state')).repos(w, await loadRepos()) : []
  const got = fetchFile(at, w.clock, repos)
  if (got) {
    const type = MIME[at.split('.').pop()!] ?? (got.text === null ? 'application/octet-stream' : 'text/plain; charset=utf-8')
    return ['200 OK', { Server: 'nginx/1.22.1', 'Content-Type': type, 'Last-Modified': strftime('%a, %d %b %Y %H:%M:%S GMT', toDate(got.at), UTC) }, got.text ?? hollow(got.size, sumOf('/' + at.split('/').filter(Boolean).join('/')))]
  }
  if (!isDir(at, repos)) return null
  if (!at.endsWith('/')) return ['301 Moved Permanently', { ...NGINX, Location: `https://mirrors.lug.nwst.edu.cn${at}/` }, page('301 Moved Permanently', 'nginx/1.22.1')]
  const rows = list(at, w.clock, repos)!.map((e) => {
    const n = e.name + (e.dir ? '/' : '')
    return `<a href="${n}">${n.length > 50 ? n.slice(0, 47) + '..>' : n}</a>${' '.repeat(Math.max(1, 51 - n.length))}${strftime('%d-%b-%Y %H:%M', toDate(e.at), CST)} ${(e.dir ? '-' : String(e.size)).padStart(19)}`
  })
  return ['200 OK', NGINX, `<html>\n<head><title>Index of ${at}</title></head>\n<body>\n<h1>Index of ${at}</h1><hr><pre><a href="../">../</a>\n${rows.join('\n')}\n</pre><hr></body>\n</html>\n`]
}

/** 校内各站的响应。单页应用本来就只返回一个空壳，能直接取到内容的是原始文件 */
async function respond(c: Ctx, host: string, path: string, https: boolean): Promise<Reply> {
  if (host === '4102.nwst.edu.cn') return ["418 I'm a teapot", { Server: 'nginx/1.22.1', 'Content-Type': 'text/plain; charset=utf-8' }, "I'm a teapot.\n"]
  if (host === 'mirrors.lug.nwst.edu.cn' && path.startsWith('/b4-archive')) return ['403 Forbidden', NGINX, page('403 Forbidden', 'nginx/1.22.1')]
  if (!(host in TITLES)) return missing()
  const old = OLD.has(host)
  if (!https && !old) return ['301 Moved Permanently', { ...NGINX, Location: `https://${host}${path}` }, page('301 Moved Permanently', 'nginx/1.22.1')]
  const at = decodeURI(path.replace(/[?#].*/, ''))
  if (host === 'git.lug.nwst.edu.cn') {
    const m = /^\/([^/]+\/[^/]+)\/raw\/([^/]+)\/(.+)$/.exec(at)
    if (m) {
      const { resolveRef } = await import('@/kernel/git')
      const { repos } = await import('@/sites/git/state')
      const repo = findRepo(repos(worldNow(), await loadRepos()), m[1])
      const hash = repo && resolveRef(repo, m[2])
      const blob = hash && repo.commits[hash].tree[m[3]]
      return blob ? plainText(repo.blobs[blob]) : ['404 Not Found', { Server: 'nginx/1.22.1', 'Content-Type': 'text/plain; charset=utf-8' }, 'Not found.\n']
    }
  }
  if (host === 'mirrors.lug.nwst.edu.cn' && at !== '/') {
    const got = await mirror(at)
    if (got) return got
    if (/\.\w+$/.test(at)) return missing()
  }
  const title = TITLES[host]
  const html = old
    ? `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">\n<html>\n<head>\n<title>${title}</title>\n</head>\n<body>\n<noscript>请启用 JavaScript 后访问本系统。</noscript>\n</body>\n</html>\n`
    : `<!doctype html>\n<html lang="zh-CN">\n<head>\n<meta charset="utf-8">\n<title>${title}</title>\n<script type="module" src="/assets/index.js"></script>\n</head>\n<body><div id="root"></div></body>\n</html>\n`
  return ['200 OK', { Server: old ? 'Apache/2.4.25 (Unix)' : 'nginx/1.22.1', 'Content-Type': 'text/html; charset=utf-8' }, html]
}
/** 自己用 python3 -m http.server 开着的 */
function local(c: Ctx, port: number, path: string): Reply | null {
  const job = c.sh.jobs.find((j) => j.state === 'Running' && new RegExp(`http\\.server(\\s+${port}|\\s*$)`).test(j.text))
  if (!job || (port !== 8000 && !job.text.includes(String(port)))) return null
  const at = c.sh.vfs.resolve(job.sh.cwd, '.' + decodeURI(path.replace(/[?#].*/, '')))
  const st = c.sh.vfs.stat(at)
  if (!st) return ['404 File not found', { Server: 'SimpleHTTP/0.6 Python/3.11.2', 'Content-Type': 'text/html;charset=utf-8' }, page('Error response', 'Error code: 404')]
  if (st.type === 'file') return ['200 OK', { Server: 'SimpleHTTP/0.6 Python/3.11.2', 'Content-Type': 'text/plain' }, c.sh.vfs.read(at)]
  return ['200 OK', { Server: 'SimpleHTTP/0.6 Python/3.11.2', 'Content-Type': 'text/html; charset=utf-8' }, `<!DOCTYPE HTML>\n<html lang="en">\n<head>\n<title>Directory listing for ${path}</title>\n</head>\n<body>\n<h1>Directory listing for ${path}</h1>\n<hr>\n<ul>\n${c.sh.vfs.list(at).map((n) => `<li><a href="${n}">${n}</a></li>`).join('\n')}\n</ul>\n<hr>\n</body>\n</html>\n`]
}

interface Got {
  url: string
  host: string
  ip: string
  port: number
  path: string
  https: boolean
  reply: Reply
}
/** 取一个网址。出错时返回 curl 的错误码和说法 */
async function fetchUrl(c: Ctx, url: string, follow: boolean, each: (g: Got) => void = () => {}): Promise<Got | [number, string]> {
  for (let n = 0; ; n++) {
    const m = /^(?:([a-z]+):\/\/)?(?:[^@/]*@)?([^/:?#]+)(?::(\d+))?([/?][^#]*)?/i.exec(url)
    if (!m) return [3, 'URL rejected: Malformed input to a URL function']
    const proto = (m[1] ?? 'http').toLowerCase()
    if (!/^https?$/.test(proto)) return [1, `Protocol "${proto}" not supported`]
    const host = m[2].toLowerCase()
    const https = proto === 'https'
    const port = Number(m[3] ?? (https ? 443 : 80))
    const path = (m[4] ?? '/').replace(/^\?/, '/?')
    const r = route(c, host)
    if (typeof r === 'string') return [6, `Could not resolve host: ${host}`]
    const own = r.ip.startsWith('127.') || r.ip === box(c).ip ? local(c, port, path) : null
    if (!r.up && !r.lost) await c.io.sleep(20_000)
    else await c.io.sleep(120)
    if (!own && (r.lost || !r.up)) return [r.lost ? 7 : 28, `Failed to connect to ${host} port ${port} after ${r.lost ? 1 : 133214} ms: Couldn't connect to server`]
    if (!own && (!r.open.includes(port) || [22, 25, 53].includes(port))) return [7, `Failed to connect to ${host} port ${port} after 1 ms: Couldn't connect to server`]
    // 实验主机只认签到页那套握手，普通请求会被直接断开
    if (r.ip === LAB.host) return [52, 'Empty reply from server']
    const got: Got = { url, host, ip: r.ip, port, path, https, reply: own ?? (await respond(c, isIp(host) ? (Object.keys(DNS).find((k) => DNS[k] === host) ?? host) : r.name, path, https)) }
    each(got)
    const to = got.reply[1].Location
    if (!follow || !to || n > 5) return got
    url = to
  }
}

async function curl(c: Ctx) {
  const { o, rest } = getopt(c, 'IisSLkfvo:OX:H:d:A:m:u:F:T:e:b:c:w:x:46gJ', { head: 'I', include: 'i', silent: 's', 'show-error': 'S', location: 'L', insecure: 'k', fail: 'f', verbose: 'v', output: 'o', 'remote-name': 'O', request: 'X', header: 'H', data: 'd', form: 'F', 'user-agent': 'A', user: 'u', 'max-time': 'm', 'connect-timeout': 'm', 'write-out': 'w', ipv4: '4', ipv6: '6', compressed: 'g', version: 'V' }, 2)
  if (o.V) return c.out('curl 7.88.1 (x86_64-pc-linux-gnu) libcurl/7.88.1 OpenSSL/3.0.17 zlib/1.2.13\nProtocols: file ftp ftps http https')
  if (!rest.length) return c.err("curl: try 'curl --help' or 'curl --manual' for more information"), 2
  let code = 0
  for (const url of rest) {
    const say = (n: number, m: string) => {
      if (!o.s || o.S) c.err(`curl: (${n}) ${m}`)
      code = n
    }
    let out = ''
    const got = await fetchUrl(c, url, !!o.L, ({ host, ip, port, path, https, reply: [status, head, body] }) => {
      const v = https ? 'HTTP/2 ' + status.replace(/ .*/, ' ') : 'HTTP/1.1 ' + status
      const heads = [v, ...Object.entries({ Date: strftime('%a, %d %b %Y %H:%M:%S GMT', c.sh.now(), UTC), ...head, 'Content-Length': byteLength(body) }).map(([k, x]) => `${https ? k.toLowerCase() : k}: ${x}`)].join('\n')
      const verb = o.X ?? (o.I ? 'HEAD' : o.d !== undefined || o.F !== undefined ? 'POST' : 'GET')
      if (o.v) c.err(`*   Trying ${o['6'] ? v6(ip) : ip}:${port}...\n* Connected to ${host} (${o['6'] ? v6(ip) : ip}) port ${port} (#0)\n> ${verb} ${path} ${https ? 'HTTP/2' : 'HTTP/1.1'}\n> Host: ${host}\n> User-Agent: ${o.A ?? 'curl/7.88.1'}\n> Accept: */*\n>\n${heads.split('\n').map((l) => '< ' + l).join('\n')}\n<`)
      if (o.I || o.i) out += heads + '\n\n'
    })
    if (Array.isArray(got)) {
      say(...got)
      continue
    }
    const [status, , body] = got.reply
    if (o.f && /^[45]/.test(status)) {
      say(22, `The requested URL returned error: ${status.slice(0, 3)}`)
      continue
    }
    if (!o.I) out += body
    if (!o.I && c.tty && !o.o && !o.O && isBinary(body)) {
      c.err('Warning: Binary output can mess up your terminal. Use "--output -" to tell \nWarning: curl to output it to your terminal anyway, or consider "--output \nWarning: <FILE>" to save to a file.')
      code = 23
      continue
    }
    const file = o.o ?? (o.O ? url.replace(/[?#].*/, '').replace(/^[a-z]+:\/\/[^/]*/i, '').split('/').pop() : undefined)
    if (o.O && !file) {
      say(23, 'Remote file name has no length!')
      continue
    }
    if (file && file !== '-') {
      try {
        if (!o.s) await c.io.sleep(wait(byteLength(out)))
        c.sh.vfs.write(c.sh.path(file), out)
        if (!o.s) c.err(`  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n100 ${String(byteLength(out)).padStart(5)}  100 ${String(byteLength(out)).padStart(5)}    0     0  ${String(byteLength(out) * 8).padStart(5)}      0 --:--:-- --:--:-- --:--:-- ${String(byteLength(out) * 8).padStart(5)}`)
      } catch (e) {
        say(23, `Failure writing output to destination: ${(e as Error).message}`)
      }
    } else c.io.write(out)
    if (o.w) c.io.write(o.w.replace(/%\{http_code\}/g, status.slice(0, 3)).replace(/\\n/g, '\n'))
  }
  return code
}

/** 校内千兆，每秒这么多字节 */
const LINE = 112 * 2 ** 20
/** 大文件也不让人真的等那么久 */
const wait = (size: number) => Math.min(2500, (size / LINE) * 1000)

async function wget(c: Ctx) {
  const { o, rest } = getopt(c, 'qO:cP:nvrp46i:U:SNt:T:', { quiet: 'q', 'output-document': 'O', continue: 'c', 'directory-prefix': 'P', 'no-verbose': 'n', recursive: 'r', 'no-check-certificate': 'k', 'user-agent': 'U', inet6: '6' })
  if (!rest.length) throw new CmdError('missing URL\nUsage: wget [OPTION]... [URL]...\n\nTry `wget --help\' for more options.')
  const say = (t: string) => !o.q && c.err(t)
  let code = 0
  for (const raw of rest) {
    const url = /^[a-z]+:\/\//i.test(raw) ? raw : 'http://' + raw
    const at = strftime('%F %T', c.sh.now(), CST)
    say(`--${at}--  ${url}`)
    const got = await fetchUrl(c, url, true, (g) => {
      say(`Resolving ${g.host} (${g.host})... ${g.ip}\nConnecting to ${g.host} (${g.host})|${g.ip}|:${g.port}... connected.\nHTTP request sent, awaiting response... ${g.reply[0]}`)
      if (g.reply[1].Location) say(`Location: ${g.reply[1].Location} [following]\n--${at}--  ${g.reply[1].Location}`)
    })
    if (Array.isArray(got)) {
      const [n, m] = got
      const host = url.replace(/^[a-z]+:\/\//i, '').replace(/[/:].*/, '')
      say(n === 6 ? `Resolving ${host} (${host})... failed: Name or service not known.\nwget: unable to resolve host address ‘${host}’` : n === 52 ? 'HTTP request sent, awaiting response... No data received.' : `Connecting to ${host}... failed: ${n === 28 ? 'Connection timed out' : n === 7 ? 'Connection refused' : m}.`)
      code = 4
      continue
    }
    const { reply: [status, head, body] } = got
    if (!status.startsWith('200')) {
      say(`${at} ERROR ${status.slice(0, 3)}: ${status.slice(4)}.\n`)
      code = 8
      continue
    }
    if (o.O === '-') {
      c.io.write(body)
      continue
    }
    const base = o.O ?? (url.replace(/[?#].*/, '').replace(/^[a-z]+:\/\/[^/]*/i, '').split('/').pop() || 'index.html')
    let name = (o.P ? o.P.replace(/\/$/, '') + '/' : '') + base
    // 同名的不覆盖，加 .1
    if (o.O === undefined && !o.c) for (let i = 1; c.sh.vfs.stat(c.sh.path(name)); i++) name = `${o.P ? o.P.replace(/\/$/, '') + '/' : ''}${base}.${i}`
    const size = byteLength(body)
    const secs = size / LINE
    say(`Length: ${size}${size > 1023 ? ` (${human(size)})` : ''} [${head['Content-Type'].replace(/;.*/, '')}]\nSaving to: ‘${name}’\n`)
    // 进度条在同一行里往前走
    if (secs > 1 && c.tty && c.term && !o.q)
      for (let i = 1; i < 10; i++) {
        c.io.write(`\r${name.padEnd(20).slice(0, 20)} ${String(i * 10).padStart(2)}%[${'='.repeat(i * 2 - 1)}>${' '.repeat(19 - i * 2)}] ${human((size * i) / 10).padStart(7)}  ${(LINE / 2 ** 20).toFixed(0)}MB/s    eta ${Math.ceil(secs * (1 - i / 10))}s  `)
        await c.io.sleep(wait(size) / 9)
      }
    try {
      c.sh.vfs.write(c.sh.path(name), body, { mtime: head['Last-Modified'] ? new Date(head['Last-Modified']) : undefined })
    } catch (e) {
      say(`\n${name}: ${(e as Error).message}\n\nCannot write to ‘${name}’ (${(e as Error).message}).`)
      code = 3
      continue
    }
    say(`${secs > 1 && c.tty && c.term ? '\r' : ''}${name.padEnd(20).slice(0, 20)}100%[===================>] ${human(size).padStart(7)}  ${secs > 1 ? `${(LINE / 2 ** 20).toFixed(0)}MB/s    in ${secs.toFixed(0)}s     ` : '--.-KB/s    in 0s      '}\n\n${at} (${secs > 1 ? (LINE / 2 ** 20).toFixed(0) : (size / 1024 / 18 + 0.8).toFixed(2)} MB/s) - ‘${name}’ saved [${size}/${size}]\n`)
  }
  return code
}

// ---- 域名查询 ----

const SOA = 'nwst.edu.cn.\t\t300\tIN\tSOA\tns1.nwst.edu.cn. hostmaster.nwst.edu.cn. 2026092001 3600 600 604800 300'
/** 向 DNS 服务器问一个名字：记录，或者出错的状态 */
function query(c: Ctx, name: string, type: string): { rows: [string, string, string][]; status: 'NOERROR' | 'NXDOMAIN' | 'REFUSED' | 'TIMEOUT' } {
  const n = name.toLowerCase().replace(/\.$/, '')
  if (cut()) return { rows: [], status: 'TIMEOUT' }
  if (type === 'PTR') {
    const hit = Object.entries(DNS).filter(([k, ip]) => ip === n && !CNAME[k] && k !== '4102.nwst.edu.cn')
    const rev = n.split('.').reverse().join('.') + '.in-addr.arpa'
    return { rows: hit.map(([k]) => [rev, 'PTR', k + '.']), status: hit.length ? 'NOERROR' : 'NXDOMAIN' }
  }
  if (!n.endsWith('nwst.edu.cn')) return { rows: [], status: 'REFUSED' }
  const rows: [string, string, string][] = []
  const to = CNAME[n]
  if (to && /^(A|AAAA|CNAME|ANY)$/.test(type)) rows.push([n, 'CNAME', to + '.'])
  const at = to ?? n
  if (/^(A|ANY)$/.test(type) && DNS[at]) rows.push([at, 'A', DNS[at]])
  if (type === 'AAAA' && DNS[at]) rows.push([at, 'AAAA', v6(DNS[at])])
  if (/^(MX|ANY)$/.test(type) && MX[n]) rows.push([n, 'MX', `10 ${MX[n]}.`])
  if (type === 'NS' && n === 'nwst.edu.cn') rows.push([n, 'NS', 'ns1.nwst.edu.cn.'], [n, 'NS', 'ns2.nwst.edu.cn.'])
  return { rows, status: rows.length || DNS[n] || MX[n] ? 'NOERROR' : 'NXDOMAIN' }
}
const ns = (c: Ctx) => {
  try {
    return /^nameserver\s+(\S+)/m.exec(c.sh.vfs.read('/etc/resolv.conf'))?.[1] ?? '10.1.0.2'
  } catch {
    return '10.1.0.2'
  }
}
const TYPES = /^(A|AAAA|MX|NS|CNAME|PTR|TXT|SOA|ANY)$/i

async function dig(c: Ctx) {
  let [type, server, name] = ['A', ns(c), '']
  const flags = new Set<string>()
  for (let i = 0; i < c.args.length; i++) {
    const a = c.args[i]
    if (a[0] === '@') server = a.slice(1)
    else if (a[0] === '+') flags.add(a.slice(1))
    else if (a === '-x') (type = 'PTR'), (name = c.args[++i] ?? '')
    else if (a === '-t') type = (c.args[++i] ?? 'A').toUpperCase()
    else if (TYPES.test(a) && (name || c.args.length > i + 1)) type = a.toUpperCase()
    else if (!a.startsWith('-')) name = a
  }
  const s = resolve(c, server)
  const live = typeof s !== 'string' && reach(c, s.ip)
  if (!live || !live.up || !live.open.includes(53)) {
    await c.io.sleep(5000)
    c.out(`\n; <<>> DiG 9.18.33-1~deb12u2-Debian <<>> ${c.args.join(' ')}\n;; global options: +cmd\n;; connection timed out; no servers could be reached`)
    return 9
  }
  if (!name) (name = 'nwst.edu.cn'), (type = 'NS')
  const q = query(c, name, type)
  if (flags.has('short')) return q.rows.forEach((r) => c.out(r[2]))
  const dot = (n: string) => (type === 'PTR' ? name.split('.').reverse().join('.') + '.in-addr.arpa' : n) + '.'
  const row = (r: string[]) => `${(r[0] + '.').padEnd(24)}300\tIN\t${r[1]}\t${r[2]}`
  const id = 10000 + Math.floor(jitter(name + type) * 50000)
  c.out(`\n; <<>> DiG 9.18.33-1~deb12u2-Debian <<>> ${c.args.join(' ')}\n;; global options: +cmd\n;; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${q.status}, id: ${id}\n;; flags: qr ${q.status === 'REFUSED' ? '' : 'aa '}rd ra; QUERY: 1, ANSWER: ${q.rows.length}, AUTHORITY: ${q.rows.length || q.status === 'REFUSED' ? 0 : 1}, ADDITIONAL: 1`)
  c.out(`\n;; QUESTION SECTION:\n;${dot(name.replace(/\.$/, '')).padEnd(31)}IN\t${type}`)
  if (q.rows.length) c.out(`\n;; ANSWER SECTION:\n${q.rows.map(row).join('\n')}`)
  else if (q.status !== 'REFUSED') c.out(`\n;; AUTHORITY SECTION:\n${SOA}`)
  c.out(`\n;; Query time: ${jitter(name) > 0.5 ? 1 : 0} msec\n;; SERVER: ${server}#53(${server}) (UDP)\n;; WHEN: ${strftime('%a %b %d %H:%M:%S %Z %Y', c.sh.now(), CST)}\n;; MSG SIZE  rcvd: ${64 + q.rows.length * 16}\n`)
}

export const net = defs({
  ping,
  ping6: (c) => ((c.args = ['-6', ...c.args]), ping(c)),
  traceroute,
  tracepath: traceroute,
  nc,
  netcat: nc,
  nmap,
  curl,
  wget,
  dig,
  async host(c) {
    const { o, rest } = getopt(c, 't:av')
    const name = rest[0]
    if (!name) return c.err('Usage: host [-t type] hostname [server]'), 1
    const say: Record<string, string> = { A: 'has address', AAAA: 'has IPv6 address', MX: 'mail is handled by', CNAME: 'is an alias for', NS: 'name server', PTR: 'domain name pointer' }
    const type = isIp(name) ? ['PTR'] : o.t ? [o.t.toUpperCase()] : ['A', 'AAAA', 'MX']
    const all = type.map((t) => query(c, name, t))
    if (all[0].status === 'TIMEOUT') return await c.io.sleep(5000), c.out(';; connection timed out; no servers could be reached'), 1
    if (all[0].status !== 'NOERROR') return c.out(`Host ${name} not found: ${all[0].status === 'REFUSED' ? '5(REFUSED)' : '3(NXDOMAIN)'}`), 1
    const rows = [...new Set(all.flatMap((q) => q.rows).map((r) => `${r[0]} ${say[r[1]]} ${r[2]}`))]
    c.out(rows.join('\n') || `${name} has no ${type[0]} record`)
  },
  async nslookup(c) {
    const args = c.args.filter((a) => !a.startsWith('-'))
    const type = /-(?:type|q|querytype)=(\w+)/i.exec(c.args.join(' '))?.[1].toUpperCase()
    const [name, server = ns(c)] = args
    if (!name) throw new CmdError('用法: nslookup 域名 [服务器]')
    const q = query(c, name, isIp(name) ? 'PTR' : (type ?? 'A'))
    if (q.status === 'TIMEOUT') return await c.io.sleep(5000), c.out(';; connection timed out; no servers could be reached\n'), 1
    if (q.rows[0]?.[1] === 'PTR') return q.rows.forEach((r) => c.out(`${r[0]}\tname = ${r[2]}`))
    if (isIp(name)) return c.out(`** server can't find ${name.split('.').reverse().join('.')}.in-addr.arpa: NXDOMAIN`), 1
    c.io.write(`Server:\t\t${server}\nAddress:\t${server}#53\n\n`)
    if (q.status !== 'NOERROR') return c.out(`** server can't find ${name}: ${q.status}\n`), 1
    for (const [n, t, v] of q.rows) c.out(t === 'A' || t === 'AAAA' ? `Name:\t${n}\nAddress: ${v}` : t === 'CNAME' ? `${n}\tcanonical name = ${v}` : t === 'MX' ? `${n}\tmail exchanger = ${v}` : `${n}\tnameserver = ${v}`)
    c.out('')
  },
  ip(c) {
    const b = box(c)
    const brief = c.args.includes('-br') || c.args.includes('-brief')
    const [obj = '', verb = 'show', ...rest] = c.args.filter((a) => !a.startsWith('-'))
    const is = (full: string) => obj && full.startsWith(obj)
    if (/^(add|del|set|flush|change)$/.test(verb)) return c.err('RTNETLINK answers: Operation not permitted'), 2
    const cast = b.ip.split('.').slice(0, 3).join('.') + '.255'
    if (is('address') || is('link')) {
      const addr = is('address')
      if (brief) return c.out(`lo               UNKNOWN        ${addr ? '127.0.0.1/8 ::1/128' : '00:00:00:00:00:00'} \n${b.dev.padEnd(16)} UP             ${addr ? `${b.ip}/${b.bits} ${v6(b.ip)}/64` : b.mac} `)
      c.out(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000\n    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00`)
      if (addr) c.out('    inet 127.0.0.1/8 scope host lo\n       valid_lft forever preferred_lft forever\n    inet6 ::1/128 scope host \n       valid_lft forever preferred_lft forever')
      c.out(`2: ${b.dev}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP group default qlen 1000\n    link/ether ${b.mac} brd ff:ff:ff:ff:ff:ff`)
      if (addr) c.out(`    inet ${b.ip}/${b.bits} brd ${cast} scope global ${b.dev}\n       valid_lft forever preferred_lft forever`)
      // 地下那一段没有 IPv6
      if (addr && b === FREESHELL) c.out(`    inet6 ${v6(b.ip)}/64 scope global \n       valid_lft forever preferred_lft forever`)
      return
    }
    if (is('route')) {
      if (verb === 'get') return rest[0] ? c.out(`${rest[0]} ${reach(c, rest[0]).via.length ? `via ${b.gw} ` : ''}dev ${b.dev} src ${b.ip} uid ${c.sh.uid(c.sh.opts.user)} \n    cache `) : (c.err('need at least a destination address'), 1)
      return c.out(`default via ${b.gw} dev ${b.dev} onlink \n${b.ip.replace(/\d+$/, '0')}/${b.bits} dev ${b.dev} proto kernel scope link src ${b.ip} `)
    }
    if (is('neighbour') || is('neighbor')) return c.out(`${b.gw} dev ${b.dev} lladdr 00:1e:c9:5a:20:01 REACHABLE`)
    if (!obj) return c.err('Usage: ip [ OPTIONS ] OBJECT { COMMAND | help }\n       OBJECT := { address | link | neighbour | route }'), 255
    c.err(`Object "${obj}" is unknown, try "ip help".`)
    return 1
  },
  ss(c) {
    const f = c.args.join('')
    const b = box(c)
    const head = 'State      Recv-Q Send-Q  Local Address:Port    Peer Address:Port'
    const row = (s: string, a: string, p: string) => `${s.padEnd(10)} 0      ${s === 'LISTEN' ? '128   ' : '0     '} ${a.padStart(18)}   ${p.padStart(18)}`
    const rows: string[] = []
    if (/l|a/.test(f)) for (const p of (PORTS[b.ip] ?? [22]).filter((x) => x !== 80 && x !== 443)) rows.push(row('LISTEN', `0.0.0.0:${p}`, '0.0.0.0:*'))
    for (const j of c.sh.jobs) if (j.state === 'Running' && /http\.server|nc\b.*-\w*l/.test(j.text)) rows.push(row('LISTEN', `0.0.0.0:${/(\d{4,5})/.exec(j.text)?.[1] ?? 8000}`, '0.0.0.0:*'))
    if (!/l/.test(f)) rows.push(row('ESTAB', `${b.ip}:${b === FREESHELL ? 22 : LAB.port}`, '10.35.8.142:51824'))
    c.out([head, ...rows].join('\n'))
  },
  arp: (c) => c.out(`? (${box(c).gw}) at 00:1e:c9:5a:20:01 [ether] on ${box(c).dev}`),
})
