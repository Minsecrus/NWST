import { useEffect, useRef, useState } from 'react'
import { CHENYU, COURSE } from '@/kernel/facts'
import { A, usePageShot, useSeen, useSite, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { act, of, worldNow, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { stamp } from '@/world/time'
import { KEYAN, KEYAN_VIEW, LOU228 } from '../data/dust'
import { drafts, keepDraft } from '../drafts'
import { planReply, planReport } from '../engine'
import { likes, muted, silent, type Live, type Row } from '../state'
import { Body, Editor, excerpt, Pager, plain, Sure, userHref } from './text'

/** 有几帖截屏时要截到指定的句子 */
const SHOTS: Record<string, { tag?: string; lines: string[] }> = {
  yeban: {
    tag: 'zeroindex',
    lines: [
      `${CHENYU.bbs}　2014-10-22 23:52`,
      `${COURSE.oldDept} 有台老机器，脾气特别大，重不重启看它心情。`,
      'BMC 比人靠谱，起码喊它它会应。',
      '（讲义）都放 CourseGit 上了，自己去 clone。',
      '控制论那门实验课……反馈回路设计得挺妙……但总觉得哪里不对',
    ],
  },
  tujian: { tag: 'lou228', lines: [`东区 228 号宿舍楼：${LOU228}`, `东区新科研楼：${KEYAN}${KEYAN_VIEW}`] },
}
const oneLine = (r: Row) => `${r.by}　${stamp(r.at)}　${excerpt(plain(r.text))}`
/** 一页多少楼 */
const FLOORS = 50

export function ThreadPage({ cur, w }: { cur: Live; w: World }) {
  const { id: slug, rows } = cur
  const { hash, tabId, query } = useSite()
  const [to, setTo] = useState<Row | null>(null)
  const [editing, setEditing] = useState('')
  const form = useRef<HTMLTextAreaElement>(null)
  const saved = drafts(w)[cur.no]?.text ?? ''
  const [text, setText] = useState(saved)
  useTitle(cur.title)
  const [op, ...rest] = rows
  const at = rows.findIndex((r) => r.key === hash)
  const pages = Math.ceil(rows.length / FLOORS)
  const page = Math.min(pages, at >= 0 ? Math.floor(at / FLOORS) + 1 : Math.max(1, Number(query.get('p')) || 1))
  const picked = at > 0 ? rows[at] : undefined
  usePageShot({ title: cur.title, ...((slug && SHOTS[slug]) || { lines: [op, ...(picked ? [picked] : rest.slice(0, 3))].map(oneLine) }) })
  useSeen('zeroindex', slug === 'yeban')
  const floorOf = (key: string) => rows.findIndex((r) => r.key === key) + 1
  const mine = op.by === ME.user
  const fav = !!of(w, 'tea.fav').findLast((a) => a.no === cur.no)?.on
  const write = (s: string) => {
    setText(s)
    keepDraft(cur.no, { board: cur.board, title: cur.title, text: s })
  }
  const answer = (r: Row, quote: boolean) => {
    setTo(r === op ? null : r)
    if (quote) write(`${text.trim() ? text.trimEnd() + '\n\n' : ''}> ${r.by}：${excerpt(plain(r.text), [], 120)}\n\n`)
    requestAnimationFrame(() => {
      form.current?.focus()
      form.current?.setSelectionRange(9999, 9999)
      form.current?.scrollIntoView({ block: 'center' })
    })
  }

  return (
    <div className="tea-thread">
      <div className="t-head">
        <h1>{cur.sold && <i>已出</i>}{cur.title}</h1>
        {cur.board === 'flea' && mine && <button className="btn plain" onClick={() => act('tea.sold', { no: cur.no, on: !cur.sold })}>{cur.sold ? '重新挂出' : '标为已出'}</button>}
        {cur.board === 'flea' && !mine && !cur.sold && !silent(w, op.by) && <A className="btn plain" href={'/pm/' + op.by}>私信 {op.by}</A>}
        <button className="btn plain" onClick={() => act('tea.fav', { no: cur.no, on: !fav })}>{fav ? '取消收藏' : '收藏'}</button>
      </div>
      {rows.slice((page - 1) * FLOORS, page * FLOORS).map((r, n) => {
        const i = (page - 1) * FLOORS + n
        const ref = r.to ? rows.find((x) => x.key === r.to) : undefined
        const self = r.by === ME.user
        return (
          <article key={r.key} id={`${tabId}-${r.key}`} className={i ? undefined : 't-op'}>
            <header>
              <A href={userHref(r.by)}>{r.by}</A>
              <time>{stamp(r.at)}</time>
              {r.edited !== undefined && !r.axed && <span>{stamp(r.edited).slice(5)} 改过</span>}
              {!r.axed && editing !== r.key && (
                <span className="t-acts">
                  <button type="button" onClick={() => answer(r, false)}>回复</button>
                  <button type="button" onClick={() => answer(r, true)}>引用</button>
                  {self && !/^m\d/.test(r.key) && <button type="button" onClick={() => setEditing(r.key)}>编辑</button>}
                  {self && !/^m\d/.test(r.key) && <Remove cur={cur} r={r} op={r === op} />}
                  {!self && <Report w={w} cur={cur} r={r} />}
                  <Like w={w} cur={cur} r={r} self={self} />
                </span>
              )}
              <span className="t-fl">{i + 1} 楼</span>
            </header>
            {editing === r.key ? (
              <Edit row={r} cur={cur} op={r === op} done={() => setEditing('')} />
            ) : r.axed ? (
              <p className="soft">这一楼被版主 {r.axed} 删除。</p>
            ) : (
              <div className="t-tx">
                {ref && ref !== op && (
                  <A className="t-to" href={'#' + ref.key}>
                    回 {floorOf(ref.key)} 楼 {ref.by}
                  </A>
                )}
                {/* 回的那一楼已经不在了 */}
                {r.to && !ref && <span className="t-to">回的那一楼已删除</span>}
                <Body text={r.text} />
              </div>
            )}
            {slug === 'tujian' && (r.text.includes(LOU228) || r.text.includes(KEYAN)) && <SeenHere clue="lou228" />}
          </article>
        )
      })}
      <Pager page={page} pages={pages} href={(n) => `/t/${cur.no}${n > 1 ? '?p=' + n : ''}`} />
      <Reply cur={cur} w={w} to={to} floor={to ? floorOf(to.key) : 0} clear={() => setTo(null)} box={form} text={text} write={write} />
    </div>
  )
}

function Like({ w, cur, r, self }: { w: World; cur: Live; r: Row; self: boolean }) {
  const { n, mine } = likes(w, cur, r)
  // 自己的帖子只看得见数，点不了
  if (self) return n ? <span className="on">赞 {n}</span> : null
  return (
    <button type="button" className={n ? 'on' : undefined} aria-pressed={mine} onClick={() => act('tea.like', { post: `${cur.no}/${r.key}`, on: !mine })}>
      赞{n > 0 && ' ' + n}
    </button>
  )
}

function Remove({ cur, r, op }: { cur: Live; r: Row; op: boolean }) {
  const { go } = useSite()
  return (
    <Sure
      label="删除"
      ask={op ? '整个帖子和下面的回复都会删掉。' : '删掉这一楼？'}
      yes="删除"
      onYes={() => {
        act('tea.delete', { post: r.key })
        if (op) go('/b/' + cur.board)
      }}
    />
  )
}

const WHYS = ['骂人', '贴了别人的信息', '作弊', '广告', '发错版', '其他']
function Report({ w, cur, r }: { w: World; cur: Live; r: Row }) {
  const [open, setOpen] = useState(false)
  const past = of(w, 'tea.report').find((a) => a.no === cur.no && a.post === r.key)
  if (past) return <span>{past.at2 <= w.clock ? '版主看过了' : '已举报'}</span>
  if (!open) return <button type="button" onClick={() => setOpen(true)}>举报</button>
  return (
    <span className="t-sure">
      {WHYS.map((why) => (
        <button
          type="button"
          key={why}
          onClick={() => {
            const now = worldNow()
            act('tea.report', { no: cur.no, title: cur.title, post: r.key, by: r.by, why, ...planReport(now, cur, r) })
          }}
        >
          {why}
        </button>
      ))}
      <button type="button" onClick={() => setOpen(false)}>取消</button>
    </span>
  )
}

function Edit({ row, cur, op, done }: { row: Row; cur: Live; op: boolean; done(): void }) {
  const [text, setText] = useState(row.text)
  const [title, setTitle] = useState(cur.title)
  return (
    <form
      className="tea-form"
      onSubmit={(e) => {
        e.preventDefault()
        const now = worldNow()
        // 改过的内容版主也会看，别的人不会因为你改字再回一遍
        const { ruling, letters } = planReply(now, cur, op ? `${title}\n${text}` : text)
        act('tea.edit', { post: row.key, text: text.trim(), ...(op ? { title: title.trim() } : {}), plan: ruling ? { ruling, letters } : {} })
        done()
      }}
    >
      {op && <input type="text" aria-label="标题" value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} />}
      <Editor label="正文" value={text} onChange={setText} />
      <button className="btn" disabled={op ? !title.trim() : !text.trim()}>保存</button>
      <button type="button" className="btn plain" onClick={done}>取消</button>
    </form>
  )
}

/** 滚动到这里才算看到 */
function SeenHere({ clue }: { clue: string }) {
  const ref = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const ob = new IntersectionObserver((es) => es.some((e) => e.isIntersecting) && game().clue(clue))
    ob.observe(ref.current!)
    return () => ob.disconnect()
  }, [clue])
  return <span ref={ref} className="tea-seen" />
}

