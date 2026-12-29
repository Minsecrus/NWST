import { useEffect, useState, type FormEvent } from 'react'
import { COURSE, PLAYER, SHENNIAN } from '@/kernel/facts'
import { A, useFlag, usePageShot, useSeen, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import { emit } from '@/story/events'
import { stamp as stampOf } from '@/world/time'
import { LAB0_BODY, LAB0_TITLE, SHEET } from './lab0'
import type { Post } from './types'
import { Doc } from './ui'

// ---- 那门没有名字的课 ----

interface Reply {
  who: string
  text: string
  /** 游戏时钟分钟数，或现成的时间文字 */
  at: number | string
}
const NICK: Record<string, string> = { me: PLAYER.name, shennian: SHENNIAN.name }

const FIRST: Post = {
  who: SHENNIAN.name,
  at: '2026-09-21 07:31',
  text: '查过了，不是教务处历史表迁移错行。错行会留下原来的课名，这门没有。\n人数写着 4/4。除了我，还有谁？',
}

const PostView = ({ p }: { p: Post }) => (
  <div className="learn-post">
    <b>{p.who}</b><time>{p.at}</time>
    <p>{p.text}</p>
  </div>
)

export function Ghost() {
  const lab0 = useFlag<boolean>('lab0')
  const passed = useFlag<string>('ending') === 'PASS'
  const posts = useFlag<Reply[]>('learn.posts') ?? []
  const [text, setText] = useState('')
  const title = passed ? COURSE.name : COURSE.code
  useTitle(title)
  usePageShot({ title: `${title} 讨论区`, lines: [`${FIRST.who} ${FIRST.at}`, ...FIRST.text.split('\n'), ...posts.map((p) => `${NICK[p.who] ?? p.who}：${p.text}`)] })

  const send = (e: FormEvent) => {
    e.preventDefault()
    const t = text.trim()
    if (!t) return
    const g = game()
    const old = (g.flags['learn.posts'] as Reply[] | undefined) ?? []
    g.flag('learn.posts', [...old, { who: PLAYER.name, text: t, at: g.clock }])
    setText('')
    emit('learn:reply', t)
  }

  return (
    <>
      <h1>{title}</h1>
      {passed && <p className="learn-meta">{COURSE.code}</p>}
      {lab0 && <p className="learn-note"><A href={`/course/${COURSE.code}/lab0`}>{LAB0_TITLE}</A></p>}
      <h2>讨论</h2>
      <PostView p={FIRST} />
      {posts.map((p, i) => (
        <PostView key={i} p={{ who: NICK[p.who] ?? p.who, text: p.text, at: typeof p.at === 'number' ? stampOf(p.at) : p.at }} />
      ))}
      {passed ? (
        <p className="soft learn-reply">讨论区已关闭。</p>
      ) : (
        <form className="learn-reply" onSubmit={send}>
          <textarea aria-label="回复" value={text} onChange={(e) => setText(e.target.value)} />
          <button className="btn" disabled={!text.trim()}>回复</button>
        </form>
      )}
    </>
  )
}

export function Lab0() {
  useTitle('实验 0')
  useSeen('lab0')
  usePageShot({ title: '实验 0 接入配置', lines: SHEET.map(([k, v]) => `${k} ${v}`), tag: 'lab0', student: PLAYER.id })
  useEffect(() => {
    document.cookie = `nwst_uid=${PLAYER.id}; path=/`
    document.cookie = 'd04_lab_slot=A; path=/'
    fetch(import.meta.env.BASE_URL + 'api/learn/lab0/sheet.json').catch(() => {})
  }, [])
  return (
    <article className="learn-narrow">
      <h1>{LAB0_TITLE}</h1>
      <p className="learn-meta"><A href={`/course/${COURSE.code}`}>{COURSE.code}</A></p>
      <Doc src={LAB0_BODY} />
      <h2>你的接入配置</h2>
      <table className="learn-sheet">
        <tbody>{SHEET.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}</tbody>
      </table>
      <p className="learn-note">会话种子在主机每次开机时重置，旧的随即作废。接入时在浏览器地址栏输入“主机:端口”。</p>
    </article>
  )
}
