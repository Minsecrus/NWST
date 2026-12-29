import { JOB } from '@/kernel/facts'
import { act, of, worldNow, type Act, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Part } from '@/world/parts'
import { office, stamp } from '@/world/time'
import { blocked, elapsed, nextId, NODES, nodeList, queueAt, reason, running, schedule, usage, type Ask, type Job, type Node } from './jobs'
import { reply } from './desk'

/*
 * 一〇八对外的那一面。网页、终端里的 squeue / sbatch / scancel、大模型都从这里取，保证说法一致。
 *
 *   account(w)            账号状态，active 才能提交和登录
 *   jobs(w, now?)         此刻的全校队列，含玩家自己排队和运行中的
 *   mine(w, now?)         玩家交过的全部作业，含已经结束的（sacct 用它）
 *   jobOf(w, id)          按编号找一个
 *   output(j, now)        自己的作业写到此刻的输出
 *   await submit({...})   提交，返回 { id } 或 { error: sbatch 的原话 }
 *   cancel(id)            撤销，返回空串或 scancel 的原话
 *   home(w)               家目录里的文件；写和删记 'hpc.put' / 'hpc.rm'
 *   PARTS、NODES（./jobs）  分区与节点；read（./sbatch）解析脚本
 *   tree、clusterCmds(null)（./node，要动态引入）  搭登录节点的文件系统和 module、srun、python 这些命令
 */

/** 作业跑完的结果。提交时就在计算节点上真的跑一遍，存下来，到点再给人看 */
export interface Ran {
  /** 用了多少秒 */
  secs: number
  code: number
  /** 第几秒写出了什么 */
  log: [number, string][]
  /** 留在家目录里的文件，路径相对家目录 */
  files: Record<string, string>
}
declare module '@/world/ledger' {
  interface ActMap {
    'hpc.apply': { course: string; why: string }
    /** 在一〇八的家目录里写了、删了一个文件，路径相对家目录 */
    'hpc.put': { path: string; text: string }
    'hpc.rm': { path: string }
    'hpc.submit': Ran & {
      job: number
      name: string
      part: Ask['part']
      count: number
      /** 每个节点的核数、卡数，内存 MB，时限分钟 */
      cpus: number
      gpus: number
      mem: number
      limit: number
      ntasks: number
      out: string
      script: string
      /** 脚本的文件名，网页里直接写的为空 */
      file: string
      mail: string[]
      /** 提交时预计分到的第一个节点。实际分到别处时，输出里的名字跟着换 */
      node: string
    }
    'hpc.cancel': { job: number }
    /** topic 是接着哪一条问的 */
    'hpc.ask': { title: string; body: string; topic?: string }
  }
}

export const USER = ME.id.toLowerCase()
export const DESK = addr('一〇八平台', 'hpc')
/** 网页和终端都把“现在”取在这一分钟的第 37 秒，已运行时间才不会全是整分 */
export const nowOf = (w: Pick<World, 'clock'>) => w.clock + 37 / 60

// ————— 账号

export interface Account {
  user: string
  /** none 没申请过；pending 审核中；returned 退回补充；active 可以用了 */
  state: 'none' | 'pending' | 'returned' | 'active'
  at?: number
  why?: string
  course?: string
  /** 退回时管理员写的话 */
  note?: string
}
const REVIEW = 150
/** 审核时看用途写得清不清楚 */
function verdict({ why }: Act<'hpc.apply'>): string {
  const s = why.replace(/\s/g, '')
  if (/挖矿|比特币|以太坊|miner|代跑|出租/i.test(s)) return '平台只用于课程学习和科研训练，申请里写的用途不在范围内。'
  if (s.length < 8 || /^(.)\1+$/.test(s)) return '用途写得太短，看不出要做什么。写清楚哪门课、跑什么程序，一两句话就行。'
  return ''
}
export function account(w: World): Account {
  const last = of(w, 'hpc.apply').at(-1)
  if (!last) return { user: USER, state: 'none' }
  const at = office(last.at, REVIEW)
  const note = verdict(last)
  const base = { user: USER, why: last.why, course: last.course }
  if (at > w.clock) return { ...base, state: 'pending', at: last.at }
  return note ? { ...base, state: 'returned', at, note } : { ...base, state: 'active', at }
}

