import { CUIYI, SHIYU, WJX } from '../../people.mjs'
import { back } from '../../old.mjs'

const old = back(import.meta.url)

export default (r) => {
  r.desc('协会的服务出了问题，在这里说')

  r.commit(WJX, '2017-10-22 16:12:30', '建立问题反馈渠道\n\n此前的反馈分散在群、邮件与口头，无法跟踪。', { 'README.md': '# 问题反馈\n\n请在“议题”中提交。每个问题一个议题，处理后关闭。\n\n请写明：时间、地点、现象、已尝试的方法。\n' })
  r.commit(CUIYI, '2024-09-08 01:20:09', '写上谁管什么', { 'README.md': old('README.md', ['| CourseGit、Freeshell | 宋时雨 shiyu |\n| 镜像站 | 庄晓 zhuangx |\n| 工具箱、主页 | 宋时雨 shiyu |\n| Linux 101、周三小聚 | 毕然 biran |\n| 活动室钥匙 | 简宁 jane |', '| 所有服务 | 崔屹 cuiyi |'], ['先看[状态页](lug.nwst.edu.cn/status)。', '先问问室友。']) })
  r.commit(SHIYU, '2025-09-14 18:33:51', '今年终于不是一个人管所有东西了', { 'README.md': true })
}