export function Muted({ w }: { w: World }) {
  const m = muted(w)
  if (!m) return null
  return (
    <p className="tea-muted">
      你被 {m.by} 禁言到 {stamp(m.until).slice(5)}，这之前不能发帖和回帖。有话可以<A href={'/pm/' + m.by}>私信他</A>。
    </p>
  )
}

function Reply({ cur, w, to, floor, clear, box, text, write }: {
  cur: Live
  w: World
  to: Row | null
  floor: number
  clear(): void
  box: React.RefObject<HTMLTextAreaElement | null>
  text: string
  write(s: string): void
}) {
  const { go } = useSite()
  if (muted(w)) return <Muted w={w} />
  return (
    <form
      className="tea-form"
      onSubmit={(e) => {
        e.preventDefault()
        const body = text.trim()
        if (!body) return
        const now = worldNow()
        const a = act('tea.reply', { no: cur.no, title: cur.title, text: body, to: to?.key, plan: planReply(now, cur, body, to ?? undefined) })
        write('')
        clear()
        go(`/t/${cur.no}#${a.id}`)
      }}
    >
      {to && (
        <p>
          回 {floor} 楼 {to.by}
          <button type="button" className="btn plain" onClick={clear}>取消</button>
        </p>
      )}
      <Editor label="回帖" box={box} value={text} onChange={write} people={[...new Set(cur.rows.map((r) => r.by))]} />
      <button className="btn" disabled={!text.trim()}>回帖</button>
    </form>
  )
}
