import { STAFF } from '@/sites/lug/data/staff'
import { ME } from '@/world/me'

export interface Person {
  id: string
  name: string
  /** 个人主页上自己写的一句 */
  bio?: string
}
const P: [string, string, string?][] = [
  ['yizhou', '柳一舟', '欠大家一个晚上'],
  ['taozijin', '陶子衿'],
  ['siying', '黄思颖', '物理学院。报告模板有问题直接提'],
  ['peihaoyu', '裴浩宇'],
  ['qiumu', '邱木', '西区 3 号楼电费负责人（已卸任）'],
  ['zhangke7', '章可'],
  ['luoqi', '骆淇', '退役选手'],
  ['xuanyi', '宣怡', '白天上课，晚上写着玩'],
  ['jianghe', '江河', '吃过才能加'],
  ['lantian', '蓝田', '西区 7 号楼'],
  ['weiyh', '卫亦寒'],
  ['fengyl', '冯雨琳', '数学学院，手写字丑'],
  ['huazimo', '华子墨'],
  ['tankx', '谭可欣'],
  ['jiayifan', '贾一帆'],
  ['dingyt', '丁语桐'],
  ['chean', '车以安'],
  ['zhujh', '祝嘉豪'],
  ['yuwb', '郁文彬'],
  ['shenzhao', '申兆'],
  ['nieyu', '聂宇', '交了'],
  ['yuanqi19', '袁启'],
  ['guchen', '顾辰'],
  ['bailu', '白露'],
  ['mengfan', '孟凡'],
  ['hemu', '何沐'],
  ['yaoyuan', '姚远'],
  ['qile', '齐乐', 'ICS 助教，2015 到 2017'],
  ['zhouyan', '周砚'],
  ['guhq', '顾华清'],
  ['luoxi', '骆熹'],
  ['tangwan', '汤皖', '程设助教。先跑 run.sh 再来问'],
  ['shaym', '沙一鸣', '程设助教'],
  ['shiyu', '宋时雨', 'CourseGit 和 Freeshell 坏了找我'],
  ['zhuangx', '庄晓', '镜像站'],
  ['momo_', '莫雨桐', '毕业啦，回信慢～'],
  ['ye10', '叶拾'],
  ['zhiluo', '罗致'],
]
export const PEOPLE: Record<string, Person> = Object.fromEntries([
  ...STAFF.flatMap(([, posts]) => posts.map((p) => [p.id, { id: p.id, name: p.name }] as const)),
  ...P.map(([id, name, bio]) => [id, { id, name, bio }] as const),
  [ME.user, { id: ME.user, name: ME.name }],
])

export interface Org {
  name: string
  about?: string
  site?: string
  people: string[]
}
/** 组织：几个人一起管的仓库 */
export const ORGS: Record<string, Org> = {
  nwlug: { name: '开物开源协会', site: 'lug.nwst.edu.cn', people: ['shiyu', 'zhuangx', 'biran', 'yuxia', 'jane', 'youjia'] },
  cs1001a: { name: '计算机程序设计 A 助教组', people: ['shaym', 'tangwan'] },
  'nwst-tex': { name: '南梧 TeX 用户组', about: '谁在写论文谁来管', people: ['nieyu', 'shenzhao'] },
}
export const nameOf = (id: string) => PEOPLE[id]?.name ?? ORGS[id]?.name ?? id
/** 提交里的作者 → 用户名 */
export const userOf = (a: { email: string }) => a.email.split('@')[0]
