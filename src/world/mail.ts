import { CARE, CRISIS } from './care'
import { of, type World } from './ledger'
import { ME } from './me'
import { parts } from './parts'

declare module './ledger' {
  interface ActMap {
    'mail.send': { to: string; subject: string; body: string; re?: string; files?: { name: string; text: string }[] }
    'mail.mark': { mail: string; read?: boolean; star?: boolean; trash?: boolean }
  }
}
export interface Addr {
  name: string
  mail: string
}
export interface Mail {
  /** 稳定不变：同一封信每次推出来都要一样 */
  id: string
  at: number
  from: Addr
  to: string
  subject: string
  /** 空行分段；[文字](地址) 是链接，地址写法同 <A href> */
  body: string
  /** 回的是哪一封 */
  re?: string
  files?: { name: string; text: string }[]
}
export type Sent = Mail & { sent: true }

/** 教职工和各部门是 @nwst.edu.cn，学生要写全 @mail.nwst.edu.cn */
export const addr = (name: string, user: string): Addr => ({ name, mail: user.includes('@') ? user : `${user}@nwst.edu.cn` })
const ME_ADDR = addr(ME.name, ME.mail)

/** 发出去的信 */
export const outbox = (w: World): Sent[] =>
  of(w, 'mail.send').map((a) => ({ id: a.id, at: a.at, from: ME_ADDR, to: a.to, subject: a.subject, body: a.body, re: a.re, files: a.files, sent: true }))

/** 这种信不等办公时间。那边自己已经马上回了的，不再多回一封 */
function tend(m: Mail, to: string, got: Mail[]): Mail[] {
  if (!CRISIS.test(`${m.subject}\n${m.body}`) || got.some((x) => x.at <= m.at + 15 || x.from.name === 'Mail Delivery System')) return got
  const from = got.find((x) => x.from.mail === to.toLowerCase())?.from ?? addr(to.split('@')[0], to)
  return [{ id: `care.${m.id}.${to}`, at: m.at + 3, from, to: ME.mail, re: m.id, subject: `回复：${m.subject || '（无主题）'}`, body: CARE }]
}

/** 收到的信，含还没到时间的。谁也不认领的地址会被退回 */
export function arriving(w: World): Mail[] {
  const out = parts.flatMap((p) => p.mails?.(w) ?? [])
  for (const m of outbox(w)) {
    for (const to of m.to.split(/[,;，；\s]+/).filter(Boolean)) {
      const got = parts.map((p) => p.answer?.({ ...m, to: to.toLowerCase() }, w)).find((x) => x !== undefined)
      out.push(...(got ? tend(m, to, got) : [bounce(m, to)]))
    }
  }
  return out
}
export const inbox = (w: World): Mail[] => arriving(w).filter((m) => m.at <= w.clock).sort((a, b) => b.at - a.at)

export interface Marks {
  read?: boolean
  star?: boolean
  trash?: boolean
}
export function marks(w: Pick<World, 'acts'>): Record<string, Marks> {
  const out: Record<string, Marks> = {}
  for (const { mail, read, star, trash } of of(w, 'mail.mark')) {
    const m = (out[mail] ??= {})
    if (read !== undefined) m.read = read
    if (star !== undefined) m.star = star
    if (trash !== undefined) m.trash = trash
  }
  return out
}
/** 开局之前的信早就看过了，只有等着回的那封和可疑的那封还没点开 */
export const isRead = (x: Mail, m: Record<string, Marks>) => m[x.id]?.read ?? (x.at < 0 && !['leave', 'drill.0916'].includes(x.id))
export const unread = (w: World) => {
  const m = marks(w)
  return inbox(w).filter((x) => !isRead(x, m) && !m[x.id]?.trash).length
}

/** 退信。why 缺省是查无此人 */
export function bounce(m: Mail, to: string, why = '550 5.1.1 user unknown'): Mail {
  const local = /@(mail\.)?nwst\.edu\.cn$/i.test(to)
  return {
    id: `bounce.${m.id}.${to}`,
    at: m.at + 1,
    from: addr('Mail Delivery System', 'mailer-daemon'),
    to: ME.mail,
    re: m.id,
    subject: `退信：${m.subject || '（无主题）'}`,
    body: `您发给 ${to} 的邮件没有送达。\n\n${local ? `mx1.mail.nwst.edu.cn 返回：\n${why}` : 'mx1.mail.nwst.edu.cn 返回：\n550 5.7.1 新生邮箱在完成首次实名核验前只能在校内收发'}`,
  }
}
