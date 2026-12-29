import { COURSE, LAB, SURVEY } from '@/kernel/facts'

export interface Subnet {
  cidr: string
  use: string
  vlan: string
  note?: string
}

const RETIRED = '2015 年起停用，待回收'

/** 按地址从小到大。VLAN 号沿用登记时的编号，不要求连续。 */
export const SUBNETS: Subnet[] = [
  { cidr: '10.0.0.0/24', use: '核心与汇聚互联', vlan: 'VLAN-10' },
  { cidr: '10.0.1.0/24', use: '网络设备管理', vlan: 'VLAN-11' },
  { cidr: '10.1.0.0/24', use: '域名解析、地址分配、时间同步', vlan: 'VLAN-100' },
  { cidr: '10.1.1.0/24', use: '学校主页及部门网站', vlan: 'VLAN-101' },
  { cidr: '10.1.2.0/24', use: '综合教务系统', vlan: 'VLAN-102' },
  { cidr: '10.1.3.0/24', use: '统一身份认证、一卡通、邮件', vlan: 'VLAN-103' },
  { cidr: '10.1.4.0/24', use: '教学平台、大模型公共平台', vlan: 'VLAN-104' },
  { cidr: '10.1.8.0/24', use: '学生组织托管服务器', vlan: 'VLAN-108' },
  { cidr: '10.1.20.0/22', use: '“一〇八”算力平台登录与管理', vlan: 'VLAN-120' },
  { cidr: '10.2.1.0/24', use: '第一教学楼', vlan: 'VLAN-201' },
  { cidr: '10.2.2.0/24', use: '第二教学楼', vlan: 'VLAN-202' },
  { cidr: '10.2.5.0/24', use: '第五教学楼', vlan: 'VLAN-205' },
  { cidr: '10.2.16.0/22', use: '东区图书馆', vlan: 'VLAN-216' },
  { cidr: '10.2.24.0/23', use: '东区行政楼', vlan: 'VLAN-224' },
  { cidr: '10.2.32.0/21', use: '东区各学院办公与科研', vlan: 'VLAN-232' },
  { cidr: '10.3.1.0/24', use: '第三教学楼 A 座', vlan: 'VLAN-301' },
  { cidr: '10.3.2.0/24', use: '第三教学楼 B 座', vlan: 'VLAN-302' },
  { cidr: '10.3.3.0/24', use: '第三教学楼 C 座', vlan: 'VLAN-303' },
  { cidr: '10.3.16.0/22', use: '物理实验楼', vlan: 'VLAN-316' },
  { cidr: '10.3.20.0/22', use: '工科实验楼', vlan: 'VLAN-320' },
  { cidr: '10.4.0.0/24', use: `${COURSE.oldDept} 实验管理段`, vlan: LAB.vlan, note: RETIRED },
  { cidr: '10.4.1.0/24', use: `${COURSE.oldDept} 实验段（中区 4 号实验附楼）`, vlan: LAB.vlan, note: RETIRED },
  { cidr: '10.5.1.0/24', use: '体育馆场馆预约与闸机', vlan: 'VLAN-408' },
  { cidr: '10.5.16.0/20', use: '中区本科生公寓', vlan: 'VLAN-416' },
  { cidr: '10.5.200.0/24', use: '后勤远传电表、门禁控制器', vlan: 'VLAN-450', note: '仅后勤服务器可访问' },
  { cidr: '10.16.0.0/16', use: '东区学生公寓', vlan: 'VLAN-1600 至 1631' },
  { cidr: '10.17.0.0/16', use: '西区学生公寓', vlan: 'VLAN-1700 至 1731' },
  { cidr: '10.20.0.0/16', use: '算力平台计算与存储', vlan: 'VLAN-2000' },
  { cidr: '10.32.0.0/13', use: 'NWST-WLAN 无线用户', vlan: 'VLAN-3200 至 3263' },
  { cidr: '10.40.0.0/16', use: '访客无线 NWST-Guest', vlan: 'VLAN-4000', note: '与校内各网段隔离' },
]

