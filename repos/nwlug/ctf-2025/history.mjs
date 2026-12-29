import { BIRAN, SHIYU, ZHUANGX } from '../../people.mjs'

export default (r) => {
  r.desc('2025 信息安全赛的题目和题解')

  r.commit(SHIYU, '2025-11-08 14:20:16', '题目', { 'README.md': true, 'warmup.txt': true, 'access.log': true, 'deleted.md': true, 'writeup.md': '# 题解\n\n周三小聚讲完再放。\n' })
  r.commit(BIRAN, '2025-11-12 22:41:09', '题解', { 'writeup.md': true })
  r.commit(ZHUANGX, '2025-11-13 09:55:47', 'writeup: 第二题的命令少切了一刀', { 'writeup.md': [['cut -d/ -f4 | cut -d\' \' -f1\n```', 'cut -d/ -f4 | cut -d\' \' -f1 | tr -d \'\\n\'\n```']] })
}
