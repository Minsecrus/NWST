import { CUIYI, HANMO, MOMO, PANKE, SHIYU, TANGERINE, ZHILUO } from '../../people.mjs'

export default (r) => {
  r.desc('Freeshell 的登录提示')

  r.commit(ZHILUO, '2013-03-16 21:30:28', '1. motd', { motd: true, 'README.md': true })
  r.commit(ZHILUO, '2013-03-20 12:11:40', '4. 不接受“我帮室友问的”', { motd: [['带学生证。\n', '带学生证。\n4. 不接受“我帮室友问的”。\n']] })
  r.commit(HANMO, '2015-10-25 21:17:09', '每次登录随机说一句！', { 'tips.txt': true, '50-tip.sh': true, 'README.md': [['十分钟内生效。\n', '十分钟内生效。`tips.txt` 一行一句，登录时随机挑一句。\n']] })
  r.commit(TANGERINE, '2016-03-05 22:40:51', '挖矿的看第二条', { motd: [['不能挖矿，', '不能挖矿（会封号 已经封过一个了），']] })
  r.commit(PANKE, '2020-02-23 15:26:44', '活动室暂时没有人，忘记密码请发邮件\n\n不好意思，等返校以后改回来。', { motd: [['3. 忘记密码来活动室，带学生证。', '3. 忘记密码发邮件到 lug@nwst.edu.cn，附学生证照片。活动室暂时没有人。']] })
  r.commit(MOMO, '2021-09-12 20:52:15', '返校一年半了才想起来改回来……', { motd: [['3. 忘记密码发邮件到 lug@nwst.edu.cn，附学生证照片。活动室暂时没有人。', '3. 忘记密码来活动室，带学生证。']] })
  r.commit(CUIYI, '2025-02-16 23:35:02', 'feat: 配额 5G，快满了才提醒', {
    motd: [['配额 1G', '配额 5G']],
    '60-quota.sh': true,
  })
  r.commit(CUIYI, '2025-02-17 00:04:36', 'fix: 配额 5G，脚本里还是 1G', { '60-quota.sh': [['limit=$((1024 * 1024))', 'limit=$((5 * 1024 * 1024))']] })
  r.commit(SHIYU, '2026-09-20 17:20:43', '新生账号已批量开通，第三条改掉', {
    motd: [
      ['3. 忘记密码来活动室，带学生证。\n4. 不接受“我帮室友问的”。', '3. 用统一认证登录，没有单独的密码了。\n4. 弄坏了说一声，重置只要十秒。'],
    ],
  })
}
