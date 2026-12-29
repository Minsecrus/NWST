import { of, type World } from '@/world/ledger'
import { parts, type Txn } from '@/world/parts'
import { clockOf } from '@/world/time'
import { meal, windowName, windowOf } from './canteen'
import { between, DAY, dayNo, dayOf, mins, roll } from './util'
import { frozenAt } from './world'
import { RIDES } from './travel'

export type Sort = '餐饮' | '超市' | '浴室' | '图书馆' | '出行' | '水电' | '其他' | '充值' | '退款'
export const SORTS: Sort[] = ['餐饮', '超市', '浴室', '图书馆', '出行', '水电', '其他']
export type Row = Txn & { sort: Sort; balance: number }
/** 没刷成功的 */
export type Miss = Txn & { why: string }

export const sortOf = (where: string, amount: number): Sort =>
  amount > 0 ? (/退/.test(where) ? '退款' : '充值')
  : /食堂|餐厅/.test(where) ? '餐饮'
  : /超市|售货/.test(where) ? '超市'
  : /浴室/.test(where) ? '浴室'
  : /图书|东图|打印/.test(where) ? '图书馆'
  : /班车|单车/.test(where) ? '出行'
  : /水电/.test(where) ? '水电'
  : '其他'

/** 电子账户：家里开学前预存，一次次转进卡里 */
export const DEPOSIT = 2000
const TOPS: [string, number, string][] = [
  ['2026-08-22 10:26', 300, '电子账户转入'],
  ['2026-08-27 21:12', 200, '电子账户转入'],
  ['2026-09-02 21:55', 200, '电子账户转入'],
  ['2026-09-08 12:40', 200, '电子账户转入'],
  ['2026-09-13 17:02', 200, '电子账户转入'],
  ['2026-09-18 12:26', 250, '电子账户转入'],
]
const EXTRA: [string, number, string][] = [
  ['2026-08-22 14:51', -46.5, '教育超市 东区店'],
  ['2026-08-23 19:20', -12.8, '教育超市 东区店'],
  ['2026-08-25 21:03', -9, '教育超市 东区店'],
  ['2026-08-28 20:41', -15.6, '教育超市 东区店'],
  ['2026-09-01 20:55', -7.5, '教育超市 东区店'],
  ['2026-09-06 16:08', -31.2, '教育超市 东区店'],
  ['2026-09-10 21:22', -11.9, '教育超市 东区店'],
  ['2026-09-14 09:35', -5, '自动售货机 二教一层'],
  ['2026-09-17 21:36', -4, '自动售货机 五教二层'],
  ['2026-09-19 15:12', -18.4, '教育超市 东区店'],
  ['2026-09-08 19:52', -1.2, '东区图书馆 自助打印'],
  ['2026-09-13 16:27', -0.8, '东区图书馆 自助打印'],
  ['2026-09-20 20:11', -2.4, '东区图书馆 自助打印'],
  ['2026-09-12 19:47', -20, '公寓水电 9 号楼 412'],
  ['2026-09-16 12:18', -1, '校园班车 第二教学楼'],
  ['2026-09-23 09:36', -5, '自动售货机 二教一层'],
  ['2026-09-23 12:18', -1, '校园班车 第二教学楼'],
  ['2026-09-22 15:44', -3, '自动售货机 体育馆'],
]
const at = (day: number, time: string, key: string, spread: number) => day * DAY + mins(time) + between(key, -spread, spread)

/** 按课表和作息，每天在哪儿吃饭、什么时候洗澡 */
function daily(d: number): Txn[] {
  const out: Txn[] = []
  const wd = (((d % 7) + 7) % 7) + 1
  const drill = d >= dayNo('2026-08-24') && d <= dayNo('2026-09-05')
  const term = d >= dayNo('2026-09-07')
  // 9 月 20 日补的是周二的课
  const cls = d === -1 ? 2 : term && wd <= 5 ? wd : 0
  const eat = (name: string, time: string, spread: number, wins: string[]) => {
    const key = `${name}${d}`
    const id = wins[Math.floor(roll(key + 'w') * wins.length)]
    const amount = meal(id, d, key)
    if (amount) out.push({ id: `${key}`, at: at(d, time, key, spread), where: windowName(windowOf(id)!), amount: -amount })
  }
  const NOON = ['e1-2', 'e1-3', 'e1-4', 'e1-5', 'e1-5', 'e1-6', 'e1-9', 'e2-2', 'e2-4']
  const NIGHT = ['e1-2', 'e1-3', 'e1-4', 'e1-5', 'e1-9', 'e2-5']
  if (d === dayNo('2026-08-22')) {
    eat('午', '12:24', 6, ['e1-5'])
    eat('晚', '18:05', 10, ['e1-4'])
  } else if (drill) {
    eat('早', '6:41', 6, ['e1-1'])
    eat('午', '11:46', 8, NOON)
    eat('晚', '17:42', 9, NIGHT)
  } else if (d === 2) {
    // 前一夜两点半才睡，早饭没吃
    eat('午', '12:41', 0, ['w1-5'])
    eat('晚', '18:22', 6, ['e1-3'])
  } else if (d === 3) {
    eat('早', '7:21', 5, ['e1-1'])
    eat('午', '12:23', 4, ['e1-5'])
    eat('晚', '17:06', 5, ['e1-2'])
  } else {
    const early = [1, 2, 4, 5].includes(cls)
    if (early) eat('早', '7:20', 9, ['e1-1'])
    else if (cls === 3 || roll('b' + d) < 0.55) eat('早', '8:52', 14, ['e1-1'])
    if (cls === 1) eat('午', '11:38', 16, NOON)
    else if (cls === 3) eat('午', '12:42', 0, ['w1-4', 'w1-5', 'w1-6'])
    else if (cls) eat('午', '12:21', 3, NOON)
    else eat('午', '12:06', 18, NOON)
    if (d === 1) eat('晚', '17:54', 6, ['e1-4'])
    else if (cls === 5) eat('晚', '18:12', 14, ['m1-1', 'm1-3'])
    else eat('晚', '18:16', 14, NIGHT)
  }
  if (d > -30 && d !== 1 && d !== 3 && (drill || roll('wash' + d) < 0.72)) out.push({ id: `浴${d}`, at: at(d, '21:28', 'wash' + d, 16), where: '东区浴室', amount: -between('soap' + d, 16, 31) / 10 })
  return out
}

