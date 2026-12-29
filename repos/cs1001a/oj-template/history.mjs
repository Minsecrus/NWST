import { RUOSHUI, people as p } from '../../people.mjs'

const GUHUA = p('顾华清', 'guhq')
const LUOXI = p('骆熹', 'luoxi')
const TANGWAN = p('汤皖', 'tangwan')

export default (r) => {
  r.desc('计算机程序设计 A 的 OJ 作业模板')

  r.commit(RUOSHUI, '2018-10-10 22:18:06', '模板和本地测试脚本\n\n这周收到 31 封邮件问为什么本地对了交上去是错的。没有一封附了代码。', {
    'README.md': true,
    'main.c': true,
    'run.sh': true,
    'data/1.in': true,
    'data/1.out': true,
    '.gitignore': 'main\n*.exe\ndata/bug.in\n',
  })
  r.commit(RUOSHUI, '2018-10-11 08:40:52', 'run.sh: 路径里有空格也能跑\n\n有人的文件夹叫“程设 作业 新 最终”。', {
    'run.sh': [['diff <(./main < $in) $out', 'diff <(./main < "$in") "$out"']],
  })
  r.commit(RUOSHUI, '2018-11-25 23:55:19', 'README: 本地对了，交上去错', {
    'README.md': [['| Compile Error | 没编译过 | 从第一条错误看起，不要从最后一条 |\n', '| Compile Error | 没编译过 | 从第一条错误看起，不要从最后一条 |\n\n## 本地对了，交上去错\n\n按下面的顺序查，十次有九次在前三条。\n\n1. 变量没有初始化。你电脑上那块内存碰巧是 0，评测机上不是。\n2. 数组开小了。题目说 n 不超过 1000，就开 1010。\n3. `int` 放不下。两个十亿相加已经接近上限，相乘一定溢出，用 `long long`。\n4. 只测了样例。样例是让你看懂格式的，不是用来证明你对的。\n']],
  })
  r.commit(GUHUA, '2020-03-05 14:12:37', '网课期间在 Windows 上做的同学看这里', {
    'README.md': [['## 返回结果是什么意思', 'Windows 上没有 `bash`，装 Git for Windows，用它带的 Git Bash 来跑 `run.sh`。\n\n## 返回结果是什么意思']],
    'run.sh': [['diff <(', 'diff --strip-trailing-cr <(']],
  })
  r.commit(LUOXI, '2021-11-14 19:26:43', '加一个对拍脚本', {
    'gen.py': true,
    'README.md': [['## 返回结果是什么意思', '样例都对还是 WA，用 `gen.py` 随机造数据，和一份最笨但是一定对的写法对着跑。\n\n## 返回结果是什么意思']],
  })
  r.commit(LUOXI, '2021-11-21 20:03:10', 'gen.py: 程序跑超时了也算不一样', {
    'gen.py': [
      ['    return subprocess.run([prog], input=text, capture_output=True, text=True, timeout=2).stdout.split()', '    try:\n        return subprocess.run([prog], input=text, capture_output=True, text=True, timeout=2).stdout.split()\n    except subprocess.TimeoutExpired:\n        return ["超时"]'],
    ],
  })
  r.commit(TANGWAN, '2023-10-08 16:31:28', 'run.sh: 没编译就先编译', {
    'run.sh': [['ok=0\n', 'if [ main.c -nt main ]; then\n    gcc -O2 -Wall -o main main.c -lm || exit 1\nfi\n\nok=0\n']],
    'README.md': [['```\ngcc -O2 -Wall -o main main.c -lm\n./run.sh\n```', '```\n./run.sh\n```'], ['`run.sh` 会把', '`run.sh` 会先编译 `main.c`，再把']],
  })
  r.commit(TANGWAN, '2024-10-13 21:47:50', 'main.c: 删掉没用到的头文件', { 'main.c': [['#include <stdlib.h>\n#include <string.h>\n#include <math.h>\n', '']] })
  r.commit(TANGWAN, '2025-09-21 11:09:34', 'README: 关于让 AI 写作业\n\n老师让加的，措辞是我的。', {
    'README.md': [['## 本地对了，交上去错', '## 让大模型写\n\n平时作业不查，期末上机考试在机房，不联网，三个小时四道题。自己算。\n\n拿它问报错是什么意思、让它挑你代码的毛病，都很好用。它说“这段代码没有问题”的时候，还是要自己跑一遍 `run.sh`。\n\n## 本地对了，交上去错']],
  })
}
