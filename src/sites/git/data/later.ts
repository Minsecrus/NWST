/** 这一周里别人推的提交。时间到了才出现，接在当时的最新提交后面；要改的那段已经不在了就不推 */
export interface Later {
  at: string
  repo: string
  who: [name: string, id: string]
  message: string
  files: Record<string, string | [string, string][]>
}
export const LATER: Later[] = [
  {
    at: '2026-09-21 23:16', repo: 'huazimo/ics-notes', who: ['华子墨', 'huazimo'], message: '门电路。实验搭了一个 4 位加法器，搭到第三位才想起来可以复制',
    files: {
      'gates.md': '# 门电路\n\n与非门一种就够：\n\n```\nNOT A   = A NAND A\nA AND B = (A NAND B) NAND (A NAND B)\nA OR B  = (A NAND A) NAND (B NAND B)\n```\n\n全加器：S 是三个输入异或，进位是至少两个 1。\n\n减法器不用另外搭，把 B 的每一位过一个异或门，另一头接同一根线，这根线再接到最低位的进位。线是 0 就是加，是 1 就是减。\n\nLogisim 里选中一块电路按 Ctrl+D 是复制。\n',
      'README.md': [['- [lc3.md](lc3.md) LC-3 指令表\n', '- [gates.md](gates.md) 门电路和加法器\n- [lc3.md](lc3.md) LC-3 指令表\n']],
    },
  },
  {
    at: '2026-09-22 12:41', repo: 'jianghe/chi-shenme', who: ['江河', 'jianghe'], message: '鲜肉月饼，卖到周四',
    files: { 'canteen.txt': [['东区二楼 麻辣香锅 按斤\n', '东区二楼 鲜肉月饼 4.5\n东区二楼 麻辣香锅 按斤\n']] },
  },
  {
    at: '2026-09-23 01:47', repo: 'xuanyi/2048-tty', who: ['宣怡', 'xuanyi'], message: '死了以后说一声最大的数是多少',
    files: { '2048.c': [['    printf("最后 %d 分\\n", score);\n', '    c = 0;\n    for (int i = 0; i < 16; i++)\n        if (b[i / 4][i % 4] > c) c = b[i / 4][i % 4];\n    printf("最后 %d 分，最大的一块是 %d\\n", score, c);\n']] },
  },
  {
    at: '2026-09-23 22:36', repo: 'nwlug/wiki', who: ['简宁', 'jane'], message: 'bitlocker: 今晚小聚又来了一台，恢复密钥在他表哥的微软账户里',
    files: { 'bitlocker.md': [['1. 用微软账户登录 Windows，在账户页面里找到恢复密钥，**抄在纸上**。', '1. 用**自己的**微软账户登录 Windows，在账户页面里找到恢复密钥，**抄在纸上**。']] },
  },
  {
    at: '2026-09-24 09:38', repo: 'nwlug/mirrors-status', who: ['庄晓', 'zhuangx'], message: '补上 kernel、kali、fedora',
    files: { 'mirrors.conf': [['msys2           12\n', 'msys2           12\nkernel          24\nkali            24\nfedora          12\n']] },
  },
  {
    at: '2026-09-24 13:20', repo: 'huazimo/ics-notes', who: ['华子墨', 'huazimo'], message: '浮点作业交了，补一条感想',
    files: { 'bits.md': [['16777216.0f + 1 还是它自己。\n', '16777216.0f + 1 还是它自己。\n\n比较两个浮点数不要用 `==`，看差的绝对值够不够小。\n']] },
  },
]
