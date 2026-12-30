import type { Pt } from './contour'

/** 三幅分幅图。ox oy 是图幅西南角在全校坐标里的位置；cell 是网格边长，都是 20 列 15 行 */
export const SHEETS = {
  w: { name: '西区', path: '/map/west', w: 800, h: 600, ox: 0, oy: 0, cell: 40 },
  m: { name: '中区', path: '/map', w: 400, h: 300, ox: 800, oy: 150, cell: 20 },
  e: { name: '东区', path: '/map/east', w: 800, h: 600, ox: 1200, oy: 0, cell: 40 },
} as const
export type SheetId = keyof typeof SHEETS

/** 房屋怎么画：宿舍带阳台，大楼线粗，小房子线细；ghost 只能点不画 */
export type Look = 'dorm' | 'main' | 'small' | 'ghost'
export interface Place {
  id: string
  sheet: SheetId
  name: string
  /** 图上写的字，不写用 name；空串不写字 */
  tag?: string
  /** 字的位置，不写在图形中央 */
  tagAt?: { x: number; y: number; to?: Pt; a?: 'start' | 'end'; lod?: 2 | 3; s?: number; vertical?: boolean }
  /** 查找时认的别名 */
  alias?: string
  shape: Pt[][]
  /** 门口，步行路线接到这里 */
  door: Pt
  look: Look
  /** 哪年到哪年在 */
  from: number
  to?: number
  /** 结构和层数，标在图上，如 砼6 */
  build?: string
  use: string
  has?: string[]
  open?: string
  /** 经历 */
  past?: string
  links?: [string, string][]
  /** 能耗支路编号 */
  meter?: string
  /** 点得到，查找不列 */
  quiet?: boolean
}

const r = (x: number, y: number, w: number, h: number): Pt[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]
/** 工字形：上下两条，中间一段连廊 */
const ibeam = (x: number, y: number, w: number, h: number, t: number, a: number, b: number): Pt[] => [[x, y], [x + w, y], [x + w, y + t], [x + b, y + t], [x + b, y + h - t], [x + w, y + h - t], [x + w, y + h], [x, y + h], [x, y + h - t], [x + a, y + h - t], [x + a, y + t], [x, y + t]]
const teachOpen = '6:30–22:30，22:30 清楼'
const ROOMS: [string, string] = ['查教室课表', 'jw.nwst.edu.cn/timetable']

const eastDorms = [2003, 2003, 2003, 2005, 2005, 2005, 2011, 2011, 2013, 2013].map((from, i): Place => {
  const n = i + 1
  const x = i < 5 ? 22 : 108
  const y = 440 + (i % 5) * 26
  return {
    id: 'e-d' + n, sheet: 'e', name: `东区学生公寓 ${n} 号楼`, tag: `${n}号楼`, alias: `东区${n}栋 东区${n}号楼 东${n} 宿舍 寝室 公寓`, shape: [r(x, y, 66, 13)], door: [x + 33, y - 2], look: 'dorm', from, build: '砼6',
    use: '本科生公寓', has: ['一层：值班室、洗衣房、活动室（自助打印）', '二至六层：四人间', ...(n === 9 ? ['四层、五层水房热水 9 月下旬检修过循环泵'] : [])], open: '22:30 后刷校园卡进楼，记晚归', links: [['公寓服务', '/dorm']], meter: 'E0130',
  }
})
const westDorms = [1993, 1993, 1993, 1993, 2002, 2002, 2002, 2002, 2007, 2007, 2007, 2019].map((from, i): Place => {
  const n = i + 1
  const x = 74 + Math.floor(i / 4) * 80
  const y = 440 + (i % 4) * 29
  return {
    id: 'w-d' + n, sheet: 'w', name: `西区学生公寓 ${n} 号楼`, tag: `${n}号楼`, alias: `西区${n}栋 西区${n}号楼 西${n} 宿舍 寝室 公寓${n === 6 ? ' 快递 西区快递服务点' : ''}`, shape: [r(x, y, 62, 13)], door: [x + 31, y - 2], look: 'dorm', from, build: from < 2000 ? '砖5' : '砼6',
    use: '学生公寓', has: n === 6 ? ['一层：西区快递服务点', '二至六层：四人间'] : ['一层：值班室、洗衣房', `二至${from < 2000 ? '五' : '六'}层：四人间`], open: '22:30 后刷校园卡进楼，记晚归', links: n === 6 ? [['快递', '/express'], ['公寓服务', '/dorm']] : [['公寓服务', '/dorm']], meter: 'W0330',
  }
})
const oldDorms = [221, 222, 223, 224, 225, 226, 227, 228].map((n, i): Place => {
  const last = n >= 226
  // 228 最南，挨着一教
  const x = i < 4 ? 430 : 520
  const y = 478 + (3 - (i % 4)) * 22
  return {
    id: 'e-' + n, sheet: 'e', name: `东区 ${n} 号学生宿舍`, tag: String(n), alias: `${n}号楼 ${n}栋 老宿舍`, shape: [r(x, y, 62, 12)], door: [x + 31, y - 2], look: 'dorm', from: 1964, to: last ? 2020 : 2007, build: '砖4',
    use: '学生宿舍', past: last ? (n === 228 ? '1964 年建成。2020 年 9 月腾空，12 月拆改完毕，改为研究生活动中心。' : '1964 年建成。2020 年 9 月腾空，当年拆除，原址改为停车场。') : '1964 年建成，2007 年拆除，原址改为球场。',
  }
})

