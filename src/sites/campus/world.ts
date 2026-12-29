import type { Beat } from '@/story/kit'
import { f, flag, say } from '@/story/kit'
import { of, type World } from '@/world/ledger'
import { addr, type Mail } from '@/world/mail'
import { ME } from '@/world/me'
import type { Page, Part, Txn } from '@/world/parts'
import { monthDay, office, stamp } from '@/world/time'
import { visits, type Half } from './clinic'
import { appeals } from './travel'
import { ROOM, trips, usage, type Away } from './dorm'
import { plan, BAOXIU, mine, parseMail, VENT_WORDS, type Request } from './repair'
import { VENT_TICKET } from './ticket'
import { bookings, venueOf, waiting } from './venue'
import { dayText, hhmm, soon, yuan } from './util'
import { KEEP, parcels, type Zone } from './express'

declare module '@/world/ledger' {
  interface ActMap {
    /** 从电子账户转进卡里 */
    'campus.card.top': { amount: number }
    'campus.card.lose': { note: string }
    'campus.card.found': { note: string }
    'campus.card.reissue': { way: string }
    'campus.card.use': { note: string }
    'campus.card.limit': { once: number; day: number }
    'campus.card.dispute': { txn: string; when: number; where: string; amount: number; why: string; good: boolean }

    'campus.repair.new': Request
    'campus.repair.urge': { no: string }
    'campus.repair.cancel': { no: string }
    'campus.repair.rate': { no: string; score: '满意' | '基本满意' | '不满意'; text: string }
    /** 在别人的工单上补充 */
    'campus.repair.join': { no: string; title: string; text: string }

    'campus.dorm.pay': { amount: number }
    'campus.dorm.late': { late: string; when: number; why: string }
    'campus.trip.new': { kind: Away; where: string; from: string; to: string }
    'campus.trip.undo': { trip: string }
    'campus.lost.claim': { item: string; what: string; text: string }
    'campus.lost.take': { item: string; what: string }
    'campus.lost.post': { what: string; where: string; when: string; text: string }

    'campus.meal.rate': { win: string; name: string; stars: number; text: string }
    'campus.bike.appeal': { ride: string; from: string; to: string; fee: number; why: string }

    'campus.venue.book': { venue: string; name: string; court: number; day: number; hour: number; price: number }
    'campus.venue.wait': { venue: string; name: string; day: number; hour: number }
    'campus.venue.cancel': { booking: string }

    'campus.clinic.book': { dept: string; doctor: string; day: number; half: Half; no: number; time: number; why: string }
    'campus.clinic.cancel': { visit: string }

    'campus.parcel.take': { parcel: string }
    'campus.parcel.extend': { parcel: string }
    'campus.parcel.mate': { parcel: string; who: string }
    'campus.parcel.send': { from: string; to: string; name: string; what: string; zone: Zone; kg: number; fee: number }
    'campus.parcel.undo': { parcel: string }
  }
}

// ───────── 校园卡。别的站扣款前先看 cardOk
export const REISSUE_FEE = 20
export type CardState = '正常' | '已挂失' | '制卡中' | '待启用'
export function card(w: Pick<World, 'acts' | 'clock'>): { state: CardState; since?: number; ready?: number; way?: string; serial: number } {
  let state: CardState = '正常'
  let since: number | undefined
  let ready: number | undefined
  let way: string | undefined
  let serial = 1
  for (const a of of(w, 'campus.card.lose', 'campus.card.found', 'campus.card.reissue', 'campus.card.use')) {
    if (a.k === 'campus.card.lose') [state, since] = ['已挂失', a.at]
    else if (a.k === 'campus.card.reissue') [state, ready, way, serial] = ['制卡中', office(a.at, 40), a.way, serial + 1]
    else [state, since, ready, way] = ['正常', undefined, undefined, undefined]
  }
  if (state === '制卡中' && w.clock >= ready!) state = '待启用'
  return { state, since, ready, way, serial }
}
/** 卡能不能用。挂失之后、新卡启用之前，任何扣款都应当拒绝 */
export const cardOk = (w: Pick<World, 'acts' | 'clock'>) => card(w).state === '正常'
/** 某一时刻卡是不是停用的 */
export const frozenAt = (w: Pick<World, 'acts'>, t: number) => !cardOk({ acts: w.acts.filter((a) => a.at < t), clock: t })
export function disputes(w: Pick<World, 'acts' | 'clock'>) {
  return of(w, 'campus.card.dispute').map((a) => {
    const done = soon(a.at, a.id, 90, 200)
    const shop = /超市|售货/.test(a.where) ? '商户' : /食堂|餐厅/.test(a.where) ? '窗口' : '终端'
    const reply = a.good
      ? `经核对，该${shop}终端在一分钟内对同一张卡重复扣款，多扣的 ${yuan(a.amount)} 元已退回卡内。`
      : `已调取终端记录，${stamp(a.when)} 该${shop}只有这一笔，金额与小票一致，不作退款。如认为不是本人刷卡，请立即挂失。`
    return { ...a, done, open: done > w.clock, reply }
  })
}

