import { BOOK, CHENYU, COURSE, LAB, LIN } from '@/kernel/facts'

export interface Submission {
  at: string
  task: string
  group: string
  ip: string
  result: string
}

export interface Archived {
  id: string
  year: number
  term: '春' | '秋'
  code: string
  name: string
  teacher: string
  ta?: string
  room: string
  /** 留存下来的大纲片段 */
  outline: string[]
  book?: string
  rows: Submission[]
}

// ---- 普通课程：机房网段 10.12.x / 10.21.x，记录由作业表推出，次序和时间固定 ----

const rng = (seed: string) => {
  let a = 2166136261
  for (const c of seed) a = Math.imul(a ^ c.charCodeAt(0), 16777619)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const stamp = (t: number) => new Date(t).toISOString().slice(0, 16).replace('T', ' ')

type Task = [name: string, due: string]
/** oj：评测机给结果，可反复交；report：助教打分，一组一次 */
function fill(id: string, net: string, kind: 'oj' | 'report', groups: number, tasks: Task[]): Submission[] {
  const r = rng(id)
  const seat = Array.from({ length: groups + 1 }, () => `${net}.${11 + Math.floor(r() * 60)}`)
  const rows: Submission[] = []
  for (const [task, due] of tasks) {
    const end = Date.parse(due.replace(' ', 'T') + ':00Z')
    for (let g = 1; g <= groups; g++) {
      if (r() < 0.22) continue
      // 越靠近截止越密
      let at = end - Math.floor(r() ** 2 * 52 * 60) * 60000 - 4 * 60000
      const h = new Date(at).getUTCHours()
      if (h < 8) at += (9 - h) * 3600000 // 机房夜里不开门
      if (at > end) at = end - Math.floor(3 + r() * 50) * 60000
      const group = `第 ${g} 组`
      if (kind === 'report') {
        rows.push({ at: stamp(at), task, group, ip: seat[g], result: String(72 + Math.floor(r() * 26)) })
        continue
      }
      const fails = Math.floor(r() * 2.6)
      for (let k = fails; k > 0; k--)
        rows.push({ at: stamp(at - k * Math.floor(6 + r() * 25) * 60000), task, group, ip: seat[g], result: ['答案错误', '编译错误', '超时', '运行错误'][Math.floor(r() ** 1.5 * 4)] })
      rows.push({ at: stamp(at), task, group, ip: seat[g], result: r() < 0.9 ? '通过' : '答案错误' })
    }
  }
  return rows.sort((a, b) => (a.at < b.at ? -1 : 1))
}

const ordinary = (
  year: number, term: '春' | '秋', code: string, name: string, teacher: string, room: string, outline: string[],
  net: string, kind: 'oj' | 'report', groups: number, tasks: Task[], extra: Partial<Archived> = {},
): Archived => {
  const id = `${year}${term === '春' ? 's' : 'f'}-${code}`
  return { id, year, term, code, name, teacher, room, outline, rows: fill(id, net, kind, groups, tasks), ...extra }
}

// ---- 011400：三周，十二条，最后一条没有人批改 ----

const [ipA, ipB, ipC] = ['10.4.1.21', LAB.oldIp, '10.4.1.23']
const T0 = '实验 0 课前核验'
const T1 = '实验 1 带延迟的温度反馈'
const T2 = '实验 2 三个传感器与一次表决'
const d04: Submission[] = [
  ['2014-10-30 19:41', T0, '第 2 组', ipB, '参数不符'],
  ['2014-10-30 19:44', T0, '第 1 组', ipA, '参数不符'],
  ['2014-10-30 19:52', T0, '第 2 组', ipB, '参数不符'],
  ['2014-10-30 20:16', T0, '第 2 组', ipB, '通过'],
  ['2014-10-30 20:17', T0, '第 3 组', ipC, '通过'],
  ['2014-10-30 20:21', T0, '第 1 组', ipA, '通过'],
  ['2014-11-06 20:38', T1, '第 2 组', ipB, '振荡，退回'],
  ['2014-11-06 20:59', T1, '第 2 组', ipB, '通过'],
  ['2014-11-06 21:03', T1, '第 1 组', ipA, '通过'],
  ['2014-11-10 16:25', T1, '第 3 组', ipC, '补交，通过'],
  ['2014-11-13 20:47', T2, '第 1 组', ipA, '通过'],
  ['2014-11-13 21:02', T2, '第 2 组', ipB, '待批改'],
].map(([at, task, group, ip, result]) => ({ at, task, group, ip, result }))

export const D04_ID = `2014f-${COURSE.oldCode}`
export const D04_IPS = [ipB, ipA, ipC]

export const ARCHIVE: Archived[] = [
  ordinary(2013, '秋', '011101', '计算机导论', '贺维', '2104', ['比特与编码', '数字逻辑初步', 'LC-3 机器语言', 'LC-3 汇编', '从 C 到汇编'], '10.12.3', 'report', 6, [
    ['实验 1 比特运算', '2013-10-18 22:00'], ['实验 2 机器码乘法', '2013-11-08 22:00'], ['实验 3 字符串倒序', '2013-12-06 22:00'],
  ]),
  ordinary(2014, '春', '011202', '数据结构', '宋砚', '2203', ['线性表', '栈与队列', '树与二叉树', '图', '查找与排序'], '10.12.4', 'oj', 5, [
    ['作业 2 表达式求值', '2014-03-28 23:00'], ['作业 4 哈夫曼编码', '2014-05-09 23:00'], ['作业 6 校园最短路', '2014-06-06 23:00'],
  ]),
  ordinary(2014, '秋', '011101', '计算机导论', '贺维', '2104', ['比特与编码', '数字逻辑初步', 'LC-3 机器语言', 'LC-3 汇编', '链接与 Makefile（本年新增）'], '10.12.3', 'report', 7, [
    ['实验 1 比特运算', '2014-10-17 22:00'], ['实验 2 机器码乘法', '2014-11-07 22:00'], ['实验 3 两遍汇编', '2014-12-05 22:00'],
  ], { ta: CHENYU.name }),
  {
    id: D04_ID,
    year: 2014,
    term: '秋',
    code: COURSE.oldCode,
    name: COURSE.name,
    teacher: LIN.name,
    room: COURSE.room,
    outline: [
      '第 1 周　带噪观测：为什么一个人看见的不算数',
      '第 2 周　反馈与延迟：从暖气阀门到选课人数',
      '第 3 周　冗余与表决：三个传感器，一个坏的',
      '第 4 周　必要变异度：控制者要比被控对象更丰富',
      '第 5 周　把自己放进回路：观测者也是系统的一部分',
      '第 6 周　停机条件。谁有权说“到此为止”',
    ],
    book: `[英] ${BOOK.author}《${BOOK.title}》，${BOOK.translator}译，${BOOK.publisher}，${BOOK.year}。每人都要读前五章，图书馆有。`,
    rows: d04,
  },
  ordinary(2015, '春', '011203', '数字逻辑电路', '闻波', '5304', ['组合逻辑', '触发器', '计数器与状态机', 'Verilog 初步'], '10.12.6', 'report', 6, [
    ['实验 3 抢答器', '2015-04-10 18:00'], ['实验 5 交通灯', '2015-05-15 18:00'],
  ]),
  ordinary(2015, '秋', '011302', '编译原理', '邵明', '2303', ['词法分析', '语法分析', '语义分析', '代码生成'], '10.21.2', 'oj', 5, [
    ['实验 1 词法分析器', '2015-10-16 23:59'], ['实验 2 LL(1) 分析表', '2015-11-13 23:59'], ['实验 3 四元式', '2015-12-18 23:59'],
  ]),
  ordinary(2016, '春', '011301', '操作系统', '彭涛', '2303', ['进程与线程', '同步', '内存管理', '文件系统'], '10.21.2', 'oj', 5, [
    ['实验 1 系统调用', '2016-03-25 23:59'], ['实验 2 多线程排序', '2016-04-22 23:59'], ['实验 4 FAT16 只读实现', '2016-06-03 23:59'],
  ]),
  ordinary(2017, '春', '011303', '计算机网络', '冯琪', '5203', ['应用层', '运输层', '网络层', '链路层'], '10.21.3', 'report', 7, [
    ['实验 2 抓包看三次握手', '2017-03-31 22:00'], ['实验 4 停等协议', '2017-05-05 22:00'], ['实验 5 静态路由', '2017-06-02 22:00'],
  ]),
  ordinary(2018, '秋', 'CS1001A', '计算机程序设计 A', '魏承中', '5201', ['基本类型与控制结构', '函数', '数组与字符串', '指针', '链表与文件'], '10.12.5', 'oj', 6, [
    ['第 4 周 完数', '2018-10-14 23:59'], ['第 8 周 去重', '2018-11-11 23:59'], ['第 12 周 链表合并', '2018-12-09 23:59'],
  ]),
  ordinary(2019, '秋', 'CS1003A', '离散数学 A', '陶可', '2202', ['命题与谓词逻辑', '集合与关系', '图论', '代数系统'], '10.12.5', 'oj', 4, [
    ['编程作业 1 真值表', '2019-10-20 23:59'], ['编程作业 2 传递闭包', '2019-11-24 23:59'],
  ]),
  ordinary(2020, '秋', 'CS3002A', '编译原理 A', '邵明', '5203', ['词法分析', '语法分析', '中间表示', '代码生成与优化'], '10.21.6', 'oj', 6, [
    ['Lab 1 词法与语法', '2020-10-11 23:59'], ['Lab 2 语义检查', '2020-11-15 23:59'], ['Lab 4 寄存器分配', '2021-01-03 23:59'],
  ]),
  ordinary(2021, '春', 'CS3003', '计算机网络', '冯琪', '5203', ['应用层', '运输层', '网络层', '无线网络'], '10.21.3', 'report', 7, [
    ['实验 2 抓包看三次握手', '2021-04-02 22:00'], ['实验 6 无线信号随距离的衰减', '2021-05-28 22:00'],
  ]),
  ordinary(2022, '秋', 'CS1002A', '计算系统概论 A', '安知夏', '5105', ['补码与浮点', '数字逻辑', 'LC-3 指令集', '子程序与栈', '中断'], '10.12.8', 'report', 7, [
    ['实验 1 比特运算', '2022-09-30 22:00'], ['实验 3 FIB', '2022-11-04 22:00'], ['实验 5 中断小游戏', '2022-12-16 22:00'],
  ]),
  ordinary(2023, '春', 'CS3001A', '操作系统 A', '彭涛', '5101', ['进程与线程', '同步', '虚拟内存', '文件系统'], '10.21.6', 'oj', 5, [
    ['Lab 1 编译自己的内核', '2023-03-26 23:59'], ['Lab 2 简易 Shell', '2023-04-23 23:59'], ['Lab 3 内存分配器', '2023-05-28 23:59'],
  ]),
  ordinary(2023, '秋', 'CS2001A', '数据结构 A', '宋砚', '3A204', ['线性表', '栈与队列', '树', '图', '查找与排序'], '10.12.8', 'oj', 5, [
    ['作业 3 括号匹配', '2023-10-15 23:59'], ['作业 5 哈夫曼压缩', '2023-11-19 23:59'], ['作业 7 导航', '2023-12-17 23:59'],
  ]),
  ordinary(2024, '秋', 'CS1001A', '计算机程序设计 A', '魏承中', '5201', ['基本类型与控制结构', '函数', '数组与字符串', '指针', '链表与文件'], '10.12.5', 'oj', 6, [
    ['第 3 周 质因数分解', '2024-09-29 23:59'], ['第 7 周 矩阵旋转', '2024-10-27 23:59'], ['第 13 周 通讯录', '2024-12-08 23:59'],
  ]),
]

export const YEARS = [...new Set(ARCHIVE.map((a) => a.year))].sort((a, b) => b - a)
