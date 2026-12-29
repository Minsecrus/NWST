import { useEffect, useState } from 'react'
import { usePageShot, useTitle } from '@/kernel/site'
import { game } from '@/kernel/store'
import './teapot.css'

const PAGES = [
  {
    status: "418 I'm a teapot",
    note: '出自 RFC 2324《超文本咖啡壶控制协议》，1998 年 4 月 1 日发布：让茶壶去煮咖啡，茶壶应当返回 418。',
  },
  {
    status: '451 Unavailable For Legal Reasons',
    note: '出自 RFC 7725，2016 年 2 月发布，用于因法律要求而不能提供的内容。编号取自雷·布拉德伯里的小说《华氏 451》。',
  },
]

export default function Site() {
  // 每打开或刷新一次换一页；次数存进进度，但不算剧情进展
  const [n] = useState(() => Number(game().flags['teapot.visits'] ?? 0))
  useEffect(() => game().set({ flags: { ...game().flags, 'teapot.visits': n + 1 } }), [n])
  const page = PAGES[n % 2]
  useTitle(page.status)
  usePageShot({ title: page.status, lines: [page.status, page.note] })
  return (
    <div className="teapot">
      <h1>{page.status}</h1>
      <hr />
      <p>{page.note}</p>
    </div>
  )
}
