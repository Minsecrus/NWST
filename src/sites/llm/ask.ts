/** 大家怎么叫这几门课 */
export const COURSES = [
  { code: 'MATH1001.03', name: '数学分析 A1', teacher: '顾怀谨', re: /数分|数学分析|高数|微积分/ },
  { code: 'PHYS1001A.01', name: '力学 A', teacher: '秦越', re: /力学|物理/ },
  { code: 'CS1001A.02', name: '计算机程序设计 A', teacher: '魏承中', re: /程设|程序设计|C ?语言|c语言|上机/ },
  { code: 'CS1002A.01', name: '计算系统概论 A', teacher: '安知夏', re: /计概|计算系统|系统概论|\bics\b/i },
  { code: 'MARX1001.07', name: '思想道德与法治', teacher: '胡秀兰', re: /思修|思政|思想道德|法治/ },
  { code: 'ENGL1001.18', name: '大学英语（一）', teacher: '冯婧', re: /英语/ },
  { code: 'PE1001.26', name: '体育（一）', teacher: '仇大勇', re: /体育课|体育（一）|太极/ },
] as const