function txns(w: World): Txn[] {
  const out: Txn[] = []
  const add = (id: string, at: number, where: string, amount: number) => void out.push({ id, at, where, amount })
  for (const a of of(w, 'campus.card.top')) add(a.id, a.at, '电子账户转入', a.amount)
  for (const a of of(w, 'campus.card.reissue')) add(a.id, a.at, '补办校园卡工本费', -REISSUE_FEE)
  for (const a of disputes(w)) if (a.good) add('back.' + a.id, a.done, `异议退款 ${a.where}`, a.amount)
  for (const a of of(w, 'campus.dorm.pay')) add(a.id, a.at, `公寓水电 ${ROOM}`, -a.amount)
  for (const a of appeals(w)) if (a.good) add('back.' + a.id, a.done, '共享单车 调度费退回', a.fee)
  for (const b of bookings(w)) {
    const name = `体育馆 ${venueOf(b.venue)!.name}场`
    add(b.id, b.at, name, -b.price)
    if (b.refund) add('back.' + b.id, b.cancelled!, `${name} 退款`, b.refund)
  }
  for (const v of visits(w)) add(v.id, v.at, `校医院 ${v.dept}挂号`, -1)
  for (const a of of(w, 'campus.clinic.cancel')) add('back.' + a.id, a.at, '校医院 退号', 1)
  const undo = new Map(of(w, 'campus.parcel.undo').map((a) => [a.parcel, a.at]))
  for (const a of of(w, 'campus.parcel.send')) {
    add(a.id, a.at, '快递服务点 寄件', -a.fee)
    if (undo.has(a.id)) add('back.' + a.id, undo.get(a.id)!, '快递服务点 退运费', a.fee)
  }
  return out
}

