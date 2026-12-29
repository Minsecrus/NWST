import { Fragment, useState, type FormEvent } from 'react'
import { A, useSite, useTitle } from '@/kernel/site'
import { act, useWorld } from '@/world/ledger'
import { ORIGINAL, STACK_NOTE, THE_BOOK, editions, names, neighbours, related, respText, sameAuthor, spotOf, spotText, type Book } from './books'
import { classOf } from './clc'
import { BookTable, Paras, Sure, at, dayText, q, useBookShot } from './parts'
import { ahead, canGet, fetchPlan, lastOut, queuePlan, statusOf, timesOf } from './status'
import { PIGEON, WISH, barred, holds, lists, loans, stackOff, type Slip } from './world'

const CITY: [RegExp, string][] = [
  [/科学出版社、上海/, '北京、上海'], [/^(上海|复旦|格致|少年儿童)/, '上海'], [/中国科学技术大学/, '合肥'], [/湖南/, '长沙'], [/辽宁|东北工学院/, '沈阳'], [/陕西|西安/, '西安'],
  [/南海/, '海口'], [/重庆/, '重庆'], [/江苏|南京|译林/, '南京'], [/广西/, '桂林'], [/浙江/, '杭州'], [/四川/, '成都'], [/北岳/, '太原'], [/百花/, '天津'], [/河南/, '郑州'], [/广东/, '广州'],
  [/接力/, '南宁'], [/哈尔滨/, '哈尔滨'], [/^南梧/, '南梧'], [/Гостехиздат/, 'Москва'], [/Cambridge/, 'Cambridge'], [/Princeton/, 'Princeton'], [/MIT/, 'Cambridge, MA'], [/Oxford/, 'Oxford'],
  [/^(Springer|McGraw|Pearson|Garland|Freeman|W\. H|Longman)/, 'New York'], [/Wiley|Prentice/, 'Hoboken'], [/Wellesley/, 'Wellesley'], [/American Math/, 'Providence'], [/Addison/, 'San Francisco'],
]
const city = (p: string) => CITY.find(([r]) => r.test(p))?.[1] ?? '北京'

const People = ({ resp }: { resp: string }) =>
  names(resp).map((n, i) => (
    <Fragment key={n}>
      {i > 0 && '；'}
      <A href={q(n, 'author')}>{n}</A>
      {ORIGINAL[n] && ` (${ORIGINAL[n]})`}
    </Fragment>
  ))

/** 目录里的一册，变成账上要记的那几个字 */
const slip = (b: Book, copy: string): Slip => ({ book: b.id, copy, title: b.title, call: b.call })

function Borrow({ b }: { b: Book }) {
  const w = useWorld()
  const { go } = useSite()
  const [why, setWhy] = useState('')
  const loan = loans(w).find((l) => l.book === b.id)
  const hold = holds(w).find((h) => h.live && h.a.book === b.id)
  if (b.stack) {
    const asked = w.acts.some((a) => a.k === 'lib.stack' && (a as { book?: string }).book === b.id && !stackOff(w, a as never))
    return asked ? <span>调阅申请已提交，见<A href="/mine/apply">我的申请</A>。</span> : <button onClick={() => go(`/stack/${b.id}`)}>申请调阅</button>
  }
  if (loan) return <span>您已借出此书，见<A href="/mine">我的图书馆</A>。</span>
  if (hold)
    return (
      <span>
        {hold.state === '已到预约架' ? `已放在预约架 ${PIGEON}，请在 ${at(hold.keep)} 前取走。` : hold.a.way === 'fetch' ? `馆员取书中，预计 ${at(hold.a.ready, w.clock)} 前备好。` : '已预约，还回后邮件通知。'}
        <A href="/mine">我的图书馆</A>
      </span>
    )
  const run = (fn: () => void) => () => {
    const no = barred(w)
    setWhy(no ?? '')
    if (!no) fn()
  }
  const get = canGet(b, w) && fetchPlan(b, w)
  const wait = !get && queuePlan(b, w)
  const days = (copy: { use: string }) => (copy.use === 'short' ? 14 : 60)
  return (
    <>
      {get && (
        <Sure
          label="委托取书"
          ask={`馆员从${get.copy.place}取书，预计 ${at(get.ready, w.clock)} 前放到一楼预约架，保留三天。借期 ${days(get.copy)} 天。`}
          yes="提交"
          onYes={run(() => act('lib.hold', { ...slip(b, get.copy.barcode), way: 'fetch', place: get.copy.place, days: days(get.copy), ready: get.ready }))}
        />
      )}
      {wait && (
        <Sure
          label="预约"
          ask={`最早一册应还 ${dayText(Math.floor(wait.due / 1440))}${ahead(b) ? `，前面有 ${ahead(b)} 人` : ''}。还回后放在预约架，邮件通知您来取。`}
          yes="提交"
          onYes={run(() => act('lib.hold', { ...slip(b, wait.copy.barcode), way: 'queue', place: wait.copy.place, days: days(wait.copy), ready: wait.ready }))}
        />
      )}
      {why && <span className="red">{why}</span>}
    </>
  )
}

