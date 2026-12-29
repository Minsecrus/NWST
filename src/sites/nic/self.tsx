import { useState } from 'react'
import { dateText } from '@/kernel/clock'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { Side, Sure } from '@/sites/www/parts'
import { saveFile } from '@/world/files'
import { act, of, useWorld } from '@/world/ledger'
import { ME } from '@/world/me'
import { stamp } from '@/world/time'
import { LIMIT, online, QUOTA, sessions, usage } from './access'
import { Ports, PortTicket } from './port'
import { ipsOf, ovpn, prefixOf, serialFor, SWITCH, USES, vpnOf } from './world'

const PAGES: [string, string][] = [['/self', '在线设备'], ['/self/log', '接入记录'], ['/self/usage', '流量'], ['/self/port', '网络报修'], ['/self/vpn', 'VPN'], ['/self/mail', '邮箱前缀'], ['/self/ip', '固定地址']]

export function Self({ page, id }: { page: string; id?: string }) {
  const body =
    page === '' ? <Devices /> : page === 'log' ? <Log /> : page === 'usage' ? <Usage /> : page === 'port' ? id ? <PortTicket no={id} /> : <Ports /> : page === 'vpn' ? <Vpn /> : page === 'mail' ? <Prefix /> : page === 'ip' ? <Ip /> : undefined
  if (!body || (id && page !== 'port')) return <None />
  return <Side items={PAGES}>{body}</Side>
}
function None() {
  useTitle('找不到页面')
  usePageShot(null)
  return <p>您访问的页面不存在。</p>
}

