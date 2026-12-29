import { clockOf } from '@/world/time'

// 本学期的截止时间、课程通知和发还的作业。发邮件要用，所以进首屏，只放这几样。

export interface Due {
  course: string
  name: string
  /** hw2、lab2、quiz1、oj 按周算在 hw 里 */
  item: string
  title: string
  open?: number
  due: number
  href: string
}
const at = clockOf
const due = (course: string, name: string) => (item: string, title: string, when: string, href: string, open?: string): Due => ({
  course, name, item, title, due: at(when), href: `/course/${course}/${href}`, ...(open ? { open: at(open) } : {}),
})
const M = due('MATH1001.03', '数学分析 A1')
const P = due('PHYS1001A.01', '力学 A')
const C = due('CS1001A.02', '计算机程序设计 A')
const I = due('CS1002A.01', '计算系统概论 A')
const X = (course: string, name: string, title: string, when: string) => due(course, name)('hw1', title, when, 'hw/1')

export const DUES: Due[] = [
  M('hw1', '作业 1', '2026-09-14 07:50', 'hw/1'),
  M('quiz1', '小测 1', '2026-09-20 23:59', 'quiz/1', '2026-09-14 12:00'),
  M('hw2', '作业 2', '2026-09-21 07:50', 'hw/2'),
  M('quiz2', '小测 2', '2026-09-27 23:59', 'quiz/2', '2026-09-21 09:30'),
  M('hw3', '作业 3', '2026-09-28 07:50', 'hw/3'),
  P('hw1', '作业 1', '2026-09-17 07:50', 'hw/1'),
  P('quiz1', '小测 1', '2026-09-23 23:59', 'quiz/1', '2026-09-20 20:00'),
  P('hw2', '作业 2', '2026-09-24 07:50', 'hw/2'),
  P('hw3', '作业 3', '2026-10-08 07:50', 'hw/3'),
  C('hw1', '作业 1', '2026-09-13 23:59', 'hw/1'),
  C('hw2', '作业 2', '2026-09-20 23:59', 'hw/2'),
  C('quiz1', '小测 1', '2026-09-27 23:59', 'quiz/1', '2026-09-21 08:00'),
  C('hw3', '作业 3', '2026-09-27 23:59', 'hw/3'),
  I('quiz1', '小测 1', '2026-09-17 09:45', 'quiz/1', '2026-09-14 16:00'),
  I('hw1', '作业 1', '2026-09-17 09:45', 'hw/1'),
  I('lab1', '实验 1 报告', '2026-09-20 22:00', 'lab/1'),
  I('hw2', '作业 2', '2026-09-24 09:45', 'hw/2'),
  I('quiz2', '小测 2', '2026-09-27 22:00', 'quiz/2', '2026-09-21 08:30'),
  I('lab2', '实验 2 报告', '2026-09-27 22:00', 'lab/2'),
  I('team', '实验 3 分组', '2026-09-27 22:00', 'group', '2026-09-21 08:30'),
  I('hw3', '作业 3', '2026-10-08 09:45', 'hw/3'),
  // 题目和 extra.ts 里的一致
  X('MARX1001.07', '思想道德与法治', '实践报告选题', '2026-10-09 18:00'),
  X('ENGL1001.18', '大学英语（一）', 'Paragraph 1', '2026-09-30 23:59'),
  X('PE1001.26', '体育（一）', '课外锻炼记录', '2026-09-27 23:59'),
].sort((a, b) => a.due - b.due)