const toInt = (ip: string) => ip.split('.').reduce((n, x) => n * 256 + +x, 0)
export const subnetOf = (ip: string) =>
  SUBNETS.find((s) => {
    const [base, bits] = s.cidr.split('/')
    const size = 2 ** (32 - +bits)
    return Math.floor(toInt(ip) / size) === Math.floor(toInt(base) / size)
  })

/** 校内域名。4102 没有单独备案，跟着主站泛解析走。 */
export const DNS: Record<string, string> = {
  'www.nwst.edu.cn': '10.1.1.10',
  'nwst.edu.cn': '10.1.1.10',
  '4102.nwst.edu.cn': '10.1.1.10',
  'nic.nwst.edu.cn': '10.1.1.12',
  'campus.nwst.edu.cn': '10.1.1.21',
  'lib.nwst.edu.cn': '10.1.1.24',
  'jw.nwst.edu.cn': '10.1.2.8',
  'mail.nwst.edu.cn': '10.1.3.25',
  'learn.nwst.edu.cn': '10.1.4.8',
  'llm.nwst.edu.cn': '10.1.4.32',
  'lug.nwst.edu.cn': '10.1.8.2',
  'mirrors.lug.nwst.edu.cn': '10.1.8.3',
  'tools.lug.nwst.edu.cn': '10.1.8.4',
  'git.lug.nwst.edu.cn': '10.1.8.5',
  'shell.lug.nwst.edu.cn': '10.1.8.6',
  'teahouse.nwst.edu.cn': '10.1.8.20',
  'rate.nwst.edu.cn': '10.1.8.21',
  'next.108.nwst.edu.cn': '10.1.20.5',
}

/** 中区室外 AP，坐标为中区分幅图坐标 */
export const APS_MID = [
  { name: 'AP-M-101', place: '体育馆南入口', x: 104, y: 172 },
  { name: 'AP-M-102', place: '篮球场东侧灯杆', x: 132, y: 132 },
  { name: 'AP-M-103', place: '梧桐大道 7 号灯杆', x: 64, y: 267 },
  { name: 'AP-M-104', place: '梧桐大道 15 号灯杆', x: 306, y: 267 },
  { name: 'AP-M-105', place: '中区 2 号楼南墙', x: 218, y: 204 },
  { name: 'AP-M-106', place: '中区 4 号楼南墙', x: 306, y: 204 },
  { name: 'AP-M-107', place: '网球场围网西北角', x: 276, y: 150 },
  { name: 'AP-M-108', place: '停车场入口', x: 348, y: 86 },
  { name: 'AP-M-109', place: '映梧池西岸', x: 78, y: 60 },
]
export const APS_REST = [
  { name: 'AP-E-201', place: '东门内侧岗亭' },
  { name: 'AP-E-202', place: '第一教学楼前广场' },
  { name: 'AP-E-203', place: '第二教学楼东侧连廊' },
  { name: 'AP-E-204', place: '东区图书馆正门' },
  { name: 'AP-E-205', place: '东区图书馆北侧草坪' },
  { name: 'AP-E-206', place: '第五教学楼中庭' },
  { name: 'AP-E-207', place: '东区食堂门口' },
  { name: 'AP-E-208', place: '东区操场主席台' },
  { name: 'AP-W-301', place: '第三教学楼 A、B 座之间' },
  { name: 'AP-W-302', place: '第三教学楼 C 座北门' },
  { name: 'AP-W-303', place: '物理实验楼南侧' },
  { name: 'AP-W-304', place: '西区食堂门口' },
  { name: 'AP-W-305', place: '西区学生公寓 3 号楼前' },
  { name: 'AP-W-306', place: '西区操场看台' },
]
export const APS_GONE = SURVEY.aps

export interface Notice {
  id: string
  date: string
  title: string
  body: string[]
}