function Devices() {
  const w = useWorld()
  const list = online(w)
  const [edit, setEdit] = useState('')
  const [name, setName] = useState('')
  useTitle('在线设备')
  usePageShot({ title: `在线设备 ${ME.id}`, lines: list.map((d) => `${d.name}　${d.dev.mac}　${d.place}　${stamp(d.since).slice(5)}`) })
  return (
    <>
      <h1>在线设备</h1>
      <p>同时在线上限 {LIMIT} 台，当前 {list.length} 台。</p>
      <div className="www-wide">
        <table className="full nic-devs">
          <thead><tr><th>设备</th><th>地址</th><th>接入点</th><th></th></tr></thead>
          <tbody>
            {list.map((d) => (
              <tr key={d.dev.id}>
                <td>
                  {edit === d.dev.id ? (
                    <form onSubmit={(e) => (e.preventDefault(), name.trim() && name.trim() !== d.name && act('nic.alias', { dev: d.dev.id, name: name.trim() }), setEdit(''))}>
                      <input type="text" size={8} maxLength={12} autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-label="设备名称" /> <button>保存</button>
                    </form>
                  ) : (
                    <>{d.name}　<button className="www-text" onClick={() => (setEdit(d.dev.id), setName(d.name))}>改名</button></>
                  )}
                </td>
                <td className="num">{d.dev.ip}<br />{d.dev.mac}{d.dev.random && '（随机）'}</td>
                <td>{d.place}<br />{stamp(d.since).slice(5)} 接入</td>
                <td>{d.dev.id === 'pc' ? '本机' : <Sure label="下线" ask="断开这台设备？" onYes={() => act('nic.kick', { dev: d.dev.id })} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>手机开着“随机地址”时，每换一次就算一台新设备，旧的要在这里下线才会放出名额。关掉的办法见<A href="/help/wifi">连接无线网络</A>。不认识的设备，下线以后请马上改密码。</p>
    </>
  )
}

const DAY = 1440
function Log() {
  const { query } = useSite()
  const w = useWorld()
  const today = Math.floor(w.clock / DAY)
  const days = Array.from({ length: 7 }, (_, i) => (today - i) * DAY)
  const pick = days.find((d) => dateText(d) === query.get('d')) ?? days[0]
  const list = sessions(w, pick)
  const names = new Map(of(w, 'nic.alias').map((a) => [a.dev, a.name]))
  useTitle('接入记录')
  usePageShot({ title: `接入记录 ${dateText(pick)}`, lines: list.slice(0, 10).map((s) => `${stamp(s.from).slice(11)}–${s.to ? stamp(s.to).slice(11) : ''}　${names.get(s.dev.id) ?? s.dev.name}　${s.place}`) })
  return (
    <>
      <h1>接入记录</h1>
      <nav className="www-kinds">{days.map((d) => <A key={d} href={`/self/log?d=${dateText(d)}`} aria-current={d === pick ? 'true' : undefined}>{dateText(d).slice(5)}</A>)}</nav>
      <div className="www-wide">
        <table className="full nic-devs">
          <thead><tr><th>接入</th><th>断开</th><th>设备</th><th>接入点</th><th>地址</th></tr></thead>
          <tbody>
            {list.map((s) => (
              <tr key={s.dev.id + s.from}>
                <td className="num">{stamp(s.from).slice(11)}</td>
                <td className="num">{s.to === undefined ? '' : s.to >= pick + DAY ? '次日' : stamp(s.to).slice(11)}</td>
                <td>{names.get(s.dev.id) ?? s.dev.name}</td>
                <td>{s.place}</td>
                <td className="num">{s.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>接入记录保留 180 天，只有本人和处理安全事件的工程师能查。</p>
    </>
  )
}

function Usage() {
  const w = useWorld()
  const list = usage(w, 14)
  const month = usage(w, 31).filter((u) => u.date.slice(0, 7) === dateText(w.clock).slice(0, 7)).reduce((s, u) => s + u.out, 0)
  useTitle('流量')
  usePageShot({ title: '流量', lines: [`本月外网 ${month.toFixed(1)} GB`, ...list.slice(0, 7).map((u) => `${u.date} ${u.out.toFixed(2)} GB`)] })
  return (
    <>
      <h1>流量</h1>
      <p>本月外网下行 {month.toFixed(1)} GB。每月 {QUOTA} GB 以内不限速，超过以后限到 10 Mbps，下月 1 日恢复，不收费。校内访问不计。</p>
      <table>
        <thead><tr><th>日期</th><th>外网下行 GB</th><th>外网上行 GB</th><th>校内 GB</th></tr></thead>
        <tbody>{list.map((u) => <tr key={u.date}><td className="num">{u.date}</td><td className="num nic-r">{u.out.toFixed(2)}</td><td className="num nic-r">{u.up.toFixed(2)}</td><td className="num nic-r">{u.inner.toFixed(2)}</td></tr>)}</tbody>
      </table>
    </>
  )
}

const FOR = ['查图书馆数据库', '使用“一〇八”平台', '访问教务和教学网', '其他']
function Vpn() {
  const w = useWorld()
  const now = vpnOf(w)
  const n = of(w, 'nic.vpn').length
  const [use, setUse] = useState(FOR[0])
  useTitle('VPN')
  usePageShot({ title: 'VPN', lines: now ? [`${ME.id} 已开通`, `证书序列号 ${now.serial}`, '有效期至 2027-09-30'] : [`${ME.id} 未开通`] })
  const issue = (u: string) => act('nic.vpn', { on: true, use: u, serial: serialFor(n) })
  return (
    <>
      <h1>VPN</h1>
      {now ? (
        <>
          <table className="www-form">
            <tbody>
              <tr><th>用途</th><td>{now.use}</td></tr>
              <tr><th>证书序列号</th><td className="num">{now.serial}</td></tr>
              <tr><th>有效期</th><td className="num">{stamp(now.at).slice(0, 10)} 至 2027-09-30</td></tr>
              <tr><th>配置文件</th><td><button className="www-text" onClick={() => saveFile(w, 'nwst.ovpn', ovpn(now.serial), 'nic.nwst.edu.cn')}>nwst.ovpn</button></td></tr>
            </tbody>
          </table>
          <div className="www-act">
            <Sure label="重新签发" ask="旧的配置文件会立即作废，确定？" onYes={() => issue(now.use)} />
            <Sure label="停用" ask="确定停用？" onYes={() => act('nic.vpn', { on: false, use: now.use, serial: now.serial })} />
          </div>
        </>
      ) : (
        <form onSubmit={(e) => (e.preventDefault(), issue(use))}>
          <table className="www-form">
            <tbody>
              <tr><th>账号</th><td className="num">{ME.id}</td></tr>
              <tr><th>用途</th><td>{FOR.map((f) => <label key={f}><input type="radio" name="use" checked={use === f} onChange={() => setUse(f)} />{f}</label>)}</td></tr>
            </tbody>
          </table>
          <div className="www-act"><button>开通</button></div>
        </form>
      )}
      <p className="www-back">各系统怎么装，见<A href="/help/vpn">在校外访问校内网站</A>。</p>
    </>
  )
}

/** 不能用的前缀：部门、系统保留，和已经有人用的 */
const KEPT = /^(admin|root|noc|nwst|mail|post(master)?|webmaster|jiaowu|jwc|xiaozhang|baoxiu|lib|learn|student|teacher|test|null|info|support|security|abuse)\d*$/
const USED = new Set(['bisy', 'yian_che', 'jiashu_chen', 'feifei_deng', 'zimo_h', 'epoch0', 'bowenli_26', 'galaxy_li', 'notthatjeremy', 'three_cows', 'tankexin', 'changshan_zhao', 'zhujiahao', 'yuxia', 'biran', 'shiyu', 'zhuangx', 'jane', 'fermi_bike', 'epsilon_zero', 'zero_index', 'momo', 'hello', 'nanwu', 'lucky', 'panda', 'leaf'])
export function checkPrefix(s: string): string {
  if (!/^[a-z0-9_]{4,16}$/.test(s)) return '前缀为 4 到 16 位小写字母、数字或下划线。'
  if (s === ME.user) return '和现在的一样。'
  if (/^\d+$/.test(s)) return '不能全是数字。'
  if (s === 'cy_ops') return '这个前缀的账号已注销，不再分配。'
  if (KEPT.test(s)) return '这个前缀保留给学校部门使用。'
  if (USED.has(s)) return '已经有人用了。'
  return ''
}
function Prefix() {
  const w = useWorld()
  const now = prefixOf(w)
  const [to, setTo] = useState('')
  const [err, setErr] = useState('')
  useTitle('邮箱前缀')
  usePageShot({ title: '邮箱前缀', lines: [`现在 ${ME.mail}`, ...(now ? [`改为 ${now.act.to}@mail.nwst.edu.cn，${now.passed <= w.clock ? '已通过' : '待审核'}`] : [])] })
  const submit = () => {
    const s = to.trim()
    const e = checkPrefix(s)
    if (e) return setErr(e)
    act('nic.prefix', { to: s })
    setTo('')
  }
  return (
    <>
      <h1>邮箱前缀</h1>
      <form onSubmit={(e) => (e.preventDefault(), submit())}>
        <table className="www-form">
          <tbody>
            <tr><th>现在</th><td className="num">{ME.mail}</td></tr>
            {now ? (
              <>
                <tr><th>改为</th><td className="num">{now.act.to}@mail.nwst.edu.cn</td></tr>
                <tr><th>进度</th><td>{now.passed <= w.clock ? `已通过，${SWITCH}切换` : `${stamp(now.act.at)} 提交，待审核`}</td></tr>
              </>
            ) : (
              <tr><th>改为</th><td><input type="text" size={18} value={to} onChange={(e) => (setTo(e.target.value), setErr(''))} spellCheck={false} aria-label="新前缀" /> <span className="num">@mail.nwst.edu.cn</span></td></tr>
            )}
          </tbody>
        </table>
        <div className="www-act">
          {now ? <Sure label="撤回" ask="确定撤回？" onYes={() => act('nic.unprefix', { prefix: now.act.id })} /> : <button disabled={!to.trim()}>提交</button>}
          {err && <span className="red">{err}</span>}
        </div>
      </form>
      <p className="www-back">每人只能改一次。{SWITCH}统一切换，切换后旧地址立即失效，发到旧地址的信会被退回。请先把用旧地址注册的账号换过来。</p>
    </>
  )
}

function Ip() {
  const w = useWorld()
  const list = ipsOf(w)
  const blank = { use: USES[0] as string, place: '', mac: '', until: '2027-01-10', teacher: '' }
  const [d, set] = useState(blank)
  const [err, setErr] = useState('')
  useTitle('固定地址')
  usePageShot({ title: '固定地址', lines: list.length ? list.map(({ a, v, off }) => `${a.place}　${a.mac}　${off ? '已释放' : v.at > w.clock ? '待审核' : v.ip ?? '未通过'}`) : ['没有申请过固定地址'] })
  const edit = (p: Partial<typeof blank>) => (set({ ...d, ...p }), setErr(''))
  const submit = () => {
    const mac = d.mac.trim().toUpperCase().replace(/-/g, ':')
    if (!d.place.trim()) return setErr('请填写设备放在哪里。')
    if (!/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(mac)) return setErr('物理地址应为 3C:9C:0F:5A:21:7E 的形式。')
    act('nic.ip', { use: d.use, place: d.place.trim(), mac, until: d.until, teacher: d.teacher.trim() })
    set(blank)
  }
  return (
    <>
      <h1>固定地址</h1>
      {list.length > 0 && (
        <div className="www-wide">
          <table className="full nic-devs">
            <thead><tr><th>申请时间</th><th>用途</th><th>位置</th><th>物理地址</th><th>结果</th><th></th></tr></thead>
            <tbody>
              {list.map(({ a, v, off }) => (
                <tr key={a.id}>
                  <td className="num">{stamp(a.at).slice(5)}</td><td>{a.use}</td><td>{a.place}</td><td className="num">{a.mac}</td>
                  <td>{off ? '已释放' : v.at > w.clock ? '待审核' : v.ip ? <span className="num">{v.ip}，到 {a.until}</span> : v.text}</td>
                  <td>{!off && (v.at > w.clock || v.ip) && <Sure label={v.at > w.clock ? '撤回' : '释放'} ask="确定？" onYes={() => act('nic.unip', { ip: a.id })} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className="nic-gap" onSubmit={(e) => (e.preventDefault(), submit())}>
        <table className="www-form">
          <tbody>
            <tr><th>用途</th><td>{USES.map((u) => <label key={u}><input type="radio" name="use" checked={d.use === u} onChange={() => edit({ use: u })} />{u}</label>)}</td></tr>
            <tr><th>位置</th><td><input type="text" size={28} value={d.place} onChange={(e) => edit({ place: e.target.value })} placeholder="楼和房间" aria-label="位置" /></td></tr>
            <tr><th>物理地址</th><td><input type="text" size={20} value={d.mac} onChange={(e) => edit({ mac: e.target.value })} spellCheck={false} aria-label="物理地址" /></td></tr>
            <tr><th>用到</th><td><select value={d.until} onChange={(e) => edit({ until: e.target.value })} aria-label="期限"><option value="2027-01-10">本学期末</option><option value="2027-06-27">本学年末</option></select></td></tr>
            <tr><th>指导教师邮箱</th><td><input type="text" size={28} value={d.teacher} onChange={(e) => edit({ teacher: e.target.value })} spellCheck={false} aria-label="指导教师邮箱" /></td></tr>
          </tbody>
        </table>
        <div className="www-act"><button>提交</button>{err && <span className="red">{err}</span>}</div>
      </form>
    </>
  )
}
