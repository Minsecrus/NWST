import { CHENYU, COURSE } from '@/kernel/facts'

export interface Post {
  role: 'CEO' | 'COO' | 'CTO / 维护组' | 'CFO' | 'CPO'
  name: string
  id: string
  note?: string
}
const CTO = 'CTO / 维护组' as const

export const STAFF: [string, Post[]][] = [
  ['2025–2026', [
    { role: 'CEO', name: '贺予夏', id: 'yuxia' },
    { role: 'COO', name: '毕然', id: 'biran', note: '兼 Linux 101 主讲' },
    { role: CTO, name: '宋时雨', id: 'shiyu' },
    { role: CTO, name: '庄晓', id: 'zhuangx', note: '管镜像站' },
    { role: 'CFO', name: '尤佳', id: 'youjia' },
    { role: 'CPO', name: '简宁', id: 'jane', note: '活动室钥匙找她' },
  ]],
  ['2024–2025', [
    { role: 'CEO', name: '曾可', id: 'zengke' },
    { role: 'COO', name: '贺予夏', id: 'yuxia' },
    { role: CTO, name: '崔屹', id: 'cuiyi', note: '大四上在外实习，远程值守' },
    { role: 'CFO', name: '尤佳', id: 'youjia' },
  ]],
  ['2023–2024', [
    { role: 'CEO', name: '万里', id: 'wanli' },
    { role: 'COO', name: '龚雪', id: 'gongx' },
    { role: CTO, name: '叶拾', id: 'ye10' },
    { role: 'CFO', name: '曾可', id: 'zengke' },
    { role: 'CPO', name: '崔屹', id: 'cuiyi' },
  ]],
  ['2022–2023', [
    { role: 'CEO', name: '马文昊', id: 'mwh' },
    { role: 'COO', name: '万里', id: 'wanli' },
    { role: CTO, name: '郑哲', id: 'azhe', note: '兼 CFO，因为没有人愿意当' },
    { role: 'CPO', name: '龚雪', id: 'gongx' },
  ]],
  ['2021–2022', [
    { role: 'CEO', name: '褚静', id: 'chuj' },
    { role: 'COO', name: '马文昊', id: 'mwh' },
    { role: CTO, name: '莫雨桐', id: 'momo_' },
    { role: 'CFO', name: '祝杉', id: 'zhushan' },
  ]],
  ['2020–2021', [
    { role: 'CEO', name: '祝杉', id: 'zhushan', note: '线上当选' },
    { role: CTO, name: '潘柯', id: 'panke', note: '连任' },
    { role: 'CFO', name: '熊岩', id: 'bear' },
  ]],
  ['2019–2020', [
    { role: 'CEO', name: '杜若飞', id: 'drf' },
    { role: 'COO', name: '祝杉', id: 'zhushan' },
    { role: CTO, name: '潘柯', id: 'panke' },
    { role: 'CFO', name: '熊岩', id: 'bear', note: '3 月起代管资产' },
    { role: 'CPO', name: '谭咏', id: 'tany' },
  ]],
  ['2018–2019', [
    { role: 'CEO', name: '谭咏', id: 'tany' },
    { role: 'COO', name: '杜若飞', id: 'drf' },
    { role: CTO, name: '苏若水', id: 'ruoshui', note: '兼 CS1001A 助教' },
    { role: 'CFO', name: '严小满', id: 'xiaoman' },
  ]],
  ['2017–2018', [
    { role: 'CEO', name: '冯一诺', id: 'fyn' },
    { role: 'COO', name: '谭咏', id: 'tany' },
    { role: CTO, name: '魏嘉贤', id: 'wjx' },
    { role: 'CFO', name: '严小满', id: 'xiaoman' },
    { role: 'CPO', name: '石磊', id: 'stone', note: '搬机柜负伤' },
  ]],
  ['2016–2017', [
    { role: 'CEO', name: '石磊', id: 'stone' },
    { role: 'COO', name: '冯一诺', id: 'fyn' },
    { role: CTO, name: '唐果', id: 'tangerine' },
    { role: 'CFO', name: '高宁', id: 'gaon', note: '兼东图学生馆员' },
  ]],
  ['2015–2016', [
    { role: 'CEO', name: '蒋雯', id: 'wenj' },
    { role: 'COO', name: '石磊', id: 'stone' },
    { role: CTO, name: '韩默', id: 'hanmo' },
    { role: 'CFO', name: '高宁', id: 'gaon' },
    { role: 'CPO', name: '黎明轩', id: 'limx' },
  ]],
  ['2014–2015', [
    { role: 'CEO', name: '罗致', id: 'zhiluo' },
    { role: 'COO', name: '蒋雯', id: 'wenj' },
    { role: CTO, name: CHENYU.name, id: CHENYU.user, note: `兼 ${COURSE.oldDept} 实验中心学生运维助理` },
    { role: 'CFO', name: '蔡文博', id: 'cwb' },
    { role: 'CPO', name: '黎明轩', id: 'limx' },
  ]],
  ['2013–2014', [
    { role: 'CEO', name: '方圆圆', id: 'yyfang' },
    { role: 'COO', name: '江晚', id: 'jiangwan', note: '大三下赴港交换，由蒋雯接手' },
    { role: CTO, name: '罗致', id: 'zhiluo', note: '兼网信中心学生助理' },
    { role: 'CFO', name: '蔡文博', id: 'cwb' },
  ]],
  ['2012–2013', [
    { role: 'CEO', name: '吴倩', id: 'qianwu' },
    { role: 'COO', name: '方圆圆', id: 'yyfang' },
    { role: CTO, name: '秦放', id: 'qinf' },
    { role: 'CFO', name: '丁可', id: 'dingk' },
    { role: 'CPO', name: '邵飞', id: 'shaofei', note: '资产共三件' },
  ]],
  ['2011–2012', [
    { role: 'CEO', name: '顾一鸣', id: 'guym' },
    { role: 'COO', name: '吴倩', id: 'qianwu' },
    { role: CTO, name: '何思远', id: 'siyuanh' },
    { role: CTO, name: '秦放', id: 'qinf' },
    { role: 'CFO', name: '丁可', id: 'dingk' },
  ]],
  ['2010–2011', [
    { role: 'CEO', name: '顾一鸣', id: 'guym', note: '发起人' },
    { role: CTO, name: '何思远', id: 'siyuanh', note: '第一台服务器是从他宿舍搬来的' },
  ]],
]
