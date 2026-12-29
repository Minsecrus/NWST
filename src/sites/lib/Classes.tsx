import { Fragment } from 'react'
import { A, useSite, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { NODES, TOP, booksIn, trail, type Node } from './clc'
import { BookTable, Missing, Pages, useBookShot } from './parts'

const PAGE = 25
// 馆里没有书的类不给链接
const Item = ({ n }: { n: Node }) => (
  <tr>
    <td className="num">{booksIn(n.code).length ? <A href={`/clc/${n.code}`}>{n.code}</A> : n.code}</td>
    <td>{booksIn(n.code).length ? <A href={`/clc/${n.code}`}>{n.name}</A> : n.name}</td>
    <td>{n.kids.map((k, i) => <Fragment key={k.code}>{i > 0 && '　'}<A href={`/clc/${k.code}`}>{k.name}</A></Fragment>)}</td>
  </tr>
)

export function Classes({ code }: { code: string }) {
  const { query } = useSite()
  const w = useWorld()
  const here = NODES.get(code)
  const all = here ? booksIn(code) : []
  const last = Math.max(1, Math.ceil(all.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = all.slice((page - 1) * PAGE, page * PAGE)
  useTitle(here ? `${code} ${here.name}` : '分类浏览 - 图书馆')
  useBookShot(here ? `分类浏览：${code} ${here.name}` : '中国图书馆分类法简表', rows, w, here ? undefined : { lines: ['O　数理科学和化学', 'O1　数学', 'O231　控制论', 'O4　物理学', 'TP3　计算技术、计算机技术', '索书号依次为分类号、著者号、出版年，书架按此顺序排列'] })
  if (code && !here) return <Missing text="没有这个类目。" />
  return (
    <>
      {here ? (
        <>
          <p className="lib-trail"><A href="/clc">中图法</A>{trail(code).map((n) => <Fragment key={n.code}> › {n === here ? n.code : <A href={`/clc/${n.code}`}>{n.code} {n.name}</A>}</Fragment>)}</p>
          <h1>{here.code}　{here.name}</h1>
        </>
      ) : (
        <>
          <h1>中国图书馆分类法（第五版）简表</h1>
          <p>索书号由分类号、著者号、出版年三段组成，书架按此顺序排列。例如 O172 / F45 / 2006：O172 是微积分，F45 是著者菲赫金哥尔茨。按索书号检索时可以只输入前几位。</p>
        </>
      )}
      {(!here || here.kids.length > 0) && (
        <table className="lib-clc">
          <tbody>{(here?.kids ?? TOP).map((n) => <Item key={n.code} n={n} />)}</tbody>
        </table>
      )}
      {rows.length > 0 && <BookTable rows={rows} w={w} />}
      <Pages now={page} last={last} href={(n) => `/clc/${code}${n > 1 ? '?p=' + n : ''}`} />
    </>
  )
}
