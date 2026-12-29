import { back } from '../../old.mjs'
import { QILE, ZHOUY, people as p } from '../../people.mjs'

const LUOXI = p('骆熹', 'luoxi')
const old = back(import.meta.url)

export default (r) => {
  r.desc('批 ICS 作业时写的 LC-3 小工具')

  r.commit(QILE, '2015-11-08 20:33:47', '反汇编\n\n有同学交上来一份 .hex，没有注释，问他哪里错了。我也想知道。', {
    'dis.c': old(
      'dis.c',
      ['./dis prog.hex\n * 格式和 lab2 的模拟器一样：第一行是起始地址，后面每行一个 16 位的十六进制数，分号后面是注释 */', './dis prog.hex，每行一个 16 位的十六进制数，分号后面是注释 */'],
      ['int pc = -1;', 'int pc = 0x3000;'],
      ['        if (pc < 0) {\n            pc = w;\n            continue;\n        }\n', ''],
      ['    case 12: b == 7 ? printf("RET") : printf("JMP R%d", b); break;', '    case 12: printf("JMP R%d", b); break;'],
    ),
    'README.md': '# LC-3 小工具\n\n```\ngcc -o dis dis.c\n./dis prog.hex\n```\n\n把 .hex 还原成汇编。只认指令，不认数据，字符串会被当成一串奇怪的 BR。\n',
    '.gitignore': 'dis\n',
  })
  r.commit(QILE, '2015-11-08 21:10:26', '第一行是起始地址，不是指令\n\n格式还是我们自己定的。', {
    'dis.c': [['./dis prog.hex，每行一个 16 位的十六进制数，分号后面是注释 */', './dis prog.hex\n * 格式和 lab2 的模拟器一样：第一行是起始地址，后面每行一个 16 位的十六进制数，分号后面是注释 */'], ['int pc = 0x3000;', 'int pc = -1;'], ['        if (end == line) continue;\n', '        if (end == line) continue;\n        if (pc < 0) {\n            pc = w;\n            continue;\n        }\n']],
  })
  r.commit(QILE, '2016-10-30 23:52:14', '批 lab2 的脚本\n\n今年 183 份，手工跑会死人。', {
    'grade.sh': true,
    'README.md': [['当成一串奇怪的 BR。\n', '当成一串奇怪的 BR。\n\n`grade.sh` 批 lab2 用，学生的目录结构见脚本开头。测试点不放在这里。\n']],
  })
  r.branch('ret')
  r.commit(ZHOUY, '2016-11-06 15:20:39', 'JMP R7 写成 RET', { 'dis.c': [['    case 12: printf("JMP R%d", b); break;', '    case 12: b == 7 ? printf("RET") : printf("JMP R%d", b); break;']] })
  r.on('main')
  r.merge(QILE, '2016-11-06 18:05:01', 'Merge pull request #1 from zhouyan/ret\n\nJMP R7 写成 RET', 'ret')
  r.commit(LUOXI, '2021-10-26 22:41:18', 'grade.sh: 有人的程序不会停，加 5 秒超时', {
    'grade.sh': [['        "$dir/sim" "$t" < /dev/null', '        timeout 5 "$dir/sim" "$t" < /dev/null'], ['# 起一个 result.txt', '# 生成 result.txt']],
  })
}