export const PLACES: Place[] = [
  // ───── 东区
  { id: 'e-t1', sheet: 'e', name: '第一教学楼', alias: '一教 1教', shape: [[[498, 446], [538, 446], [538, 440], [556, 440], [556, 446], [596, 446], [596, 464], [498, 464]]], door: [547, 438], look: 'main', from: 1954, build: '砖5', use: '公共教学楼，小班教室为主', has: ['教室 1101–1508', '一层：自助打印、值班室', '习题课、外语课多排在这里', '没有电梯'], open: teachOpen, past: '1954 年建成，2011 年加固。楼顶的钟 2006 年停走，2026 年暑假换成电子钟。', links: [ROOMS], meter: 'E0101' },
  { id: 'e-t2', sheet: 'e', name: '第二教学楼', alias: '二教 2教 机房', shape: [ibeam(498, 346, 94, 60, 18, 38, 56)], tagAt: { x: 545, y: 397 }, door: [545, 408], look: 'main', from: 1974, build: '砼4', use: '公共教学楼，阶梯教室 18 间', has: ['教室 2101–2406', '一层：现代教育技术中心、自助打印、自动售货机、值班室', '三层：公共机房', '2104 数学答疑，2106 力学答疑，周一至周四 19:30–21:05'], open: teachOpen, past: '1974 年建成，2016 年更换全部座椅。', links: [ROOMS], meter: 'E0102' },
  { id: 'e-t5', sheet: 'e', name: '第五教学楼', alias: '五教 5教 计算机学院 辅导员 教务办', shape: [r(236, 466, 92, 66), r(259, 485, 46, 30)], tagAt: { x: 282, y: 475.5 }, door: [282, 464], look: 'main', from: 1982, build: '砼6', use: '公共教学楼，计算机学院办公', has: ['教室 5101–5610', '一层：自助打印、值班室；考试周东侧两间通宵开放', '二层：计算机学院教务办 5206、学工办 5208', '三层：计算机房'], open: teachOpen, past: '1982 年建成。门口的报刊亭 2024 年撤走。', links: [ROOMS], meter: 'E0105' },
  { id: 'e-lib', sheet: 'e', name: '东区图书馆', alias: '东图 图书馆 自习', shape: [[[236, 312], [316, 312], [316, 320], [328, 320], [328, 378], [316, 378], [316, 388], [236, 388], [236, 378], [224, 378], [224, 320], [236, 320]]], door: [276, 390], look: 'main', from: 1984, build: '砼4', use: '图书借阅、自习', has: ['地下一层：密集书库，不开架', '一层：总服务台、自助打印、展厅', '二层：工业技术类书库、自习区', '三层：社科书库、学生社团活动室', '四层：数理科学书库、自习区'], open: '7:00–22:30，总服务台 8:00–21:00', past: '1984 年建成。2021 年地下一层改造为密集书库。', links: [['图书馆网站', 'lib.nwst.edu.cn']], meter: 'E0110' },
  { id: 'e-sci', sheet: 'e', name: '东区新科研楼', tag: '新科研楼', alias: '科研楼 新科研大楼', shape: [[[374, 316], [458, 316], [458, 352], [446, 352], [446, 386], [386, 386], [386, 352], [374, 352]]], door: [416, 388], look: 'main', from: 2023, build: '砼11', use: '计算机学院、网络空间安全学院、信息学院实验室', has: ['一层：大厅、学术报告厅', '二至十层：实验室，刷教职工卡或研究生卡进入', '十一层：设备层'], open: '工作日 8:00–18:00 对外，其余时间刷卡', past: '2021 年 5 月开工，2022 年 10 月封顶，2023 年 9 月启用。原址是平房和水塔。', meter: 'E0118' },
  { id: 'e-grad', sheet: 'e', name: '研究生活动中心', tag: '研究生活动中心', alias: '228 原228号楼', shape: [r(520, 478, 62, 12)], tagAt: { x: 551, y: 471.5, s: 0.92 }, door: [551, 476], look: 'main', from: 2021, build: '砖4', use: '研究生社团活动、会议', has: ['一层：咖啡角、展厅', '二层：排练厅、活动室', '三层、四层：研讨间，凭研究生卡预约'], open: '9:00–22:00', past: '1964 年建成，原为东区 228 号学生宿舍。2020 年 9 月腾空，12 月拆改完毕，2021 年 3 月启用。', meter: 'E0117' },
  { id: 'e-park', sheet: 'e', name: '东区停车场', tag: '停车场', alias: '停车 226 227', shape: [r(514, 498, 74, 46)], door: [551, 496], look: 'ghost', from: 2021, use: '教职工和访客停车，车位 96 个', open: '24 小时，访客前两小时免费', past: '原址是 226、227 号学生宿舍，2020 年拆除。' },
  { id: 'e-ball', sheet: 'e', name: '东区篮球场', tag: '篮球场', shape: [r(426, 476, 70, 86)], door: [461, 474], look: 'ghost', from: 2008, use: '篮球场 4 片，不用预约', open: '6:00–22:00，灯光到 22:00', past: '原址是 221 至 224 号学生宿舍，2007 年拆除。' },
  { id: 'e-math', sheet: 'e', name: '数学楼', alias: '数学科学学院 数院', shape: [r(236, 548, 88, 16)], door: [280, 546], look: 'main', from: 1978, build: '砼4', use: '数学科学学院办公', has: ['一层：资料室、报告厅', '二至四层：教师办公室'], open: '工作日 7:30–22:00', meter: 'E0119' },
  { id: 'e-hall', sheet: 'e', name: '大礼堂', shape: [[[636, 262], [690, 262], [690, 256], [702, 256], [702, 318], [690, 318], [690, 312], [636, 312]]], door: [634, 287], look: 'main', from: 1960, build: '砖2', use: '典礼、演出、大会，座位 1124 个', open: '有活动时开放', past: '1960 年建成，2014 年修缮，保留了原来的木地板。' },
  { id: 'e-admin', sheet: 'e', name: '东区行政楼', tag: '行政楼', alias: '学生事务大厅 卡务中心 校园卡 网信中心 服务大厅 学生工作处 教务处 事务大厅', shape: [[[634, 376], [634, 400], [716, 400], [716, 344], [692, 344], [692, 376]]], door: [675, 402], look: 'main', from: 1996, build: '砼5', use: '机关办公，学生事务大厅', has: ['一层东侧：学生事务大厅。1 号窗口学生证、在读证明、成绩单，2 号窗口资助，3 号窗口校园卡（卡务中心），4 号窗口医保', '一层西侧：网络信息中心服务大厅', '二层：教务处、学生工作处', '三层：总务基建处、保卫处', '四、五层：党政办公室'], open: '工作日 8:00–12:00、14:00–17:30', links: [['补办校园卡', '/card/loss'], ['网络信息中心', 'nic.nwst.edu.cn']], meter: 'E0114' },
  { id: 'e-arch', sheet: 'e', name: '档案馆', shape: [r(636, 206, 52, 22)], door: [662, 230], look: 'main', from: 1962, build: '砖3', use: '学校档案、校史陈列', has: ['一层：校史陈列室', '二层：查档室，凭证件登记'], open: '工作日 8:30–11:30、14:30–17:00', past: '1962 年建成，原为图书馆，1985 年改作档案馆。' },
  { id: 'e-chem', sheet: 'e', name: '化学与材料楼', tag: '化材楼', alias: '化学与材料学院 化学楼', shape: [[[376, 196], [456, 196], [456, 236], [438, 236], [438, 214], [394, 214], [394, 236], [376, 236]]], door: [416, 194], look: 'main', from: 1963, build: '砖4', use: '化学与材料学院', has: ['一层：基础化学实验室', '二至四层：科研实验室'], open: '实验课时段开放，其余时间刷卡', past: '1963 年建成，1999 年扩建两翼。', meter: 'E0116' },
  { id: 'e-bio', sheet: 'e', name: '生物楼', alias: '生命科学学院', shape: [r(376, 266, 80, 18)], door: [416, 264], look: 'main', from: 1987, build: '砼4', use: '生命科学学院', has: ['楼顶有温室', '一层：标本馆，每周三下午开放'], open: '工作日 7:30–22:00', meter: 'E0120' },
  { id: 'e-art', sheet: 'e', name: '文科楼', alias: '管理与人文学院 外语教学中心 马克思主义学院', shape: [r(230, 208, 90, 20)], door: [275, 206], look: 'main', from: 1995, build: '砼5', use: '管理与人文学院、外语教学中心、马克思主义学院', open: '工作日 7:30–22:00', meter: 'E0115' },
  { id: 'e-canteen', sheet: 'e', name: '东区食堂', alias: '老食堂 食堂 吃饭 月饼', shape: [r(58, 334, 80, 54)], door: [100, 390], look: 'main', from: 1976, build: '砼2', use: '餐厅', has: ['一层：早点、汤粉面、砂锅、大众菜、夜宵', '二层：香锅、小炒、铁板烧，最左边是月饼窗口'], open: '一层 6:30–21:30，二层 10:30–19:30', past: '1976 年建成，2010 年翻新。', links: [['今日菜单', '/canteen']], meter: 'E0121' },
  { id: 'e-express', sheet: 'e', name: '东区快递服务点', tag: '快递', alias: '快递 取快递 寄件 驿站', shape: [r(62, 396, 32, 11)], door: [78, 409], look: 'small', from: 2016, build: '砼1', use: '取件、寄件', open: '9:00–21:00', links: [['我的快递', '/express']] },
  { id: 'e-shop', sheet: 'e', name: '教育超市东区店', tag: '超市', alias: '超市 教育超市 小卖部', shape: [r(58, 312, 44, 14)], door: [104, 319], look: 'small', from: 2006, build: '砼1', use: '日用品、食品、文具', open: '7:30–22:00' },
  { id: 'e-bath', sheet: 'e', name: '东区浴室', tag: '浴室', alias: '浴室 洗澡 澡堂', shape: [r(152, 350, 32, 18)], door: [168, 348], look: 'small', from: 1988, build: '砖1', use: '淋浴，刷校园卡计费', open: '15:00–22:00' },
  { id: 'e-serve', sheet: 'e', name: '后勤服务大厅', tag: '后勤大厅', alias: '后勤 总务 报修大厅 后勤大厅 值班室', shape: [r(150, 386, 38, 18)], door: [168, 406], look: 'small', from: 1998, build: '砖2', use: '报修、水电、公寓业务当面办理', has: ['一层：报修窗口、运行科、报修值班（24 小时，分机 2161）', '二层：能源管理科、公寓管理科、餐饮中心'], open: '工作日 8:00–12:00、14:00–17:30，值班室 24 小时', links: [['报修', '/repair/new']] },
  { id: 'e-clinic', sheet: 'e', name: '校医院', alias: '医院 看病 急诊', shape: [[[380, 56], [452, 56], [452, 78], [402, 78], [402, 104], [380, 104]]], door: [378, 80], look: 'main', from: 1965, build: '砖3', use: '门诊、急诊、转诊', has: ['一层：急诊、挂号、药房', '二层：内科、外科、皮肤科、口腔科、眼科、中医科', '三层：体检室、院办公室；心理健康教育中心，走东侧小门，不经过门诊'], open: '门诊工作日 8:00–11:30、14:00–17:30，急诊 24 小时', links: [['预约挂号', '/clinic']], meter: 'E0123' },
  { id: 'e-field', sheet: 'e', name: '东区田径场', alias: '东区操场 操场 跑步 体测', shape: [r(52, 54, 176, 92)], door: [140, 150], look: 'ghost', from: 1959, use: '400 米跑道、足球场，不用预约', has: ['北侧主席台下是器材室', '2026 级体测 10 月 12 日至 16 日 15:55–18:20 占用'], open: '6:00–22:00', past: '1959 年修成煤渣跑道，2004 年改塑胶。' },
  { id: 'e-swim', sheet: 'e', name: '游泳馆', shape: [r(252, 84, 66, 40)], door: [285, 126], look: 'main', from: 2008, build: '砼1', use: '50 米标准池 8 道', open: '5 月至 10 月 14:00–20:30，冬季闭馆', meter: 'E0122' },
  { id: 'e-y1', sheet: 'e', name: '研究生公寓', alias: '研究生宿舍', shape: [r(500, 290, 92, 13), r(500, 262, 92, 13), r(500, 234, 92, 13)], door: [546, 232], look: 'dorm', from: 2012, build: '砼6', use: '研究生公寓 1 至 3 号楼', open: '24 小时刷卡', past: '原址是校办机械厂。', meter: 'E0131' },
  { id: 'e-home', sheet: 'e', name: '教工住宅区', tag: '教工住宅', alias: '家属区', shape: [r(480, 128, 58, 11), r(480, 104, 58, 11), r(480, 80, 58, 11), r(480, 56, 58, 11), r(546, 128, 58, 11), r(546, 104, 58, 11), r(546, 80, 58, 11), r(546, 56, 58, 11)], tagAt: { x: 542, y: 97.5 }, door: [576, 146], look: 'small', from: 1980, build: '砖6', use: '教职工住宅，非办事单位' },
  { id: 'e-kid', sheet: 'e', name: '附属幼儿园', tag: '幼儿园', shape: [r(640, 84, 56, 32)], tagAt: { x: 668, y: 100 }, door: [668, 118], look: 'small', from: 1984, build: '砖2', use: '教职工子女入托', open: '工作日 7:30–17:30' },
  { id: 'e-xin', sheet: 'e', name: '教工新村', tag: '教工新村', shape: [r(636, 548, 40, 11), r(686, 548, 34, 11), r(636, 520, 40, 11), r(686, 520, 34, 11), r(636, 492, 40, 11), r(686, 492, 34, 11)], tagAt: { x: 678, y: 476 }, door: [678, 470], look: 'small', from: 1983, build: '砖5', use: '教职工住宅，非办事单位' },
  { id: 'e-east', sheet: 'e', name: '东门', alias: '东大门', shape: [r(738, 410, 14, 28)], tagAt: { x: 728, y: 450 }, door: [736, 424], look: 'ghost', from: 1954, use: '校门，机动车出入口', has: ['门岗 24 小时', '班车起点站'], open: '行人 24 小时，机动车 6:00–23:00', links: [['班车时刻', '/travel']] },
  { id: 'e-south', sheet: 'e', name: '南门（正门）', tag: '南门', alias: '正门 南大门 校门口', shape: [r(338, 20, 28, 12)], tagAt: { x: 324, y: 40 }, door: [352, 32], look: 'ghost', from: 1954, use: '学校正门，访客登记', open: '行人 24 小时，机动车 6:00–23:00', past: '2020 年门前道路拓宽，靠马路一侧的二十三棵梧桐移走。' },
  { id: 'e-plaza', sheet: 'e', name: '东图前广场', tag: '东图前广场', alias: '社团招新 广场', shape: [r(226, 392, 100, 22)], door: [276, 414], look: 'ghost', tagAt: { x: 276, y: 402, lod: 2, s: 0.95 }, from: 1984, use: '集会、社团招新，借用场地找学生工作处' },
  ...eastDorms,
  ...oldDorms,
  { id: 'e-tower', sheet: 'e', name: '水塔', shape: [ring(446, 350, 6)], door: [446, 342], look: 'small', tagAt: { x: 456, y: 350, a: 'start', lod: 2 }, from: 1961, to: 2020, use: '供水，1996 年停用', past: '1961 年建成，2021 年春拆除，原址建新科研楼。' },
  { id: 'e-flat', sheet: 'e', name: '平房', tag: '平房', shape: [r(374, 374, 46, 7), r(374, 358, 46, 7), r(374, 342, 46, 7), r(374, 326, 46, 7), r(430, 374, 28, 7), r(430, 326, 28, 7)], tagAt: { x: 397, y: 353.5 }, door: [398, 388], look: 'small', from: 1959, to: 2020, build: '砖1', use: '库房、木工间、单身教工宿舍', past: '1959 年起陆续搭建，2021 年春拆除，原址建新科研楼。' },
  { id: 'e-kiosk', sheet: 'e', name: '报刊亭', shape: [r(300, 446, 6, 5)], door: [303, 444], look: 'small', tagAt: { x: 310, y: 448, a: 'start', lod: 2 }, from: 1998, to: 2024, use: '报刊、饮料、烤肠', past: '1998 年设，2024 年撤。' },
  { id: 'e-factory', sheet: 'e', name: '校办机械厂', shape: [r(500, 232, 60, 34), r(500, 276, 90, 20), r(572, 236, 22, 26)], door: [546, 230], tagAt: { x: 530, y: 249 }, look: 'main', from: 1970, to: 2005, build: '砖1', use: '金工实习、仪器加工', past: '1970 年办，2005 年停产拆除。' },
  { id: 'e-net', sheet: 'e', name: '临街商铺', tag: '商铺', shape: [r(776, 494, 16, 22), r(776, 520, 16, 26)], door: [774, 505], look: 'small', from: 1998, to: 2015, build: '砖1', use: '校外房屋', past: '校外房屋，2015 年道路拓宽时拆除。' },
  // ───── 中区
  { id: 'm-gym', sheet: 'm', name: '体育馆', alias: '羽毛球 乒乓球 场馆', shape: [[[60, 174], [124, 174], [130, 180], [130, 230], [124, 236], [60, 236], [54, 230], [54, 180]]], door: [92, 167], look: 'ghost', from: 2008, use: '羽毛球、乒乓球、体育课', has: ['一层：羽毛球场 8 片、乒乓球台 10 张、前台', '二层：看台、健身房、体育教学部'], open: '9:00–22:00', links: [['预约场地', '/venue']], meter: 'M0401' },
  { id: 'm-basket', sheet: 'm', name: '中区篮球场', shape: [r(50, 114, 80, 36)], door: [90, 112], look: 'ghost', from: 2008, use: '篮球场 4 片，不用预约', open: '6:00–22:00' },
  { id: 'm-tennis', sheet: 'm', name: '网球场', shape: [r(276, 112, 66, 38)], door: [309, 110], look: 'ghost', from: 2019, use: '网球场 3 片', open: '7:00–21:00', links: [['预约场地', '/venue?v=wq']] },
  { id: 'm-park', sheet: 'm', name: '中区停车场', shape: [r(290, 50, 56, 34)], door: [348, 86], look: 'ghost', from: 2016, use: '车位 84 个，充电桩 20 个', open: '24 小时', meter: 'M0415' },
  { id: 'm-pond', sheet: 'm', name: '映梧池', shape: [[[82, 62], [96, 77], [116, 77], [133, 70], [130, 55], [112, 49], [96, 47], [84, 52]]], door: [78, 58], look: 'ghost', from: 2015, use: '景观水面，水深 1.2 米，禁止下水' },
  { id: 'm-green', sheet: 'm', name: '中心绿地', alias: '草坪 中区草坪 绿地', shape: [[[142, 30], [268, 30], [268, 66], [246, 66], [246, 90], [142, 90]]], door: [166, 28], look: 'ghost', from: 2015, use: '公共绿地', has: ['草坪可以坐，不能搭帐篷、不能用明火', '周边道路不设停车框'], open: '全天', past: '2015 年景观改造时建成。' },
  { id: 'm-vent', sheet: 'm', name: '4 号排风亭', alias: '排风亭 风亭', shape: [r(249, 68, 12, 11)], door: [256, 66], look: 'ghost', from: 2015, use: '通风、配电设施，归总务基建处运行科管理', open: '不对外开放' },
  ...(['1', '2', '3', '4'] as const).map((n, i): Place => ({
    id: 'm-h' + n, sheet: 'm', name: `中区本科生公寓 ${n} 号楼`, alias: `中区${n}栋 中区${n}号楼 宿舍 寝室 公寓`, shape: [r(i < 2 ? 186 : 274, i % 2 ? 206 : 235, 64, 15)], door: [i < 2 ? 218 : 306, i % 2 ? 203 : 232], look: 'ghost', from: 2018, build: '砼6',
    use: '本科生公寓', has: ['一层：值班室、洗衣房、活动室（自助打印）', '二至六层：四人间，独立卫生间'], open: '22:30 后刷校园卡进楼，记晚归', links: [['公寓服务', '/dorm']], meter: 'M0411',
  })),
  { id: 'm-service', sheet: 'm', name: '生活服务楼', alias: '中区餐厅 中区超市 理发 食堂', shape: [r(186, 176, 64, 14)], door: [218, 174], look: 'ghost', from: 2018, build: '砼3', use: '餐厅、超市、理发', has: ['一层：中区餐厅', '二层：教育超市、理发室、眼镜店', '三层：学生活动室'], open: '中区餐厅 7:00–22:00', links: [['今日菜单', '/canteen?h=m1']], meter: 'M0412' },
  { id: 'm-boiler', sheet: 'm', name: '锅炉房', tag: '', alias: '老锅炉房 换热站', shape: [r(296, 56, 34, 22)], door: [313, 54], look: 'ghost', from: 1979, to: 2015, use: '供暖。接入集中供暖后改作换热站', past: '1979 年建成，2015 年景观改造时拆除，烟囱高 34 米。' },
  { id: 'm-annex', sheet: 'm', name: '中区4号实验附楼（下沉）', shape: [[[228, 54], [274, 54], [274, 84], [249, 84], [249, 79], [228, 79]]], door: [251, 52], look: 'ghost', from: 2006, to: 2015, quiet: true, use: '房产台账中没有这栋楼的记录' },
  { id: 'm-ware', sheet: 'm', name: '仓库', shape: [r(196, 194, 30, 11), r(236, 195, 18, 10)], door: [211, 192], look: 'ghost', from: 1965, to: 2007, quiet: true, use: '总务处仓库、木工房' },
  { id: 'm-store', sheet: 'm', name: '库房', shape: [r(196, 60, 24, 7), r(196, 74.5, 24, 7)], door: [208, 58], look: 'ghost', from: 2006, to: 2015, quiet: true, use: '总务处库房' },
  { id: 'm-bath', sheet: 'm', name: '浴室', shape: [r(300, 126, 24, 14)], door: [312, 124], look: 'ghost', from: 1979, to: 2015, quiet: true, use: '淋浴，锅炉房供热水' },
  { id: 'm-staff', sheet: 'm', name: '职工平房', shape: [r(56, 232, 52, 8), r(56, 215, 52, 8), r(56, 194, 44, 8), r(56, 177, 52, 8)], door: [110, 208], look: 'ghost', from: 1962, to: 2006, quiet: true, use: '职工住宅' },
  // ───── 西区
  { id: 'w-t3a', sheet: 'w', name: '第三教学楼 A 座', tag: '三教\nA座', alias: '三教 3教 3A 第三教学楼A座', shape: [r(662, 218, 46, 64)], door: [685, 284], look: 'main', from: 1992, build: '砼4', use: '公共教学楼', has: ['教室 3A101–3A408', '一层与 B 座二层相通', '电梯停靠各层'], open: teachOpen, past: '1992 年建成。', links: [ROOMS], meter: 'W0301' },
  { id: 'w-t3b', sheet: 'w', name: '第三教学楼 B 座', tag: '三教\nB座', alias: '三教 3教 3B 第三教学楼B座', shape: [r(602, 206, 46, 64)], door: [625, 272], look: 'main', from: 1992, build: '砼4', use: '公共教学楼', has: ['教室 3B101–3B408', '二层与 A 座一层相通', '一层：自助打印、值班室'], open: teachOpen, past: '1992 年建成，2026 年 8 月更换电梯曳引机。', links: [ROOMS], meter: 'W0302' },
  { id: 'w-t3c', sheet: 'w', name: '第三教学楼 C 座', tag: '三教\nC座', alias: '三教 3教 3C 第三教学楼C座', shape: [r(542, 218, 46, 64)], door: [565, 284], look: 'main', from: 1994, build: '砼4', use: '公共教学楼，语音教室', has: ['教室 3C101–3C408', '三层：语音教室', '四层：自习教室'], open: teachOpen, past: '1994 年建成。', links: [ROOMS], meter: 'W0303' },
  { id: 'w-phy', sheet: 'w', name: '物理实验楼', alias: '物理学院 物理楼 大物实验', shape: [ibeam(530, 450, 86, 46, 15, 34, 52)], tagAt: { x: 573, y: 488.5 }, door: [573, 448], look: 'main', from: 2004, build: '砼5', use: '物理学院', has: ['地下一层：低温与磁学实验室', '一、二层：大学物理实验室', '三至五层：物理学院办公、科研'], open: '实验课时段开放，其余时间刷卡', meter: 'W0310' },
  { id: 'w-eng', sheet: 'w', name: '工科实验楼', alias: '工程学院 工科楼', shape: [ibeam(640, 450, 104, 50, 16, 42, 62)], tagAt: { x: 692, y: 492 }, door: [692, 448], look: 'main', from: 2006, build: '砼6', use: '工程学院、信息学院实验室', has: ['一层：大型设备间', '二至六层：实验室'], open: '工作日 7:30–22:30', meter: 'W0312' },
  { id: 'w-108', sheet: 'w', name: '一〇八算力机房', tag: '一〇八机房', tagAt: { x: 681, y: 542, s: 0.9 }, alias: '算力机房 一〇八', shape: [r(650, 526, 62, 32)], door: [681, 524], look: 'main', from: 2021, build: '砼2', use: '本科生算力平台机房，无人值守', open: '不对外开放', links: [['一〇八算力平台', 'next.108.nwst.edu.cn']], meter: 'W0350' },
  { id: 'w-info', sheet: 'w', name: '信息楼', alias: '信息学院 网络空间安全学院', shape: [[[540, 338], [636, 338], [636, 358], [562, 358], [562, 390], [540, 390]]], door: [588, 336], look: 'main', from: 2002, build: '砼6', use: '信息学院、网络空间安全学院', open: '工作日 7:30–22:30', meter: 'W0313' },
  { id: 'w-train', sheet: 'w', name: '工程训练中心', tag: '工训中心', alias: '金工实习 工训', shape: [r(660, 340, 88, 44)], door: [704, 338], look: 'main', from: 2011, build: '砼2', use: '金工实习、电子工艺实习', open: '工作日 8:00–17:30', meter: 'W0314' },
  { id: 'w-earth', sheet: 'w', name: '地空楼', alias: '地球与空间学院 天文', shape: [r(370, 330, 92, 22)], door: [416, 328], look: 'main', from: 1999, build: '砼4', use: '地球与空间学院', has: ['楼南小山上有天文观测台，每月第一个周五晚上开放'], open: '工作日 7:30–22:00', meter: 'W0315' },
  { id: 'w-dome', sheet: 'w', name: '天文观测台', tag: '观测台', shape: [ring(300, 92, 9)], door: [312, 92], look: 'main', from: 1980, tagAt: { x: 300, y: 74 }, use: '60 厘米反射望远镜', open: '每月第一个周五 19:00–21:30，阴天取消' },
  { id: 'w-canteen', sheet: 'w', name: '西区食堂', alias: '食堂 吃饭 鸡蛋灌饼', shape: [r(84, 336, 82, 50)], door: [125, 388], look: 'main', from: 1995, build: '砼2', use: '餐厅', has: ['一层：早点、大众菜、牛肉面、意面', '二层：教工餐厅，工作日中午'], open: '6:30–20:30', links: [['今日菜单', '/canteen?h=w1']], meter: 'W0321' },
  { id: 'w-post', sheet: 'w', name: '邮局', alias: '老邮局', shape: [r(190, 392, 30, 15), r(226, 396, 4, 4), r(233, 396, 4, 4), r(240, 396, 4, 4)], door: [205, 409], tagAt: { x: 205, y: 384 }, look: 'small', from: 1985, to: 2017, build: '砖1', use: '邮政所，门口有三个磁卡电话亭', past: '1985 年设，2017 年撤点。' },
  { id: 'w-sort', sheet: 'w', name: '快递分拣用房', tag: '分拣', shape: [r(190, 392, 30, 15)], door: [205, 409], look: 'small', from: 2017, build: '砖1', use: '快递到件分拣，取件请到西区公寓 6 号楼一层', past: '原西区邮局，1985 年建，2017 年撤点后改用。', links: [['快递', '/express']] },
  { id: 'w-shop', sheet: 'w', name: '教育超市西区店', tag: '超市', alias: '超市 教育超市', shape: [r(84, 312, 40, 14)], door: [126, 319], look: 'small', from: 2003, build: '砼1', use: '日用品、食品、文具', open: '7:30–22:00' },
  { id: 'w-field', sheet: 'w', name: '西区田径场', alias: '西区操场 操场 跑步 体测', shape: [r(316, 448, 176, 92)], door: [404, 444], look: 'ghost', from: 2005, use: '400 米跑道、足球场，不用预约', has: ['南侧看台下是器材室'], open: '6:00–22:00' },
  { id: 'w-ball', sheet: 'w', name: '西区篮球场', tag: '篮球场', shape: [r(212, 330, 74, 44)], door: [249, 328], look: 'ghost', from: 2005, use: '篮球场 4 片，不用预约', open: '6:00–22:00' },
  { id: 'w-sub', sheet: 'w', name: '110 kV 变电所', tag: '变电所', shape: [r(690, 88, 52, 38)], door: [716, 128], look: 'main', from: 2003, build: '砼2', use: '全校供电，运行科值守', open: '不对外开放' },
  { id: 'w-west', sheet: 'w', name: '西门', alias: '西大门', shape: [r(20, 410, 12, 28)], tagAt: { x: 42, y: 452 }, door: [34, 424], look: 'ghost', from: 1992, use: '校门', open: '6:00–23:00' },
  ...westDorms,
  // ───── 班车站。平时不画，勾选以后才标
  stop('e-s1', 'e', '东门', [716, 418]), stop('e-s2', 'e', '第二教学楼', [566, 418]), stop('e-s3', 'e', '东区图书馆', [306, 418]),
  stop('m-s4', 'm', '中区体育馆', [112, 268]), stop('w-s5', 'w', '西区宿舍', [60, 552]),
  { id: 'w-s0', sheet: 'w', name: '班车站（三教）', tag: '班车站', alias: '校车站 三教站', shape: [ring(520, 206, 3)], tagAt: { x: 512, y: 200, a: 'end', lod: 2 }, door: [520, 200], look: 'small', from: 2005, to: 2023, use: '校区间班车停靠', past: '2005 年设，位置在弯道上，2023 年 3 月撤销。' },
]
function stop(id: string, sheet: SheetId, name: string, at: Pt): Place {
  return { id, sheet, name: `班车站（${name}）`, tag: '', alias: `班车 校车 ${name}站`, shape: [ring(at[0], at[1], 4)], door: at, look: 'ghost', from: 2023, use: '校区间班车停靠', links: [['班车时刻', '/travel']] }
}

