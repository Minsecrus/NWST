import { of, type Act, type World } from '@/world/ledger'
import { ME } from '@/world/me'
import { dateText, office, stamp } from '@/world/time'
import { shown, VENT_TICKET, type Shown, type State, type Step, type TicketRow } from './ticket'
import { between, DAY, dayNo, dayOf, minOf } from './util'

export const KINDS = ['水暖', '电气', '空调', '门窗家具', '教室多媒体', '电梯', '道路和公共设施', '网络', '其他'] as const
export type Kind = (typeof KINDS)[number]

export interface Request {
  /** 楼宇或场地全名 */
  place: string
  spot: string
  kind: Kind
  text: string
  /** 期望上门：尽快，或某一天的某个时段 */
  want: string
  shot?: string
}
export const WANTS = { 上午: [510, 690], 下午: [860, 1030], 晚上: [1140, 1260] } as const

/** 剧情这几天里别人已经用掉的号 */
export const USED = [
  'WX20260921002', 'WX20260921009', 'WX20260922003', 'WX20260922007', 'WX20260922011', 'WX20260923005',
  'WX20260923012', 'WX20260923016', 'WX20260924003', 'WX20260924010',
]
/** 按当天到这个时候大概排到几号发 */
function numbers(all: { id: string; at: number }[]) {
  const out = new Map<string, string>()
  const taken = new Set(USED)
  for (const a of all) {
    const day = 'WX' + dateText(a.at).replace(/-/g, '')
    let n = 3 + Math.max(0, Math.floor((minOf(a.at) - 480) / 110))
    while (taken.has(day + String(n).padStart(3, '0'))) n++
    const no = day + String(n).padStart(3, '0')
    taken.add(no)
    out.set(a.id, no)
  }
  return out
}

export const zoneOf = (place: string) => (/^西区|第三教学楼|物理实验楼|工科实验楼/.test(place) ? '西区' : /^中区|体育馆/.test(place) ? '中区' : '东区')
const URGENT = /漏水|冒水|喷水|溢|水管爆|断电|跳闸|全黑|短路|火花|冒烟|焦|糊味|触电|漏电|被困|关在/
export const urgent = (r: Pick<Request, 'kind' | 'text'>) => r.kind !== '网络' && URGENT.test(r.text)

