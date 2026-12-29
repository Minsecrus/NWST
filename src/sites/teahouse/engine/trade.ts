import type { Offer } from '../world'
import { persona, type Area } from './people'
import { dateText, monthDay } from '@/world/time'
import { hm } from '@/kernel/clock'

/** 茶馆里别人挂出来的东西。floor 是心里的底价 */
export interface Good {
  slug: string
  by: string
  item: string
  price: number
  floor: number
  place: string
  /** 一天里哪几个钟点有空 */
  free: string[]
  /** 被问到什么怎么答 */
  facts: [RegExp, string][]
  /** 没人约的话，这时候会被别人买走 */
  gone?: string
}

export const PLACES: [string, Area][] = [
  ['东区食堂门口', '东区'],
  ['东图门口', '东区'],
  ['二教门口', '东区'],
  ['东区 9 号楼楼下', '东区'],
  ['中区体育馆门口', '中区'],
  ['中区餐厅门口', '中区'],
  ['中区 3 栋楼下', '中区'],
  ['西区食堂门口', '西区'],
  ['三教 3A 门口', '西区'],
  ['西区 7 栋楼下', '西区'],
]
export const areaOf = (place: string): Area | undefined => PLACES.find(([p]) => p === place)?.[1] ?? (/东/.test(place) ? '东区' : /西|三教/.test(place) ? '西区' : /中/.test(place) ? '中区' : undefined)

export const HOURS = ['08:20', '12:20', '15:40', '17:50', '18:40', '21:20']
const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
/** 从现在起能约的时间：至少半小时以后，最远到大后天 */
export function slots(now: number, hours: string[] = HOURS): number[] {
  const day = Math.floor(now / 1440)
  return [0, 1, 2, 3].flatMap((d) => hours.map((h) => (day + d) * 1440 + mins(h))).filter((t) => t >= now + 30)
}
/** 今天 12:20、明天 18:40、9 月 24 日 21:20 */
export function whenText(t: number, now: number) {
  const d = Math.floor(t / 1440) - Math.floor(now / 1440)
  return `${d === 0 ? '今天' : d === 1 ? '明天' : d === 2 ? '后天' : monthDay(t)} ${hm(((t % 1440) + 1440) % 1440)}`
}
export const near = (a: string, b: string) => {
  const x = areaOf(a)
  const y = areaOf(b)
  return !x || !y || x === y || x === '中区' || y === '中区'
}