export const NOTICES: Notice[] = [
  {
    id: '20260918',
    date: '2026-09-18',
    title: '关于警惕仿冒统一身份认证页面的提醒',
    body: [
      '近日有同学收到标题为“校园邮箱容量升级”“选课资格复核”的邮件，点开后是一个和统一身份认证几乎一样的登录页，地址为 nwst-edu.cn 开头，不是学校域名。已有 11 个账号在该页面输入过密码，现已全部强制重置。',
      '请大家登录前先看地址栏。学校的系统都在 nwst.edu.cn 下面，横线、数字、多出来的字母都不是。',
      '我中心不会通过邮件、短信、校聊索要密码和验证码，也没有“容量升级”这项业务。已经填过密码的，请立即修改密码，并检查邮箱里有没有被人加上自动转发。',
    ],
  },
  {
    id: '20260916',
    date: '2026-09-16',
    title: '中秋、国庆假期网络报障安排',
    body: [
      '9 月 25 日至 27 日、10 月 1 日至 7 日，东区行政楼一层服务大厅不开放，网络报障改为线上受理。学生公寓断网请先问一下同楼层是否也断，整层断网由值班人员当天处理，单个房间的节后上班统一上门。',
      '10 月 3 日 0:00 至 6:00 核心设备升级，期间全校有线、无线网络会中断两到三次，每次不超过 20 分钟。算力平台上需要长时间联网的作业请避开。',
    ],
  },
  {
    id: '20260910',
    date: '2026-09-10',
    title: '西区学生公寓 1 至 5 号楼无线更换通知',
    body: [
      '9 月 12 日至 20 日更换西区学生公寓 1 至 5 号楼楼道 AP，每天 9:00 至 17:00 施工，按楼层由上往下，单层断网约 40 分钟。',
      '更换后无线名称不变，已经连过 NWST-WLAN 的设备不需要重新设置。个别旧手机连不上时，删掉原来的网络重新连接即可。',
      '施工人员佩戴网络信息中心工牌，只在楼道作业，不进宿舍。',
    ],
  },
  {
    id: '20260901',
    date: '2026-09-01',
    title: '关于做好“智慧校园 AI 助教”试点期间网络保障的通知',
    body: [
      '根据学校统一安排，“智慧校园 AI 助教”自 9 月 1 日起在部分课程试点。试点由教务处牵头，我中心负责大模型接口、算力节点和网络保障。',
      '历史实验课资料的归档迁移与试点同步进行，迁移作业部署在“一〇八”算力平台的兼容节点上，9 月 2 日夜间开始按批次执行。迁移期间，部分早年登记的网段会出现少量探测流量，属正常现象，不必上报。',
      '各单位如有仍在使用、但不在《校内子网登记表》中的老旧服务器，请于 9 月 11 日前补充登记，以免迁移时遗漏或误连。',
    ],
  },
  {
    id: '20260822',
    date: '2026-08-22',
    title: '2026 级新生入网说明',
    body: [
      '无线网络选择 NWST-WLAN，用户名为学号，初始密码为身份证号后六位（末位是 X 的用大写）。首次登录后会要求修改密码。',
      '宿舍每个床位有一个有线网口，插上网线即可获得地址，同样需要登录。自带路由器可以用，请关闭路由器的地址分配功能，否则会影响整层同学上网，查到后会先停端口再联系本人。',
      '每个账号同时在线不超过 5 台设备。',
    ],
  },
  {
    id: '20250617',
    date: '2025-06-17',
    title: '关于停用网段回收进展的说明',
    body: [
      '2015 年清理闲置地址时列入回收清单的网段共 9 个，已收回 7 个，余下 10.4.0.0/24 和 10.4.1.0/24 拖到今年正好十年，仍是“待回收”。各单位多次来问，统一说明如下。',
      `上述网段原登记单位为${COURSE.oldDeptName}（${COURSE.oldDept}），单位已于 2015 年并撤。按规定，回收须由原单位确认设备下架并在交接单上签字，该单位撤销后无人可签；代签一事先后问过设备处、教务处和继任学院，均答复不在其职责范围内。`,
      '2019 年曾计划直接现场核查，但登记的设备位置为“中区 4 号实验附楼”，现行校园地图上没有这栋楼，未能找到机柜。',
      `在回收办结之前，${LAB.vlan} 的路由暂予保留。该网段长期没有流量，对校园网运行没有影响。`,
    ],
  },
]
