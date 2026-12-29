import { useState, type FormEvent } from 'react'
import { A, usePageShot, useSite, useTitle } from '@/kernel/site'
import { saveFile } from '@/world/files'
import { act, of, useWorld, type World } from '@/world/ledger'
import { office } from '@/world/time'
import { BOOKS, hash, search } from './books'
import { NODES, TOP } from './clc'
import { BOUGHT, DATABASES, FLOORS, QUESTIONS, RULES, TALKS, TOPICS, type Talk } from './data'
import { newsOf } from './Mine'
import { BookTable, Missing, Sure, at, clock, dayText, useBookShot } from './parts'
import { canGet, hotList } from './status'
import { ILL_FEE, askAt, barred, desk, dayOf, holds, joined, prefs, reply } from './world'

const LINKS: [string, [string, string][]][] = [
  ['本馆', [['/hours', '开馆时间与楼层'], ['/rules', '借阅与座位规则']]],
  ['图书', [['/new', '新书通报'], ['/hot', '热门借阅'], ['/service/buy', '荐购图书'], ['/service/ill', '馆际互借与文献传递']]],
  ['咨询与学习', [['/service/ask', '咨询台'], ['/service/talk', '讲座与培训'], ['/service/db', '数据库']]],
]

function Index() {
  useTitle('读者服务 - 图书馆')
  usePageShot({ title: '读者服务', lines: LINKS.map(([g, x]) => `${g}　${x.map(([, n]) => n).join('　')}`) })
  return (
    <table className="lib-serve">
      <tbody>{LINKS.map(([g, x]) => <tr key={g}><th>{g}</th><td>{x.map(([href, name]) => <A key={href} href={href}>{name}</A>)}</td></tr>)}</tbody>
    </table>
  )
}

const exact = (title: string) => {
  const t = title.trim().replace(/[《》]/g, '')
  return t.length > 1 ? search(t, 'title').filter((b) => b.title.replace(/[（(：:].*$/, '') === t.replace(/[（(：:].*$/, '')) : []
}

function Buy() {
  const { query, go } = useSite()
  const w = useWorld()
  const [f, set] = useState({ title: query.get('title') ?? '', author: '', press: '', year: '', n: '1', why: '' })
  const [bad, setBad] = useState('')
  const [sure, setSure] = useState(false)
  const have = exact(f.title)
  useTitle('荐购图书 - 图书馆')
  usePageShot({ title: '近期荐购与处理结果', lines: BOUGHT.slice(0, 5).map((b) => `${b.title}　${b.state}`) })
  const edit = (k: keyof typeof f) => (e: { target: { value: string } }) => (set({ ...f, [k]: e.target.value }), setBad(''), k === 'title' && setSure(false))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!f.title.trim()) return setBad('请填写书名。')
    if (f.year && !/^\d{4}$/.test(f.year.trim())) return setBad('出版年请填四位数字。')
    if (f.why.trim().length < 4) return setBad('请写一句荐购理由，采编部会看。')
    if (of(w, 'lib.buy').some((a) => a.title === f.title.trim())) return setBad('您已荐购过这本书，处理结果见“我的申请”。')
    if (have.length && !sure) return setSure(true)
    act('lib.buy', { title: f.title.trim().replace(/[《》]/g, ''), author: f.author.trim(), press: f.press.trim(), year: f.year.trim(), n: Number(f.n), why: f.why.trim(), have: have.length > 0 })
    go('/mine/apply')
  }
  return (
    <>
      <form onSubmit={submit}>
        <h1>荐购图书</h1>
        <table className="lib-fill">
          <tbody>
            <tr><th>书名</th><td><input type="text" aria-label="书名" value={f.title} onChange={edit('title')} /></td></tr>
            <tr><th>作者</th><td><input type="text" aria-label="作者" value={f.author} onChange={edit('author')} /></td></tr>
            <tr><th>出版社</th><td><input type="text" aria-label="出版社" value={f.press} onChange={edit('press')} /></td></tr>
            <tr><th>出版年</th><td><input type="text" className="lib-short" aria-label="出版年" value={f.year} onChange={edit('year')} /></td></tr>
            <tr><th>册数</th><td><select aria-label="册数" value={f.n} onChange={edit('n')}>{[1, 2, 3].map((n) => <option key={n}>{n}</option>)}</select></td></tr>
            <tr><th>理由</th><td><textarea rows={3} aria-label="理由" value={f.why} onChange={edit('why')} /></td></tr>
          </tbody>
        </table>
        {sure && have.length > 0 && <p>馆里已有<A href={`/book/${have[0].id}`}>《{have[0].title}》</A>，{canGet(have[0], w) ? '现在就能借到。' : have[0].stack ? '在密集书库，可以申请调阅。' : '目前全部借出。'}如需增加复本，请再点一次提交。</p>}
        {bad && <p className="red">{bad}</p>}
        <button>提交</button>
      </form>
      <h1 className="lib-next">近期荐购与处理结果</h1>
      <table className="full">
        <thead><tr><th>日期</th><th>书名</th><th>荐购人</th><th>结果</th><th>答复</th></tr></thead>
        <tbody>{BOUGHT.map((b) => <tr key={b.at}><td className="num lib-nw">{b.at.slice(0, 10)}</td><td>{b.title}{b.by && `　${b.by}`}</td><td className="lib-nw">{b.from}</td><td className="lib-nw">{b.state}</td><td>{b.reply}</td></tr>)}</tbody>
      </table>
    </>
  )
}