// ————— 队列

export type State = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED' | 'TIMEOUT'
export interface Live extends Job {
  state: State
  /** 排队原因，不带括号；不在排队时为空 */
  reason: string
  /** 分到的节点，如 cpu-[003-005]；还没分到为空 */
  where: string
  /** 已运行，如 1-02:03:04；没开始为 0:00 */
  time: string
}
/** 玩家的作业，多带提交时的全部参数 */
export interface Mine extends Live {
  act: Act<'hpc.submit'>
}
/** 184209 在两种结局之后都不在队列里了 */
export const bridgeOver = (w: Pick<World, 'flags'>) => !!w.flags['ending']

/** 交上来的时刻：第几秒按同一分钟里的先后排 */
function asks(w: Pick<World, 'acts'>): Ask[] {
  const cancels = new Map(of(w, 'hpc.cancel').map((a) => [a.job, a.at + 5 / 60]))
  const nth: Record<number, number> = {}
  return of(w, 'hpc.submit').map((a) => ({
    id: a.job, user: USER, name: a.name, part: a.part, count: a.count, cpus: a.cpus, gpus: a.gpus, own: true,
    submit: a.at + (nth[a.at] = (nth[a.at] ?? 0) + 1) / 60, run: Math.min(Math.max(a.secs, 1) / 60, a.limit), cancelAt: cancels.get(a.job),
  }))
}
const live = (j: Job, list: Job[], now: number): Live => {
  const on = running(j, now)
  const past = on && j.end <= now
  return {
    ...j,
    state: past ? 'COMPLETED' : on ? 'RUNNING' : 'PENDING',
    reason: on ? '' : reason(j, list, now).slice(1, -1),
    where: on ? nodeList(j.nodes) : '',
    time: on ? elapsed(j, Math.min(now, j.end)) : '0:00',
  }
}
/** 此刻的全校队列：排队和运行中的，次序与网页相同 */
export function jobs(w: World, now = nowOf(w)): Live[] {
  const list = queueAt(now, bridgeOver(w), asks(w))
  return list.map((j) => live(j, list, now))
}
/** 自己交过的全部作业，新的在前 */
export function mine(w: World, now = nowOf(w)): Mine[] {
  const own = asks(w)
  if (!own.length) return []
  const list = queueAt(now, bridgeOver(w), own)
  const byId = new Map(schedule(own).map((j) => [j.id, j as Job & Ask]))
  return of(w, 'hpc.submit')
    .map((act): Mine => {
      const j = byId.get(act.job)!
      const row = live(j, list, now)
      if (j.cancelAt !== undefined && j.cancelAt <= now && j.cancelAt <= Math.min(j.end, j.start + j.run)) return { ...row, act, state: 'CANCELLED', reason: '', end: j.cancelAt }
      if (row.state === 'COMPLETED') row.state = act.secs / 60 > act.limit ? 'TIMEOUT' : act.code ? 'FAILED' : 'COMPLETED'
      return { ...row, act }
    })
    .reverse()
}
/** 按编号找一个作业：队列里的，自己交过的，以及刚结束的 184209 */
export function jobOf(w: World, id: number): Live | Mine | undefined {
  const now = nowOf(w)
  const own = mine(w).find((j) => j.id === id)
  if (own) return own
  if (id === JOB.id && bridgeOver(w)) {
    const j = schedule().find((x) => x.id === id)!
    const end = overAt(w)
    return { ...j, end, state: w.flags['ending'] === 'HALT' ? 'CANCELLED' : 'COMPLETED', reason: '', where: nodeList(j.nodes), time: elapsed(j, end) }
  }
  return jobs(w, now).find((j) => j.id === id)
}
/** 三个人出来的时刻，周四 21:08 */
const overAt = (w: World) => Math.min(w.clock, 3 * 1440 + 21 * 60 + 8)
export const TERMINAL: State[] = ['COMPLETED', 'FAILED', 'CANCELLED', 'TIMEOUT']
export const ended = (j: Pick<Live, 'state'>) => TERMINAL.includes(j.state)

