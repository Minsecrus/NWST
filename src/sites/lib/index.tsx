import { useEffect, useState } from 'react'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { Legacy } from '@/ui/legacy'
import { ORIGINAL, STACK_NOTE, THE_BOOK, BOOKS, holding, names, respText, search, type Book, type Field } from './books'
import { Clc } from './clc'
import { Notice } from './notice'
import './lib.css'

const FIELDS: [Field, string][] = [
  ['any', '全部字段'],
  ['title', '题名'],
  ['author', '作者'],
  ['call', '索书号'],
  ['subject', '主题'],
]
const PAGE = 20
// 地址栏里留汉字，只转义会截断查询串的符号
const enc = (s: string) => s.replace(/[%&+#?\s]/g, encodeURIComponent)
const q = (text: string, f: Field = 'any', p = 1) => `/?q=${enc(text)}${f === 'any' ? '' : '&f=' + f}${p > 1 ? '&p=' + p : ''}`
const fullTitle = (b: Book) => (b.edition ? `${b.title}　${b.edition}` : b.title)
const rowLine = (b: Book) => `${b.title}　${respText(b)}　${b.publisher} ${b.year}　${b.call}　${holding(b)}`

function Search() {
  const { query, go } = useSite()
  const text = query.get('q') ?? ''
  const field = (FIELDS.find(([f]) => f === query.get('f'))?.[0] ?? 'any') as Field
  const [draft, setDraft] = useState(text)
  const [by, setBy] = useState<Field>(field)
  useEffect(() => {
    setDraft(text)
    setBy(field)
  }, [text, field])

  const found = text ? search(text, field) : []
  const last = Math.max(1, Math.ceil(found.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = found.slice((page - 1) * PAGE, page * PAGE)
  const hit = rows.includes(THE_BOOK)
  useTitle(text ? `${text} - 书目检索` : '书目检索 - 图书馆')
  useSeen('opac', hit)
  const top = rows.slice(0, 5)
  if (hit && !top.includes(THE_BOOK)) top.splice(4, 1, THE_BOOK)
  usePageShot(rows.length ? { title: `图书馆书目检索：${text}`, lines: top.map(rowLine), ...(hit ? { tag: 'opac' } : {}) } : null)

  return (
    <>
      <form
        className="lib-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.trim()) go(q(draft.trim(), by))
        }}
      >
        <select value={by} onChange={(e) => setBy(e.target.value as Field)} aria-label="检索字段">
          {FIELDS.map(([f, label]) => (
            <option key={f} value={f}>{label}</option>
          ))}
        </select>
        <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="检索词" autoFocus={!text} />
        <button>检索</button>
      </form>
      {text && !rows.length && <p>没有检索到与“{text}”匹配的书目。</p>}
      {rows.length > 0 && (
        <table className="full">
          <thead>
            <tr>
              <th>题名</th>
              <th>作者</th>
              <th>出版社与年份</th>
              <th>索书号</th>
              <th>馆藏状态</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td><A href={`/book/${b.id}`}>{fullTitle(b)}</A></td>
                <td>{respText(b)}</td>
                <td>{b.publisher} {b.year}</td>
                <td className="num lib-nw">{b.call}</td>
                <td className="lib-nw">{holding(b)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {last > 1 && (
        <p className="lib-pages num">
          {Array.from({ length: last }, (_, i) => i + 1).map((n) =>
            n === page ? <b key={n}>{n}</b> : <A key={n} href={q(text, field, n)}>{n}</A>,
          )}
        </p>
      )}
    </>
  )
}

const CITY: [RegExp, string][] = [
  [/科学出版社、上海/, '北京、上海'],
  [/^(上海|复旦)/, '上海'],
  [/中国科学技术大学/, '合肥'],
  [/湖南/, '长沙'],
  [/辽宁/, '沈阳'],
  [/陕西/, '西安'],
  [/南海/, '海口'],
  [/重庆/, '重庆'],
  [/江苏/, '南京'],
  [/广西/, '南宁'],
]
const city = (p: string) => CITY.find(([r]) => r.test(p))?.[1] ?? '北京'

const People = ({ resp }: { resp: string }) => (
  <>
    {names(resp).map((n, i) => (
      <span key={n}>
        {i > 0 && '；'}
        <A href={q(n, 'author')}>{n}</A>
        {ORIGINAL[n] && ` (${ORIGINAL[n]})`}
      </span>
    ))}
  </>
)

function Detail({ b }: { b: Book }) {
  useTitle(b.title)
  const the = b === THE_BOOK
  useSeen('opac', the)
  usePageShot({
    title: `图书馆馆藏：${b.title}`,
    lines: [
      `${b.title} / ${respText(b)}`,
      `${b.publisher}，${b.year}`,
      `索书号　${b.call}`,
      ...(b.stack ? [`藏本附注　${STACK_NOTE}`] : []),
      ...b.copies.slice(0, 4).map((c) => `${c.barcode}　${c.place}　${c.status}`),
    ],
    ...(the ? { tag: 'opac' } : {}),
  })
  return (
    <>
      <h1>{b.title}</h1>
      <table className="lib-marc">
        <tbody>
          <tr><td className="num">200</td><th>题名与责任说明</th><td>{b.title} / {respText(b)}</td></tr>
          {b.edition && <tr><td className="num">205</td><th>版本说明</th><td>{b.edition}</td></tr>}
          <tr><td className="num">210</td><th>出版发行</th><td>{city(b.publisher)}：{b.publisher}，{b.year}</td></tr>
          {b.stack && <tr><td className="num">316</td><th>藏本附注</th><td>{STACK_NOTE}</td></tr>}
          <tr>
            <td className="num">606</td>
            <th>论题名主题</th>
            <td>{b.subjects.map((s, i) => <span key={s}>{i > 0 && '；'}<A href={q(s, 'subject')}>{s}</A></span>)}</td>
          </tr>
          <tr><td className="num">690</td><th>中图法分类号</th><td><A href={q(b.clc, 'call')}>{b.clc}</A></td></tr>
          <tr><td className="num">701</td><th>主要责任者</th><td><People resp={b.author} /></td></tr>
          {b.translator && <tr><td className="num">702</td><th>次要责任者</th><td><People resp={b.translator} /></td></tr>}
          <tr><td className="num">905</td><th>索书号</th><td>{b.call}</td></tr>
        </tbody>
      </table>
      <h2>馆藏</h2>
      <table className="lib-copies">
        <thead>
          <tr><th>条码</th><th>馆藏地</th><th>状态</th></tr>
        </thead>
        <tbody>
          {b.copies.map((c) => (
            <tr key={c.barcode}><td className="num">{c.barcode}</td><td>{c.place}</td><td>{c.status}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

function Missing({ text }: { text: string }) {
  useTitle('图书馆')
  return <p>{text}</p>
}

export default function Site() {
  const { path } = useSite()
  const id = /^\/book\/([^/]+)$/.exec(path)?.[1]
  const book = id ? BOOKS.find((b) => b.id === id) : undefined
  return (
    <Legacy
      name="南梧科学技术大学图书馆"
      nav={[
        { href: '/', label: '书目检索', match: (p) => p === '/' || p.startsWith('/book') },
        { href: '/notice', label: '公告' },
        { href: '/clc', label: '中图法简表' },
      ]}
    >
      {path === '/' ? <Search />
        : book ? <Detail key={book.id} b={book} />
        : id ? <Missing text="没有这条书目记录。" />
        : path === '/notice' ? <Notice />
        : path === '/clc' ? <Clc />
        : <Missing text="您访问的页面不存在。" />}
    </Legacy>
  )
}
