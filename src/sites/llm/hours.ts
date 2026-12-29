// 开没开门、下一班车：按此刻或者问到的那一天算。
import { dateText, monthDay } from '@/world/time'
import { feast } from '@/sites/jw/calendar'
import type { Reply } from './engine'
import { dayIn } from './when'

const mins = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m }
const text = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const CN = '零一二三四五六七八九十'
const num = (s: string) => (/\d/.test(s) ? Number(s) : s.length === 1 ? CN.indexOf(s) : s[0] === '十' ? 10 + CN.indexOf(s[1]) : 0)
/** “九点半”“晚上八点”“21:30” */
function clockIn(s: string): number | null {
  const a = /(\d{1,2})[:：](\d\d)/.exec(s)
  if (a) return +a[1] * 60 + +a[2]
  const b = /(\d{1,2}|十[一二]|[一二三四五六七八九十])点(半|一刻|三刻)?/.exec(s)
  if (!b) return null
  const h = num(b[1])
  const late = /晚|下午|夜/.test(s) || (/还/.test(s) && h >= 5) || h < 6
  return (late && h < 12 ? h + 12 : h) * 60 + ({ 半: 30, 一刻: 15, 三刻: 45 }[b[2] ?? ''] ?? 0)
}

interface Spot { name: string; range: string; note?: string }
type Kind = { re: RegExp; doc: string; at: (day: number) => Promise<Spot[]> | Spot[] }
const off = (day: number) => feast(dateText(day * 1440))
const weekend = (day: number) => ((day % 7) + 7) % 7 > 4
const KINDS: Kind[] = [
  {
    re: /食堂|餐厅|夜宵|吃饭|有饭/, doc: 'canteen',
    at: async (day) => { const { HALLS, hours, closed } = await import('@/sites/campus/canteen'); return HALLS.map((h) => ({ name: h.name, range: hours(h.id, day), note: closed(h.id, day) })) },
  },
  { re: /图书馆|东图/, doc: 'lib-hours', at: (day) => [{ name: '东图', range: day === 4 ? '9:00–17:00' : '7:00–22:30' }, { name: '总服务台', range: day === 4 ? '9:00–17:00' : '8:00–21:00' }] },
  { re: /教学楼|[一二三五]教/, doc: 'open-time', at: () => [{ name: '教学楼', range: '6:30–22:30' }] },
  { re: /体育馆|羽毛球/, doc: 'gym', at: () => [{ name: '体育馆', range: '9:00–22:00' }] },
  { re: /快递/, doc: 'express', at: () => [{ name: '快递服务点', range: '9:00–21:00' }] },
  { re: /事务大厅/, doc: 'hall', at: (day) => [{ name: '学生事务大厅', range: off(day) || weekend(day) ? '' : '8:00–12:00，14:00–17:30' }] },
  { re: /校医院|门诊/, doc: 'clinic', at: (day) => [{ name: '门诊', range: off(day) || weekend(day) ? '' : '8:00–11:30，14:00–17:30' }, { name: '急诊', range: '0:00–24:00' }] },
]
const inside = (range: string, m: number) => range.split('，').map((x) => x.split('–').map(mins)).find(([a, b]) => m >= a && m < b)

export async function nowOpen(s: string, clock: number): Promise<Reply | null> {
  if (/班车|校车|下一班/.test(s) && /现在|还有|下一班|今天|明天|赶得上|来得及|最近/.test(s)) return bus(s, clock)
  if (/来得及.{0,4}去?(西区|东区)|(去|到|回)(西区|东区|宿舍).{0,6}(来得及|还有车)/.test(s)) return bus(s, clock)
  if (!/开|关|营业|有饭|吃饭|供餐|有人吗/.test(s) || /关于|开学|开证明|开课|花|钱|多少本|没还/.test(s)) return null
  const k = KINDS.find((x) => x.re.test(s))
  if (!k) return null
  const said = clockIn(s)
  const day = dayIn(s, clock)
  const today = Math.floor(clock / 1440)
  const now = /现在|这会儿?|此刻|还(开|有|营业|能)|今(天|晚)/.test(s) || said !== null
  if (!now && !day) return null
  const d = day?.day ?? today
  const list = (await k.at(d)).filter((x) => !(/二楼|二层/.test(s) && /一层/.test(x.name)) && !(/一楼|一层/.test(s) && /二层/.test(x.name)) && !(/东区/.test(s) && !/东区/.test(x.name) && k.doc === 'canteen') && !(/西区/.test(s) && !/西区/.test(x.name)) && !(/中区/.test(s) && !/中区/.test(x.name)))
  const at = said ?? (d === today ? ((clock % 1440) + 1440) % 1440 : null)
  const lines = list.map((x) => {
    if (!x.range) return `${x.name}${d === today ? '今天' : ''}不开${x.note ? `，${x.note.replace(/。$/, '')}` : ''}`
    if (x.range === '0:00–24:00') return `${x.name}全天`
    const on = at !== null && inside(x.range, at)
    const next = at !== null && x.range.split('，').map((r) => mins(r.split('–')[0])).find((m) => m > at)
    return `${x.name}，${x.range.replace('，', '、')}${at === null ? '' : on ? `，${said === null ? '现在' : '那时候'}开着，${text(on[1])} 关` : next ? `，${text(next)} 才开` : '，已经关了'}`
  })
  const name = day && !/今天/.test(day.name) ? `${day.name}（${monthDay(d * 1440)}）` : ''
  return { text: `${name ? name + '：\n' : ''}${lines.join('\n')}`, refs: [k.doc], topic: `doc:${k.doc}` }
}

async function bus(s: string, clock: number): Promise<Reply> {
  const { nextBus } = await import('@/sites/campus/travel')
  const day = dayIn(s, clock)
  const from = day && day.day > Math.floor(clock / 1440) ? day.day * 1440 : clock
  const today = Math.floor(clock / 1440)
  const say = (stop: string, way: '往西区' | '往东门', name: string) => {
    const b = nextBus(stop, way, from)
    if (!b) return ''
    const when = b.day === today ? '' : b.day === today + 1 ? '明天 ' : `${monthDay(b.day * 1440)} `
    return `${name}，下一班${when ? '是' : ''}${when}${text(b.at)}，从${stop}开`
  }
  const west = /去西区|到西区|往西|去三教/.test(s)
  const east = /去东区|到东区|往东|回东区|去东门/.test(s)
  const out = [east ? '' : say('东门', '往西区', '去西区'), west ? '' : say('西区宿舍', '往东门', '去东区')].filter(Boolean)
  return { text: `${out.join('\n')}。\n\n只有工作日开，刷校园卡一块钱，从东门到西区宿舍 11 分钟。临时停开和改点在数字校园里看。`, refs: ['bus'], src: ['数字校园', 'campus.nwst.edu.cn/travel'], topic: 'doc:bus' }
}
