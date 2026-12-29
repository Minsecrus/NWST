import type { Question, Quiz } from './types'

const one = (pts: number, ask: string, opts: string[], key: string, why: string): Question => ({ kind: 'one', pts, ask, opts, key, why })
const many = (pts: number, ask: string, opts: string[], key: string, why: string): Question => ({ kind: 'many', pts, ask, opts, key, why })
const num = (pts: number, ask: string, key: string, why: string, unit?: string, tol = 0): Question => ({ kind: 'num', pts, ask, key, why, tol, ...(unit ? { unit } : {}) })

export const MATH_QUIZ: Quiz[] = [
  {
    item: 'quiz1', title: '小测 1：极限的定义',
    questions: [
      one(2, String.raw`“对任意 $\eps > 0$，存在 $N$，当 $n > N$ 时 $|a_n - a| < \eps$。” 把其中的 $\eps$ 换成 $2\eps$，得到的定义与原来`, ['等价', '更强', '更弱', '不能比较'], 'A', String.raw`$\eps$ 是任意的，$2\eps$ 也就取遍所有正数。`),
      one(2, String.raw`数列 $a_n = \frac{\sin n}{n}$`, ['发散，因为 sin n 不收敛', '收敛到 0', '收敛到 1', '有界但发散'], 'B', String.raw`$|a_n| \le 1/n$。收敛到 1 的是 $x \to 0$ 时的 $\sin x / x$，这里 $n$ 趋于无穷。`),
      one(2, '下列说法正确的是', ['有界数列必收敛', '收敛数列必有界', '发散数列必无界', '无界数列可能收敛'], 'B', '(−1) 的 n 次方有界而发散，排除 A 和 C。收敛必有界，所以无界必发散，排除 D。'),
      num(2, String.raw`要使 $|\frac{n}{n+1} - 1| < 0.01$ 对所有 $n > N$ 成立，最小的正整数 $N$ 是`, '99', String.raw`$\frac{1}{n+1} < 0.01$ 即 $n > 99$，所以 $N$ 取 99 就够。写 100 也能用，但不是最小。`),
      many(2, String.raw`设 $a_n \to a$。下面哪些一定成立？`, [String.raw`$|a_n| \to |a|$`, String.raw`$a_{2n} \to a$`, String.raw`$a_{n+1}/a_n \to 1$`, String.raw`$a_{n+1} - a_n \to 0$`], 'ABD', String.raw`C 在 $a = 0$ 时可以不对，例如 $a_n = 2^{-n}$，比值是 1/2。`),
    ],
    mine: ['A', 'B', 'B', '100', 'ABD'],
  },
  {
    item: 'quiz2', title: '小测 2：确界与单调有界',
    questions: [
      one(1, String.raw`集合 $E = \{ 1 - \frac{1}{n} : n = 1, 2, 3, \dots \}$ 的上确界`, ['是 1，且属于 E', '是 1，不属于 E', '不存在', '是 0'], 'B', String.raw`$1 - 1/n < 1$ 总成立，又能任意靠近 1。`),
      one(2, String.raw`$\beta = \sup E$ 的第二条是“对任意 $\eps > 0$，$E$ 中存在 $x > \beta - \eps$”。把“存在”改成“所有”，满足它的 $E$`, ['没有这样的集合', '只能是单点集', '只能是有限集', '和原来一样'], 'B', String.raw`$E$ 中所有元素都大于 $\beta - \eps$，对任意 $\eps$ 成立，就都不小于 $\beta$；又都不超过 $\beta$，所以只有 $\beta$ 一个。`),
      many(2, '下列数列中，能用单调有界定理判断收敛的有', [String.raw`$a_n = \frac{n}{n+1}$`, String.raw`$a_n = \frac{(-1)^n}{n}$`, String.raw`$a_n = \frac{2^n}{n!}$（从某项起）`, String.raw`$a_n = \sqrt{n+1} - \sqrt{n}$`], 'ACD', 'B 收敛，但不单调，这个定理用不上。C 从第二项起不增，前几项不影响收敛。'),
      num(2, String.raw`$x_1 = 1$，$x_{n+1} = \frac{1}{2}(x_n + \frac{9}{x_n})$，极限是`, '3', String.raw`从第二项起 $x_n \ge 3$ 且递减，取极限得 $x^2 = 9$，舍去负根。`),
      num(2, String.raw`$\lim (1 + \frac{1}{n})^{2n}$ 等于 e 的几次方？`, '2', String.raw`$(1 + 1/n)^{2n} = ((1 + 1/n)^n)^2 \to e^2$。`),
      one(1, String.raw`对 $x_1 = 1$，$x_{n+1} = 2x_n + 1$，两边取极限解得 $x = -1$。错在`, ['算错了，应为 1', '没有先证明极限存在', '递推式不能取极限', String.raw`$x_1$ 取得不对`], 'B', '取极限的前提是极限存在，而这个数列趋于无穷。'),
    ],
  },
]