// ───────── 发给我的邮件
const box = {
  repair: () => addr('总务基建处报修', 'baoxiu'),
  card: () => addr('卡务中心', 'ykt'),
  dorm: () => addr('学生工作处公寓管理科', 'gongyu'),
  food: () => addr('餐饮中心', 'canyin'),
  bus: () => addr('后勤车队', 'chedui'),
  gym: () => addr('体育馆', 'tiyuguan'),
  clinic: () => addr('校医院', 'xyy'),
  fang: () => addr(ME.counselor, 'xlfang'),
}
function mails(w: World): Mail[] {
  const out: Mail[] = []
  const post = (id: string, at: number, from: Mail['from'], subject: string, body: string) => void out.push({ id, at, from, to: ME.mail, subject, body })
  for (const s of plan(w)) {
    const t = s.row
    const link = `[${t.no}](campus.nwst.edu.cn/repair/${t.no})`
    if (s.kind === '网络') {
      const [, out2] = t.steps
      if (out2) post(`campus.repair.${s.id}.net`, atOf(out2[0]), box.repair(), `报修已转出：${t.place}`, `工单 ${link}\n\n网络故障由网络信息中心受理，我们已经转过去了。后续进度请到[网信中心](nic.nwst.edu.cn)查询，来信 noc@nwst.edu.cn 也可以。`)
      continue
    }
    t.steps.forEach((x, i) => {
      if (x[3] === '已派单') post(`campus.repair.${s.id}.${i}`, atOf(x[0]), box.repair(), `已派单：${t.title}`, `工单 ${link}\n地点：${t.place}\n\n${x[2]}。${i > 2 ? '这次请师傅和您一起把毛病重现一遍再动手。' : '师傅上门前会敲门，宿舍里没有人的，请室友留个门或者把钥匙放在值班室。'}\n\n要改时间或者撤销，在工单页面里操作。`)
      if (x[3] === '已完成') post(`campus.repair.${s.id}.${i}`, atOf(x[0]) + 2, box.repair(), `已修好：${t.title}`, `工单 ${link}\n地点：${t.place}\n\n${x[1]}：${x[2]}。\n\n还有问题的，在工单页面里选“不满意”，我们会再派一次。`)
    })
  }
  for (const a of of(w, 'campus.card.reissue')) post('campus.card.' + a.id, office(a.at, 40), box.card(), '新校园卡已制好', `旧卡余额已经全部转进新卡，旧卡作废，捡到了也不能再用。\n\n${a.way === '送到公寓值班室' ? '新卡已送到东区 9 号楼值班室，凭学生证领取。' : '请到东区行政楼一层学生事务大厅 3 号窗口领取，工作日 8:00–12:00、14:00–17:30。'}\n\n拿到以后在[挂失与补办](campus.nwst.edu.cn/card/loss)里点“启用新卡”。图书馆和门禁大约半小时后同步。`)
  for (const a of disputes(w)) post('campus.dispute.' + a.id, a.done, box.card(), `交易异议处理结果：${a.where}`, `${stamp(a.when)}　${a.where}　${yuan(Math.abs(a.amount))} 元\n\n${a.reply}`)
  for (const a of appeals(w)) post('campus.bike.' + a.id, a.done, { name: '校园单车服务', mail: 'bike@nwst.edu.cn' }, `骑行费用申诉结果：${a.from}至${a.to}`, a.reply)
  for (const a of of(w, 'campus.dorm.late')) post('campus.late.' + a.id, soon(a.at, a.id, 30, 120), box.fang(), `关于 ${monthDay(a.when)} 晚归的说明`, `看到了。${/自习|图书馆|作业|实验|上机/.test(a.why) ? '学习也要注意时间，十点半的门记牢了，五次就要约谈，到时候你我都尴尬。' : '记着了，下不为例。一个月满五次系统会自动推给我，我就得正式找你谈话了。'}`)
  for (const t of trips(w)) {
    if (t.by !== '本人' || t.state === '已撤回') continue
    const body = t.kind === '留校' ? '登记好了。25 号晚上食堂一楼发月饼，凭学生证领，去晚了只剩五仁。\n\n宿舍里注意用电，有事打我电话。' : `${t.where}，${range(t.from, t.to)}，登记好了。\n\n路上注意安全，到了在班级群里说一声。${t.to >= '2026-09-27' ? '27 号晚上十点半查寝，赶不回来提前告诉我。' : ''}`
    post('campus.trip.' + t.id, t.kind === '留校' ? office(t.at, 30) : t.ok, box.fang(), t.kind === '留校' ? '中秋留校登记' : `${t.kind}登记已确认`, body)
  }
  for (const x of waiting(w)) {
    const v = venueOf(x.venue)!
    const when = `${dayText(x.day)} ${x.hour}:00–${x.hour + 1}:00`
    post('campus.wait.' + x.id, x.done, box.gym(), `${v.name}场候补${x.won ? '成功' : '未排到'}`, x.won ? `${when} 有人退场，已经替你订上，场地费从校园卡扣除。\n\n不去的话请至少提前两小时在[我的预约](campus.nwst.edu.cn/venue/mine)里取消。` : `${when} 一直没有人退场，这次没有排到。候补不收费。`)
  }
  for (const v of visits(w)) if (v.state !== '已退号') post('campus.clinic.' + v.id, v.at, box.clinic(), `挂号成功：${v.dept} ${v.doctor}`, `${dayText(v.day)}${v.half === 'a' ? '上午' : '下午'} ${v.no} 号，大约 ${hhmm(v.time)} 看到。\n\n带校园卡，提前十分钟到二层分诊台报到。不去的请提前[退号](campus.nwst.edu.cn/clinic/mine)，号可以让给别人。`)
  // 快递到件、快到期和退回
  for (const p of parcels({ ...w, clock: Math.max(w.clock, 4 * 1440) })) {
    if (p.at < -3 * 1440) continue
    const desk = { name: '东区快递服务点', mail: 'kuaidi@nwst.edu.cn' }
    post(`campus.parcel.${p.id}`, p.at + 3, desk, `取件通知：${p.what}`, `${p.from}寄来的${p.what}到了，单号 ${p.id}。\n\n取件码 ${p.code}，东区食堂北侧，9:00–21:00。保管三天，来不及取的在[我的快递](campus.nwst.edu.cn/express)里延长，或者请室友代取。`)
    if (p.out === undefined || p.out > p.at + KEEP) post(`campus.parcel.${p.id}.late`, p.at + KEEP - 1440 + 30, desk, `还没有取：${p.what}`, `单号 ${p.id}，取件码 ${p.code}，明天这个时候到期。过期会退回寄件人。`)
    if (p.state === '已退回') post(`campus.parcel.${p.id}.back`, p.until + 5, desk, `已退回：${p.what}`, `单号 ${p.id} 超过保管期，已经退回${p.from}。`)
  }
  // 水电余额提醒：周二早上看一眼，还没交就提醒
  const TUE = 1 * 1440 + 540
  if (w.clock >= TUE && !of(w, 'campus.dorm.pay').some((a) => a.at < TUE)) {
    const u = usage(w, TUE)
    if (u.left < 12) post('campus.dorm.low', TUE, box.dorm(), `${ROOM} 预存电费不多了`, `到今天早上还剩 ${yuan(u.left)} 元，按这几天的用法大约够 ${u.days} 天。\n\n四个人谁交都行，在[水电](campus.nwst.edu.cn/dorm)里从校园卡转。用完会自动断电，空调和灯一起停。`)
  }
  return out
}
const range = (a: string, b: string) => (a === b ? md(a) : `${md(a)}到${md(b)}`)
const md = (x: string) => `${+x.slice(5, 7)} 月 ${+x.slice(8)} 日`
const atOf = (s: string) => (Date.parse(s.replace(' ', 'T') + ':00Z') - Date.parse('2026-09-21T00:00:00Z')) / 60000