interface Fix {
  re: RegExp
  who: string
  /** 现场怎么处理的 */
  did: string
  reply: string
  /** 头一次来要先等料 */
  part?: string
}
/** 师傅到现场看到的情况，按现象对应，从具体到笼统 */
const FIXES: Record<Exclude<Kind, '网络'>, Fix[]> = {
  水暖: [
    { re: /堵|下水|不下去|返水/, who: '水暖组 韩师傅', did: '弯头里是头发和洗发水盖子，已疏通。平时可以在地漏上放个网', reply: '已疏通' },
    { re: /热水|不热|凉/, who: '水暖组 韩师傅', did: '混水阀里的滤网堵了水垢，拆洗后放水三分钟，41 度', reply: '混水阀滤网已清洗' },
    { re: /马桶|蹲坑|冲水/, who: '水暖组 韩师傅', did: '冲水阀皮碗老化关不严，换了新的', reply: '已更换皮碗' },
    { re: /漏|滴|冒/, who: '水工 钱师傅', did: '接头垫片裂了，换了垫片，试压十分钟不漏', reply: '已更换垫片' },
    { re: /水小|没水|停水|水压/, who: '水暖组 韩师傅', did: '楼层阀门被人关了一半，已开足。阀门箱加了锁', reply: '阀门已开足' },
    { re: /./, who: '水暖组 韩师傅', did: '龙头阀芯磨损，整只换掉了', reply: '已更换龙头' },
  ],
  电气: [
    { re: /跳闸|断电|全黑|没电/, who: '电工组 陶师傅', did: '查了一圈，是插线板进了水。拔掉以后合闸正常。那块板子不要再用了', reply: '合闸恢复' },
    { re: /火花|焦|糊|冒烟|漏电|触电/, who: '电工组 陶师傅', did: '插座里弹片烧蚀，断电后换了整个面板，线头重新做过', reply: '已更换插座' },
    { re: /闪|灯/, who: '电工组 陶师傅', did: '灯管两头发黑，连整流器一起换了，亮度比旁边的高一点，过几天就一样了', reply: '已更换灯具' },
    { re: /插座|插头|充电/, who: '电工组 陶师傅', did: '插座弹片松了，插头挂不住，换了面板', reply: '已更换插座面板' },
    { re: /./, who: '电工组 陶师傅', did: '线路测过，正常。开关接触不好，换了一个', reply: '已更换开关' },
  ],
  空调: [
    { re: /滴水|漏水|水/, who: '空调班 徐师傅', did: '冷凝水管让灰堵住了，用气枪吹通，顺便洗了滤网', reply: '排水管已疏通' },
    { re: /不制冷|不凉|热风|不冷/, who: '空调班 徐师傅', did: '滤网糊死了，洗完出风 12 度。建议每个月自己冲一次', reply: '滤网已清洗' },
    { re: /响|声|噪|抖/, who: '空调班 徐师傅', did: '面板卡扣断了一个，跟着风机抖，垫了胶条，不响了', reply: '面板已固定' },
    { re: /遥控/, who: '空调班 徐师傅', did: '遥控器坏了，换了一只同型号的，电池也装好了', reply: '已换遥控器' },
    { re: /./, who: '空调班 徐师傅', did: '内机主板没有反应，要换', reply: '已更换主板', part: '主板要从库房调，明天带来装' },
  ],
  门窗家具: [
    { re: /锁|钥匙|打不开/, who: '木工组 吴师傅', did: '锁芯卡死，换了新锁，钥匙四把放在值班室，凭学生证领', reply: '已换锁' },
    { re: /床/, who: '木工组 吴师傅', did: '床架连接螺栓松了两颗，都紧上了，护栏也重新固定过', reply: '床架已加固' },
    { re: /椅|凳/, who: '木工组 吴师傅', did: '椅子拉回去焊，先换了一把好的', reply: '已更换椅子' },
    { re: /桌|柜|抽屉/, who: '木工组 吴师傅', did: '滑轨变形，换了一副，抽拉都顺', reply: '已更换滑轨' },
    { re: /窗|纱/, who: '木工组 吴师傅', did: '窗扇滑轮掉了一个，配好了。纱窗破口也换了网', reply: '窗扇已修复' },
    { re: /./, who: '木工组 吴师傅', did: '合页松了，换长螺丝重新固定，开关不蹭地', reply: '合页已固定' },
  ],
  教室多媒体: [
    { re: /投影|黑屏|画面|颜色|偏色/, who: '多媒体组 郑师傅', did: '信号线插头氧化，换了一根新线，几个接口都试过', reply: '已更换信号线' },
    { re: /话筒|麦|声音|音响|音箱|没声/, who: '多媒体组 郑师傅', did: '功放音量被拧到最小，另外话筒电池没电。备用电池放在讲台抽屉里', reply: '已恢复' },
    { re: /电脑|开机|卡|死机/, who: '多媒体组 郑师傅', did: '内存条松了，重插，开机正常。系统顺便还原了一次', reply: '已恢复' },
    { re: /./, who: '多媒体组 郑师傅', did: '中控面板死机，断电重启后正常', reply: '中控已重启' },
  ],
  电梯: [
    { re: /./, who: '维保单位', did: '门槛里卡了一小块石子，光幕也擦过。上下各跑二十趟，没有再出现', reply: '门槛异物已清理' },
  ],
  道路和公共设施: [
    { re: /路灯|灯/, who: '电工组 陶师傅', did: '灯头烧了，换成新的，今晚能亮', reply: '已更换灯头' },
    { re: /井盖|坑|地砖|路面|台阶/, who: '土建组', did: '地砖下面空了，掀起来重新垫实，围挡明天早上撤', reply: '已重新铺砌' },
    { re: /树|枝/, who: '绿化养护 王师傅', did: '断枝锯掉拉走了，旁边两棵也看过，没有问题', reply: '断枝已清理' },
    { re: /./, who: '土建组', did: '现场看过，松动的地方重新固定了', reply: '已固定' },
  ],
  其他: [
    { re: /虫|蟑螂|老鼠|蚂蚁|蜂/, who: '物业', did: '放了胶饵，墙角的缝用玻璃胶堵上了。两周后再来看一次', reply: '已投放胶饵' },
    { re: /垃圾|味|臭/, who: '物业', did: '桶底漏了，换了新桶，地面冲洗过', reply: '已清洁' },
    { re: /./, who: '物业', did: '现场看过，已经处理好了', reply: '已处理' },
  ],
}

