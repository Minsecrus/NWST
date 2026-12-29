import { of, type World } from '@/world/ledger'
import { clockOf } from '@/world/time'
import { between } from './util'

export interface Found {
  id: string
  at: number
  what: string
  where: string
  /** 现在放在哪 */
  keep: string
  /** 对得上的说法。不公开 */
  secret: RegExp
  /** 已被别人领走的时刻 */
  gone?: number
}
const F = (id: string, at: string, what: string, where: string, keep: string, secret: RegExp, gone?: string): Found => ({ id, at: clockOf(at), what, where, keep, secret, ...(gone ? { gone: clockOf(gone) } : {}) })
export const FOUND: Found[] = [
  F('SL0924-02', '2026-09-24 10:20', '白色耳机一只（右耳）', '二教 2203 第三排', '第二教学楼值班室', /左耳.{0,6}(还|在)|贴纸|划痕/),
  F('SL0923-05', '2026-09-23 16:40', '保温杯', '三教 3C302 窗台', '第三教学楼 C 座值班室', /银|灰|小熊|冯/),
  F('SL0923-01', '2026-09-23 09:05', '学生证一本', '西区食堂 3 号窗口', '西区食堂办公室', /./, '2026-09-23 12:10'),
  F('SL0922-04', '2026-09-22 18:30', '钥匙两把，带一个圆形钥匙扣', '东区田径场主席台', '东区田径场器材室', /硬币|游戏币|开瓶/),
  F('SL0922-01', '2026-09-22 10:15', '草稿纸一沓', '东图四楼靠窗', '东区图书馆总服务台', /不等式|数分|算了/),
  F('SL0921-03', '2026-09-21 12:50', '黑框眼镜，眼镜盒里还有一块布', '东区食堂一层', '东区食堂一层办公室', /近视|\d{3} ?度|左.{0,8}右/),
  F('SL0920-02', '2026-09-20 21:35', 'U 盘，32 GB', '二教 2306 讲台', '第二教学楼值班室', /红|挂绳|线/),
  F('SL0918-06', '2026-09-18 19:20', '长柄雨伞', '五教一层伞架，放了四天', '第五教学楼值班室', /格|蓝/),
  F('SL0918-03', '2026-09-18 12:32', '校园卡一张', '东区食堂收盘处', '东区食堂一层办公室', /./, '2026-09-18 17:45'),
  F('SL0917-07', '2026-09-17 22:40', '黑色折叠伞，伞柄上贴了一小条胶布，写着字', '9 号楼一层大厅', '东区 9 号楼值班室', /412|数字|房间|寝室/),
  F('SL0916-02', '2026-09-16 20:05', '计算器', '五教 5306', '第五教学楼值班室', /姓|名|涂改|背面/),
  F('SL0915-04', '2026-09-15 17:55', '蓝色外套，口袋里有一张班车票根', '体育馆二层看台', '体育馆前台', /[XML码]|拉链|军训/i),
  F('SL0912-01', '2026-09-12 13:10', '吉他拨片盒', '中区餐厅靠窗', '中区餐厅收银台', /铁|薄荷|六片|6 ?片/),
  F('SL0909-03', '2026-09-09 08:20', '军训腰带三条', '东区 4 号楼洗衣房', '东区 4 号楼值班室', /./),
]
export const found = (w: Pick<World, 'acts' | 'clock'>) => {
  const mine = new Set(claims(w).filter((c) => c.taken).map((c) => c.item))
  return FOUND.filter((f) => f.at <= w.clock && !(f.gone && f.gone <= w.clock) && !mine.has(f.id))
}
export function claims(w: Pick<World, 'acts' | 'clock'>) {
  const took = new Set(of(w, 'campus.lost.take').map((a) => a.item))
  return of(w, 'campus.lost.claim').map((a) => {
    const f = FOUND.find((x) => x.id === a.item)!
    const ready = a.at + between(a.id, 14, 50)
    const good = f.secret.test(a.text)
    return { ...a, what: f.what, keep: f.keep, ready, good, taken: took.has(a.item), state: took.has(a.item) ? '已领回' : ready > w.clock ? '值班室核对中' : good ? '描述相符，可以领取' : '描述对不上' }
  })
}
/** 我登记的寻物，几小时后各值班室核对一遍 */
const KEYWORDS: [RegExp, RegExp][] = [
  [/伞/, /伞/], [/钥匙/, /钥匙/], [/杯/, /杯/], [/耳机/, /耳机/], [/U ?盘|优盘/i, /U 盘/], [/眼镜/, /眼镜/], [/卡|学生证/, /卡|学生证/], [/衣|外套/, /外套/], [/计算器/, /计算器/], [/草稿|作业|讲义/, /草稿/],
]
export function seeking(w: Pick<World, 'acts' | 'clock'>) {
  return of(w, 'campus.lost.post')
    .map((a) => {
      const done = a.at + between(a.id, 150, 330)
      const like = done <= w.clock ? found({ ...w, clock: done }).filter((f) => KEYWORDS.some(([x, y]) => x.test(a.what) && y.test(f.what))) : []
      return { ...a, done, like, state: done > w.clock ? '已转发各值班室' : like.length ? '有相似物品' : '暂未发现，保留 30 天' }
    })
    .reverse()
}
/** 别人登记的寻物 */
export const SEEK = [
  { at: clockOf('2026-09-24 09:40'), what: '白色耳机右耳一只', where: '二教，昨天下午', who: '生命学院 2025 级' },
  { at: clockOf('2026-09-22 20:18'), what: '数分草稿纸十几页', where: '东图四楼', who: '数学学院 2026 级' },
  { at: clockOf('2026-09-21 19:02'), what: '眼镜，黑框，左 450 右 475', where: '中午在东区食堂洗了把脸', who: '工程学院 2025 级' },
  { at: clockOf('2026-09-19 08:30'), what: '自行车头盔，灰色', where: '体育馆门口车架', who: '物理学院 2024 级' },
  { at: clockOf('2026-09-16 12:40'), what: '校园卡，姓名第二个字是“土”', where: '三教到西区食堂之间', who: '工程学院 2026 级' },
  { at: clockOf('2026-09-13 21:15'), what: '一只洗衣袋，里面有五双袜子', where: '4 号楼洗衣房', who: '计算机学院 2025 级' },
]