function Ill() {
  const { query, go } = useSite()
  const w = useWorld()
  const [kind, setKind] = useState<'book' | 'paper'>(query.get('kind') === 'paper' ? 'paper' : 'book')
  const [f, set] = useState({ title: query.get('title') ?? '', author: '', press: '', from: '', where: '' })
  const [bad, setBad] = useState('')
  const [found, setFound] = useState<null | { n: number; ready: number }>(null)
  const have = kind === 'book' ? exact(f.title) : []
  useTitle('馆际互借与文献传递 - 图书馆')
  usePageShot(null)
  const edit = (k: keyof typeof f) => (e: { target: { value: string } }) => (set({ ...f, [k]: e.target.value }), setBad(''), setFound(null))
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const title = f.title.trim().replace(/[《》]/g, '')
    if (title.length < 2) return setBad(kind === 'book' ? '请填写书名。' : '请填写篇名。')
    if (kind === 'paper') {
      if (!f.from.trim()) return setBad('请填写刊名。')
      const pages = /(\d+)\s*[-–—]\s*(\d+)\s*(?:页)?$/.exec(f.where.trim())
      const n = pages ? Number(pages[2]) - Number(pages[1]) + 1 : 0
      const year = /(19|20)\d\d/.test(f.where)
      act('lib.paper', { title, from: f.from.trim(), where: f.where.trim(), pages: n > 0 && n < 90 ? n : 6 + (hash(title) % 14), found: year && hash(title + f.from) % 6 > 0 })
      return go('/mine/apply')
    }
    if (!f.author.trim()) return setBad('请填写作者，外馆要靠它核对。')
    if (have.length) return
    const no = barred(w)
    if (no) return setBad(no)
    if (holds(w).some((h) => h.live && h.a.way === 'ill' && h.a.title === title)) return setBad('这本书您已经申请过，正在寄送途中。')
    // 联合目录当场就能查到有没有
    const n = hash(title) % 5
    if (!n) return setBad('联合目录中没有查到这本书的馆藏，请核对书名和作者。')
    setFound({ n, ready: desk(office(w.clock, 460 * 5 + (hash(title) % 300)), 30) })
  }
  const send = () => {
    const title = f.title.trim().replace(/[《》]/g, '')
    act('lib.hold', { way: 'ill', book: 'ill', copy: 'ILL' + String(hash(title) % 1000000).padStart(6, '0'), title, call: '外馆图书', place: '外馆', days: 30, ready: found!.ready })
    go('/mine')
  }
  return (
    <form onSubmit={submit}>
      <h1>馆际互借与文献传递</h1>
      <table className="lib-fill">
        <tbody>
          <tr><th>需要</th><td><label><input type="radio" name="kind" checked={kind === 'book'} onChange={() => (setKind('book'), setBad(''))} /> 借一本书</label>　<label><input type="radio" name="kind" checked={kind === 'paper'} onChange={() => (setKind('paper'), setFound(null), setBad(''))} /> 一篇文章的复印件</label></td></tr>
          <tr><th>{kind === 'book' ? '书名' : '篇名'}</th><td><input type="text" aria-label="名称" value={f.title} onChange={edit('title')} /></td></tr>
          {kind === 'book' ? (
            <>
              <tr><th>作者</th><td><input type="text" aria-label="作者" value={f.author} onChange={edit('author')} /></td></tr>
              <tr><th>出版社、年份</th><td><input type="text" aria-label="出版社、年份" value={f.press} onChange={edit('press')} /></td></tr>
            </>
          ) : (
            <>
              <tr><th>刊名</th><td><input type="text" aria-label="刊名" value={f.from} onChange={edit('from')} /></td></tr>
              <tr><th>年、卷、期、页码</th><td><input type="text" aria-label="年、卷、期、页码" placeholder="2019, 48(3): 121-134" value={f.where} onChange={edit('where')} /></td></tr>
            </>
          )}
        </tbody>
      </table>
      {have.length > 0 && <p>本馆已有<A href={`/book/${have[0].id}`}>《{have[0].title}》</A>，{have[0].stack ? '在密集书库，可以申请调阅。' : canGet(have[0], w) ? '现在就能借到。' : '目前全部借出，可以预约。'}外馆不受理本馆已有收藏的图书。</p>}
      {bad && <p><span className="red">{bad}</span>{bad.startsWith('联合目录') && <>确实需要的，可以<A href={`/service/buy?title=${encodeURIComponent(f.title.trim())}`}>改为荐购</A>。</>}</p>}
      {found ? (
        <>
          <p>联合目录中有 {found.n} 家图书馆收藏，可以借出。预计 {dayText(dayOf(found.ready))}到馆，借期 30 天，运费 {ILL_FEE} 元，取书后从校园卡缴纳。</p>
          <p className="lib-act"><button type="button" onClick={send}>确认申请</button><button type="button" onClick={() => setFound(null)}>取消</button></p>
        </>
      ) : (
        <button disabled={have.length > 0}>{kind === 'book' ? '查询联合目录' : '提交'}</button>
      )}
    </form>
  )
}

