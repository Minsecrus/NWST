import type { ReactNode } from 'react'
import { useGame } from '@/kernel/store'
import { A, usePageShot, useTitle } from '@/kernel/site'
import { clockOf } from '@/world/time'
import { dayOf } from './cal'
import { LECTURES } from './lectures'
import { NEWS } from './news'
import { NOTICES, type Post } from './notices'
import { plain } from './rich'

/** 学生每天要去的地方。顺序按用得多少 */
const LINKS: [string, string][] = [
  ['教务系统', 'jw.nwst.edu.cn/timetable'], ['蓝鲸教学网', 'learn.nwst.edu.cn'],
  ['学生邮箱', 'mail.nwst.edu.cn'], ['图书馆', 'lib.nwst.edu.cn'],
  ['网络自助服务', 'nic.nwst.edu.cn/self'], ['后勤报修', 'campus.nwst.edu.cn/repair'],
  ['校园地图', 'campus.nwst.edu.cn/map'], ['校历', '/calendar'],
  ['空教室查询', '/buildings'], ['班车时刻', '/guide/bus'],
  ['校医院挂号', 'campus.nwst.edu.cn/clinic'], ['窗口与咨询预约', '/book'], ['在读证明', '/proof'],
  ['校长信箱', '/letters'], ['校内搜索', 'so.nwst.edu.cn'],
]
export const live = <P extends { at: string }>(list: P[], clock: number) => list.filter((p) => clockOf(p.at) <= clock)
const md = (p: Post) => p.at.slice(5, 10)

const Box = ({ title, more, children }: { title: string; more: string; children: ReactNode }) => (
  <section>
    <h1>{title}<A href={more}>更多</A></h1>
    {children}
  </section>
)
const Titles = ({ list, base }: { list: Post[]; base: string }) => (
  <ul className="www-titles">
    {list.map((p) => <li key={p.id}><A href={`${base}/${p.id}`} title={p.title}>{p.title}</A><time>{md(p)}</time></li>)}
  </ul>
)

export function Home() {
  const clock = useGame((s) => s.clock)
  const news = live(NEWS, clock)
  const notices = live(NOTICES, clock)
  const [lead, ...rest] = news
  const coming = LECTURES.filter((l) => clockOf(`${l.date} ${l.to}`) > clock).reverse().slice(0, 5)
  useTitle('南梧科学技术大学')
  usePageShot({ title: '南梧科学技术大学', lines: [`${md(lead)} ${lead.title}`, ...notices.slice(0, 6).map((n) => `${md(n)} ${n.title}`)] })
  return (
    <div className="www-home">
      <Box title="学校新闻" more="/news">
        <article className="www-lead">
          <h2><A href={`/news/${lead.id}`}>{lead.title}</A></h2>
          <p>{plain(lead.body[0] as string)}</p>
        </article>
        <Titles list={rest.slice(0, 6)} base="/news" />
      </Box>
      <Box title="通知公告" more="/notice"><Titles list={notices.slice(0, 11)} base="/notice" /></Box>
      <Box title="讲座与活动" more="/lectures">
        <table className="full www-coming">
          <tbody>
            {coming.map((l) => (
              <tr key={l.id}>
                <td className="num">{l.date.slice(5)} {dayOf(l.date)} {l.from}</td>
                <td><A href={`/lectures/${l.id}`}>{l.title}</A></td>
                <td>{l.room}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Box>
      <section>
        <h1>常用</h1>
        <ul className="www-links">{LINKS.map(([t, h]) => <li key={t}><A href={h}>{t}</A></li>)}</ul>
      </section>
    </div>
  )
}
