import { useEffect, useRef, useState } from 'react'
import { LAB } from '@/kernel/facts'
import { useFlag, usePageShot, useSite, useTitle } from '@/kernel/site'
import { DNS, subnetOf } from './data'

type Tool = 'ping' | 'trace' | 'port'
const TOOLS: [Tool, string][] = [['ping', 'Ping'], ['trace', 'Traceroute'], ['port', '端口探测']]
/** 一行输出，以及在它之前等多少毫秒 */
type Line = [wait: number, text: string]

const GW = '10.1.1.1'
const CORE = '10.0.0.1'
/** 各区汇聚交换机，按第二段地址找 */
const AGG: Record<string, string> = { '2': '10.0.0.6', '3': '10.0.0.10', '4': '10.0.0.14', '5': '10.0.0.14', '16': '10.0.0.6', '17': '10.0.0.10', '20': '10.0.0.18' }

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
  const path = ip.startsWith('10.1.1.') ? [] : seg === '1' ? [GW] : seg === '0' ? [GW] : AGG[seg] ? [GW, CORE, AGG[seg]] : [GW, CORE]
  // 各网段的 .1 就在最后一跳路由器上
  const gateway = !!net && ip === net.cidr.replace(/0\/\d+$/, '1')
  const via = gateway ? path.slice(0, -1) : path
  const lab = ip === LAB.host
  const site = Object.values(DNS).includes(ip)
  const router = [GW, CORE, ...Object.values(AGG)].includes(ip)
  return { ip, via, lost: !net, up: lab ? !asleep : site || router || gateway, open: lab ? [LAB.port] : site ? [80, 443] : [] }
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
    out[out.length - 1][1] = ` 2  ${CORE}  ${ms(1.1, name, 0)} ms !N  ${ms(1.1, name, 1)} ms !N  ${ms(1.1, name, 2)} ms !N`
    return out
  }
  if (t.up) out.push([260, row(via.length + 1, t.ip)])
  else for (let i = via.length + 1; i <= max; i++) out.push([420, `${String(i).padStart(2)}  * * *`])
  return out
}

function port(name: string, t: Target, p: number): Line[] {
  const who = name === t.ip ? name : `${name} (${t.ip})`
  if (t.lost) return [[300, `nc: connect to ${who} port ${p} (tcp) failed: Network is unreachable`]]
  if (!t.up) return [[3000, `nc: connect to ${who} port ${p} (tcp) timed out: Operation now in progress`], [0, `${p}/tcp  超时，无响应`]]
  return t.open.includes(p)
    ? [[400, `Connection to ${who} ${p} port [tcp/*] succeeded!`], [0, `${p}/tcp  开放`]]
    : [[400, `nc: connect to ${who} port ${p} (tcp) failed: Connection refused`], [0, `${p}/tcp  关闭，拒绝连接`]]
}

/** 校验并生成输出。返回字符串表示表单报错。 */
function plan(tool: Tool, raw: string, p: string, asleep: boolean): string | Line[] {
  const host = raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  if (!host) return '请输入地址。'
  if (!/^[a-z0-9.-]+$/.test(host)) return '地址格式不正确，只填 IP 或域名。'
  const isIp = /^\d+(\.\d+){3}$/.test(host)
  if (isIp && host.split('.').some((x) => +x > 255)) return '地址格式不正确，只填 IP 或域名。'
  if (isIp ? !host.startsWith('10.') : !/(^|\.)nwst\.edu\.cn$/.test(host)) return '仅支持校内地址（10.0.0.0/8 及 nwst.edu.cn 域名）。'
  if (tool === 'port' && !(/^\d+$/.test(p) && +p >= 1 && +p <= 65535)) return '端口应为 1 至 65535 之间的数字。'
  const ip = isIp ? host : DNS[host]
  if (!ip) return [[600, `${tool === 'trace' ? 'traceroute' : tool === 'port' ? 'nc' : 'ping'}: ${host}: Name or service not known`]]
  const t = locate(ip, asleep)
  return tool === 'ping' ? ping(host, t) : tool === 'trace' ? trace(host, t) : port(host, t, +p)
}

export function Diag() {
  const { query, go } = useSite()
  const asleep = useFlag<string>('ending') === 'HALT'
  const host = query.get('host') ?? ''
  const p = query.get('port') ?? ''
  const tool = TOOLS.find(([k]) => k === query.get('tool'))?.[0] ?? 'ping'
  const asked = query.has('host')
  const [pick, setPick] = useState<Tool>(tool)
  const [out, setOut] = useState<string[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pre = useRef<HTMLPreElement>(null)

  useEffect(() => {
    setPick(tool)
    setOut([])
    setError('')
    setBusy(false)
    if (!asked) return
    const lines = plan(tool, host, p, asleep)
    if (typeof lines === 'string') return setError(lines)
    let timer = 0
    const step = (i: number) => {
      if (i === lines.length) return setBusy(false)
      timer = window.setTimeout(() => {
        setOut((o) => [...o, lines[i][1]])
        step(i + 1)
      }, lines[i][0])
    }
    setBusy(true)
    step(0)
    return () => clearTimeout(timer)
  }, [asked, tool, host, p, asleep])

  // 新版 Chrome 的 scrollIntoView 返回 Promise，不能当清理函数交回去
  useEffect(() => void pre.current?.scrollIntoView({ block: 'nearest' }), [out])

  const label = TOOLS.find(([k]) => k === tool)![1]
  useTitle('在线诊断')
  usePageShot(out.length ? { title: `在线诊断 ${label} ${host}${tool === 'port' ? ' ' + p : ''}`, lines: out.filter(Boolean).slice(-8) } : null)

  return (
    <>
      <form
        key={query.toString()}
        className="nic-diag"
        onSubmit={(e) => {
          e.preventDefault()
          const f = new FormData(e.currentTarget)
          const q = new URLSearchParams({ tool: pick, host: String(f.get('host')).trim() })
          if (pick === 'port') q.set('port', String(f.get('port')).trim())
          go('/diag?' + q)
        }}
      >
        <select value={pick} onChange={(e) => setPick(e.target.value as Tool)} aria-label="工具">
          {TOOLS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
        </select>
        <label>地址 <input type="text" name="host" size={28} defaultValue={host} placeholder="例如 jw.nwst.edu.cn" autoComplete="off" spellCheck={false} /></label>
        {pick === 'port' && <label>端口 <input type="text" name="port" size={6} defaultValue={p} inputMode="numeric" autoComplete="off" /></label>}
        <button disabled={busy}>开始</button>
      </form>
      {error && <p className="red">{error}</p>}
      {out.length > 0 && <pre ref={pre}>{out.join('\n')}{busy && '\n'}</pre>}
    </>
  )
}
