import type { Case } from './judge'
import { BITS, BTEST } from './papers'

export interface Problem {
  id: string
  /** 第几周的作业。实验 1 的在线测试记 0 */
  week: number
  title: string
  desc: string
  input: string
  output: string
  cases: Case[]
  /** 前几个测试点当样例 */
  shown: number
  pts: number
  /** 行末多空格算格式错误 */
  strict?: boolean
  starter: string
  /** 接在学生代码后面一起编译 */
  harness?: string
}

const pad = (n: number) => String(n).padStart(2, '0')
const hms = (n: number) => `${pad(Math.floor(n / 3600))}:${pad(Math.floor(n / 60) % 60)}:${pad(n % 60)}`
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0

function factor(n: number) {
  const out: string[] = []
  let m = n
  for (let p = 2; p * p <= m; p++) {
    let k = 0
    while (m % p === 0) (m /= p), k++
    if (k) out.push(k > 1 ? `${p}^${k}` : `${p}`)
  }
  if (m > 1) out.push(String(m))
  return `${n}=${out.join('*')}`
}
function collatz(n: number) {
  let [steps, top] = [0, n]
  for (let x = n; x !== 1; steps++) {
    x = x % 2 ? 3 * x + 1 : x / 2
    top = Math.max(top, x)
  }
  return `${steps} ${top}`
}
function calendar(y: number, m: number) {
  const days = [31, leap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]
  const first = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7
  const cells = [...Array(first).fill('  '), ...Array.from({ length: days }, (_, i) => String(i + 1).padStart(2))]
  const rows = ['Mo Tu We Th Fr Sa Su']
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7).join(' '))
  return rows.join('\n')
}
const each = <T,>(list: T[], f: (x: T) => [string, string]): Case[] => list.map((x) => { const [i, o] = f(x); return { in: i + '\n', out: o + '\n' } })