/** 各种东西大概值多少，谁会想要 */
const VALUE: [RegExp, string, number, number, string[]][] = [
  [/台灯/, '台灯', 12, 40, ['喝粥不加糖', '小满不满', '一颗柚子_']],
  [/显示器|屏幕/, '显示器', 100, 420, ['桌子不够长', '苏北小土豆']],
  [/键盘/, '键盘', 20, 150, ['苏北小土豆', '电子榨菜', '桌子不够长']],
  [/鼠标/, '鼠标', 10, 70, ['夏天的风_', '苏北小土豆']],
  [/耳机/, '耳机', 15, 160, ['电子榨菜', '西区第一困']],
  [/自行车|单车|山地车/, '自行车', 70, 320, ['一颗柚子_', '哈尔滨来的', '夏天的风_']],
  [/计算器/, '计算器', 12, 55, ['糖醋小狗', '小满不满']],
  [/教材|课本|讲义|习题|书/, '书', 4, 35, ['一颗柚子_', '喝粥不加糖', '苏北小土豆']],
  [/床帘|蚊帐/, '床帘', 8, 35, ['哈尔滨来的', '小满不满']],
  [/风扇|电扇/, '小风扇', 8, 45, ['苏北小土豆', '哈尔滨来的']],
  [/插排|插线板|接线板/, '插排', 6, 30, ['今天也没抢到', '桌子不够长']],
  [/行李箱|箱子/, '行李箱', 25, 140, ['哈密瓜味的', '夏天的风_']],
  [/吉他|尤克里里/, '吉他', 80, 600, ['夏天的风_']],
  [/军训服|迷彩/, '军训服', 3, 15, ['胡萝卜须', '显眼包本包']],
  [/椅子|坐垫|腰靠/, '坐垫', 6, 60, ['桌子不够长', '电子榨菜']],
  [/衣架|收纳|盆|桶/, '收纳盒', 3, 25, ['小满不满', '阿橙_2026']],
  [/球拍|羽毛球|乒乓/, '球拍', 20, 220, ['糖醋小狗', '一颗柚子_']],
  [/平板|ipad/i, '平板', 500, 2600, ['显眼包本包', '不吃香菜']],
  [/手机/, '手机', 200, 3000, ['江西人不怕辣']],
  [/笔记本|电脑|主机/, '电脑', 700, 5500, ['冬瓜排骨', '夏天的风_']],
  [/显卡|内存|硬盘/, '显卡', 150, 2600, ['桌子不够长', '电子榨菜']],
  [/水杯|保温杯|杯子/, '杯子', 4, 40, ['阿橙_2026', 'momo']],
  [/雨伞|伞/, '伞', 4, 25, ['一颗柚子_', '西区第一困']],
  [/月饼/, '月饼', 3, 30, ['干饭不积极', '哈尔滨来的']],
  [/路由器|网线/, '路由器', 10, 110, ['阿橙_2026', '桌子不够长']],
  [/衣服|外套|鞋/, '衣服', 8, 160, ['显眼包本包', '哈尔滨来的']],
  [/乐高|手办|模型|桌游|卡牌/, '桌游', 15, 260, ['今日不宜出门', '显眼包本包']],
]
export interface Ware {
  item: string
  lo: number
  hi: number
  fans: string[]
}
export function ware(text: string): Ware {
  const v = VALUE.find(([re]) => re.test(text))
  if (v) return { item: v[1], lo: v[2], hi: v[3], fans: v[4] }
  // 认不出是什么，就用标题里的名词。出 XX 30 → XX
  const m = /^(?:便宜)?(?:出售|转让|求购|出|收|转|卖)(?:一?[个台把副套条本只张双件])?\s*([^\s\d，,。.！!（(]{1,8})/.exec(text.trim())
  return { item: m?.[1] ?? '东西', lo: 5, hi: 60, fans: ['干饭不积极', '显眼包本包', 'momo'] }
}
const CN: Record<string, number> = { 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }
/** “十五块”“30”“25 元”里的数。型号、尺寸和年份不算 */
export function priceIn(text: string): number | undefined {
  const t = text.replace(/\d+ ?(寸|英寸|g|G|GB|T|hz|Hz|HZ|cm|米|级|年|月|日|号|栋|点|：|:|楼|成新|新|分钟|小时|天|次|个月|本|只|张)\S?/g, ' ').replace(/[A-Za-z]+-?\d+[A-Za-z]*/g, ' ')
  if (/不要钱|免费|送人|白送|送给/.test(t)) return 0
  const a = /(\d+(?:\.\d+)?) ?(?:元|块|rmb|包邮|小刀|不刀|出|收|行|可以|吧|$|\b)/i.exec(t)
  if (a) return Math.round(Number(a[1]))
  const c = /([一二两三四五六七八九])?(十)([一二三四五六七八九])?(?=块|元|行|吧|$)/.exec(t)
  if (c) return (c[1] ? CN[c[1]] : 1) * 10 + (c[3] ? CN[c[3]] : 0)
  const s = /([一二两三四五六七八九])(?=块|元)/.exec(t)
  return s ? CN[s[1]] : undefined
}
/** “明天中午”“今晚九点” → 能约的时段里最近的一个 */
export function timeIn(text: string, now: number, free: string[] = HOURS): number | undefined {
  const all = slots(now, free)
  const day = /后天/.test(text) ? 2 : /明天|明早|明晚|明儿/.test(text) ? 1 : /今天|今晚|现在|马上|一会/.test(text) ? 0 : undefined
  const part = /早上|上午|明早/.test(text) ? [360, 700] : /中午|午饭|十二点|12 ?[:：点]/.test(text) ? [680, 830] : /下午|傍晚|晚饭|[三四五六]点|1[5-8] ?[:：点]/.test(text) ? [830, 1130] : /晚上|今晚|明晚|[七八九]点|(19|2[0-2]) ?[:：点]/.test(text) ? [1080, 1430] : undefined
  if (day === undefined && !part) return
  const base = Math.floor(now / 1440)
  return all.find((t) => (day === undefined || Math.floor(t / 1440) - base === day) && (!part || (t % 1440 >= part[0] && t % 1440 <= part[1])))
}
export const placeIn = (text: string) => PLACES.find(([p]) => text.includes(p))?.[0] ?? (/东图|图书馆/.test(text) ? '东图门口' : /二教/.test(text) ? '二教门口' : /三教/.test(text) ? '三教 3A 门口' : /体育馆/.test(text) ? '中区体育馆门口' : /东区|食堂/.test(text) ? '东区食堂门口' : /西区/.test(text) ? '西区食堂门口' : /中区/.test(text) ? '中区餐厅门口' : undefined)

/** 对方怎么答复一次约定 */
export function settle(o: Offer & { side: 'buy' | 'sell'; pay: 'card' | 'cash' }, who: string, now: number, good?: Good): { ok: boolean; text: string; alt?: Offer } {
  const p = persona(who)
  const { side, pay, ...offer } = o
  const free = good?.free ?? ['12:20', '17:50', '18:40', '21:20']
  const w = ware(o.item)
  if (side === 'buy') {
    const floor = good?.floor ?? w.lo
    if (o.price < floor) return { ok: false, text: o.price < floor * 0.6 ? `${o.price}？你是来打劫的吧。${floor}，再低我自己留着用` : `最低 ${floor}，真不能再少了`, alt: { ...offer, price: floor } }
  } else if (o.price > w.hi * 1.15) return { ok: false, text: `${o.price} 有点贵了，${Math.round(w.hi * 0.8)} 我就要`, alt: { ...offer, price: Math.round(w.hi * 0.8) } }
  const hour = hm(((o.when % 1440) + 1440) % 1440)
  if (!free.includes(hour)) {
    // 离他说的时间最近的一个空档
    const next = slots(now, free).sort((a, b) => Math.abs(a - o.when) - Math.abs(b - o.when))[0]
    if (next !== undefined && next !== o.when) return { ok: false, text: `那个点我来不了。${whenText(next, now)} 行吗，还是${o.place}`, alt: { ...offer, when: next } }
  }
  const home = good?.place ?? PLACES.find(([, a]) => a === (p?.area ?? '东区'))![0]
  if (!near(o.place, home)) return { ok: false, text: `${o.place}有点远，${home}行不行，时间不变`, alt: { ...offer, place: home } }
  const pays = pay === 'card' ? '钱当面刷校园卡转我就行，别先转' : '记得带零钱，我没得找'
  const pays2 = pay === 'card' ? '到时候我刷校园卡转你' : '我带现金'
  return { ok: true, text: o.price === 0 ? `好，${whenText(o.when, now)}，${o.place}，到了发个消息` : `行，${whenText(o.when, now)}，${o.place}。${side === 'buy' ? pays : pays2}` }
}
export { dateText }