export const PHYS_QUIZ: Quiz[] = [
  {
    item: 'quiz1', title: '小测 1：运动学',
    questions: [
      one(2, String.raw`质点做匀速圆周运动。下面哪个量为零？`, [String.raw`加速度的大小 $|\vec{a}|$`, String.raw`速率的变化率 $dv/dt$`, String.raw`速度的变化率 $d\vec{v}/dt$`, '法向加速度'], 'B', '速度方向一直在变，所以加速度不为零，指向圆心；快慢不变，所以速率的导数为零。'),
      num(2, String.raw`质点沿 $r = 2t$（米），$θ = 3t$（弧度）运动。$t = 1$ 秒时横向加速度 $a_θ$ 是多少？`, '12', String.raw`$a_θ = r\ddot{θ} + 2\dot{r}\dot{θ} = 0 + 2 \times 2 \times 3 = 12$。得 6 的，是漏了那个 2。`, 'm/s²'),
      num(2, String.raw`以 20 m/s、仰角 60° 斜抛，最高点的曲率半径是多少？$g$ 取 10 m/s²。`, '10', String.raw`最高点速率 $20 \cos 60° = 10$，$ρ = 100 / 10 = 10$ 米。`, 'm', 0.03),
      one(2, String.raw`岸上的人以恒定速率 $u$ 收绳，船在水面上靠岸。船速`, [String.raw`等于 $u$`, String.raw`等于 $u \cos θ$，越来越小`, String.raw`等于 $u / \cos θ$，越来越大`, '先大后小'], 'C', String.raw`沿绳方向的分量是 $u$，所以 $v \cos θ = u$。越靠岸，$θ$ 越大，船越快。`),
      many(2, String.raw`关于极坐标的单位矢量 $\vec{e}_r$、$\vec{e}_θ$，正确的有`, ['长度不变', '方向随质点位置改变', '对时间的导数一定为零', '两者始终垂直'], 'ABD', String.raw`方向在变，导数就不为零：$d\vec{e}_r/dt = \dot{θ} \vec{e}_θ$。`),
    ],
  },
]

export const PROG_QUIZ: Quiz[] = [
  {
    item: 'quiz1', title: '小测 1：类型与运算符',
    questions: [
      num(2, '⟦int x = 7 / 2 * 2;⟧ 执行后 x 是', '6', '7 / 2 先算，两边都是 int，得 3，再乘 2。'),
      num(1, '⟦-7 % 3⟧ 的值是', '-1', '除法向零截断，商是 −2，余数是 −7 − (−6) = −1。判断奇数写 x % 2 != 0，也是这个道理。'),
      one(2, '⟦unsigned n = 0; if (n - 1 >= 0) puts("A"); else puts("B");⟧ 输出', ['A', 'B', '什么都不输出', '编译不过'], 'A', 'n − 1 是无符号数，变成 4294967295，永远不小于 0。编译器开了 -Wextra 会提醒你。'),
      many(2, '下面哪些条件在 x 为 5 时成立？', ['⟦x = 0⟧', '⟦x & 1 == 1⟧', '⟦!(x < 5)⟧', '⟦1 < x < 3⟧'], 'BCD', 'A 是赋值，值为 0，假。B 读成 x & (1 == 1)，即 5 & 1，碰巧为真，但不是你想写的意思。D 读成 (1 < x) < 3，左边是 1，1 < 3，真。'),
      one(2, '要读入两个不超过 2000000000 的整数求和，正确的写法是', ['⟦int a, b; long long s = a + b;⟧', '⟦int a, b; long long s = (long long)(a + b);⟧', '⟦int a, b; long long s = (long long)a + b;⟧', '⟦int a, b; int s = a + b;⟧'], 'C', '加法在哪种类型里做，看两个加数。A、B 都是先在 int 里加完、溢出完，再转。'),
      one(1, '⟦if (n != 0 && sum / n > 60)⟧ 把两个条件调换位置，n 为 0 时', ['结果一样', '程序崩溃', '条件为真', '编译报错'], 'B', '调换以后先算 sum / n，除以零。短路求值靠的就是次序。'),
    ],
  },
]

