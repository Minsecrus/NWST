import { of, type World } from '@/world/ledger'
import { DAY, holiday, minOf, roll } from './util'

export interface Doctor {
  dept: string
  name: string
  title: string
  /** 出诊：星期几加上午 a、下午 p，如 1a 3p */
  on: string
  cap: number
}
export const DOCTORS: Doctor[] = [
  { dept: '全科', name: '柏青', title: '主任医师', on: '1a 2a 3a 4a 5a', cap: 24 },
  { dept: '全科', name: '孟晓棠', title: '主治医师', on: '1p 2p 3p 4p 5p', cap: 24 },
  { dept: '内科', name: '黎国英', title: '副主任医师', on: '1a 1p 3a 3p 5a', cap: 18 },
  { dept: '内科', name: '桑榆', title: '主治医师', on: '2a 2p 4a 4p', cap: 18 },
  { dept: '外科', name: '费长河', title: '主治医师', on: '1a 2p 3a 4p 5a', cap: 16 },
  { dept: '皮肤科', name: '翟慧敏', title: '副主任医师', on: '2a 4a', cap: 20 },
  { dept: '口腔科', name: '阮晴', title: '主治医师', on: '1a 1p 2a 3a 3p 4a 5a 5p', cap: 10 },
  { dept: '眼科', name: '蔺舟', title: '主治医师', on: '3p 5p', cap: 14 },
  { dept: '中医科', name: '鲍怀仁', title: '主任医师', on: '1p 3a 4p', cap: 14 },
]
export const FEE = 1
export const HALF = { a: ['上午', 480, 690], p: ['下午', 840, 1050] } as const
export type Half = keyof typeof HALF
export const DAYS_AHEAD = 3

export const on = (x: Doctor, d: number, h: Half) => !holiday(d) && x.on.split(' ').includes(`${(((d % 7) + 7) % 7) + 1}${h}`)
/** 已经挂出去几个号。越临近越多 */
export function used(x: Doctor, d: number, h: Half, clock: number) {
  const start = d * DAY + HALF[h][1]
  const far = Math.min(1, Math.max(0, (start - clock) / (DAY * 3)))
  return Math.min(x.cap, Math.floor(x.cap * (0.35 + 0.5 * roll(`${x.name}${d}${h}`)) * (1.15 - 0.95 * far)))
}
export const slotTime = (x: Doctor, h: Half, no: number) => HALF[h][1] + Math.floor(((HALF[h][2] - HALF[h][1]) / x.cap) * (no - 1))

interface Advice {
  re: RegExp
  found: string
  drugs: string[]
  /** 建议休息几天。没有这一项的不出诊断证明 */
  rest?: number
  /** 写在证明上的别的建议 */
  note?: string
}
const ADVICE: Advice[] = [
  { re: /发烧|发热|体温/, found: '上呼吸道感染，体温 38.1 ℃', drugs: ['对乙酰氨基酚片，体温超过 38.5 ℃ 时服一片', '复方甘草片，一日三次'], rest: 1 },
  { re: /咳|嗓|喉|鼻|感冒/, found: '上呼吸道感染，扁桃体不肿', drugs: ['复方甘草片，一日三次', '多喝水，三天不好转再来'], rest: 1 },
  { re: /肚|胃|拉|吐|腹/, found: '急性肠胃炎，轻度', drugs: ['蒙脱石散，一日三次', '口服补液盐', '两天内吃清淡的'], rest: 1 },
  { re: /晒|皮|痒|疹|痘|红/, found: '接触性皮炎，晒伤后脱屑', drugs: ['炉甘石洗剂，外用', '丁酸氢化可的松乳膏，薄涂，不超过一周'], rest: 1, note: '避免日晒和出汗' },
  { re: /睡|失眠|焦虑|累|头晕|头疼|头痛/, found: '睡眠不足，血压 112/74，未见异常', drugs: ['本次不开药', '连续两周睡不好，可以到心理健康中心预约，免费'] },
  { re: /脚|膝|腿|扭|腰|手腕|肩|疼|痛/, found: '软组织损伤，活动不受限', drugs: ['双氯芬酸二乙胺乳胶剂，外用', '一周内不跑不跳'], rest: 3, note: '一个月内避免剧烈运动' },
  { re: /眼|视力|看不清/, found: '视疲劳。右 4.6，左 4.7，较入学体检无变化', drugs: ['玻璃酸钠滴眼液，一日三次'] },
  { re: /牙|龈|智齿|洗牙/, found: '下颌智齿冠周炎，已冲洗上药', drugs: ['甲硝唑漱口水，饭后用', '消炎后两周来复诊，商量要不要拔'], rest: 1 },
  { re: /./, found: '一般情况好，未见异常', drugs: ['本次不开药，不舒服加重时随时来'] },
]

export interface Visit {
  id: string
  at: number
  dept: string
  doctor: string
  day: number
  half: Half
  no: number
  time: number
  why: string
  state: '待就诊' | '已就诊' | '已退号'
  advice?: Advice
}
export function visits(w: Pick<World, 'acts' | 'clock'>): Visit[] {
  const undo = new Set(of(w, 'campus.clinic.cancel').map((a) => a.visit))
  return of(w, 'campus.clinic.book')
    .map((a): Visit => {
      const start = a.day * DAY + a.time
      const state = undo.has(a.id) ? '已退号' : w.clock >= start + 15 ? '已就诊' : '待就诊'
      return { id: a.id, at: a.at, dept: a.dept, doctor: a.doctor, day: a.day, half: a.half, no: a.no, time: a.time, why: a.why, state, ...(state === '已就诊' ? { advice: ADVICE.find((x) => x.re.test(a.why))! } : {}) }
    })
    .reverse()
}
/** 急诊之外，此刻门诊开着没有 */
export const outpatient = (clock: number) => {
  const m = minOf(clock)
  return !holiday(Math.floor(clock / DAY)) && ((((Math.floor(clock / DAY) % 7) + 7) % 7) < 5) && ((m >= 480 && m < 690) || (m >= 840 && m < 1050))
}
/** 8 月 23 日的新生入学体检 */
export const CHECKUP: [item: string, value: string, ref: string][] = [
  ['身高', '176.5 cm', ''], ['体重', '62.4 kg', ''], ['体重指数', '20.0', '18.5–23.9'], ['血压', '116/72 mmHg', '90–139 / 60–89'], ['心率', '78 次/分', '60–100'],
  ['裸眼视力', '右 4.6　左 4.7', '5.0'], ['矫正视力', '右 5.0　左 5.0', ''], ['辨色力', '正常', ''], ['听力', '双侧正常', ''], ['胸部透视', '心肺膈未见异常', ''],
  ['谷丙转氨酶', '19 U/L', '9–50'], ['血红蛋白', '151 g/L', '130–175'], ['外科', '未见异常', ''],
]
