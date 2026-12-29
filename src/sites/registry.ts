import { lazy, type ComponentType } from 'react'

/** 域名 → 站点组件。每个站点一个文件夹，默认导出组件，用 useSite() 取路径。 */
export const SITES: Record<string, ComponentType> = {
  'jw.nwst.edu.cn': lazy(() => import('./jw')),
  'nic.nwst.edu.cn': lazy(() => import('./nic')),
  'campus.nwst.edu.cn': lazy(() => import('./campus')),
  'lib.nwst.edu.cn': lazy(() => import('./lib')),
  'teahouse.nwst.edu.cn': lazy(() => import('./teahouse')),
  'rate.nwst.edu.cn': lazy(() => import('./rate')),
  'learn.nwst.edu.cn': lazy(() => import('./learn')),
  'next.108.nwst.edu.cn': lazy(() => import('./hpc')),
  'llm.nwst.edu.cn': lazy(() => import('./llm')),
  'lug.nwst.edu.cn': lazy(() => import('./lug')),
  'mirrors.lug.nwst.edu.cn': lazy(() => import('./mirrors')),
  'tools.lug.nwst.edu.cn': lazy(() => import('./tools')),
  'git.lug.nwst.edu.cn': lazy(() => import('./git')),
  'shell.lug.nwst.edu.cn': lazy(() => import('./freeshell')),
  'www.nwst.edu.cn': lazy(() => import('./www')),
  '4102.nwst.edu.cn': lazy(() => import('./teapot')),
  '课后': lazy(() => import('./after')),
}

export const BOOKMARKS: [string, string][] = [
  ['教务系统', 'jw.nwst.edu.cn/timetable'],
  ['蓝鲸教学网', 'learn.nwst.edu.cn'],
  ['南梧茶馆', 'teahouse.nwst.edu.cn'],
  ['评课驿站', 'rate.nwst.edu.cn'],
  ['开物社', 'lug.nwst.edu.cn'],
  ['一〇八算力', 'next.108.nwst.edu.cn'],
  ['网信中心', 'nic.nwst.edu.cn'],
  ['数字校园', 'campus.nwst.edu.cn'],
  ['图书馆', 'lib.nwst.edu.cn'],
  ['南梧大模型', 'llm.nwst.edu.cn'],
]
