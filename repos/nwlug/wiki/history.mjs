import { AZHE, BIRAN, CUIYI, MOMO, PANKE, RUOSHUI, SHIYU, YE10, people as p } from '../../people.mjs'
import { back } from '../../old.mjs'
import { MENGF, TANKX } from '../../students.mjs'

const JANE = p('简宁', 'jane')
const old = back(import.meta.url)

const FLAT = '三教分三座，写成 `3A`、`3B`、`3C` 加三位房号。地不平，从 A 座一楼穿过去就到了 B 座二楼，所以先认准门口的字母，再上楼。第一次去提前十分钟。'
const PRIVATE = '\n开着“私有 WiFi 地址”会让每台手机隔一阵子就变成一台新设备，超过五台就连不上了。对 NWST-WLAN 把它关掉。\n'
const CERT = '，域填 `nwst.edu.cn`。不要选“不验证”，选了以后随便谁架一个同名热点，你的手机都会把密码递过去。'
const NM = `- Linux：NetworkManager 里照 Android 的填法。

\`\`\`
nmcli con add type wifi con-name nwst ssid NWST-WLAN \\
  wifi-sec.key-mgmt wpa-eap 802-1x.eap peap \\
  802-1x.phase2-auth mschapv2 802-1x.identity 你的学号 \\
  802-1x.system-ca-certs yes 802-1x.domain-suffix-match nwst.edu.cn
\`\`\`
`

export default (r) => {
  r.desc('协会 Wiki 的源文件，欢迎改')

  r.commit(RUOSHUI, '2018-08-19 23:26:51', '把主页上的避坑指南搬过来\n\n以前改一个错字要登服务器，于是五年没有人改过错字。', {
    'wifi.md': old('wifi.md', [PRIVATE, ''], [CERT, '，域不用填。'], [NM, '- Linux：你会的。\n']),
    'dorm.md': old('dorm.md', ['，去年是在凌晨一点。', '。'], ['\n讲究一点的做法是把路由器改成 AP 模式，这样宿舍里的设备直接拿学校的地址，打印机和联机游戏都省事。\n', '']),
    'repair.md': old('repair.md', ['现代教育技术中心', '现教中心']),
    'README.md': '# 协会 Wiki\n\n主页上 Wiki 的源文件。写错了直接改。\n\n目录的顺序写在 `order.txt` 里。\n',
    'order.txt': 'wifi\ndorm\nrepair\n',
  })
  r.commit(RUOSHUI, '2018-09-02 00:14:29', '课号改版了，写一篇怎么读', {
    'codes.md': old('codes.md', ['`PB26110001`', '`PB18110001`'], ['26 是入学年份', '18 是入学年份'], [FLAT, '三教分三栋，写成 `3A`、`3B`、`3C` 加三位房号，第一次去提前十分钟。']),
    'order.txt': [['repair\n', 'repair\ncodes\n']],
  })
  r.commit(RUOSHUI, '2019-08-25 21:09:13', 'mail: 想好再填', {
    'mail.md': old('mail.md', ['**只能改一次**', '**改不了**'], ['改了以后旧地址马上失效，用它注册过的地方要一个一个去换。', '']),
    'order.txt': [['repair\n', 'repair\nmail\n']],
  })
  r.commit(PANKE, '2020-02-16 10:42:38', '大家在家里上课，写一篇 VPN\n\n有不清楚的地方请直接在这里提。', {
    'vpn.md': old('vpn.md', ['\n在校内连着 VPN 会绕一圈再回来，变慢是正常的，关掉就好。\n', '']),
    'order.txt': [['dorm\n', 'dorm\nvpn\n']],
  })
  r.commit(PANKE, '2020-09-06 16:20:55', 'vpn: 返校了，在校内要关掉', { 'vpn.md': true })
  r.commit(MOMO, '2021-09-15 01:03:20', 'phishing: 今天有三个人把密码给出去了，写！', {
    'phishing.md': old('phishing.md', ['，协会里也有人中过，还是当过 CTO 的。', '。'], ['小锁图标只说明连接是加密的，不说明对面是谁。骗子也有证书，免费的，三个月一换，和我们用的是同一家。\n\n', '']),
    'order.txt': [['vpn\n', 'vpn\nphishing\n']],
  })
  r.commit(MOMO, '2021-12-01 19:37:44', 'phishing: 我也中过，写进去。不丢人', {
    'phishing.md': [['不丢人。', '不丢人，协会里也有人中过，还是当过 CTO 的。'], ['常见的由头：', '小锁图标只说明连接是加密的，不说明对面是谁。骗子也有证书，免费的，三个月一换，和我们用的是同一家。\n\n常见的由头：']],
  })
  r.commit(AZHE, '2022-09-24 13:15:07', 'mirrors: apt、pip、npm 换源', { 'mirrors.md': true, 'order.txt': [['phishing\n', 'phishing\nmirrors\n']] })
  r.commit(YE10, '2023-09-10 22:58:31', 'wifi: 手机会换地址\n\n每隔一阵子就变成一个陌生人。', { 'wifi.md': [['这一条每年九月要回答两百遍。\n', '这一条每年九月要回答两百遍。\n' + PRIVATE]] })
  r.branch('nmcli')
  r.commit(MENGF, '2024-10-13 15:06:18', 'wifi: Linux 用 nmcli 一条命令就够了', { 'wifi.md': [['- Linux：你会的。\n', NM]] })
  r.on('main')
  r.merge(CUIYI, '2024-10-13 23:51:42', 'Merge pull request #6 from mengfan/nmcli\n\nwifi: Linux 用 nmcli 一条命令就够了', 'nmcli')
  r.commit(CUIYI, '2025-02-23 00:47:12', 'fix: wifi 证书要写域\n\nedge case: 不写域等于没校验。', { 'wifi.md': [['，域不用填。', CERT]] })
  r.commit(SHIYU, '2025-09-08 01:32:40', 'dorm: 昨天凌晨一点又有人插反了\n\n整个 9 号楼三层。他自己是最后一个发现的。', {
    'dorm.md': true,
  })
  r.commit(SHIYU, '2025-09-21 20:16:33', 'coursegit: 怎么提第一个合并请求', {
    'coursegit.md': old('coursegit.md', ['4. 等。对方会回话，要么合进去，要么说哪里还要改。要改的话，回到你那一份里接着改，请求会自己更新。', '4. 等。']),
    'order.txt': [['repair\n', 'repair\ncoursegit\n']],
    'README.md': true,
  })
  r.commit(SHIYU, '2025-09-23 22:52:11', 'codes: 三教是地不平，不是楼层多', { 'codes.md': [['三教分三栋，写成 `3A`、`3B`、`3C` 加三位房号，第一次去提前十分钟。', FLAT]] })
  r.branch('order')
  r.commit(TANKX, '2026-09-14 12:22:05', 'coursegit: 第 4 步写细一点，我第一次提的时候在那里等了三天', { 'coursegit.md': true })
  r.on('main')
  r.merge(SHIYU, '2026-09-14 19:40:26', 'Merge pull request #9 from tankx/order\n\ncoursegit: 第 4 步写细一点', 'order')
  r.commit(SHIYU, '2026-09-18 23:20:47', 'mail: 网信中心说前缀现在可以改一次了\n\n顺手把 repair 里的简称写全，新生不知道现教中心是什么。', { 'mail.md': true, 'repair.md': true, 'codes.md': true })
  r.commit(JANE, '2026-09-19 21:05:16', '装双系统之前。今天两台卡在 BitLocker，再写一遍', { 'bitlocker.md': true, 'order.txt': true })
}