// ───────── 有人给我们写信
function answer(m: Mail, w: World): Mail[] | undefined {
  const text = `${m.subject}\n${m.body}`
  const re = (from: Mail['from'], at: number, body: string): Mail[] => [{ id: `re.${m.id}.${from.mail}`, at, from, to: ME.mail, re: m.id, subject: /^(回复|re)[：:]/i.test(m.subject) ? m.subject : `回复：${m.subject || '（无主题）'}`, body }]
  const desk = { [BAOXIU]: box.repair, 'ykt@nwst.edu.cn': box.card, 'gongyu@nwst.edu.cn': box.dorm }[m.to]
  if (desk && /不想活|活不下去|自杀|轻生|撑不住了|结束自己/.test(text)) return re(desk(), m.at + 6, `信看到了。先不说这件事怎么办。

请现在就打分机 2141，是心理健康教育中心的值班电话，夜里一直有人；在校外就打全国心理援助热线 12356。也可以下楼找值班室的阿姨，跟她说你想有个人陪一会儿，不用解释原因。`)
  const page = (label: string, path: string) => `[${label}](campus.nwst.edu.cn${path})`
  switch (m.to) {
    case BAOXIU: {
      const no = /WX\d{11}/i.exec(text)?.[0].toUpperCase()
      if (no === VENT_TICKET || (!no && VENT_WORDS.test(text)))
        return re(box.repair(), office(m.at, 40), w.flags.ticketBooked ? `这个位置已有工单 ${VENT_TICKET}，已派运行科，9 月 24 日 19:00 上门。` : `这个位置已有工单 ${VENT_TICKET}，运行科的意见是未超告警阈值，暂缓。\n\n有新情况请到东区后勤服务大厅当面补充，带上工单号，线上补充的看得慢。`)
      if (no) {
        const t = mine(w).find((x) => x.no === no)
        return re(box.repair(), office(m.at, 30), t ? `${no}：${t.state}。${t.reply ? t.reply + '。' : ''}\n\n详细的流转记录在${page('工单页面', '/repair/' + no)}。` : `这个工单不是您提交的，进度可以在${page('报修工单', '/repair?q=' + no)}里按工单号查。`)
      }
      const r = parseMail(text)
      const t = r && plan(w).find((x) => x.id === m.id)
      if (t) return re(box.repair(), office(m.at, 12), `已经替您录进系统，工单 [${t.row.no}](campus.nwst.edu.cn/repair/${t.row.no})。\n地点：${t.row.place}\n分类：${t.kind}\n\n下次直接在${page('我要报修', '/repair/new')}里填会快一点，可以选上门时间。`)
      return re(box.repair(), office(m.at, 35), `来信收到。报修请写清楚两件事：在哪里（楼号、房间号），什么现象。\n\n也可以在${page('我要报修', '/repair/new')}里填。漏水、断电请直接打报修值班 2161，夜里也有人。`)
    }
    case 'ykt@nwst.edu.cn':
      if (/丢|挂失|捡|找不到/.test(text)) return re(box.card(), office(m.at, 15), `请先在${page('挂失与补办', '/card/loss')}里挂失，挂失马上生效，比写信快。\n\n找到了可以自己解挂；找不到就补办，工本费 20 元，余额会转过去。`)
      if (/扣|多收|重复|退/.test(text)) return re(box.card(), office(m.at, 60), `扣款有疑问的，请在${page('流水', '/card')}里找到那一笔，点“异议”提交。我们要调终端记录，半天左右有结果。`)
      return re(box.card(), office(m.at, 80), '来信收到。卡务中心在东区行政楼一层学生事务大厅 3 号窗口，工作日 8:00–12:00、14:00–17:30，中午不开。分机 2136。')
    case 'gongyu@nwst.edu.cn':
      if (/换|调/.test(text)) return re(box.dorm(), office(m.at, 90), '宿舍调换第四周受理，9 月 28 日到 30 日，双方都同意就行，到本楼值班室办。现在提交不了。')
      if (/热水|水/.test(text)) return re(box.dorm(), office(m.at, 40), `9 号楼的热水水暖组在跟，进度看工单 [WX20260920008](campus.nwst.edu.cn/repair/WX20260920008)。`)
      return re(box.dorm(), office(m.at, 90), `来信收到，已转 9 号楼值班室。\n\n水电、离校登记、失物招领都可以在${page('公寓', '/dorm')}里自己办。`)
    case 'canyin@nwst.edu.cn':
      return re(box.food(), office(m.at, 70), /月饼/.test(text) ? '鲜肉月饼卖到 9 月 24 日，东区食堂二层最左边那个窗口。每人限购四个，下一炉的时间写在窗口的小黑板上。' : `意见收到，已转给对应的食堂经理。\n\n针对某个窗口的，在${page('菜单', '/canteen')}里直接评价，窗口负责人每天都看。`)
    case 'chedui@nwst.edu.cn':
      return re(box.bus(), office(m.at, 50), /三教/.test(text) ? '三教站 2023 年 3 月撤的，那个位置在弯道上，出过两次剐蹭。恢复不了，抱歉。去三教请坐到西区宿舍再走过去，或者从二教走。' : `收到。时刻和临时调整看${page('班车', '/travel')}，站牌底下贴的纸不如网上的新。落在车上的东西在东门调度室。`)
    case 'tiyuguan@nwst.edu.cn':
      return re(box.gym(), m.at + 95, `你好，场地每天中午 12 点放第二天的号，晚上的羽毛球一般三分钟以内就没有了。没抢到可以在${page('场馆预约', '/venue')}里候补。\n\n电话约场不受理，对谁都一样。`)
    case 'kuaidi@nwst.edu.cn':
      return re({ name: '东区快递服务点', mail: m.to }, m.at + 30, `邮件不能取件。请带取件码过来，或者在${page('我的快递', '/express')}里请室友代取、延长保管。`)
    case 'bike@nwst.edu.cn':
      return re({ name: '校园单车服务', mail: m.to }, m.at + 40, `您好，费用问题请在${page('骑行记录', '/travel/bike')}里对着那一笔点“申诉”，我们会调车载定位核对。`)
  }
}

// ───────── 支线
const beats: Beat[] = [
  {
    id: 'campus.bike',
    when: (s) => f(s, 'plate') && appeals(s).some((a) => !a.open && a.good),
    run: () => [
      ...say('mingche', 'mingche', '我刚知道单车那个调度费能申诉，数字校园里就能点', '我把中心绿地那两块也申诉了', '驳回。说中心绿地确实没有停车框'),
      flag('campus.bike.told'),
    ],
  },
]

const pages = async (): Promise<Page[]> => (await import('./search')).PAGES

export default { mails, answer, txns, beats, pages } satisfies Part
