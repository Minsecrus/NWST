import type { Page } from '@/world/parts'
import { BULLETINS } from './bulletins'
import { HALLS, WINDOWS } from './canteen'
import { NOW, SHEETS } from './map/places'

interface Service {
  name: string
  href: string
  note: string
  time: string
}
/** 服务事项一览。每一项点进去都要真能办 */
export const SERVICES: { group: string; list: Service[] }[] = [
  {
    group: '校园卡',
    list: [
      { name: '余额与流水查询', href: '/card', note: '开卡以来的每一笔，可导出', time: '随时' },
      { name: '充值', href: '/card/top', note: '从电子账户转入', time: '即时到账' },
      { name: '挂失、解除挂失', href: '/card/loss', note: '挂失后所有刷卡停用', time: '即时生效' },
      { name: '补办', href: '/card/loss', note: '先挂失再补办，工本费 20 元', time: '办公时间内约 40 分钟' },
      { name: '消费限额', href: '/card/limit', note: '单笔和每日', time: '即时生效' },
      { name: '交易异议', href: '/card/dispute', note: '重复扣款、金额不对', time: '约半个工作日' },
    ],
  },
  {
    group: '报修',
    list: [
      { name: '我要报修', href: '/repair/new', note: '水暖、电气、空调、门窗家具、教室多媒体等', time: '急修半小时，其余两个工作日内' },
      { name: '报修进度', href: '/repair', note: '按工单号、地点查询，催单、撤销、评价', time: '随时' },
      { name: '网络报障', href: 'nic.nwst.edu.cn/self', note: '校园网、无线、邮箱，由网络信息中心受理', time: '以网信中心答复为准' },
    ],
  },
  {
    group: '公寓',
    list: [
      { name: '宿舍水电', href: '/dorm', note: '用量查询、缴费', time: '即时到账' },
      { name: '离校与外出登记', href: '/dorm/leave', note: '节假日离校、外出过夜，由辅导员确认', time: '当天' },
      { name: '晚归说明', href: '/dorm/leave', note: '22:30 以后进楼', time: '当天' },
      { name: '失物招领', href: '/dorm/lost', note: '认领、寻物登记', time: '认领约半小时，寻物约半天' },
    ],
  },
  {
    group: '餐饮',
    list: [
      { name: '食堂菜单', href: '/canteen', note: '各窗口当周菜品和价格', time: '每周一更新' },
      { name: '窗口评价', href: '/canteen/review', note: '凭消费记录评价', time: '工作日当天或次日答复' },
    ],
  },
  {
    group: '出行',
    list: [
      { name: '校园总平图', href: '/map', note: '找楼、找教室、算路程', time: '随时' },
      { name: '校区间班车', href: '/travel', note: '时刻、临时调整', time: '工作日运行' },
      { name: '共享单车费用申诉', href: '/travel/bike', note: '骑行记录、停车框', time: '约半个工作日' },
    ],
  },
  {
    group: '文体',
    list: [
      { name: '场馆预约', href: '/venue', note: '羽毛球、网球、乒乓球，满员可候补', time: '前一天 12:00 放号' },
      { name: '取消预约', href: '/venue/mine', note: '开场前两小时以上全额退款', time: '即时' },
    ],
  },
  {
    group: '医疗',
    list: [
      { name: '预约挂号、退号', href: '/clinic', note: '当天和后三天的门诊', time: '即时' },
      { name: '就诊记录、诊断证明', href: '/clinic/mine', note: '看完以后可下载诊断证明', time: '就诊后' },
      { name: '入学体检结果', href: '/clinic/checkup', note: '2026 年 8 月 23 日体检', time: '随时' },
    ],
  },
  {
    group: '快递',
    list: [
      { name: '取件', href: '/express', note: '取件码、延长保管、请人代取', time: '9:00–21:00' },
      { name: '寄件', href: '/express/send', note: '网上下单，送到服务点', time: '当天揽收' },
    ],
  },
  {
    group: '查询',
    list: [
      { name: '能耗监控', href: '/power', note: '各楼宇、支路的功率和用电量', time: '每十分钟更新' },
      { name: '电话黄页', href: '/phones', note: '校内分机', time: '随时' },
    ],
  },
]

const page = (title: string, path: string, text: string): Page => ({ title, url: 'campus.nwst.edu.cn' + path, text })
/** 能耗、报修单列表和中区总平图是主线要自己找到的，不收 */
export const PAGES: Page[] = [
  page('服务事项一览', '/services', SERVICES.flatMap((g) => g.list.map((s) => s.name)).join(' ')),
  ...SERVICES.flatMap((g) => g.list)
    .filter((s) => s.href.startsWith('/') && !['/map', '/power', '/repair'].includes(s.href))
    .map((s) => page(s.name, s.href, s.note)),
  page('电话黄页', '/phones', '校内电话 分机 保卫处 校医院 报修值班 食堂 公寓值班室'),
  ...HALLS.map((h) => page(`${h.name}菜单`, `/canteen?h=${h.id}`, `${h.open} ${WINDOWS.filter((x) => x.hall === h.id).map((x) => `${x.name} ${x.dishes.map(([, d]) => d.name).join(' ')}`).join(' ')}`)),
  ...BULLETINS.filter((b) => b.date <= '2026-09-21').map((b) => page(b.title, `/dorm/notice/${b.id}`, b.body.join(' '))),
  ...NOW.filter((p) => p.sheet !== 'm' && !/^班车站/.test(p.name)).map((p) => page(p.name, `${SHEETS[p.sheet].path}?p=${p.id}`, [p.alias, p.use, ...(p.has ?? []), p.open].filter(Boolean).join(' '))),
]