/** 到此刻为止写出来的输出 */
export function output(j: Mine, now: number): string {
  if (j.start > now) return ''
  const until = (Math.min(now, j.end) - j.start) * 60
  let text = j.act.log.filter(([s]) => s <= until + 0.5).map(([, t]) => t).join('')
  const node = j.nodes[0]
  if (node && node !== j.act.node) text = text.replaceAll(j.act.node, node)
  const when = stamp(j.end).replace(' ', 'T') + ':00'
  if (j.state === 'CANCELLED') text += `slurmstepd: error: *** JOB ${j.id} ON ${node} CANCELLED AT ${when} ***\n`
  if (j.state === 'TIMEOUT') text += `slurmstepd: error: *** JOB ${j.id} ON ${node} CANCELLED AT ${when} DUE TO TIME LIMIT ***\n`
  return text
}

/** 节点此刻的占用 */
export const nodeUsage = (w: World, n: Node) => usage(n, jobs(w), nowOf(w))
export { NODES }

// ————— 操作

/** 撤销。成功返回空串，否则是 scancel 的原话 */
export function cancel(id: number | string, w: World = worldNow()): string {
  const no = (why: string) => `scancel: error: Kill job error on job id ${id}: ${why}`
  if (!/^\d+$/.test(String(id))) return `scancel: error: Invalid job id ${id}`
  const own = mine(w).find((j) => j.id === +id)
  if (own) {
    if (ended(own)) return no('Job/step already completing or completed')
    act('hpc.cancel', { job: +id })
    return ''
  }
  return no(jobs(w).some((j) => j.id === +id) ? 'Access/permission denied' : 'Invalid job id specified')
}
export interface Request {
  script: string
  /** 脚本文件名，决定缺省的作业名 */
  file?: string
  /** 写在命令行上、脚本文件名之前的选项，盖过脚本里的 */
  options?: string[]
  /** 脚本自己的参数 */
  args?: string[]
  /** 在家目录下的哪个目录里提交，缺省是家目录 */
  cwd?: string
  /** 额外带过去的文件，路径相对家目录。从 Freeshell 提交时把当前目录带上 */
  files?: Record<string, string>
}
/** 提交。脚本在这里就真的跑一遍，所以要等一会儿；error 是 sbatch 的原话 */
export const submit = async (r: Request): Promise<{ id: number } | { error: string }> => (await import('./submit')).submit(r)
/** 新作业会拿到的编号与它排完之后的样子 */
export function preview(w: World, a: Omit<Ask, 'id' | 'user' | 'submit' | 'own'>): Job {
  const own = asks(w)
  const same = own.filter((x) => Math.floor(x.submit) === w.clock).length
  const submit = w.clock + (same + 1) / 60
  const id = nextId(submit, own)
  return schedule([...own, { ...a, id, user: USER, own: true, submit }]).find((j) => j.id === id)!
}

// ————— 家目录

export interface HomeFile {
  text: string
  at: number
}
/** 开通账号时放进来的 */
const SKEL: Record<string, string> = {
  '.bashrc': "# 每次登录时执行\nalias ll='ls -alF'\nalias sq='squeue --me'\n",
  'hello.sh': `#!/bin/bash
#SBATCH -J hello
#SBATCH -p debug
#SBATCH -n 4
#SBATCH -t 00:05:00
#SBATCH -o %x-%j.out

srun hostname
`,
}
/** 家目录里此刻有什么，路径相对家目录 */
export function home(w: World, now = nowOf(w)): Record<string, HomeFile> {
  const acc = account(w)
  if (acc.state !== 'active') return {}
  const out: Record<string, HomeFile> = {}
  const events: { at: number; run(): void }[] = []
  for (const [p, text] of Object.entries(SKEL)) out[p] = { text, at: acc.at! }
  for (const a of of(w, 'hpc.put', 'hpc.rm'))
    events.push({
      at: a.at,
      run() {
        if (a.k === 'hpc.put') out[a.path] = { text: a.text, at: a.at }
        else for (const p of Object.keys(out)) if (p === a.path || p.startsWith(a.path + '/')) delete out[p]
      },
    })
  for (const j of mine(w, now)) {
    if (j.start > now) continue
    events.push({ at: j.start, run: () => void (out[j.act.out] = { text: output(j, now), at: Math.min(now, j.end) }) })
    if (j.state === 'COMPLETED' || j.state === 'FAILED') events.push({ at: j.end, run: () => Object.entries(j.act.files).forEach(([p, text]) => (out[p] = { text, at: j.end })) })
  }
  for (const e of events.sort((a, b) => a.at - b.at)) e.run()
  return out
}