/** 9 月 16 日西区食堂那台终端对同一张卡扣了两次 */
export const DOUBLE = '重-5'
const BEGIN = dayNo('2026-08-22')
let kept: { day: number; rows: Txn[] } | undefined
/** 不用玩家动手就会发生的那些。同一天只算一次 */
function usual(day: number): Txn[] {
  if (kept?.day === day) return kept.rows
  const rows: Txn[] = [
    ...[...TOPS, ...EXTRA].map(([t, amount, where]) => ({ id: `${t} ${where}`, at: clockOf(t), where, amount })),
    ...RIDES.filter((r) => r.fee).map((r) => ({ id: r.id, at: r.at + r.mins, where: '共享单车 调度费', amount: -r.fee })),
    ...Array.from({ length: day - BEGIN + 1 }, (_, i) => daily(BEGIN + i)).flat(),
  ]
  const twin = rows.find((r) => r.id === '午-5')!
  rows.push({ ...twin, id: DOUBLE, at: twin.at + 1 })
  kept = { day, rows }
  return rows
}
export const LIMIT = { once: 100, day: 200 }
export const limits = (w: Pick<World, 'acts'>) => of(w, 'campus.card.limit').at(-1) ?? LIMIT

export interface Account {
  /** 新的在前 */
  rows: Row[]
  missed: Miss[]
  balance: number
  /** 电子账户里还有多少可以转 */
  deposit: number
}
export function account(w: World): Account {
  const base = usual(dayOf(w.clock))
  // 晚上从地下上来，三个人赶在关门前去吃的那一顿
  const late: Txn[] = w.flags.done ? [{ id: '夜宵3', at: clockOf('2026-09-24 21:19'), where: windowName(windowOf('e1-3')!), amount: -14 }] : []
  const own = new Set(base.map((r) => r.id))
  const all = [...base, ...parts.flatMap((p) => p.txns?.(w) ?? [])].filter((r) => r.at <= w.clock).concat(late).sort((a, b) => a.at - b.at)
  const caps = of(w, 'campus.card.limit')
  const rows: Row[] = []
  const missed: Miss[] = []
  let balance = 0
  let today = -Infinity
  let used = 0
  for (const r of all) {
    if (dayOf(r.at) !== today) [today, used] = [dayOf(r.at), 0]
    if (own.has(r.id) && r.amount < 0) {
      const cap = caps.filter((c) => c.at < r.at).at(-1) ?? LIMIT
      const why = frozenAt(w, r.at) ? '卡已挂失' : -r.amount > cap.once ? '超过单笔限额' : used - r.amount > cap.day ? '超过每日限额' : balance + r.amount < 0 ? '余额不足' : ''
      if (why) {
        missed.push({ ...r, why })
        continue
      }
    }
    balance = +(balance + r.amount).toFixed(2)
    if (r.amount < 0) used -= r.amount
    rows.push({ ...r, sort: sortOf(r.where, r.amount), balance })
  }
  const moved = [...TOPS.map((t) => t[1]), ...of(w, 'campus.card.top').map((a) => a.amount)].reduce((a, b) => a + b, 0)
  return { rows: rows.reverse(), missed: missed.reverse(), balance, deposit: DEPOSIT - moved }
}

/** 付款前的检查，返回不能付的原因 */
export function cannotPay(w: World, amount: number): string {
  if (frozenAt(w, w.clock + 1)) return '校园卡已挂失，暂时不能付款。'
  const { balance } = account(w)
  if (amount > limits(w).once) return `超过单笔限额 ${limits(w).once} 元，请先调整限额。`
  return balance < amount ? `校园卡余额 ${balance.toFixed(2)} 元，不够付款，请先充值。` : ''
}