const HEAD = '#include <stdio.h>\n\nint main(void)\n{\n'
export const PROBLEMS: Problem[] = [
  {
    id: '1-1', week: 1, title: '时分秒', pts: 35, shown: 1,
    desc: '读入一个不超过 86399 的非负整数秒数，按“时:分:秒”输出，不足两位补零。',
    input: '一个整数。', output: '一行，形如 01:01:01。',
    cases: each([3661, 0, 59, 3600, 36000, 86399], (n) => [String(n), hms(n)]),
    starter: `${HEAD}    int s;\n\n    scanf("%d", &s);\n    \n    return 0;\n}\n`,
  },
  {
    id: '1-2', week: 1, title: '倒过来', pts: 35, shown: 1,
    desc: '读入一个三位正整数，输出各位颠倒后的数。输入 120，应当输出 21，不是 021。',
    input: '一个三位正整数。', output: '一个整数。',
    cases: each([120, 123, 100, 505, 980, 999], (n) => [String(n), String(Number([...String(n)].reverse().join('')))]),
    starter: `${HEAD}    int n;\n\n    scanf("%d", &n);\n    \n    return 0;\n}\n`,
  },
  {
    id: '2-1', week: 2, title: '闰年', pts: 20, shown: 2,
    desc: '读入年份，是闰年输出 yes，不是输出 no。只用一个 if。',
    input: '一个正整数，不超过 9999。', output: 'yes 或 no。',
    cases: each([2024, 2026, 1900, 2000, 2100, 4], (n) => [String(n), leap(n) ? 'yes' : 'no']),
    starter: `${HEAD}    int y;\n\n    scanf("%d", &y);\n    \n    return 0;\n}\n`,
  },
  {
    id: '2-2', week: 2, title: '三角形', pts: 40, shown: 2,
    desc: '读入三个正整数，判断能否构成三角形，能输出 yes，不能输出 no。',
    input: '三个正整数，每个不超过 2000000000，用空格隔开。', output: 'yes 或 no。',
    cases: ([['3 4 5', 'yes'], ['1 2 3', 'no'], ['1000000000 1000000000 1', 'yes'], ['2000000000 2000000000 2000000000', 'yes']] as const).map(([i, o]) => ({ in: i + '\n', out: o + '\n' })),
    starter: `${HEAD}    int a, b, c;\n\n    scanf("%d%d%d", &a, &b, &c);\n    \n    return 0;\n}\n`,
  },
  {
    id: '2-3', week: 2, title: '找零', pts: 20, shown: 1,
    desc: '读入商品价格和付款金额，单位是元，最多一位小数，输出该找几角。样例里 5 − 4.4 用 double 算出来乘 10 是多少，打印 20 位看看。',
    input: '两个数，价格在前，付款不小于价格，都不超过 10000。', output: '一个整数，单位是角。',
    cases: ([['4.4 5', 6], ['1.1 2', 9], ['0.3 1', 7], ['9.9 10', 1], ['20 20', 0], ['8.7 100', 913]] as const).map(([i, o]) => ({ in: i + '\n', out: o + '\n' })),
    starter: `${HEAD}    double price, paid;\n\n    scanf("%lf%lf", &price, &paid);\n    \n    return 0;\n}\n`,
  },
  {
    id: '2-4', week: 2, title: '位计数', pts: 20, shown: 1,
    desc: '读入一个 ⟦unsigned⟧，输出它的二进制里有多少个 1。不许把它转成字符串。',
    input: '一个不超过 4294967295 的非负整数。', output: '一个整数。',
    cases: ([[13, 3], [0, 0], [1, 1], [2147483648, 1], [4294967295, 32], [2863311530, 16]] as const).map(([i, o]) => ({ in: i + '\n', out: o + '\n' })),
    starter: `${HEAD}    unsigned n;\n\n    scanf("%u", &n);\n    \n    return 0;\n}\n`,
  },
  {
    id: '3-1', week: 3, title: '质因数分解', pts: 30, shown: 2,
    desc: '读入 n，把它写成质因数的乘积，质数从小到大，指数为 1 时不写。考虑 n 本身是大质数时你的程序要跑多久。',
    input: '一个整数 n，2 ≤ n ≤ 2000000000。', output: '一行，形如 360=2^3*3^2*5，中间没有空格。',
    cases: each([360, 7, 2, 1024, 999999, 1999073521, 2000000000, 1999999973], (n) => [String(n), factor(n)]),
    starter: `${HEAD}    int n;\n\n    scanf("%d", &n);\n    printf("%d=", n);\n    \n    printf("\\n");\n    return 0;\n}\n`,
  },
  {
    id: '3-2', week: 3, title: '3n+1', pts: 30, shown: 2,
    desc: '从 n 开始，偶数除以 2，奇数乘 3 加 1，直到变成 1。输出步数和途中最大的数。中间值会超过 int。',
    input: '一个整数 n，1 ≤ n ≤ 1000000。', output: '两个整数，步数和最大值，用一个空格隔开。',
    cases: each([6, 27, 1, 2, 97, 113383, 837799, 1000000], (n) => [String(n), collatz(n)]),
    starter: `${HEAD}    int n;\n\n    scanf("%d", &n);\n    \n    return 0;\n}\n`,
  },
  {
    id: '3-3', week: 3, title: '月历', pts: 30, shown: 1, strict: true,
    desc: '读入年和月，打印当月月历，周一在最左。第一行是星期，照样例抄；每个日期占两格，靠右，日期之间一个空格。行末不要有多余的空格。\n\n1900 年 1 月 1 日是周一。',
    input: '两个整数，年在 1900 到 2100 之间。', output: '月历。',
    cases: ([[2026, 9], [2026, 2], [2024, 2], [1900, 1], [2000, 2], [2027, 2], [2100, 2], [2026, 11]] as const).map(([y, m]) => ({ in: `${y} ${m}\n`, out: calendar(y, m) + '\n' })),
    starter: `${HEAD}    int y, m;\n\n    scanf("%d%d", &y, &m);\n    printf("Mo Tu We Th Fr Sa Su\\n");\n    \n    return 0;\n}\n`,
  },
  {
    id: '0-1', week: 0, title: '实验 1 bits.c', pts: 100, shown: 0,
    desc: '把写好的 bits.c 整个贴进来，会和 btest.c 一起编译运行。只看结果对不对，用了几个运算符由助教来数。',
    input: '没有输入。', output: 'btest 的输出。五个函数都对时只有一行。',
    cases: [{ in: '', out: '15 / 15\n' }], starter: BITS, harness: BTEST,
  },
]
export const problem = (id: string) => PROBLEMS.find((p) => p.id === id)