// ————— 用量

export const QUOTA = { cpu: 2000, gpu: 40, disk: 20 } as const
/** 本学期已经用掉的核时和卡时 */
export function spent(w: World) {
  const now = nowOf(w)
  let [cpu, gpu] = [0, 0]
  for (const j of mine(w)) {
    if (j.start > now) continue
    const h = (Math.min(now, j.end) - j.start) / 60
    cpu += h * j.cpus * j.count
    gpu += h * j.gpus * j.count
  }
  return { cpu, gpu }
}

// ————— 对外

const ENDED: Record<string, string> = { COMPLETED: '已完成', FAILED: '失败', TIMEOUT: '超时被终止', CANCELLED: '已取消' }
function mails(w: World): Mail[] {
  const out: Mail[] = []
  for (const a of of(w, 'hpc.apply')) {
    const note = verdict(a)
    out.push({
      id: 'hpc.apply.' + a.id, at: office(a.at, REVIEW), from: DESK, to: ME.mail,
      subject: note ? '一〇八账号申请需要补充' : '一〇八账号已开通',
      body: note
        ? `${ME.name}同学：\n\n${note}\n\n在[账号页面](next.108.nwst.edu.cn/account)改好再交一次就行，不用重新填别的。\n\n一〇八平台`
        : `${ME.name}同学：\n\n账号 ${USER} 已经开通，密码与统一身份认证相同。\n\n本学期可用 ${QUOTA.cpu} 核时、${QUOTA.gpu} 卡时，家目录 ${QUOTA.disk} GB。用完了写信来说一声用在哪，一般都会加。\n\n第一次用，照着[入门](next.108.nwst.edu.cn/docs)走一遍，家目录里已经放了一个 hello.sh。先在 debug 分区试通，再往别的分区交。\n\n一〇八平台`,
    })
  }
  const wants = of(w, 'hpc.submit').filter((a) => a.mail.length)
  if (wants.length)
    for (const j of mine(w, Infinity)) {
      if (!j.act.mail.length) continue
      const all = j.act.mail.includes('ALL')
      const bad = j.state !== 'COMPLETED'
      if (j.state !== 'CANCELLED' && (all || j.act.mail.includes('BEGIN')))
        out.push({ id: `hpc.begin.${j.act.id}`, at: Math.ceil(j.start), from: DESK, to: ME.mail, subject: `作业 ${j.id} ${j.name} 开始运行`, body: `节点 ${nodeList(j.nodes)}\n开始于 ${stamp(j.start)}\n\n[作业详情](next.108.nwst.edu.cn/job/${j.id})` })
      if (all || j.act.mail.includes('END') || (bad && j.act.mail.includes('FAIL')))
        out.push({ id: `hpc.end.${j.act.id}`, at: Math.ceil(j.end), from: DESK, to: ME.mail, subject: `作业 ${j.id} ${j.name} ${ENDED[j.state]}`, body: `${j.start < Infinity ? `运行 ${j.time}，` : ''}退出码 ${j.state === 'FAILED' ? j.act.code : 0}\n输出文件 ${j.act.out}\n\n[作业详情](next.108.nwst.edu.cn/job/${j.id})` })
    }
  for (const a of of(w, 'hpc.ask')) {
    const r = reply(a.title, a.body)
    out.push({ id: 'hpc.ask.' + a.id, at: office(a.at, r.mins), from: DESK, to: ME.mail, subject: `答疑回复：${a.title}`, body: `${r.text}\n\n[答疑页面](next.108.nwst.edu.cn/ask/${a.topic ?? a.id})` })
  }
  return out
}

export default {
  mails,
  answer(m) {
    if (m.to !== DESK.mail) return undefined
    const r = reply(m.subject, m.body)
    return [{ id: `re.${m.id}.hpc`, at: office(m.at, r.mins), from: DESK, to: ME.mail, re: m.id, subject: /^回复/.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body: r.text + '\n\n一〇八平台' }]
  },
  pages: async () => (await import('./guide')).PAGES,
} satisfies Part
export { blocked, stamp }