export type Mine = Shown & {
  id: string
  kind: Kind
  want: string
  shot?: string
  /** 上门的时刻。转出去的没有 */
  visit?: number
  /** 修好的时刻，可能在将来 */
  done?: number
  rated?: string
}

/** 从写给报修邮箱的信里认出地点 */
const PLACE = /((?:东区|西区|中区)(?:学生|本科生)?(?:公寓|宿舍)?\s*\d{1,2}\s*(?:号楼|栋)|第[一二三五]教学楼|[一二三五]教|东区图书馆|东图|体育馆|(?:东区|西区)(?:食堂|操场|田径场)|中区餐厅|\d{1,2}\s*号楼)\s*([A-C0-9]{3,5}|[一二三四五六]层\S{0,6})?/
const FULL: Record<string, string> = { 一教: '第一教学楼', 二教: '第二教学楼', 三教: '第三教学楼', 五教: '第五教学楼', 东图: '东区图书馆' }
const GUESS: [RegExp, Kind][] = [
  [/网|wifi|wlan/i, '网络'], [/空调/, '空调'], [/投影|话筒|幕布|讲台/, '教室多媒体'], [/电梯/, '电梯'], [/水|马桶|蹲坑|龙头|堵/, '水暖'],
  [/灯|电|插座|闸/, '电气'], [/门|窗|锁|床|桌|椅|柜/, '门窗家具'], [/路|井盖|树|砖/, '道路和公共设施'],
]
export const guess = (text: string): Kind => GUESS.find(([re]) => re.test(text))?.[1] ?? '其他'
export function parseMail(text: string): Request | undefined {
  const m = PLACE.exec(text)
  if (!m) return
  let place = FULL[m[1]] ?? m[1].replace(/\s+/g, ' ')
  const n = /(\d{1,2})\s*(号楼|栋)/.exec(place)
  if (n) {
    const zone = /^[东西中]区/.exec(place)?.[0] ?? '东区'
    place = `${zone}${zone === '中区' ? '本科生' : '学生'}公寓 ${n[1]} 号楼`
  }
  return { place, spot: (m[2] ?? '').trim(), kind: guess(text), text: text.replace(/\s+/g, ' ').trim().slice(0, 200), want: '尽快' }
}
export const BAOXIU = 'baoxiu@nwst.edu.cn'
export const VENT_WORDS = /排风亭|通风亭|风亭|(绿地|草坪).{0,12}(亭|风机|嗡|响)|风机.{0,6}(响|转|嗡)/

type Src = Request & { id: string; at: number }
function sources(w: Pick<World, 'acts'>): Src[] {
  const out: Src[] = of(w, 'campus.repair.new').map((a) => ({ ...a }))
  for (const m of of(w, 'mail.send')) {
    const text = `${m.subject} ${m.body}`
    if (!m.to.toLowerCase().includes(BAOXIU) || /WX\d{11}/i.test(text) || VENT_WORDS.test(text)) continue
    const r = parseMail(text)
    if (r) out.push({ ...r, id: m.id, at: m.at })
  }
  return out.sort((a, b) => a.at - b.at)
}

