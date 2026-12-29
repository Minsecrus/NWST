import type { Page } from '@/world/parts'
import { ics } from './ics'
import { math } from './math'
import { papers, plainText, type Space } from './spaces'
import { phys } from './phys'
import { prog } from './prog'
import { STAFF } from './directory'

const HOST = 'learn.nwst.edu.cn'
/** 公式和记号去掉，留下能读的字 */
const plain = (s: string) => s.replace(/```|⟦|⟧|\$+|\\[a-zA-Z]+|[{}*#]/g, ' ').replace(/\s+/g, ' ').trim()

/** 校内搜索收录的。置入的那门课和历史归档不收，要自己去找 */
export async function pages(): Promise<Page[]> {
  const out: Page[] = [
    { title: '通讯录', url: `${HOST}/directory`, text: '在职教职工和计算机学院 2026 级同学的邮箱' },
    { title: '教学网日历', url: `${HOST}/calendar`, text: '课程安排 作业截止时间 待办' },
    { title: '成绩册', url: `${HOST}/grades`, text: '平时作业 小测 实验 得分' },
  ]
  for (const c of [math, phys, prog, ics]) {
    const base = `${HOST}/course/${c.id}`
    out.push({ title: c.name, url: base, text: `${c.id} ${c.teacher} 课件 作业 讨论` })
    c.weeks.forEach((k, i) => {
      out.push({ title: k.title, url: `${base}/week/${i + 1}`, text: plain(`${c.name} 第 ${i + 1} 周。${k.body}`) })
      out.push({ title: `${c.name} 作业 ${i + 1}`, url: `${base}/hw/${i + 1}`, text: plain(`${k.hw.dueText} 截止。${k.hw.body}`) })
    })
    c.labs?.forEach((l, i) => out.push({ title: l.title, url: `${base}/lab/${i + 1}`, text: plain(`${c.name}。${l.body}`) }))
    for (const t of c.talks) out.push({ title: t.title, url: `${base}/talk/${t.id}`, text: `${c.name} 讨论。${t.posts.slice(0, 1).map((p) => p.text).join(' ')}` })
    for (const p of papers({ code: c.id, main: c } as Space)) if (!p.name.startsWith('week')) out.push({ title: p.title, url: `${base}/files/${p.name}`, text: plain(`${c.name} ${p.name} ${plainText(p)}`).slice(0, 1500) })
  }
  for (const s of STAFF) out.push({ title: s.name, url: `${HOST}/directory/p/${s.mail.split('@')[0]}`, text: `${s.unit} ${s.post ?? ''} ${s.mail}` })
  return out
}