function Keep({ b }: { b: Book }) {
  const w = useWorld()
  const mine = lists(w)
  const [name, setName] = useState('')
  const [open, setOpen] = useState(false)
  const inside = [...mine].filter(([, rows]) => rows.some((x) => x.book === b.id)).map(([n]) => n)
  const put = (list: string, on: boolean) => act('lib.list', { list, book: b.id, title: b.title, by: respText(b), call: b.call, on })
  const all = [...new Set([WISH, ...mine.keys()])]
  if (!open) return <button onClick={() => setOpen(true)}>{inside.length ? `已在书单：${inside.join('、')}` : '加入书单'}</button>
  const add = (e: FormEvent) => {
    e.preventDefault()
    const n = name.trim()
    if (n && !inside.includes(n)) put(n, true)
    setName('')
  }
  return (
    <form className="lib-sure" onSubmit={add}>
      {all.map((n) => <label key={n}><input type="checkbox" checked={inside.includes(n)} onChange={(e) => put(n, e.target.checked)} /> {n}</label>)}
      <input type="text" className="lib-mid" aria-label="新书单名称" placeholder="新书单" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <button>建立</button>
      <button type="button" onClick={() => setOpen(false)}>完成</button>
    </form>
  )
}

export function Detail({ b }: { b: Book }) {
  const w = useWorld()
  const near = neighbours(b)
  const ed = editions(b)
  const same = sameAuthor(b).slice(0, 8)
  const rel = related(b)
  const cls = classOf(b.clc)
  useTitle(b.title)
  useBookShot('', [b, ...near, ...ed, ...rel], w, {
    title: `图书馆馆藏：${b.title}`,
    lines: [
      `${b.title} / ${respText(b)}`,
      `${b.publisher}，${b.year}`,
      `索书号　${b.call}`,
      ...(b.stack ? [`藏本附注　${STACK_NOTE}`] : []),
      ...b.copies.slice(0, 4).map((c) => `${c.barcode}　${c.place}　${statusOf(b, c, w).text}`),
    ],
    tag: b === THE_BOOK ? 'opac' : undefined,
  })
  const more: [string, Book[]][] = [['其他版本与分册', ed], ['同一作者', same], ['架上相邻', near], ['相关图书', rel]]
  return (
    <>
      <h1>{b.title}</h1>
      <table className="lib-marc">
        <tbody>
          <tr><td className="num">200</td><th>题名与责任说明</th><td>{b.title} / {respText(b)}</td></tr>
          {b.edition && <tr><td className="num">205</td><th>版本说明</th><td>{b.edition}</td></tr>}
          <tr><td className="num">210</td><th>出版发行</th><td>{city(b.publisher)}：<A href={q(b.publisher, 'press')}>{b.publisher}</A>，{b.year}</td></tr>
          {b.stack && <tr><td className="num">316</td><th>藏本附注</th><td>{STACK_NOTE}</td></tr>}
          <tr>
            <td className="num">606</td>
            <th>论题名主题</th>
            <td>{b.subjects.map((s, i) => <Fragment key={s}>{i > 0 && '；'}<A href={q(s, 'subject')}>{s}</A></Fragment>)}</td>
          </tr>
          <tr><td className="num">690</td><th>中图法分类号</th><td><A href={`/clc/${cls ? cls.code : ''}`}>{b.clc}</A>{cls && `　${cls.name}`}</td></tr>
          <tr><td className="num">701</td><th>主要责任者</th><td><People resp={b.author} /></td></tr>
          {b.translator && <tr><td className="num">702</td><th>次要责任者</th><td><People resp={b.translator} /></td></tr>}
          <tr><td className="num">905</td><th>索书号</th><td>{b.call}</td></tr>
        </tbody>
      </table>
      <h2>馆藏</h2>
      <table className="lib-copies">
        <thead>
          <tr><th>条码</th><th>馆藏地</th><th>架位</th><th>状态</th><th>借阅次数</th><th>最近借出</th></tr>
        </thead>
        <tbody>
          {b.copies.map((c) => {
            const spot = spotOf(b, c)
            return (
              <tr key={c.barcode}>
                <td className="num">{c.barcode}</td>
                <td>{c.place}</td>
                <td className="lib-nw">{spot && <A href={`/floor/${spot.floor}?rack=${spot.rack}`}>{spotText(spot)}</A>}</td>
                <td>{statusOf(b, c, w).text}</td>
                <td className="num">{c.use === 'read' ? '' : timesOf(b, c)}</td>
                <td className="num">{lastOut(b, c, w)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="lib-act">
        <Borrow key={b.id} b={b} />
        <Keep b={b} />
      </div>
      {more.map(([title, rows]) => rows.length > (title === '架上相邻' ? 1 : 0) && (
        <Fragment key={title}>
          <h2>{title}</h2>
          <BookTable rows={rows} w={w} />
        </Fragment>
      ))}
    </>
  )
}

/** 密集书库调阅申请 */
export function StackForm({ b }: { b: Book }) {
  const w = useWorld()
  const { go } = useSite()
  const [use, setUse] = useState('')
  const [bad, setBad] = useState('')
  const days = [7, 8, 9, 10].map((d) => dayText(d + Math.max(0, Math.floor(w.clock / 1440))))
  const [day, setDay] = useState(days[1])
  useTitle(`调阅申请：${b.title}`)
  useBookShot('', [b], w, { title: `密集书库调阅申请：${b.title}`, lines: [`索书号　${b.call}`, `藏本附注　${STACK_NOTE}`, '阅览方式　馆内阅览，不外借'] })
  const open = editions(b).find((x) => !x.stack && canGet(x, w))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (use.trim().length < 4) return setBad('请写明用途，例如哪门课、要看哪一章。')
    act('lib.stack', { ...slip(b, b.copies[0].barcode), use: use.trim(), days: day, newer: open ? `《${open.title}》（${open.publisher}，${open.year}）` : '', frail: b.year < 1960 })
    go('/mine/apply')
  }
  return (
    <form onSubmit={submit}>
      <h1>密集书库调阅申请</h1>
      <Paras text="密集书库的图书仅限馆内阅览，不外借。提交后由典藏部答复，需要任课教师在调阅单上签字，一般五个工作日后安排阅览。" />
      <table className="lib-fill">
        <tbody>
          <tr><th>题名</th><td><A href={`/book/${b.id}`}>{b.title}</A></td></tr>
          <tr><th>索书号</th><td>{b.call}</td></tr>
          <tr><th>用途</th><td><textarea rows={3} aria-label="用途" value={use} onChange={(e) => setUse(e.target.value)} /></td></tr>
          <tr><th>希望阅览日期</th><td><select aria-label="希望阅览日期" value={day} onChange={(e) => setDay(e.target.value)}>{days.map((d) => <option key={d}>{d}</option>)}</select></td></tr>
        </tbody>
      </table>
      {bad && <p className="red">{bad}</p>}
      <button>提交申请</button>
    </form>
  )
}