function ring(x: number, y: number, rad: number): Pt[] {
  return Array.from({ length: 28 }, (_, i): Pt => [+(x + rad * Math.cos((i / 28) * Math.PI * 2)).toFixed(2), +(y + rad * Math.sin((i / 28) * Math.PI * 2)).toFixed(2)])
}

export const placeOf = (id: string | null | undefined) => PLACES.find((p) => p.id === id)
/** 现在还在的 */
export const NOW = PLACES.filter((p) => !p.to)
export const inYear = (p: Place, year: number) => p.from <= year && !(p.to && p.to <= year)
export const center = (p: Place): Pt => {
  const all = p.shape[0]
  const xs = all.map((q) => q[0])
  const ys = all.map((q) => q[1])
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}
/** 全校坐标 */
export const world = (s: SheetId, [x, y]: Pt): Pt => [x + SHEETS[s].ox, y + SHEETS[s].oy]

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, '')
/** 按名字找地点。名字对上的在前，现在还在的在前 */
export function findPlaces(q: string): Place[] {
  const k = norm(q)
  if (!k) return []
  const score = (p: Place) => {
    const name = norm(p.name)
    const alias = (p.alias ?? '').split(' ').map(norm)
    const n = name === k || alias.includes(k) ? 4 : name.startsWith(k) ? 3 : name.includes(k) ? 2 : alias.some((a) => a.includes(k)) || (p.has ?? []).some((h) => norm(h).includes(k)) ? 1 : 0
    return n && n * 2 + (p.to ? 0 : 1)
  }
  return PLACES.filter((p) => !p.quiet).map((p) => [p, score(p)] as const).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([p]) => p)
}
/** 教室号对应哪栋楼 */
export function roomPlace(q: string): Place | undefined {
  const s = q.trim().toUpperCase()
  const w = /^3([ABC])[1-4]0[1-8]$/.exec(s)
  if (w) return placeOf('w-t3' + w[1].toLowerCase())
  return /^(1[1-5]0[1-8]|2[1-4]0[1-6]|5[1-6](0[1-9]|10))$/.test(s) ? placeOf('e-t' + s[0]) : undefined
}

