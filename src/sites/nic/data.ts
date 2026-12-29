import { COURSE, LAB, SURVEY } from '@/kernel/facts'

// 只放网络本身的数据：终端里的 ping、nc 也用这个文件，不要把公告之类放进来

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
  { cidr: '10.7.0.0/16', use: '教职工住宅、招待所', vlan: 'VLAN-700 至 715' },
  { cidr: '10.12.0.0/16', use: '公共机房（第二、第五教学楼）', vlan: 'VLAN-1200' },
  { cidr: '10.16.0.0/16', use: '东区学生公寓', vlan: 'VLAN-1600 至 1631' },
  { cidr: '10.17.0.0/16', use: '西区学生公寓', vlan: 'VLAN-1700 至 1731' },
  { cidr: '10.20.0.0/16', use: '算力平台计算与存储', vlan: 'VLAN-2000' },
  { cidr: '10.21.0.0/16', use: '计算机学院实验机房', vlan: 'VLAN-2100' },
  { cidr: '10.22.0.0/16', use: '物理学院计算与数据采集', vlan: 'VLAN-2200' },
  { cidr: '10.31.0.0/16', use: '研究生公寓', vlan: 'VLAN-3100' },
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
  'so.nwst.edu.cn': '10.1.1.30',
  'jw.nwst.edu.cn': '10.1.2.8',
  'mail.nwst.edu.cn': '10.1.3.25',
  'mx1.mail.nwst.edu.cn': '10.1.3.26',
  'vpn.nwst.edu.cn': '10.1.3.40',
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
  '108.nwst.edu.cn': '10.1.20.5',
  'ns1.nwst.edu.cn': '10.1.0.2',
  'ns2.nwst.edu.cn': '10.1.0.3',
  'ntp.nwst.edu.cn': '10.1.0.10',
}
/** 只是另一个域名的别名 */
export const CNAME: Record<string, string> = { '108.nwst.edu.cn': 'next.108.nwst.edu.cn', 'nwst.edu.cn': 'www.nwst.edu.cn' }
/** 收信服务器 */
export const MX: Record<string, string> = { 'nwst.edu.cn': 'mx1.mail.nwst.edu.cn', 'mail.nwst.edu.cn': 'mx1.mail.nwst.edu.cn' }
/** 开着的 TCP 端口。网站缺省是 80、443，不一样的写在这里 */
export const PORTS: Record<string, number[]> = {
  '10.1.0.2': [53],
  '10.1.0.3': [53],
  '10.1.0.10': [],
  '10.1.3.25': [80, 443, 465, 993],
  '10.1.3.26': [25],
  '10.1.3.40': [443],
  '10.1.8.5': [22, 80, 443],
  '10.1.8.6': [22, 80, 443],
  '10.1.20.5': [22, 80, 443],
  [LAB.host]: [LAB.port],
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
