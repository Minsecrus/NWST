// 单一事实源。任何站点要用到这些值，都从这里取，不要手写。

export const PLAYER = { name: '陆行舟', id: 'PB26110204', group: 'A' } as const
export const MINGCHE = { name: '周明彻', id: 'PB26020118', group: 'B', nick: '早八别点名', bbs: 'fermi_bike' } as const
export const SHENNIAN = { name: '沈念', id: 'PB26010073', group: 'C', nick: '数分已寄', bbs: 'epsilon_zero' } as const
export const QINGHE = { name: '许清和', id: 'PB26160040', nick: '东图四楼占座中', bbs: 'qinghe_26' } as const
export const CHENYU = { name: '陈屿', id: 'PB12110404', user: 'cy_ops', mail: 'cy_ops@mail.nwst.edu.cn', bbs: 'zero_index' } as const
export const LIN = { name: '林知远', id: 'T04017', mail: 'zylin@nwst.edu.cn' } as const

export const COURSE = {
  code: 'CS1000A.00',
  oldCode: '011400',
  oldDept: 'D04',
  oldDeptName: '信息与系统联合实验中心',
  name: '控制论与校园系统反馈实验',
  room: '4102',
  credit: '2.0',
  ticket: 'JW-202609-404',
} as const

export const GROUP_NO = '884102'

export const LAB = {
  host: '10.4.0.2',
  port: 4102,
  vlan: 'VLAN-404',
  seed: '0114-M04-7C3E',
  oldSeed: '0114-M04-2F19',
  user: 'svc_teach_old',
  opsKey: 'd04-ops-9f3a71cce20b',
  oldIp: '10.4.1.22',
} as const

/** 三名受试者各自看到的《实验 0》配置单。每个字段在三份里至多错一份。 */
export const LAB_SHEETS = {
  A: { host: '10.4.0.2', port: '4102', vlan: 'VLAN-404', seed: '0114-M04-7C8E' },
  B: { host: '10.4.0.2', port: '4106', vlan: 'VLAN-404', seed: '0114-M04-7C3E' },
  C: { host: '10.4.0.12', port: '4102', vlan: 'VLAN-408', seed: '0114-M04-7C3E' },
} as const

/** 2014 年秋无线普查。坐标为中区分幅图网格坐标，单位米，原点在西南角。 */
export const SURVEY = {
  p0: -40,
  n: 2.8,
  aps: [
    { name: 'AP-MID-01', x: 258, y: 72, rssi: -62 },
    { name: 'AP-MID-02', x: 244, y: 81, rssi: -71 },
    { name: 'AP-MID-03', x: 246, y: 49, rssi: -78 },
  ],
  entrance: { x: 252, y: 71 },
  cell: 'M04',
} as const

/** 中区分幅图：每格 20m，列 A–T 自西向东，行 01–15 自南向北。 */
export const GRID = { size: 20, cols: 20, rows: 15 } as const
export const cellAt = (x: number, y: number) =>
  String.fromCharCode(65 + Math.floor(x / GRID.size)) + String(Math.floor(y / GRID.size) + 1).padStart(2, '0')

/** RSSI(d) = P0 - 10·n·log10(d)，反解距离（米） */
export const rssiToMeters = (rssi: number, p0: number = SURVEY.p0, n: number = SURVEY.n) =>
  10 ** ((p0 - rssi) / (10 * n))

export const JOB = { id: 184209, name: 'sync_cs0114', user: 'svc_teach_old', partition: 'legacy', node: 'legacy-mid-02' } as const

export const POWER = { idle: 0.4, awake: 2.1, session: 3.4, alarm: 15, wokeAt: '2026-09-03 02:10' } as const

/** 协会《运维黑板报》里那一行。核验锁 3 的钥匙，一个字都不能改。 */
export const BOARD_LINE = {
  at: '2014-11-15 01:10',
  who: 'cy_ops',
  text: '中区旁路临时维护，已断。人都出来了。',
  file: 'servers-log-20141115-0110.txt',
} as const

export const BOOK = { title: '控制论导论', author: '艾什比', translator: '张理京', publisher: '科学出版社', year: 1965, call: 'O231 / A84 / 1965' } as const