export type Spot = { sheet: SheetId; x: number; y: number }
/** 把定位框里的字读成图上一点。前缀 GRID- 是中区图的工程网格；东、西开头指定图幅 */
export function parseSpot(input: string, here: SheetId): Spot | undefined {
  const s = input.trim().toUpperCase().replace(/，/g, ',')
  const pair = /^[(（]?\s*(?:X\s*[=:：]?\s*)?(-?\d+(?:\.\d+)?)\s*[,\s]\s*(?:Y\s*[=:：]?\s*)?(-?\d+(?:\.\d+)?)\s*[)）]?$/.exec(s)
  if (pair) return { sheet: here, x: +pair[1], y: +pair[2] }
  const c = /^(?:(GRID)[\s-]*|(东|西|中)(?:区)?[\s-]*)?([A-T])[\s-]*(\d{1,2})$/.exec(s)
  if (!c) return
  const sheet: SheetId = c[1] ? 'm' : c[2] ? ({ 东: 'e', 西: 'w', 中: 'm' } as const)[c[2] as '东'] : here
  const row = +c[4]
  if (row < 1 || row > 15) return
  const size = SHEETS[sheet].cell
  return { sheet, x: (c[3].charCodeAt(0) - 65 + 0.5) * size, y: (row - 0.5) * size }
}
export const cellOf = (sheet: SheetId, x: number, y: number) => String.fromCharCode(65 + Math.floor(x / SHEETS[sheet].cell)) + String(Math.floor(y / SHEETS[sheet].cell) + 1).padStart(2, '0')

/** 某点压在哪处地点上。years 是此刻看得见的图层，新的优先；同一层里取面积小的 */
export function hit(sheet: SheetId, x: number, y: number, years: number[]): Place | undefined {
  const inside = (ps: Pt[]) => {
    let on = false
    for (let i = 0, j = ps.length - 1; i < ps.length; j = i++) {
      const [[xi, yi], [xj, yj]] = [ps[i], ps[j]]
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) on = !on
    }
    return on
  }
  const size = (p: Place) => {
    const s = p.shape[0]
    return (Math.max(...s.map((q) => q[0])) - Math.min(...s.map((q) => q[0]))) * (Math.max(...s.map((q) => q[1])) - Math.min(...s.map((q) => q[1])))
  }
  for (const year of [...years].sort((a, b) => b - a)) {
    const found = PLACES.filter((p) => p.sheet === sheet && inYear(p, year) && !/^班车站/.test(p.name) && p.shape.some(inside)).sort((a, b) => size(a) - size(b))[0]
    if (found) return found
  }
}
