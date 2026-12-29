import { PLAYER } from '@/kernel/facts'

/** 玩家在各系统里的身份。各站都从这里取 */
export const ME = {
  ...PLAYER,
  /** 邮箱前缀，也是茶馆、Freeshell、CourseGit 的用户名 */
  user: 'xz_lu',
  mail: 'xz_lu@mail.nwst.edu.cn',
  college: '计算机学院',
  major: '计算机科学与技术',
  class: '计算机 2602 班',
  grade: 2026,
  dorm: '东区 9 号楼 412',
  counselor: '方晓岚',
  secretary: '钱玉琴',
} as const