function Ask() {
  const { query, go } = useSite()
  const w = useWorld()
  const about = query.get('about')
  const [topic, setTopic] = useState(about ? '电子资源' : TOPICS[0])
  const [text, setText] = useState(about ? `请帮我在${about}里查：` : '')
  const [bad, setBad] = useState('')
  const mine = of(w, 'lib.ask').reverse()
  useTitle('咨询台 - 图书馆')
  usePageShot({ title: '咨询台', lines: QUESTIONS.slice(0, 3).flatMap((x) => [`问：${x.q}`, `答：${x.a}`]) })
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (text.trim().length < 5) return setBad('请把问题写具体一些。')
    act('lib.ask', { topic, text: text.trim() })
    setText('')
    setBad('')
    go('/service/ask')
  }
  return (
    <>
      <form onSubmit={submit}>
        <h1>我要咨询</h1>
        <table className="lib-fill">
          <tbody>
            <tr><th>类别</th><td><select aria-label="类别" value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></td></tr>
            <tr><th>问题</th><td><textarea rows={3} aria-label="问题" value={text} onChange={(e) => (setText(e.target.value), setBad(''))} /></td></tr>
          </tbody>
        </table>
        {bad && <p className="red">{bad}</p>}
        <button>提交</button>
      </form>
      {mine.map((a) => (
        <section key={a.id} className="lib-case">
          <h2>{a.text}</h2>
          {w.clock >= askAt(a) ? <p>{reply(`${a.topic} ${a.text}`).from.name}：{reply(`${a.topic} ${a.text}`).body.replace(/\n\n[^\n]*$/, '').replace(/\n+/g, '').replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')}</p> : <p>已提交，预计 {at(askAt(a), w.clock)} 前答复，同时发到您的邮箱。</p>}
        </section>
      ))}
      <h1 className="lib-next">读者问答</h1>
      {QUESTIONS.map((x) => (
        <section key={x.at} className="lib-case">
          <h2>{x.q}</h2>
          <p>{x.who}：{x.a}</p>
          <p className="lib-by">{x.by}　{x.at.slice(0, 10)}</p>
        </section>
      ))}
    </>
  )
}

/** 报名人数随日子往上走，报满为止 */
const signed = (t: Talk, w: World) => {
  const me = joined(w).some((j) => j.a.talk === t.id && !j.a.wait)
  return Math.min(t.cap, Math.floor(t.base + Math.max(0, w.clock / 1440) * t.daily) + (me ? 1 : 0))
}
const over = (t: Talk, w: World) => w.clock >= t.when + t.hours * 60

function Talks() {
  const w = useWorld()
  const list = TALKS.filter((t) => !over(t, w))
  const past = TALKS.filter((t) => over(t, w))
  const mine = new Map(joined(w).map((j) => [j.a.talk, j]))
  useTitle('讲座与培训 - 图书馆')
  usePageShot({ title: '讲座与培训', lines: list.slice(0, 6).map((t) => `${at(t.when)}　${t.title}　${t.place}`) })
  return (
    <>
      <h1>讲座与培训</h1>
      <table className="full">
        <thead><tr><th>时间</th><th>题目</th><th>地点</th><th>主讲</th><th>名额</th></tr></thead>
        <tbody>
          {[...list, ...past].map((t) => {
            const j = mine.get(t.id)
            return (
              <tr key={t.id}>
                <td className="lib-nw">{dayText(dayOf(t.when))} {clock(t.when)}</td>
                <td><A href={`/service/talk/${t.id}`}>{t.title}</A></td>
                <td>{t.place}</td>
                <td>{t.by}</td>
                <td className="lib-nw">{over(t, w) ? '已结束' : j ? (j.in <= w.clock ? '已报名' : '候补中') : signed(t, w) >= t.cap ? '已满，可候补' : `余 ${t.cap - signed(t, w)}`}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </>
  )
}

function TalkPage({ t }: { t: Talk }) {
  const w = useWorld()
  const j = joined(w).find((x) => x.a.talk === t.id)
  const full = signed(t, w) >= t.cap
  const done = over(t, w)
  useTitle(t.title)
  usePageShot({ title: t.title, lines: [`时间　${at(t.when)}`, `地点　${t.place}`, `主讲　${t.by}`, t.text] })
  const join = () => act('lib.talk', { talk: t.id, title: t.title, when: t.when, place: t.place, wait: full ? 1 + (hash(t.id) % 5) : 0 })
  return (
    <>
      <h1>{t.title}</h1>
      <table className="lib-fill">
        <tbody>
          <tr><th>时间</th><td>{dayText(dayOf(t.when))} {clock(t.when)}–{clock(t.when + t.hours * 60)}</td></tr>
          <tr><th>地点</th><td>{t.place}</td></tr>
          <tr><th>主讲</th><td>{t.by}</td></tr>
          <tr><th>名额</th><td>{t.cap} 人，{full ? '已满' : `还有 ${t.cap - signed(t, w)} 个`}</td></tr>
          <tr><th>内容</th><td>{t.text}</td></tr>
        </tbody>
      </table>
      {done ? (
        <p>已结束。{t.sheet ? <button onClick={() => saveFile(w, t.sheet!.name, t.sheet!.text, 'lib.nwst.edu.cn')}>下载讲义</button> : null}</p>
      ) : w.clock >= t.when ? (
        <p>正在进行。</p>
      ) : j ? (
        <p className="lib-act"><span>{j.in <= w.clock ? '您已报名，刷校园卡入场。' : `您在候补名单第 ${j.a.wait} 位，有人取消时按顺序通知。`}</span><Sure label="取消报名" ask="确定取消吗？" yes="确定" onYes={() => act('lib.talk.off', { talk: t.id })} /></p>
      ) : (
        <button onClick={join}>{full ? '候补' : '报名'}</button>
      )}
    </>
  )
}

function Databases() {
  const { query, go } = useSite()
  const kind = query.get('kind') ?? ''
  const kinds = [...new Set(DATABASES.map((d) => d.kind))]
  const rows = DATABASES.filter((d) => !kind || d.kind === kind)
  useTitle('数据库 - 图书馆')
  usePageShot({ title: '数据库', lines: rows.slice(0, 6).map((d) => `${d.name}　${d.kind}　${d.text}`) })
  return (
    <>
      <h1>数据库</h1>
      <p>2026 级本科生的数据库账号于 10 月 8 日开通。此前可以到一楼电子阅览室使用馆内计算机，或者点“代查”，由馆员查好后发给您。</p>
      <div className="lib-sift"><select aria-label="学科" value={kind} onChange={(e) => go(e.target.value ? `/service/db?kind=${e.target.value}` : '/service/db')}><option value="">全部学科</option>{kinds.map((k) => <option key={k}>{k}</option>)}</select></div>
      <table className="full">
        <thead><tr><th>名称</th><th>学科</th><th>语种</th><th>收录</th><th></th></tr></thead>
        <tbody>{rows.map((d) => <tr key={d.name}><td>{d.name}</td><td className="lib-nw">{d.kind}</td><td className="lib-nw">{d.lang}</td><td>{d.text}</td><td className="lib-nw"><A href={`/service/ask?about=${encodeURIComponent(d.name)}`}>代查</A></td></tr>)}</tbody>
      </table>
    </>
  )
}

export function Service({ page, id }: { page?: string; id?: string }) {
  if (!page) return <Index />
  const talk = page === 'talk' && id ? TALKS.find((t) => t.id === id) : undefined
  if (talk) return <TalkPage key={talk.id} t={talk} />
  const Body = id ? undefined : { buy: Buy, ill: Ill, ask: Ask, talk: Talks, db: Databases }[page]
  return Body ? <Body /> : <Missing text="您访问的页面不存在。" />
}

export function Hours() {
  const w = useWorld()
  const rows: [string, string][] = [['东图各书库、自习区', '7:00 – 22:30'], ['借还书总服务台', '8:00 – 21:00'], ['教学参考阅览室', '8:00 – 22:00'], ['电子阅览室', '8:30 – 21:30，周三下午闭室'], ['研讨间', '8:00 – 22:00'], ['还书箱', '全天，每日 8:00、13:00、18:00 清点']]
  useTitle('开馆时间与楼层 - 图书馆')
  usePageShot({ title: '开馆时间', lines: rows.map((r) => r.join('　')) })
  return (
    <>
      <h1>开馆时间</h1>
      <table className="lib-list"><tbody>{rows.map(([a, b]) => <tr key={a}><th>{a}</th><td className="num">{b}</td></tr>)}</tbody></table>
      {w.clock < 5 * 1440 && <p>9 月 25 日（周五）中秋节 9:00 – 17:00 开放，电子阅览室闭室；当天到期的图书顺延至 9 月 28 日归还，不计逾期。</p>}
      <h1 className="lib-next">楼层分布</h1>
      <table className="lib-list"><tbody>{FLOORS.map(([f, text]) => <tr key={f}><th><A href={`/floor/${f}`}>{'一二三四'[f - 1]}楼</A></th><td>{text}</td></tr>)}<tr><th>地下</th><td>密集书库，不对读者开放</td></tr></tbody></table>
    </>
  )
}

export function Rules() {
  useTitle('借阅与座位规则 - 图书馆')
  usePageShot({ title: '图书馆借阅与座位规则', lines: RULES.flatMap(([, x]) => x.slice(0, 1)) })
  let no = 0
  return (
    <>
      <h1>南梧科学技术大学图书馆借阅与座位规则</h1>
      <div className="lib-text">
        {RULES.map(([title, items]) => (
          <section key={title}>
            <h2>{title}</h2>
            {items.map((x) => <p key={x}>第{'〇一二三四五六七八九十'[++no] ?? han(no)}条　{x}</p>)}
          </section>
        ))}
        <p className="lib-sign">2026 年 9 月 14 日起施行</p>
      </div>
    </>
  )
}
const han = (n: number) => (n < 20 ? '十' : '二十') + (n % 10 ? '一二三四五六七八九'[(n % 10) - 1] : '')

function Letters({ now, base, only }: { now: string; base: string; only: string[] }) {
  return <p className="lib-sub">{now ? <A href={base}>全部</A> : <b>全部</b>}{TOP.filter((t) => only.includes(t.code)).map((t) => (t.code === now ? <b key={t.code}>{t.code}</b> : <A key={t.code} href={`${base}?c=${t.code}`} title={t.name}>{t.code}</A>))}</p>
}

export function News() {
  const { query } = useSite()
  const w = useWorld()
  const c = query.get('c') ?? ''
  const all = BOOKS.filter((b) => b.added).sort((a, b) => (a.added! < b.added! ? 1 : a.added! > b.added! ? -1 : a.call < b.call ? -1 : 1))
  const rows = all.filter((b) => b.clc.startsWith(c))
  const sub = prefs(w).classes
  useTitle('新书通报 - 图书馆')
  useBookShot(`新书通报${c && ` ${c}`}`, rows, w)
  const flip = () => { const classes = sub.includes(c) ? sub.filter((x) => x !== c) : [...sub, c]; act('lib.pref', { classes, news: newsOf(classes) }) }
  return (
    <>
      <h1>新书通报{c && `　${c} ${NODES.get(c)?.name ?? ''}`}</h1>
      <Letters now={c} base="/new" only={[...new Set(all.map((b) => b.clc[0]))]} />
      {c && <p><button onClick={flip}>{sub.includes(c) ? '取消订阅' : '订阅这一类'}</button>{sub.includes(c) && '　每月入藏的新书会发到您的邮箱。'}</p>}
      <BookTable rows={rows} w={w} last={{ head: '入藏', cell: (b) => <span className="num">{b.added!.slice(5)}</span> }} />
    </>
  )
}

export function Hot() {
  const { query } = useSite()
  const w = useWorld()
  const c = query.get('c') ?? ''
  const list = hotList(w, c, BOOKS)
  const n = new Map(list)
  useTitle('热门借阅 - 图书馆')
  useBookShot('热门借阅', list.map(([b]) => b), w)
  return (
    <>
      <h1>开学以来借阅最多的图书{c && `　${c} ${NODES.get(c)?.name ?? ''}`}</h1>
      <Letters now={c} base="/hot" only={[...new Set(BOOKS.map((b) => b.clc[0]))]} />
      {list.length ? <BookTable rows={list.map(([b]) => b)} w={w} last={{ head: '次数', cell: (b) => <span className="num">{n.get(b)}</span> }} /> : <p>开学以来这一类还没有借出记录。</p>}
    </>
  )
}
