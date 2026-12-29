import { useEffect, useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { useWorld } from '@/world/ledger'
import { BOOKS, EARLIEST, PLACES, find, meant, type Book, type Field, type Lang, type Op, type Sort, type Term } from './books'
import { NOTICES } from './data'
import { BookTable, Pages, enc, useBookShot } from './parts'
import { canGet, timesAll } from './status'
import { clockOf } from '@/world/time'

export const FIELDS: [Field, string][] = [['any', '全部字段'], ['title', '题名'], ['author', '作者'], ['call', '索书号'], ['subject', '主题'], ['press', '出版社']]
const OPS: [Op, string][] = [['and', '并且'], ['or', '或者'], ['not', '不含']]
const SORTS: [Sort, string][] = [['rel', '相关度'], ['new', '出版年，新的在前'], ['old', '出版年，旧的在前'], ['call', '索书号'], ['title', '题名'], ['hot', '借阅次数']]
const YEARS: [string, string][] = [['2020-', '2020 年以后'], ['2010-2019', '2010—2019'], ['2000-2009', '2000—2009'], ['1980-1999', '1980—1999'], ['-1979', '1980 年以前']]
const LANGS: Lang[] = ['中文', '英文', '俄文']
const PAGE = 20

const pick = <T extends string>(list: [T, string][], v: string | null, d: T) => list.find(([k]) => k === v)?.[0] ?? d

/** 地址栏 → 检索条件。第一组不带编号，后面的写成 q2、f2、op2 */
export function termsOf(query: URLSearchParams): Term[] {
  return ['', '2', '3'].map((n) => ({ op: n ? pick(OPS, query.get('op' + n), 'and') : 'and', field: pick(FIELDS, query.get('f' + n), 'any'), text: (query.get('q' + n) ?? '').trim() }))
}
function sift(rows: Book[], query: URLSearchParams, w: ReturnType<typeof useWorld>) {
  const [from, to] = (query.get('y') ?? '').split('-').map(Number)
  const [loc, lang, press] = [query.get('loc'), query.get('lang'), query.get('press')]
  const out = rows.filter(
    (b) =>
      (!from || b.year >= from) && (!to || b.year <= to) &&
      (!loc || b.copies.some((c) => c.place === loc)) &&
      (!lang || b.lang === lang) && (!press || b.publisher === press) &&
      (query.get('on') !== '1' || canGet(b, w)),
  )
  const sort = pick(SORTS, query.get('sort'), 'rel')
  const zh = new Intl.Collator('zh')
  const by: Partial<Record<Sort, (a: Book, b: Book) => number>> = {
    new: (a, b) => b.year - a.year,
    old: (a, b) => a.year - b.year,
    call: (a, b) => (a.call < b.call ? -1 : 1),
    title: (a, b) => zh.compare(a.title, b.title),
    hot: (a, b) => timesAll(b) - timesAll(a),
  }
  return by[sort] ? out.sort(by[sort]) : out
}

/** 改掉地址里的几个条件，回到第一页 */
const change = (query: URLSearchParams, patch: Record<string, string>) => {
  const all = { ...Object.fromEntries(query), p: '', ...patch }
  return '/?' + Object.entries(all).filter(([, v]) => v).map(([k, v]) => `${k}=${enc(v)}`).join('&')
}

export function Search() {
  const { query, go } = useSite()
  const w = useWorld()
  const terms = termsOf(query)
  const [{ text, field }] = terms
  const [draft, setDraft] = useState(text)
  const [by, setBy] = useState<Field>(field)
  useEffect(() => {
    setDraft(text)
    setBy(field)
  }, [text, field])
  const live = terms.filter((t) => t.text)
  const found = live.length ? sift(find(terms), query, w) : []
  const last = Math.max(1, Math.ceil(found.length / PAGE))
  const page = Math.min(last, Math.max(1, Number(query.get('p')) || 1))
  const rows = found.slice((page - 1) * PAGE, page * PAGE)
  const label = live.map((t) => t.text).join(' ')
  const alias = live.flatMap((t) => (t.field === 'any' || t.field === 'title' ? meant(t.text).map((m) => [t.text, m]) : []))
  useTitle(label ? `${label} - 书目检索` : '南梧科学技术大学图书馆')
  useBookShot(`图书馆书目检索：${label}`, rows, w)
  const set = (patch: Record<string, string>) => go(change(query, patch))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (draft.trim()) go(`/?q=${enc(draft.trim())}${by === 'any' ? '' : '&f=' + by}`)
  }
  const box = (
    <form className="lib-form" onSubmit={submit}>
      <select value={by} onChange={(e) => setBy(e.target.value as Field)} aria-label="检索字段">
        {FIELDS.map(([f, l]) => <option key={f} value={f}>{l}</option>)}
      </select>
      <input type="text" value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="检索词" autoFocus={!text} />
      <button>检索</button>
      <A href={'/adv' + (live.length ? change(query, {}).slice(1) : '')}>高级检索</A>
    </form>
  )
  if (!live.length) return <Home form={box} />
  const filtered = ['loc', 'y', 'lang', 'on', 'press'].some((k) => query.get(k))
  return (
    <>
      {box}
      {live.length > 1 && <p>{live.map((t, i) => `${i ? ` ${OPS.find(([o]) => o === t.op)![1]} ` : ''}${FIELDS.find(([f]) => f === t.field)![1]}“${t.text}”`)}</p>}
      {alias.length > 0 && <p>按{alias.map(([, m]) => `《${m}》`).join('')}检索。</p>}
      {(rows.length > 0 || filtered) && (
        <div className="lib-sift">
          <select aria-label="馆藏地" value={query.get('loc') ?? ''} onChange={(e) => set({ loc: e.target.value })}>
            <option value="">全部馆藏地</option>
            {PLACES.map((p) => <option key={p}>{p}</option>)}
          </select>
          <select aria-label="出版年代" value={query.get('y') ?? ''} onChange={(e) => set({ y: e.target.value })}>
            <option value="">全部年代</option>
            {YEARS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            {query.get('y') && !YEARS.some(([k]) => k === query.get('y')) && <option value={query.get('y')!}>{query.get('y')}</option>}
          </select>
          <select aria-label="语种" value={query.get('lang') ?? ''} onChange={(e) => set({ lang: e.target.value })}>
            <option value="">全部语种</option>
            {LANGS.map((l) => <option key={l}>{l}</option>)}
          </select>
          <select aria-label="排序" value={query.get('sort') ?? 'rel'} onChange={(e) => set({ sort: e.target.value === 'rel' ? '' : e.target.value })}>
            {SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <label><input type="checkbox" checked={query.get('on') === '1'} onChange={(e) => set({ on: e.target.checked ? '1' : '' })} /> 只看现在能借到的</label>
        </div>
      )}
      {!rows.length && (
        <p>
          没有检索到与“{label}”匹配的书目。{filtered ? <A href={change(query, { loc: '', y: '', lang: '', on: '', press: '' })}>去掉筛选条件</A> : <>可以<A href={`/service/buy?title=${enc(text)}`}>荐购</A>，或者<A href={`/service/ill?title=${enc(text)}`}>从外馆借</A>。</>}
        </p>
      )}
      {rows.length > 0 && <BookTable rows={rows} w={w} />}
      <Pages now={page} last={last} href={(n) => change(query, { p: n > 1 ? String(n) : '' })} />
    </>
  )
}

function Home({ form }: { form: React.ReactNode }) {
  const w = useWorld()
  const news = BOOKS.filter((b) => b.added).sort((a, b) => (a.added! < b.added! ? 1 : -1)).slice(0, 8)
  const notices = NOTICES.filter((n) => clockOf(n.at) <= w.clock).slice(0, 6)
  usePageShot({ title: '南梧科学技术大学图书馆', lines: notices.slice(0, 5).map((n) => `${n.at.slice(0, 10)}　${n.title}`) })
  return (
    <>
      <div className="lib-home">{form}</div>
      <div className="lib-cols">
        <section>
          <h1>公告</h1>
          <ul>{notices.map((n) => <li key={n.id}><A href={`/notice/${n.id}`}>{n.title}</A><span className="num">{n.at.slice(5, 10)}</span></li>)}</ul>
        </section>
        <section>
          <h1>新书</h1>
          <ul>{news.map((b) => <li key={b.id}><A href={`/book/${b.id}`}>{b.title}</A><span>{b.author.replace(/(主编|编著|著)$/, '')}</span></li>)}</ul>
        </section>
      </div>
    </>
  )
}

export function Advanced() {
  const { query, go } = useSite()
  const [terms, setTerms] = useState(() => termsOf(query).map((t, i) => (t.text || i ? t : { ...t, field: 'title' as Field })))
  const [from, to] = (query.get('y') ?? '-').split('-')
  const [y, setY] = useState([from ?? '', to ?? ''])
  const [press, setPress] = useState(query.get('press') ?? '')
  const [loc, setLoc] = useState(query.get('loc') ?? '')
  const [lang, setLang] = useState(query.get('lang') ?? '')
  const [on, setOn] = useState(query.get('on') === '1')
  const [bad, setBad] = useState('')
  useTitle('高级检索 - 图书馆')
  usePageShot(null)
  const edit = (i: number, patch: Partial<Term>) => setTerms(terms.map((t, k) => (k === i ? { ...t, ...patch } : t)))
  const presses = [...new Set(BOOKS.map((b) => b.publisher))].sort(new Intl.Collator('zh').compare)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const live = terms.filter((t) => t.text.trim())
    if (!live.length) return setBad('请至少填写一个检索词。')
    const out: Record<string, string> = {}
    live.forEach((t, i) => {
      const n = i ? String(i + 1) : ''
      out['q' + n] = t.text.trim()
      if (t.field !== 'any') out['f' + n] = t.field
      if (i && t.op !== 'and') out['op' + n] = t.op
    })
    const year = y.map((v) => (/^\d{4}$/.test(v) ? v : ''))
    if (year[0] || year[1]) out.y = year.join('-')
    Object.assign(out, press && { press }, loc && { loc }, lang && { lang }, on && { on: '1' })
    go(change(new URLSearchParams(out), {}))
  }
  return (
    <form onSubmit={submit}>
      <h1>高级检索</h1>
      <table className="lib-fill">
        <tbody>
          {terms.map((t, i) => (
            <tr key={i}>
              <th>{i ? <select aria-label="组合方式" value={t.op} onChange={(e) => edit(i, { op: e.target.value as Op })}>{OPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select> : '检索词'}</th>
              <td>
                <select aria-label="检索字段" value={t.field} onChange={(e) => edit(i, { field: e.target.value as Field })}>{FIELDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>{' '}
                <input type="text" aria-label="检索词" value={t.text} onChange={(e) => edit(i, { text: e.target.value })} />
              </td>
            </tr>
          ))}
          <tr><th>出版年</th><td><input type="text" className="lib-short" aria-label="起始年" placeholder={String(EARLIEST)} value={y[0]} onChange={(e) => setY([e.target.value, y[1]])} /> 至 <input type="text" className="lib-short" aria-label="截止年" placeholder="2026" value={y[1]} onChange={(e) => setY([y[0], e.target.value])} /></td></tr>
          <tr><th>出版社</th><td><select aria-label="出版社" value={press} onChange={(e) => setPress(e.target.value)}><option value="">不限</option>{presses.map((p) => <option key={p}>{p}</option>)}</select></td></tr>
          <tr><th>馆藏地</th><td><select aria-label="馆藏地" value={loc} onChange={(e) => setLoc(e.target.value)}><option value="">不限</option>{PLACES.map((p) => <option key={p}>{p}</option>)}</select></td></tr>
          <tr><th>语种</th><td><select aria-label="语种" value={lang} onChange={(e) => setLang(e.target.value)}><option value="">不限</option>{LANGS.map((p) => <option key={p}>{p}</option>)}</select></td></tr>
          <tr><th>馆藏状态</th><td><label><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} /> 只看现在能借到的</label></td></tr>
        </tbody>
      </table>
      {bad && <p className="red">{bad}</p>}
      <button>检索</button>
    </form>
  )
}