/** 期望时段里师傅到的时刻。不早于能派单的时候 */
function visitAt(s: Src, sent: number) {
  if (s.want === '尽快') return office(sent, between(s.id + 'v', 70, 260))
  const [date, part] = s.want.split(' ')
  const [a, b] = WANTS[part as keyof typeof WANTS] ?? WANTS.下午
  return Math.max(dayNo(date) * DAY + between(s.id + 'v', a, b), sent + 20)
}

function walk(s: Src, no: string, w: Pick<World, 'acts'>): TicketRow & Pick<Mine, 'visit' | 'done' | 'rated'> {
  const room = [s.place, s.spot].filter(Boolean).join(' ')
  const row = { no, place: room, title: title(s), text: s.text, by: ME.name }
  const duty = `${zoneOf(s.place)}值班室`
  const steps: { at: number; who: string; what: string; state?: State; reply?: string }[] = []
  const add = (at: number, who: string, what: string, state?: State, reply?: string) => void steps.push({ at, who, what, state, reply })
  add(s.at, ME.name, '提交')
  const mineOf = <K extends 'campus.repair.urge' | 'campus.repair.cancel' | 'campus.repair.rate'>(k: K) => of(w, k).filter((a) => a.no === no) as Act<K>[]
  const urges = mineOf('campus.repair.urge')
  const [cancel] = mineOf('campus.repair.cancel')
  let visit: number | undefined
  let done: number | undefined
  let rated: string | undefined
  if (s.kind === '网络') {
    add(office(s.at, between(s.id, 6, 25)), duty, '网络故障由网络信息中心受理，已转出', '已转出', '转网络信息中心')
  } else {
    const fix = FIXES[s.kind].find((f) => f.re.test(s.text))!
    const hot = urgent(s)
    let sent = hot ? s.at + between(s.id, 6, 18) : office(s.at, between(s.id, 15, 70))
    for (const u of urges) if (u.at < sent) sent = Math.min(sent, office(u.at, 8))
    visit = hot ? sent + between(s.id + 'v', 18, 50) : visitAt(s, sent)
    for (const u of urges) {
      const late = u.at >= sent
      if (late && u.at < visit && s.want === '尽快') visit = Math.min(visit, office(u.at, 45))
      add(u.at, ME.name, '催单')
      add(late ? Math.min(u.at + 9, visit - 1) : sent, duty, late ? `已打电话给${fix.who.split(' ').at(-1)}，手上这家修完就过去` : '收到，马上安排')
    }
    const night = minOf(sent) < 480 || minOf(sent) > 1050
    const who = hot && night && s.kind === '水暖' ? '水工 钱师傅' : fix.who
    add(sent, duty, `派单：${who}${hot ? '，加急' : s.want === '尽快' ? '' : `，${wantText(s.want)}上门`}`, '已派单')
    done = visit + between(s.id + 'd', 12, 45)
    if (fix.part) {
      add(done, who, `${fix.did}。${fix.part}`, '处理中', '等配件')
      done = office((dayOf(done) + 1) * DAY + 480, between(s.id + 'p', 60, 200))
      add(done, who, '配件装好，试过正常', '已完成', fix.reply)
    } else add(done, who, fix.did, '已完成', fix.reply)
    for (const r of mineOf('campus.repair.rate')) {
      rated = r.score
      add(r.at, ME.name, `评价：${r.score}${r.text ? `。${r.text}` : ''}`)
      if (r.score !== '不满意') continue
      const call = office(r.at, between(r.id, 20, 60))
      add(call, duty, `电话回访后重新派单：${who}`, '已派单')
      done = office(call, between(r.id + 'd', 60, 180))
      add(done, who, '第二次上门，和报修人一起试过，问题没有再出现', '已完成', `${fix.reply}，已复查`)
      rated = undefined
    }
  }
  let list = steps.sort((a, b) => a.at - b.at)
  if (cancel) {
    list = list.filter((x) => x.at <= cancel.at)
    visit = done = undefined
  }
  const out: Step[] = list.map((x) => [stamp(x.at), x.who, x.what, x.state, x.reply])
  if (cancel) out.push([stamp(cancel.at), ME.name, '撤销', '已撤销', ''])
  return { ...row, steps: out, visit, done, rated }
}

