import { readFileSync } from 'node:fs'
import { LAB } from '../../../src/kernel/facts.ts'
import { CY, HEMU, QILE, YAOY, ZHOUY } from '../../people.mjs'

const text = (f) => readFileSync(new URL('files/' + f, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const NOTES = text('ops-b4-notes.md').replace('@@OPSKEY@@', LAB.opsKey).replace('@@OLDSEED@@', LAB.oldSeed)
const LETTER = readFileSync(new URL('../../../src/data/override_letter.asc', import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const oldLeaf = /static char \*leaf\[\] = \{\n([\s\S]*?)    0\n/.exec(text('hello.c'))[1]

export default (r) => {
  r.desc('计算系统概论 A 实验讲义与 start code')

  r.commit(CY, '2014-09-09 21:47:12', 'init', { 'README.md': true, '.gitignore': '*.o\n*.exe\n*~\n' })
  r.commit(CY, '2014-09-10 23:58:40', 'lab1: 讲义', { 'lab1/README.md': true })
  r.commit(CY, '2014-09-11 22:15:03', 'lab1: start code', {
    'lab1/bits.c': true,
    'lab1/btest.c': true,
    'lab1/Makefile': true,
    '.gitignore': [['*~\n', '*~\nlab1/btest\n']],
  })
  r.commit(CY, '2014-09-13 14:20:55', '敲 make 看看环境装好没有\n\n第一次上机有一半时间在帮人装 gcc。', {
    'hello.c': true,
    Makefile: true,
    '.gitignore': [['*~\n', '*~\nhello\n']],
  })

  r.branch('typo')
  r.commit(HEMU, '2014-09-16 19:08:31', 'lab1: 补马 -> 补码，算数右移 -> 算术右移', {
    'lab1/README.md': [['用补马表示，右移是算数右移', '用补码表示，右移是算术右移']],
  })
  r.on('main')
  r.commit(CY, '2014-09-16 20:02:17', 'lab1: btest 在 32 位系统上判错 add_ok\n\n那边 long 也是 32 位，参考答案自己先溢出了。', {
    'lab1/btest.c': [['    long s = (long)x + y;', '    long long s = (long long)x + y;']],
  })
  r.merge(CY, '2014-09-16 22:40:10', 'Merge pull request #1 from hemu/typo\n\n讲义里的两个错别字', 'typo')

  r.commit(CY, '2014-10-08 22:31:26', 'lab2: LC-3 模拟器', {
    'lab2/README.md': true,
    'lab2/sim.c': true,
    'lab2/Makefile': true,
    'lab2/tests/count.hex': true,
    'lab2/tests/hello.hex': true,
    Makefile: [['LABS = lab1', 'LABS = lab1 lab2']],
    '.gitignore': [['lab1/btest\n', 'lab1/btest\nlab2/sim\n']],
  })
  r.commit(CY, '2014-10-08 22:49:02', 'lab2: 忘了 add lc3.h', { 'lab2/lc3.h': true })
  r.commit(CY, '2014-10-14 23:18:44', 'lab2: 写清楚 PC 是先加一再用的\n\n今晚答疑，七个人问的是同一个问题。', {
    'lab2/README.md': [
      ['所有的 offset 和 imm5 都是补码', '表里的 PC 都是**已经加过一**的 PC。取指令的同时 PC 就指向了下一条，等到算偏移的时候，它早就不是当前这条指令的地址了。\n\n所有的 offset 和 imm5 都是补码'],
    ],
  })
  r.branch('hello-hex')
  r.commit(YAOY, '2014-10-19 16:27:50', 'lab2: hello.hex 打印出来少一个 H', {
    'lab2/tests/hello.hex': [['E003    ; LEA R0, #3', 'E002    ; LEA R0, #2']],
  })
  r.on('main')
  r.merge(CY, '2014-10-19 21:12:08', 'Merge pull request #2 from yaoyuan/hello-hex\n\nhello.hex 的起始偏移差 1', 'hello-hex')
  r.commit(CY, '2014-10-27 01:12:33', 'lab2: count.hex 的 BR 跳错了一格\n\n跑不停的同学对不起，不是你们的问题。', {
    'lab2/tests/count.hex': [['03FC ', '03FD ']],
  })

  r.commit(CY, '2014-11-06 22:40:19', 'lab3: 先占个坑', { 'lab3/README.md': true })
  r.commit(CY, '2014-11-10 00:55:48', 'lab3: start code，讲义写了一半', {
    'lab3/README.md': r.from('lab3/README.2.md'),
    'lab3/asm.c': true,
    'lab3/Makefile': true,
    'lab3/tests/hello.asm': true,
    'lab3/tests/max.asm': true,
    Makefile: [['LABS = lab1 lab2', 'LABS = lab1 lab2 lab3']],
    '.gitignore': [['lab2/sim\n', 'lab2/sim\nlab3/asm\nlab3/a.hex\n']],
  })

  const handout = {
    'lab3/README.md': r.from('lab3/README.3.md'),
    'README.md': [['| lab3 | 汇编器 | 待定 |', '| lab3 | 汇编器 | 11 月 23 日 |']],
  }
  r.commit(CY, '2014-11-12 23:41:07', 'lab3: update handout', { ...handout, 'ops/b4-notes.md': NOTES })
  r.revert(CY, '2014-11-12 23:44:19')
  r.commit(CY, '2014-11-12 23:52:46', 'lab3: update handout (this time without my own stuff)', handout)
  r.commit(CY, '2014-11-13 00:06:21', 'gitignore', { '.gitignore': [['lab3/a.hex\n', 'lab3/a.hex\nops/\n']] })
  r.commit(CY, '2014-11-17 13:05:52', 'lab3: 截止推迟一周\n\n是我这边的事，周三的答疑也停一次。抱歉。', {
    'README.md': [['11 月 23 日', '11 月 30 日']],
    'lab3/README.md': [['截止：11 月 23 日。', '截止：11 月 30 日。']],
  })
  r.commit(CY, '2014-12-04 23:20:37', 'lab4: 子程序与栈', {
    'lab4/README.md': true,
    'lab4/hanoi.c': true,
    'lab4/hanoi.asm': true,
    'README.md': [['| lab4 | 子程序与栈 | 待定 |', '| lab4 | 子程序与栈 | 12 月 21 日 |']],
  })
  r.commit(CY, '2014-12-22 22:10:05', 'lab5: 键盘、屏幕和中断', {
    'lab5/README.md': true,
    'lab5/echo.asm': true,
    'lab5/kbd.c': r.from('lab5/kbd.0.c'),
    'README.md': [['中断 | 待定 |', '中断 | 1 月 11 日 |']],
  })
  r.commit(CY, '2014-12-23 00:31:29', 'lab5: kbd.c 退出时恢复终端\n\n不然退出以后敲什么都看不见，只能盲打 reset。', { 'lab5/kbd.c': true })
  r.tag('2014fall')

  r.commit(CY, '2015-03-08 15:42:11', 'lab1: float_half 补一个舍入的例子', {
    'lab1/bits.c': [[' *   f 是 NaN 时原样返回 uf。', ' *   例：float_half(0x3) = 0x2，1.5 向偶数舍入成 2\n *   f 是 NaN 时原样返回 uf。']],
  })
  r.commit(CY, '2015-08-30 20:11:34', '2015 秋：换日期，换教室', {
    'README.md': [
      ['2014 年秋季学期。', '2015 年秋季学期。'],
      ['9 月 28 日', '9 月 27 日'],
      ['11 月 2 日', '11 月 1 日'],
      ['11 月 30 日', '11 月 22 日'],
      ['12 月 21 日', '12 月 20 日'],
      ['1 月 11 日', '1 月 10 日'],
      ['周三、周日晚上 7 点，二教 2203。\n\n陈屿 cy_ops@mail.nwst.edu.cn', '周三晚上 7 点，二教 2107，找齐乐；周日晚上 7 点，同一间，找陈屿。\n\n陈屿 cy_ops@mail.nwst.edu.cn\n齐乐 qile@mail.nwst.edu.cn'],
    ],
    'lab3/README.md': [['截止：11 月 30 日。\n\n', '']],
    'lab4/README.md': [['截止：12 月 21 日。\n\n', '']],
    'lab5/README.md': [['截止：1 月 11 日。\n\n', '']],
  })
  r.commit(QILE, '2015-10-09 21:36:58', 'lab2: 空文件不要死循环\n\n有人把没写完的 .hex 喂进去，等了十分钟来问我为什么这么慢。', {
    'lab2/sim.c': [['    fclose(fp);\n}', '    fclose(fp);\n    if (addr < 0) {\n        fprintf(stderr, "%s: 里面什么都没有\\n", name);\n        exit(1);\n    }\n}']],
  })
  r.branch('jsrr')
  r.commit(ZHOUY, '2015-10-11 14:05:27', 'lab2: 第二种编码叫 JSRR', {
    'lab2/README.md': [['| JSR | `0100 1 PCoffset11` 或', '| JSR / JSRR | `0100 1 PCoffset11` 或']],
  })
  r.on('main')
  r.merge(QILE, '2015-10-11 20:48:15', 'Merge pull request #3 from zhouyan/jsrr\n\n指令表里漏了 JSRR 的名字', 'jsrr')
  r.commit(CY, '2015-11-15 23:09:40', 'lab3: 说清楚 .STRINGZ 里的转义', {
    'lab3/README.md': [
      ['| `.END` | 到此为止，后面的不看 |\n', '| `.END` | 到此为止，后面的不看 |\n\n`.STRINGZ` 里认三种转义：`\\n`、`\\\\`、`\\"`，每种在内存里都只占一个字。第一遍数地址的时候别把反斜杠也数进去。\n'],
    ],
  })
  r.commit(QILE, '2015-12-06 17:20:13', 'lab4: 报告第一题改成 n = 3\n\nn = 5 画出来贴不进一页纸。', {
    'lab4/README.md': [['1. n = 5 时栈最深的那一刻', '1. n = 3 时栈最深的那一刻']],
  })
  r.commit(CY, '2015-12-20 22:57:06', 'lab5: 中断改成选做\n\n期末了，放大家一马。做了的加分照给。', {
    'lab5/README.md': [
      ['## 第一部分 内存映射（70 分）', '## 第一部分 内存映射（100 分）'],
      ['## 第二部分 中断（30 分）', '## 第二部分 中断（选做，加 20 分）'],
    ],
  })
  r.tag('2015fall', CY, '2016-01-16 10:24:30', '2015 秋季学期用的版本')

  r.commit(CY, '2016-03-27 01:48:22', 'hello.c: 叶子画得像一点', {
    'hello.c': [[oldLeaf, text('leaf.2016.txt')]],
  })
  r.commit(CY, '2016-06-12 19:33:51', 'README: 以后由齐乐维护', {
    'README.md': [
      ['找齐乐；周日晚上 7 点，同一间，找陈屿。\n\n陈屿 cy_ops@mail.nwst.edu.cn\n齐乐 qile@mail.nwst.edu.cn', '找齐乐。\n\n齐乐 qile@mail.nwst.edu.cn\n\n---\n\n讲义从 2014 年写起，错的地方多半是我写错的，直接改，不用问我。6 月底以后我的校内邮箱就收不到信了。\n\n陈屿'],
    ],
  })

  r.branch('eof-4102')
  r.commit(CY, '2016-06-24 02:17:46', 'eof', { '.override_letter.asc': LETTER })
  r.tag('grad-20160624', CY, '2016-06-24 02:17:58', '离校')
  r.on('main')
}
