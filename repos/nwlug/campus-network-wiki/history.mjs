import { AZHE, CY, HANMO, MOMO, RUOSHUI, SHIYU, TANGERINE, WJX, ZHILUO, ZHUANGX } from '../../people.mjs'

export default (r) => {
  r.desc('校园网折腾笔记')

  r.commit(ZHILUO, '2013-04-06 16:20:05', '1. 建仓库 2. 写第一篇', {
    'README.md': '# 校园网折腾笔记\n\n给愿意自己动手的人。只想连上网的，去问宿舍里最懂的那个。\n\n- [linux-wifi.md](linux-wifi.md) 不用图形界面连 WiFi\n\n写错了直接改，改完推上来，不用问。\n',
    'linux-wifi.md': true,
  })
  r.commit(CY, '2014-03-22 23:14:39', '排查顺序', {
    'diagnose.md': true,
    'README.md': [['连 WiFi\n', '连 WiFi\n- [diagnose.md](diagnose.md) 网不通，一步一步查\n']],
  })
  r.commit(CY, '2014-10-18 19:02:11', 'diagnose: 加一条，先看自己站在哪\n\n中区基本没有信号，不是你的电脑坏了。', {
    'diagnose.md': [['169.254 开头等于没有。', '169.254 开头等于没有。\n\n人在中区的话先走出中区。那边室外就三个 AP，草地中间一格信号都没有，不是你的电脑坏了。']],
  })
  r.commit(HANMO, '2015-10-17 20:33:48', '加一篇 OpenWrt！', {
    'openwrt.md': true,
    'README.md': [['一步一步查\n', '一步一步查\n- [openwrt.md](openwrt.md) 宿舍路由器刷机\n']],
  })
  r.commit(TANGERINE, '2017-03-11 01:25:16', '有人又扫网段了 写一篇', {
    'etiquette.md': true,
    'README.md': [['宿舍路由器刷机\n', '宿舍路由器刷机\n- [etiquette.md](etiquette.md) 扫网段之前\n']],
  })
  r.commit(WJX, '2017-05-20 17:44:02', '新增端口封禁情况表', {
    'ports.md': true,
    'README.md': [['扫网段之前\n', '扫网段之前\n- [ports.md](ports.md) 哪些端口是不通的\n']],
  })
  r.commit(RUOSHUI, '2018-10-04 00:09:57', 'ports: 楼栈是什么，楼栋', {
    'ports.md': [['跨楼栈共享文件', '跨楼栋共享文件']],
  })
  r.commit(RUOSHUI, '2019-04-20 22:36:41', 'IPv6', {
    'ipv6.md': true,
    'README.md': [['哪些端口是不通的\n', '哪些端口是不通的\n- [ipv6.md](ipv6.md) 有，而且不用配置\n']],
  })
  r.commit(MOMO, '2021-12-02 20:18:33', '把大家收到的钓鱼域名攒一攒', { 'phishing.txt': true })
  r.commit(AZHE, '2022-09-17 13:20:04', 'phishing: 增加 2 条', {
    'phishing.txt': [['宿舍安全问卷\n', '宿舍安全问卷\nnwst.edu.cn.sso-verify.cc        2022-09-05  新生信息补录\nlib-nwst.cn                      2022-09-16  图书超期罚款\n']],
  })
  r.commit(ZHUANGX, '2025-09-07 11:52:20', 'linux-wifi: 补上证书校验', {
    'linux-wifi.md': [['    phase2="auth=MSCHAPV2"\n', '    phase2="auth=MSCHAPV2"\n    ca_cert="/etc/ssl/certs/ca-certificates.crt"\n    domain_suffix_match="nwst.edu.cn"\n'], ['密码是明文写在这个文件里的，所以：', '最后两行不要省。省了也能连上，但是任何一个同名热点都能拿走你的密码。\n\n密码是明文写在这个文件里的，所以：']],
  })
  r.commit(ZHUANGX, '2025-09-07 12:10:46', 'openwrt: 新版本用 device 段，ifname 已废弃', {
    'openwrt.md': [["config interface 'lan'\n\toption type 'bridge'\n\toption ifname 'eth0.1 eth0.2'\n\toption proto 'dhcp'", "config device\n\toption name 'br-lan'\n\toption type 'bridge'\n\tlist ports 'lan1'\n\tlist ports 'lan2'\n\tlist ports 'wan'\n\nconfig interface 'lan'\n\toption device 'br-lan'\n\toption proto 'dhcp'"]],
  })
  r.commit(SHIYU, '2026-09-16 22:07:18', 'phishing: 今年开学的三个\n\n第一个做得很像，差点就信了。', {
    'phishing.txt': [['图书超期罚款\n', '图书超期罚款\njw-nwst.edu.kg                   2026-09-06  你的课表有异常，请重新登录\nnwst.edu.cn.xuanke-help.top      2026-09-10  补退选加速\nmail-nwst.com                    2026-09-15  邮箱迁移\n']],
  })
}