/** 列表里的标题：原话的头一句，太长就截 */
function title(r: Pick<Request, 'text'>) {
  const s = r.text.split(/[。！？!?\n]/)[0].trim()
  return s.length > 22 ? s.slice(0, 21) + '…' : s
}
export const wantText = (want: string) => {
  const [d, part] = want.split(' ')
  if (!part) return want
  const [, m, day] = d.split('-').map(Number)
  return `${m} 月 ${day} 日${part}`
}

/** 我报的修，新的在前。写信报的也算 */
export function mine(w: Pick<World, 'acts' | 'clock'>): Mine[] {
  const src = sources(w)
  const no = numbers(src)
  return src
    .map((s): Mine => {
      const t = walk(s, no.get(s.id)!, w)
      return { ...shown(t, Math.max(w.clock, s.at))!, id: s.id, kind: s.kind, want: s.want, shot: s.shot, visit: t.visit, done: t.done, rated: t.rated }
    })
    .reverse()
}
/** 不管到没到时间，整条流程。发邮件用 */
export function plan(w: Pick<World, 'acts'>) {
  const src = sources(w)
  const no = numbers(src)
  return src.map((s) => ({ ...s, row: walk(s, no.get(s.id)!, w) }))
}

/** 别人的单子上我补充的话，以及值班室的回应 */
export function joined(list: Shown[], w: Pick<World, 'acts' | 'clock'>): Shown[] {
  const notes = of(w, 'campus.repair.join')
  if (!notes.length) return list
  return list.map((t) => {
    const add = notes.filter((n) => n.no === t.no).flatMap((n): Step[] => {
      const back = office(n.at, between(n.id, 10, 40))
      return [[stamp(n.at), `${ME.name}（补充）`, n.text], ...(back <= w.clock ? [[stamp(back), `${zoneOf(t.place)}值班室`, '补充的情况已记录'] as Step] : [])]
    })
    return add.length ? { ...t, steps: [...t.steps, ...add].sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)) } : t
  })
}

const ALIKE = [/热水|水房|不热|凉水/, /堵|返水|下水|地漏/, /漏水|滴水|渗水/, /电梯/, /跳闸|没电|断电|插座/, /灯/, /空调/, /投影|幕布/, /话筒|音响/, /门禁|刷脸/, /门|锁/, /洗衣机|烘干/, /床/, /窗/, /棚/, /井盖|地砖/, /太阳能|支架/]
/** 同一个地方、同一类现象、还没办完的单子 */
export function same(r: Pick<Request, 'place' | 'spot' | 'text'>, list: Shown[]): Shown | undefined {
  const text = `${r.spot} ${r.text}`
  const vent = list.find((t) => t.no === VENT_TICKET)
  if (vent && (VENT_WORDS.test(`${r.place} ${text}`) || (r.place === '中区中心绿地' && /亭|风机|嗡|异响|热气|热风/.test(text)))) return vent
  const room = /[A-C]?\d{3,4}/.exec(r.spot)?.[0]
  return list.find((t) => {
    if (t.no === VENT_TICKET || !/待派单|已派单|处理中/.test(t.state) || !t.place.replace(/\s/g, '').startsWith(r.place.replace(/\s/g, ''))) return false
    const there = /[A-C]?\d{3,4}/.exec(t.place.slice(r.place.length))?.[0]
    if (room && there && room !== there) return false
    return ALIKE.some((re) => re.test(text) && re.test(`${t.place} ${t.title} ${t.text}`))
  })
}
