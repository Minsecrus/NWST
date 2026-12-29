import { COURSE } from '@/kernel/facts'

export interface Slot {
  /** 1 = 周一 */
  day: number
  from: number
  to: number
  room: string
  note?: string
  /** 单周、双周，或“1–8 周”。缺省每周都上 */
  weeks?: string
}

export interface Lesson {
  code: string
  name: string
  teacher: string
  credit: string
  weekly: string
  seats: string
  slots: Slot[]
  outline: string[]
  books?: string
  assess: string
}

/** 上课时间按大节排，课堂不跨大节 */
export const BLOCKS = [
  { from: 1, to: 2, time: ['7:50', '9:25'] },
  { from: 3, to: 5, time: ['9:45', '12:10'] },
  { from: 6, to: 7, time: ['14:00', '15:35'] },
  { from: 8, to: 10, time: ['15:55', '18:20'] },
  { from: 11, to: 12, time: ['19:30', '21:05'] },
] as const

export const DAYS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

export const slotText = (s: Slot) => {
  const tail = [s.weeks, s.note].filter(Boolean).join('，')
  return `${DAYS[s.day - 1]} ${s.from}–${s.to} 节 ${s.room}${tail ? `（${tail}）` : ''}`
}

export const LESSONS: Lesson[] = [
  {
    code: 'MATH1001.03',
    name: '数学分析 A1',
    teacher: '顾怀谨',
    credit: '5.0',
    weekly: '5，另习题课 2',
    seats: '117 / 120',
    slots: [
      { day: 1, from: 1, to: 2, room: '2101' },
      { day: 3, from: 3, to: 5, room: '2101' },
      { day: 7, from: 11, to: 12, room: '2104', note: '习题课' },
    ],
    outline: [
      '实数与数列极限：确界原理，单调有界定理，Cauchy 收敛准则，上极限与下极限（14 学时）',
      '函数的极限与连续：无穷小的比较，闭区间上连续函数的性质，一致连续（12 学时）',
      '导数与微分：求导法则，高阶导数，隐函数与参数方程求导（10 学时）',
      '微分中值定理及应用：Lagrange 与 Cauchy 中值定理，L’Hospital 法则，Taylor 公式，凸函数（16 学时）',
      '不定积分：换元与分部积分，有理函数与可化为有理函数的积分（10 学时）',
      'Riemann 积分：可积条件，微积分基本定理，积分中值定理，反常积分（20 学时）',
      '定积分的应用与简单微分方程（8 学时）',
    ],
    books: '常庚哲、史济怀《数学分析教程》上册；习题课另发讲义',
    assess: '作业 15%，期中 35%，期末 50%。期中考试在第 10 周',
  },
  {
    code: 'PHYS1001A.01',
    name: '力学 A',
    teacher: '秦越',
    credit: '4.0',
    weekly: '4',
    seats: '96 / 100',
    slots: [
      { day: 2, from: 1, to: 2, room: '2203' },
      { day: 4, from: 1, to: 2, room: '2203' },
    ],
    outline: [
      '质点运动学：直角坐标、极坐标与自然坐标下的速度和加速度（6 学时）',
      '质点动力学：牛顿定律，非惯性系，惯性力与科里奥利力（10 学时）',
      '动量：质心运动定理，变质量问题（8 学时）',
      '能量：保守力与势能，两体碰撞（10 学时）',
      '角动量：有心力场，万有引力与行星运动（10 学时）',
      '刚体：定轴转动，平面平行运动，陀螺的进动（10 学时）',
      '振动与波：阻尼与受迫振动，共振，驻波，Doppler 效应（12 学时）',
      '狭义相对论基础（6 学时）',
    ],
    books: '杨维纮《力学与理论力学》上册',
    assess: '作业 20%，期中 30%，期末 50%。作业每周四课前交，迟交按八折计',
  },
  {
    code: 'CS1001A.02',
    name: '计算机程序设计 A',
    teacher: '魏承中',
    credit: '4.0',
    weekly: '讲课 3，上机 2',
    seats: '74 / 80',
    slots: [
      { day: 2, from: 3, to: 5, room: '5201' },
      { day: 5, from: 1, to: 2, room: '5304', note: '上机' },
    ],
    outline: [
      '计算机与程序：编译、链接与运行，数据在机器内的表示（4 学时）',
      '基本类型、运算符与控制结构（8 学时）',
      '函数：参数传递，递归，作用域与存储类别（8 学时）',
      '数组与字符串，简单的排序和查找（8 学时）',
      '指针：指针与数组、函数的关系，动态内存管理（12 学时）',
      '结构体、链表与文件（10 学时）',
      '多文件工程、调试方法与代码规范（4 学时）',
    ],
    books: 'Kernighan、Ritchie《C 程序设计语言》第 2 版',
    assess: '上机作业 30%，期中机考 20%，大作业 10%，期末笔试 40%。上机作业查重，两次抄袭按不及格计',
  },
  {
    code: 'CS1002A.01',
    name: '计算系统概论 A',
    teacher: '安知夏',
    credit: '4.0',
    weekly: '讲课 3，实验 2',
    seats: '88 / 90',
    slots: [
      { day: 1, from: 6, to: 7, room: '5306', note: '实验' },
      { day: 4, from: 3, to: 5, room: '5105' },
    ],
    outline: [
      '比特、数据类型与运算：补码，浮点数，逻辑运算（6 学时）',
      '数字逻辑：门电路，组合逻辑，存储元件，有限状态机（8 学时）',
      '冯·诺依曼模型与指令执行周期（4 学时）',
      'LC-3 指令集体系结构：运算、数据搬移与控制指令（8 学时）',
      '机器语言与汇编语言程序设计，两遍汇编过程（8 学时）',
      '子程序、栈与递归（8 学时）',
      '输入输出，陷入与中断（6 学时）',
      '从 C 到汇编：变量、函数调用与运行时栈（6 学时）',
    ],
    books: 'Patt、Patel《计算机系统概论》第 3 版',
    assess: '作业 15%，实验 25%，期中 20%，期末 40%。实验报告不超过四页',
  },
  {
    code: 'MARX1001.07',
    name: '思想道德与法治',
    teacher: '胡秀兰',
    credit: '3.0',
    weekly: '3',
    seats: '142 / 150',
    slots: [{ day: 5, from: 3, to: 5, room: '1203' }],
    outline: [
      '绪论：担当复兴大任，成就时代新人（3 学时）',
      '领悟人生真谛，把握人生方向（6 学时）',
      '追求远大理想，坚定崇高信念（6 学时）',
      '继承优良传统，弘扬中国精神（9 学时）',
      '明确价值要求，践行价值准则（6 学时）',
      '遵守道德规范，锤炼道德品格（12 学时）',
      '学习法治思想，提升法治素养（12 学时）',
    ],
    books: '《思想道德与法治》（2023 年版），高等教育出版社',
    assess: '考勤 10%，小组展示 20%，实践报告 20%，期末开卷 50%',
  },
  {
    code: 'ENGL1001.18',
    name: '大学英语（一）',
    teacher: '冯婧',
    credit: '2.0',
    weekly: '2',
    seats: '30 / 30',
    slots: [{ day: 3, from: 6, to: 7, room: '3C302' }],
    outline: [
      '学术听力与记笔记（8 学时）',
      '阅读：说明文与议论文的结构（10 学时）',
      '写作：段落展开、概括与转述（10 学时）',
      '口头报告（8 学时）',
    ],
    assess: '平时 30%，口头报告 20%，期末 50%。缺课三次以上不得参加期末考试',
  },
  {
    code: 'PE1001.26',
    name: '体育（一）',
    teacher: '仇大勇',
    credit: '1.0',
    weekly: '2',
    seats: '36 / 36',
    slots: [{ day: 2, from: 6, to: 7, room: '体育馆', note: '太极拳' }],
    outline: ['二十四式太极拳（20 学时）', '身体素质练习（10 学时）', '体质健康测试（6 学时）'],
    assess: '太极拳 40%，1000 米（男）/ 800 米（女）30%，立定跳远 10%，课外锻炼打卡 20%',
  },
]

/** 2018 年迁移脚本兜底映射出来的那一条。课程名、教师、大纲在库里都是空的。 */
export const GHOST: Lesson = {
  code: COURSE.code,
  name: '',
  teacher: '',
  credit: COURSE.credit,
  weekly: '2',
  seats: '4 / 4',
  slots: [{ day: 4, from: 11, to: 12, room: COURSE.room }],
  outline: [],
  assess: '',
}
