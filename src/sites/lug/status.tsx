import { A, usePageShot, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { clockOf, stamp } from '@/world/time'

interface Outage {
  from: string
  to: string
  what: string
  log?: string
}
const SERVICES: { name: string; url: string; past: Outage[] }[] = [
  {
    name: 'CourseGit', url: 'git.lug.nwst.edu.cn',
    past: [
      { from: '2026-09-22 23:00', to: '2026-09-22 23:21', what: '升级停机', log: '20260922-2334' },
      { from: '2025-10-31 21:40', to: '2025-11-02 19:30', what: '被爬虫拖慢', log: '20251102-1944' },
    ],
  },
  { name: 'Freeshell', url: 'shell.lug.nwst.edu.cn', past: [{ from: '2026-08-12 03:10', to: '2026-08-12 03:26', what: '宿主机重启，装内核补丁' }] },
  {
    name: '镜像站', url: 'mirrors.lug.nwst.edu.cn',
    past: [
      { from: '2026-09-21 13:18', to: '2026-09-21 15:40', what: 'msys2 同步失败，下载正常', log: '20260921-1546' },
      { from: '2026-05-09 16:00', to: '2026-08-29 23:00', what: '阵列扩容，同步频率减半', log: '20260509-1602' },
    ],
  },
  { name: '工具箱', url: 'tools.lug.nwst.edu.cn', past: [{ from: '2026-09-18 22:05', to: '2026-09-18 22:07', what: '发布新版本时短暂打不开' }] },
  { name: '主页', url: 'lug.nwst.edu.cn', past: [{ from: '2025-07-19 07:30', to: '2025-07-19 08:10', what: '证书过期', log: '20250719-0812' }] },
]
/** 某一刻各服务是什么样 */
export function health(clock: number) {
  return SERVICES.map((s) => {
    const seen = s.past.filter((p) => clockOf(p.from) <= clock)
    const now = seen.find((p) => clockOf(p.to) > clock)
    return { ...s, now, last: seen.filter((p) => p !== now)[0] }
  })
}
const span = (p: Outage) => {
  const m = clockOf(p.to) - clockOf(p.from)
  return m < 120 ? `${m} 分钟` : m < 2880 ? `${Math.round(m / 60)} 小时` : `${Math.round(m / 1440)} 天`
}

export function Status() {
  const { clock } = useWorld()
  const list = health(clock)
  useTitle('服务状态')
  usePageShot({ title: 'NWLUG 服务状态', lines: [stamp(clock), ...list.map((s) => `${s.name.padEnd(12)}${s.now ? s.now.what : '正常'}`)] })
  return (
    <>
      <table className="lug-status">
        <thead><tr><th>服务</th><th>现在</th><th>上一次出问题</th></tr></thead>
        <tbody>
          {list.map((s) => (
            <tr key={s.name}>
              <td><A href={s.url}>{s.name}</A></td>
              <td>{s.now ? `${s.now.what}，${s.now.from.slice(11)} 开始` : '正常'}</td>
              <td>{s.last && <>{s.last.from.slice(0, 10)}，{s.last.log ? <A href={'/servers-log/' + s.last.log}>{s.last.what}</A> : s.last.what}，{span(s.last)}</>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lug-tail"><A href="git.lug.nwst.edu.cn/nwlug/services/issues/new">我这里不正常</A><A href="mirrors.lug.nwst.edu.cn/status">各镜像的同步情况</A></p>
    </>
  )
}
