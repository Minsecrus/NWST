import type { ComponentType } from 'react'
import { lazily } from '@/kernel/load'

/** 域名 → 站点组件。每个站点一个文件夹，默认导出组件，用 useSite() 取路径。 */
export const SITES: Record<string, ComponentType> = {
  'jw.nwst.edu.cn': lazily(() => import('./jw')),
  'nic.nwst.edu.cn': lazily(() => import('./nic')),
  'campus.nwst.edu.cn': lazily(() => import('./campus')),
  'lib.nwst.edu.cn': lazily(() => import('./lib')),
  'teahouse.nwst.edu.cn': lazily(() => import('./teahouse')),
  'rate.nwst.edu.cn': lazily(() => import('./rate')),
  'learn.nwst.edu.cn': lazily(() => import('./learn')),
  'next.108.nwst.edu.cn': lazily(() => import('./hpc')),
  'llm.nwst.edu.cn': lazily(() => import('./llm')),
  'lug.nwst.edu.cn': lazily(() => import('./lug')),
  'mirrors.lug.nwst.edu.cn': lazily(() => import('./mirrors')),
  'tools.lug.nwst.edu.cn': lazily(() => import('./tools')),
  'git.lug.nwst.edu.cn': lazily(() => import('./git')),
  'shell.lug.nwst.edu.cn': lazily(() => import('./freeshell')),
  'www.nwst.edu.cn': lazily(() => import('./www')),
  '4102.nwst.edu.cn': lazily(() => import('./teapot')),
  'mail.nwst.edu.cn': lazily(() => import('./mail')),
  'so.nwst.edu.cn': lazily(() => import('./so')),
  'nwst-mail.com': lazily(() => import('./mail/drill')),
  '课后': lazily(() => import('./after')),
  '历史记录': lazily(() => import('@/shell/pages').then((m) => ({ default: m.History }))),
  '下载内容': lazily(() => import('@/shell/pages').then((m) => ({ default: m.Downloads }))),
  '设置': lazily(() => import('@/shell/pages').then((m) => ({ default: m.Settings }))),
  '书签': lazily(() => import('@/shell/pages').then((m) => ({ default: m.Marks }))),
}

export const BOOKMARKS: [string, string][] = [
  ['学校主页', 'www.nwst.edu.cn'],
  ['教务系统', 'jw.nwst.edu.cn/timetable'],
  ['蓝鲸教学网', 'learn.nwst.edu.cn'],
  ['邮箱', 'mail.nwst.edu.cn'],
  ['南梧茶馆', 'teahouse.nwst.edu.cn'],
  ['评课驿站', 'rate.nwst.edu.cn'],
  ['开物社', 'lug.nwst.edu.cn'],
  ['一〇八算力', 'next.108.nwst.edu.cn'],
  ['网信中心', 'nic.nwst.edu.cn'],
  ['数字校园', 'campus.nwst.edu.cn'],
  ['图书馆', 'lib.nwst.edu.cn'],
  ['南梧大模型', 'llm.nwst.edu.cn'],
]