export interface News {
  course: string
  at: number
  who: string
  text: string
}
const news = (course: string, who: string, when: string, text: string): News => ({ course, who, at: at(when), text })
export const NEWS: News[] = [
  news('MATH1001.03', '顾怀谨', '2026-09-22 16:40', '周五中秋放假，不影响本班课程。9 月 27 日（周日）的习题课照常，地点仍是 2104。'),
  news('MATH1001.03', '顾怀谨', '2026-09-21 09:30', '小测 2 开放到周日晚上，六道题，只能交一次。做错的地方习题课会讲，先自己想。'),
  news('MATH1001.03', '顾怀谨', '2026-09-18 21:15', '第 1 周作业已发还。第 5 题全班只有 31 人答对，周日习题课讲。没有拿到作业纸的同学去助教那里翻一翻，有三份没写名字。'),
  news('MATH1001.03', '顾怀谨', '2026-09-07 12:30', '教材上册没有到货的同学，前两周可以只看课件。习题以这里公布的为准，书上的题号各次印刷不同。'),
  news('PHYS1001A.01', '秦越', '2026-09-22 09:40', '第 2 周作业第 2 题，题面里的 v 指落回原处的速率。有同学问要不要分上升和下降两段，要。'),
  news('PHYS1001A.01', '秦越', '2026-09-20 20:00', '小测 1 开放到周三晚上，考前两周的运动学。五道题，每题都不用算很久，算很久说明想错了。'),
  news('PHYS1001A.01', '秦越', '2026-09-17 20:10', '1 日、2 日国庆放假，第 3 周作业顺延到 10 月 8 日交。第 2 周作业不顺延。'),
  news('PHYS1001A.01', '秦越', '2026-09-08 11:02', '作业每周四课前交，迟交按八折计。交到教室前面的纸盒里，不要塞我门缝。'),
  news('CS1001A.02', '魏承中', '2026-09-23 10:20', '周五中秋，上机停一次。作业截止时间不变，机房周末照常开门，带学生证。'),
  news('CS1001A.02', '魏承中', '2026-09-21 08:05', '从第 3 周起，评测完会列出每个测试点的输入、你的输出和正确输出，第 1、2 周的题也补上了。以后不要再写信问我哪个点错了。'),
  news('CS1001A.02', '魏承中', '2026-09-16 14:30', '评测系统上周日晚上排队四十分钟，因为有一百多人在最后一小时交。今后截止前两小时不再加机器。'),
  news('CS1001A.02', '魏承中', '2026-09-11 09:15', '查重已经跑过一次，第 1 周有 7 份代码连变量名拼错的地方都一样。这次不处理，请自己来 5304 找我。'),
  news('CS1002A.01', '安知夏', '2026-09-22 20:45', '实验 1 的报告已经批完。有两份只交了封面，这周日之前可以补。'),
  news('CS1002A.01', '安知夏', '2026-09-21 08:30', '今天下午实验 2 在 5306，用 Logisim 搭 4 位加法器。请提前装好，机房那台投影仪前两排看不清。'),
  news('CS1002A.01', '安知夏', '2026-09-20 21:10', '实验 3 起两人一组。周日 22:00 前在“分组”里组好，没有组好的由助教安排，安排了就不换。'),
  news('CS1002A.01', '安知夏', '2026-09-17 13:10', '第 1 周作业整体不错。写错最多的是第 3 题 x 为 0 的情况，x & (x − 1) 对 0 也给出 0，要单独排除。'),
  news('CS1002A.01', '安知夏', '2026-09-14 16:20', '实验报告不超过四页。截图不算页数，也不加分。'),
]

/** 纸质交上去、按期发还的作业 */
export interface Returned {
  course: string
  item: string
  handed: number
  at: number
  by: string
  score: number
  full: number
  remark: string
}
const back = (course: string, item: string, handed: string, when: string, by: string, score: number, full: number, remark: string): Returned => ({ course, item, handed: at(handed), at: at(when), by, score, full, remark })
export const RETURNED: Returned[] = [
  back('MATH1001.03', 'hw1', '2026-09-14 07:46', '2026-09-18 21:15', '江悦', 9, 10, '第 3 题把和拆成前 N 项与其余项，思路对。但前一段除以 n 趋于 0 这一步要交代 N 已经固定，不能一笔带过。'),
  back('MATH1001.03', 'quiz1', '2026-09-16 21:12', '2026-09-16 21:12', '', 8, 10, ''),
  back('MATH1001.03', 'hw2', '2026-09-21 07:41', '2026-09-22 22:10', '江悦', 8.5, 10, '第 4 题只证了递减，没有证有下界，单调有界少一半就推不出收敛。第 2 题先证有界再取极限，次序对，很好。'),
  back('PHYS1001A.01', 'hw1', '2026-09-17 07:45', '2026-09-20 22:05', '程一诺', 8.5, 10, '第 4 题：船速是 u 除以 cosθ，不是乘。绳子上各点速度不一样，画图时只有沿绳方向的分量相等。'),
  back('CS1002A.01', 'quiz1', '2026-09-15 20:03', '2026-09-15 20:03', '', 8, 10, ''),
  back('CS1002A.01', 'hw1', '2026-09-17 09:40', '2026-09-17 12:55', '应书瑶', 10, 10, '第 5 题的回答很有意思：里程表不会告诉你它转过一圈，补码加法器也不会，所以才需要单独的溢出标志。'),
  back('CS1002A.01', 'lab1', '2026-09-20 17:32', '2026-09-22 20:40', '应书瑶', 9, 10, 'add_ok 用了 14 个运算符，能少到 9 个，想想异或。问题 2 的反例举得好，但没有说清楚两种除法是朝哪边取整的。'),
]

export const TA: Record<string, { name: string; mail: string }> = {
  'MATH1001.03': { name: '江悦', mail: 'yuejiang@mail.nwst.edu.cn' },
  'PHYS1001A.01': { name: '程一诺', mail: 'yn_cheng@mail.nwst.edu.cn' },
  'CS1001A.02': { name: '沙一鸣', mail: 'shayiming@mail.nwst.edu.cn' },
  'CS1002A.01': { name: '应书瑶', mail: 'ying_shuyao@mail.nwst.edu.cn' },
}

/** 过期以后还收不收 */
export const LATE: Record<string, { say: string; rate: (over: number) => number }> = {
  'MATH1001.03': { say: '过期不收', rate: () => 0 },
  'PHYS1001A.01': { say: '迟交按八折计', rate: () => 0.8 },
  'CS1001A.02': { say: '过期提交不计分', rate: () => 0 },
  'CS1002A.01': { say: '迟交一天扣一成，超过一周不收', rate: (over) => (over > 7 * 1440 ? 0 : 1 - 0.1 * Math.ceil(over / 1440)) },
}
export const lateRate = (course: string, over: number) => (over <= 0 ? 1 : (LATE[course]?.rate(over) ?? (over > 7 * 1440 ? 0 : 0.9)))