/** 开学前两周我交过的。只留每题最后几次 */
export interface Old {
  problem: string
  at: string
  v: '通过' | '答案错误' | '编译错误'
  score: number
  code: string
  log?: string
  /** 没过的点，和它当时的输出 */
  fail?: Record<number, string>
}
const old = (problem: string, at: string, v: Old['v'], score: number, code: string, more: Pick<Old, 'log' | 'fail'> = {}): Old => ({ problem, at, v, score, code: code.trimStart(), ...more })
const TRI = (s: string) => `
#include <stdio.h>

int main(void)
{
    int a, b, c;

    scanf("%d%d%d", &a, &b, &c);
    if (${s})
        printf("yes\\n");
    else
        printf("no\\n");
    return 0;
}
`
export const PAST: Old[] = [
  old('1-1', '2026-09-09 20:31', '编译错误', 0, `
#include <stdio.h>

int main(void)
{
    int s;

    scanf("%d", &s)
    printf("%02d:%02d:%02d\\n", s / 3600, s / 60 % 60, s % 60);
    return 0;
}
`, { log: 'main.c:7:20: error: expected ‘;’ before ‘printf’\n    scanf("%d", &s)\n                   ^' }),
  old('1-1', '2026-09-09 20:32', '通过', 35, `
#include <stdio.h>

int main(void)
{
    int s;

    scanf("%d", &s);
    printf("%02d:%02d:%02d\\n", s / 3600, s / 60 % 60, s % 60);
    return 0;
}
`),
  old('1-2', '2026-09-09 20:47', '通过', 35, `
#include <stdio.h>

int main(void)
{
    int n;

    scanf("%d", &n);
    printf("%d\\n", n % 10 * 100 + n / 10 % 10 * 10 + n / 100);
    return 0;
}
`),
  old('2-1', '2026-09-17 21:05', '通过', 20, `
#include <stdio.h>

int main(void)
{
    int y;

    scanf("%d", &y);
    if ((y % 4 == 0 && y % 100 != 0) || y % 400 == 0)
        printf("yes\\n");
    else
        printf("no\\n");
    return 0;
}
`),
  old('2-2', '2026-09-19 21:40', '答案错误', 30, TRI('a + b > c && a + c > b && b + c > a'), { fail: { 3: 'no\n' } }),
  old('2-2', '2026-09-19 22:16', '答案错误', 30, TRI('(long long)(a + b) > c && (long long)(a + c) > b && (long long)(b + c) > a'), { fail: { 3: 'no\n' } }),
  old('2-3', '2026-09-18 19:52', '通过', 20, `
#include <stdio.h>

int main(void)
{
    double price, paid;

    scanf("%lf%lf", &price, &paid);
    /* 差可能是 5.9999，加 0.5 再取整 */
    printf("%d\\n", (int)((paid - price) * 10 + 0.5));
    return 0;
}
`),
  old('2-4', '2026-09-18 20:20', '通过', 20, `
#include <stdio.h>

int main(void)
{
    unsigned n;
    int c = 0;

    scanf("%u", &n);
    while (n) {
        n &= n - 1;
        c++;
    }
    printf("%d\\n", c);
    return 0;
}
`),
]