export const ICS_QUIZ: Quiz[] = [
  {
    item: 'quiz1', title: '小测 1：补码',
    questions: [
      num(2, '8 位补码 1000 0101 表示的数是', '-123', '−128 + 4 + 1。'),
      one(2, '8 位补码相加，下面哪一个发生溢出？', ['100 + (−100)', '−1 + (−1)', '64 + 64', '−64 + (−64)'], 'C', '64 + 64 = 128，超过 127。−64 + (−64) = −128，恰好放得下。'),
      num(2, '把 8 位的 1111 0110 符号扩展到 16 位，值是', '-10', '符号扩展不改变值。'),
      one(2, '判断无符号加法 a + b 溢出，可以看', ['最高位的进位', '结果的最高位', '两个加数的最高位是否相同', '结果是否为 0'], 'A', '进位对无符号数才是溢出，对有符号数不是。'),
      many(2, 'x 是 32 位 int，下面哪些对所有 x 都成立？', ['⟦~x + 1 == -x⟧', '⟦(x >> 1) << 1 == x⟧', '⟦(x & -x) == 0 || (x & -x) & x⟧', '⟦(x ^ x) == 0⟧'], 'ACD', 'B 会丢掉最低位，x 为奇数时不成立。'),
    ],
    mine: ['-123', 'C', '-10', 'A', 'AD'],
  },
  {
    item: 'quiz2', title: '小测 2：浮点数',
    questions: [
      num(2, '单精度浮点数的阶码是 1000 0010（二进制），尾数全 0，符号 0。它的值是', '8', '阶码 130，指数 130 − 127 = 3，值为 2 的 3 次方。'),
      one(2, '下面哪个数能被单精度浮点数精确表示？', ['0.1', '0.3', '0.375', '1/3'], 'C', '0.375 = 0.011（二进制）。其余三个都是无限循环小数。'),
      num(2, '不能被 float 精确表示的最小正整数是 2 的 24 次方加几？', '1', '16777217。有效数字连隐藏的 1 共 24 位，它需要 25 位。'),
      one(1, '⟦float x = 1e8f; x = x + 1.0f;⟧ 之后 x', ['大了 1', '大了 8', '不变', '变成无穷'], 'C', '1e8 附近相邻两个 float 相差 8，加 1 不到半个刻度，舍回原处。'),
      many(2, '关于 NaN，正确的有', ['⟦0.0 / 0.0⟧ 得到 NaN', 'NaN 等于它自己', '阶码全 1、尾数非零', 'NaN 小于任何数'], 'AC', 'NaN 和任何数比较都为假，包括自己，所以 x != x 能用来检查。'),
      one(1, '把一百万个大小悬殊的正 float 加起来，哪种次序误差较小？', ['从大到小', '从小到大', '都一样', '取决于编译器'], 'B', '小的先加，攒大了再碰大的，不容易被舍掉。'),
    ],
  },
]

/** 自动判分。数字题按相对误差，多选少选、错选都不给分 */
export function right(q: Question, pick: string): boolean {
  const p = pick.trim().replace(/[−–]/g, '-')
  if (q.kind !== 'num') return p === q.key
  const v = Number(p)
  if (!p || Number.isNaN(v)) return false
  const k = Number(q.key)
  return Math.abs(v - k) <= Math.abs(k) * (q.tol ?? 0) + 1e-9
}
export const total = (z: Quiz) => z.questions.reduce((n, q) => n + q.pts, 0)
export const points = (z: Quiz, picks: string[]) => z.questions.reduce((n, q, i) => n + (right(q, picks[i] ?? '') ? q.pts : 0), 0)
