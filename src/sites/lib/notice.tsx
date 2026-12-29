import { A, usePageShot, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { NOTICES, STACK_NOTICE, type Notice } from './data'
import { Missing, Rich } from './parts'

const day = (s: string) => {
  const [y, m, d] = s.slice(0, 10).split('-').map(Number)
  return `${y} 年 ${m} 月 ${d} 日`
}

function List() {
  const w = useWorld()
  const list = NOTICES.filter((n) => clockOf(n.at) <= w.clock)
  useTitle('公告 - 图书馆')
  usePageShot({ title: '图书馆公告', lines: list.slice(0, 7).map((n) => `${n.at.slice(0, 10)}　${n.title}`) })
  return (
    <table className="full lib-notices">
      <tbody>{list.map((n) => <tr key={n.id}><td><A href={`/notice/${n.id}`}>{n.title}</A></td><td className="lib-nw">{n.dept}</td><td className="num lib-nw">{n.at.slice(0, 10)}</td></tr>)}</tbody>
    </table>
  )
}

function Doc({ n }: { n: Notice }) {
  useTitle(n.title)
  usePageShot(
    n.id === STACK_NOTICE
      ? {
          title: '图书馆公告',
          lines: ['关于旧书普查及部分馆藏移入密集书库的通知（2021 年 9 月 6 日）', 'O 类（含 O231）、TP 类 1980 年以前出版的图书共 6218 册，整体移入地下密集书库。', '移库图书不再外借，密集书库不对读者开架。'],
        }
      : { title: n.title, lines: [...n.body.filter((x) => typeof x === 'string').slice(0, 4).map((x) => x.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')), `${n.dept}　${day(n.at)}`] },
  )
  return (
    <>
      <h1>{n.title}</h1>
      <div className="lib-text">
        {n.body.map((x, i) =>
          typeof x === 'string' ? (
            <p key={i}><Rich text={x} /></p>
          ) : (
            <table key={i}>
              <thead><tr>{x.head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
              <tbody>{x.rows.map((r) => <tr key={r[0]}>{r.map((c, k) => <td key={k}><Rich text={c} /></td>)}</tr>)}</tbody>
            </table>
          ),
        )}
        <p className="lib-sign">{n.dept}<br />{day(n.at)}</p>
      </div>
    </>
  )
}

export function Notices({ id }: { id?: string }) {
  const w = useWorld()
  if (!id) return <List />
  const n = NOTICES.find((x) => x.id === id && clockOf(x.at) <= w.clock)
  return n ? <Doc key={id} n={n} /> : <Missing text="这条公告不存在或已撤下。" />
}
