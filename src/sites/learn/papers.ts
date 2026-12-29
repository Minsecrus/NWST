import type { Paper } from './types'

// 四门主课的资料：能在线看，也能下载

const T = '```'

export const BITS = `/* bits.c - 实验 1
 *
 * 姓名：
 * 学号：
 *
 * 每个函数上方写明了允许用的运算符。不能用 if、循环、?:，
 * 不能调用别的函数，常数不超过 0xff。
 */

/* low_bit - 只留下 x 最低的那个 1，其余清零。low_bit(12) = 4，low_bit(0) = 0
 *   允许：~ & +        上限：3
 */
int low_bit(int x)
{
    return 2;
}

/* sign_extend - 把 x 的低 n 位看成补码数，扩展到 32 位，1 <= n <= 32
 *   sign_extend(0x1f, 5) = -1，sign_extend(0x0f, 5) = 15
 *   允许：~ + << >>    上限：6
 */
int sign_extend(int x, int n)
{
    return 2;
}

/* is_pow2 - x 是 2 的幂时返回 1，否则返回 0。x 为 0 或负数时返回 0
 *   允许：! ~ & + >> |  上限：12
 */
int is_pow2(int x)
{
    return 2;
}

/* add_ok - x + y 不溢出时返回 1，溢出时返回 0
 *   允许：! ~ & ^ + >>  上限：16
 */
int add_ok(int x, int y)
{
    return 2;
}

/* bit_count - x 的二进制里 1 的个数。bit_count(5) = 2，bit_count(-1) = 32
 *   允许：~ & + << >> |  上限：40
 */
int bit_count(int x)
{
    return 2;
}
`

export const BTEST = `/* btest.c - 检查 bits.c 的结果。gcc -Wall -o btest bits.c btest.c && ./btest */
#include <stdio.h>

int low_bit(int x);
int sign_extend(int x, int n);
int is_pow2(int x);
int add_ok(int x, int y);
int bit_count(int x);

static int edge[] = {
    0, 1, 2, 3, 5, 12, 31, 85, 255, 256, 305419896, 1073741823, 1073741824,
    2147483646, 2147483647, -1, -2, -3, -128, -1431655766, -2147483647, -2147483647 - 1
};
#define N ((int)(sizeof edge / sizeof edge[0]))

static int bits(int x)
{
    int i, c = 0;

    for (i = 0; i < 32; i++)
        c += (x >> i) & 1;
    return c;
}

static int said(const char *f, int x, int y, int got, int want)
{
    if (got != want)
        printf("%s(%d, %d) 返回 %d，应为 %d\\n", f, x, y, got, want);
    return got == want;
}

int main(void)
{
    int i, j, x, y, score = 0, ok;

    for (i = 0, ok = 1; ok && i < N; i++) {
        x = edge[i];
        for (j = 0; j < 31 && !((x >> j) & 1); j++)
            ;
        ok = said("low_bit", x, 0, low_bit(x), x ? (int)(1u << j) : 0);
    }
    score += ok ? 2 : 0;

    for (i = 0, ok = 1; ok && i < N; i++)
        for (j = 1; ok && j <= 32; j++) {
            x = edge[i];
            y = j == 32 ? x : (x & ((1 << (j - 1)) - 1)) - (((x >> (j - 1)) & 1) ? (int)(1u << (j - 1)) : 0);
            ok = said("sign_extend", x, j, sign_extend(x, j), y);
        }
    score += ok ? 3 : 0;

    for (i = 0, ok = 1; ok && i < N; i++)
        ok = said("is_pow2", edge[i], 0, is_pow2(edge[i]), edge[i] > 0 && bits(edge[i]) == 1);
    score += ok ? 3 : 0;

    for (i = 0, ok = 1; ok && i < N; i++)
        for (j = 0; ok && j < N; j++) {
            long s = (long)edge[i] + edge[j];
            ok = said("add_ok", edge[i], edge[j], add_ok(edge[i], edge[j]), s >= -2147483647L - 1 && s <= 2147483647L);
        }
    score += ok ? 3 : 0;

    for (i = 0, ok = 1; ok && i < N; i++)
        ok = said("bit_count", edge[i], 0, bit_count(edge[i]), bits(edge[i]));
    score += ok ? 4 : 0;

    printf("%d / 15\\n", score);
    return 0;
}
`

/** 4 位加减法器的全部输入组合 */
const vectors = () => {
  const rows = ['# 实验 2 测试向量', '# sub 为 0 时算 a + b，为 1 时算 a - b', '# a b sub | s c4 v', '']
  const b4 = (n: number) => (n & 15).toString(2).padStart(4, '0')
  for (const sub of [0, 1])
    for (let a = 0; a < 16; a++)
      for (let b = 0; b < 16; b++) {
        const y = sub ? ~b & 15 : b
        const s = a + y + sub
        const c3 = ((a & 7) + (y & 7) + sub) >> 3
        const c4 = s >> 4
        rows.push(`${b4(a)} ${b4(b)} ${sub} | ${b4(s)} ${c4} ${c3 ^ c4}`)
      }
  return rows.join('\n') + '\n'
}

export const MATH_PAPERS: Paper[] = [
  {
    name: 'proof-howto.md', title: '怎样写一道证明题（江悦）',
    text: `批了两周作业，最常写的一句批语是“这一步的理由呢”。下面拿第 1 周第 1 题当例子。

题目：用定义证明 $\\frac{3n^2 + n}{2n^2 - 1} \\to \\frac{3}{2}$。

## 会被扣分的写法

“当 n 很大时，n 和 1 可以忽略，所以极限是 3/2。”

“可以忽略”正是要证明的东西。

“$|a_n - \\frac{3}{2}| = \\frac{2n + 3}{2(2n^2 - 1)} < \\eps$，解得 $n > \\dots$，取 N 等于它。”

方向对了，但是为什么要去解这个二次不等式？定义只要求 N 存在，不要求最小。解出来的式子又长又容易错。

## 满分的写法

先算差：

$$|a_n - \\frac{3}{2}| = \\frac{2n + 3}{2(2n^2 - 1)}$$

当 $n \\ge 3$ 时，分子 $2n + 3 \\le 3n$，分母 $2(2n^2 - 1) \\ge 3n^2$，所以这个差不超过 $\\frac{1}{n}$。

任给 $\\eps > 0$，取 N 为 3 和 $1/\\eps$ 的整数部分加 1 中较大的一个，当 $n > N$ 时差小于 $\\eps$。证毕。

一共三句话：放大，取 N，验证。放大的时候写清楚从第几项开始成立。

## 几条习惯

1. 用到 N 之前，先说它是怎么来的，跟谁有关。
2. “任意”和“存在”的次序就是这句话的意思，抄错次序等于抄错题。
3. 用定理时检查条件。单调有界定理有两个条件，每年都有三分之一的人只写一个。
4. 反例要具体，写出通项，再代进去验证。
5. 写完放一天，第二天当成别人的作业来批。
`,
  },
  {
    name: 'stolz.md', title: '第 2 周习题课：Stolz 定理', at: '第 2 周',
    text: `9 月 20 日晚，2104，江悦。

第 1 周第 3 题证明了：$a_n \\to a$ 时，前 n 项的平均值也趋于 a。做法是把和拆成两段。Stolz 定理把这种拆法做成了一个现成的工具。

**定理** 设 $\\{b_n\\}$ 严格递增且趋于无穷。如果

$$\\lim \\frac{a_{n+1} - a_n}{b_{n+1} - b_n} = L$$

则 $\\frac{a_n}{b_n} \\to L$。L 可以是有限数，也可以是无穷。

## 为什么对

把 $a_n$ 想成走过的路程，$b_n$ 想成用掉的时间。条件说：走到后来，每一小段的平均速度都接近 L。结论说：全程的平均速度也接近 L。前面那段乱走的路，时间拖得足够长以后就不算什么了。

证明仍然是拆成两段：给定 $\\eps$，存在 N，使 $n \\ge N$ 时每一段的比都在 $L - \\eps$ 与 $L + \\eps$ 之间，从 N 加到 n，再除以 $b_n$，N 以前的部分因为 N 已经固定而趋于 0。

## 三个例子

1. $\\frac{1 + 2 + \\dots + n}{n^2}$。差的比是 $\\frac{n+1}{2n+1}$，趋于 1/2。
2. $\\frac{\\ln n}{n}$。差的比是 $\\ln(1 + \\frac{1}{n})$，趋于 0。
3. $\\frac{1 + \\frac{1}{2} + \\dots + \\frac{1}{n}}{\\ln n}$。差的比是 $\\frac{1}{(n+1)\\ln(1 + 1/n)}$，由第 2 周第 3 题夹住，趋于 1。

## 小心

反过来不成立。取 $b_n = n$，$a_n = (-1)^n$，$\\frac{a_n}{b_n} \\to 0$，但差的比在 2 和 −2 之间来回跳。

定理要求 $b_n$ 趋于无穷。忘了检查这一条，会算出一个很像样的错误答案。
`,
  },
]

export const PHYS_PAPERS: Paper[] = [
  {
    name: 'data.txt', title: '估算常用数据',
    text: `估算常用数据                                  2026 年秋  力学 A

重力加速度（南梧）         9.79 m/s²
空气密度（15 °C）           1.22 kg/m³
空气黏度（15 °C）           1.8e-5 Pa·s
水的密度                   1.00e3 kg/m³
铜、黄铜密度               8.9e3、8.5e3 kg/m³
地球自转角速度             7.29e-5 rad/s
地球半径                   6.37e6 m
南梧的纬度                 北纬 32 度

教学楼层高                 3.9 m
宿舍层高                   3.0 m
图书馆层高                 4.5 m
成年人步行速度             1.4 m/s
雨滴终极速度（直径 2 mm）    6.5 m/s
羽毛球终极速度             6.8 m/s
一张 A4 纸                 4.4 g，0.062 m²

阻力系数（按迎风面积，F = C ρ A v² / 2）
  平板正对气流             1.2
  球                       0.47
  流线体                   0.05

数据只有两三位有效数字，算出来的结果也只写两三位。
引用别处的数据，写明来源。
`,
  },
  {
    name: 'estimate.md', title: '估算题怎么写：食堂排队', at: '第 2 周',
    text: `秦老师的估算题没有标准答案，但是有得分点。下面是去年一位同学的作业，10 分满分。

题目：估算中午下课后，东区食堂一楼的队伍最长有多少人。

## 他写的

二教和五教同时下课，每栋楼约 40 间教室，三分之二有课，每间 60 人，共 3200 人。去东区食堂的算一半，1600 人。

步行 5 到 15 分钟到齐，平均每分钟来 160 人。

一楼 12 个窗口，我数过，打一份饭约 12 秒，每分钟共打 60 份。

来的比走的快，每分钟多 100 人，10 分钟攒下 1000 人。摊到 12 个窗口，每队约 80 人。

## 他检查了自己

“80 人太长了，我见过最长的一队大约 30 人。问题出在第一步：不是所有人都去一楼，还有二楼和外卖；看见队长的人会走。把去一楼的比例从一半改成五分之一，得到每队约 20 人，和看到的差不多。”

## 为什么是满分

1. 每个数都说了从哪里来，数过的写数过，猜的写猜。
2. 用的模型一句话能讲清：来的速度减去走的速度，乘时间。
3. 最后和见过的事情比了一下，不像话就回头找是哪一步。
4. 结果只写一位有效数字。写“每队 83.3 人”的，那位同学得了 6 分。
`,
  },
]

export const PROG_PAPERS: Paper[] = [
  {
    name: 'style.md', title: '代码规范', text: `一页纸，写到大作业都用得上。

1. 一律用 ⟦gcc -Wall⟧ 编译。有警告的程序，那道题按九折计。
2. 缩进四格。左花括号，函数的另起一行，别的跟在后面。
3. 变量名写意思。⟦a1⟧、⟦a2⟧、⟦a3⟧ 三个月后你自己也看不懂。循环变量用 i、j、k 可以。
4. 声明的时候就初始化。没初始化的变量，在你电脑上碰巧是 0，在评测机上不是。
5. ⟦scanf⟧ 的返回值是读到了几个数。读到没有为止，写 ⟦while (scanf("%d", &n) == 1)⟧。
6. 输出和题目要求一个字都不能差，不要打印“请输入：”。
7. 注释写为什么，不写是什么。⟦i++; /* i 加 1 */⟧ 这种请删掉。
8. 一个函数超过一屏，就该拆了。
`,
  },
  {
    name: 'factor.c', title: '第 3 周第 1 题的框架', at: '第 3 周',
    text: `/* 质因数分解。360=2^3*3^2*5
 * gcc -Wall -o factor factor.c && echo 360 | ./factor
 */
#include <stdio.h>

int main(void)
{
    int n;
    int first = 1;      /* 第一个因子前面不打星号 */

    if (scanf("%d", &n) != 1)
        return 1;
    printf("%d=", n);

    for (int p = 2; p <= n; p++) {      /* 这个上限能不能更小？ */
        int k = 0;

        /* 在这里把 p 除干净，数出 k */

        if (k > 0) {
            if (!first)
                printf("*");
            first = 0;
            printf("%d", p);
            /* k 大于 1 时还要打印指数 */
        }
    }

    printf("\\n");
    return 0;
}
`,
  },
  {
    name: 'calendar.c', title: '第 3 周第 3 题的框架', at: '第 3 周',
    text: `/* 月历。1900 年 1 月 1 日是周一
 * gcc -Wall -o calendar calendar.c && echo 2026 9 | ./calendar
 */
#include <stdio.h>

static int is_leap(int y)
{
    return 0;   /* 第 2 周写过 */
}

static int days_in(int y, int m)
{
    if (m == 2)
        return is_leap(y) ? 29 : 28;
    return m == 4 || m == 6 || m == 9 || m == 11 ? 30 : 31;
}

int main(void)
{
    int y, m;
    long days = 0;      /* 从 1900 年 1 月 1 日到当月 1 日，过了多少天 */

    if (scanf("%d%d", &y, &m) != 2)
        return 1;

    /* 先加整年，再加整月 */

    int col = days % 7;     /* 0 是周一 */

    printf("Mo Tu We Th Fr Sa Su\\n");
    for (int i = 0; i < col; i++)
        printf("   ");
    for (int d = 1; d <= days_in(y, m); d++) {
        printf("%2d", d);
        /* 换行还是空格？最后一天呢？ */
    }
    return 0;
}
`,
  },
  {
    name: 'run.sh', title: '本地测试脚本',
    text: `#!/bin/sh
# 用法：sh run.sh main.c
# 把样例存成 1.in 1.out、2.in 2.out，和源文件放在一起

src=\${1:-main.c}
gcc -Wall -o main "$src" || exit 1

for f in *.in; do
    n=\${f%.in}
    ./main < "$f" > "$n.my"
    if diff "$n.my" "$n.out" > /dev/null; then
        echo "$n 对了"
    else
        echo "$n 不一样："
        diff "$n.my" "$n.out"
    fi
done
`,
  },
]

export const ICS_PAPERS: Paper[] = [
  { name: 'bits.c', title: '实验 1 要填的文件', at: '实验 1', text: BITS },
  { name: 'btest.c', title: '实验 1 测试程序', at: '实验 1', text: BTEST },
  {
    name: 'Makefile', title: '实验 1 的 Makefile', at: '实验 1',
    text: `CC = gcc
CFLAGS = -Wall -g

btest: bits.c btest.c
\t$(CC) $(CFLAGS) -o btest bits.c btest.c

clean:
\trm -f btest
`,
  },
  { name: 'adder-vectors.txt', title: '实验 2 测试向量，512 行', at: '实验 2', text: vectors() },
  {
    name: 'report.md', title: '实验报告模板',
    text: `# 实验 N 报告

姓名　　　　学号　　　　同组人（实验 3 起）

## 1. 做了什么

三句话以内。不要抄实验步骤，我知道步骤。

## 2. 怎样确定它是对的

测了哪些情况，为什么挑这几个。只写“测试通过”不算回答。

## 3. 出过什么错

现象、你当时的猜测、真正的原因。没有出过错的，写你最担心哪里出错。

## 4. 回答问题

每题不超过五行。

${T}
不超过四页。截图不算页数，也不加分。
${T}
`,
  },
  {
    name: 'voting.md', title: '补充阅读：三个结果取两个', at: '第 3 周',
    text: `第 3 周作业第 5 题的表决器，不只是一道练习。

## 三模冗余

飞机、火箭和核电站里的控制计算机，常常把同一件事算三遍，由三套互相独立的硬件各出一个结果，再逐位表决，两个一样的算对。这叫三模冗余，英文缩写 TMR。

设每一套出错的概率是 $p$，互不相干。表决之后出错，需要至少两套同时错：

$$P = 3p^2(1 - p) + p^3$$

$p$ 为 0.01 时，$P$ 约为 0.0003，小了三十多倍。$p$ 超过 0.5 时表决反而更糟，不过那种机器本来也不该装上去。

代价写在“互不相干”四个字里。三套硬件如果用同一个供电、同一版程序，坏起来会一起坏，表决就成了摆设。所以有的系统让三个团队分别写三份程序。

## 坏掉的那一个会说谎吗

表决器默认坏掉的机器只是给出一个错值，而且对谁都给同一个错值。

更麻烦的情形是：它对甲说 0，对乙说 1。这时甲和乙各自数票，会数出不同的结果。Lamport、Shostak 和 Pease 在 1982 年把这个问题写成了一个故事，几位将军围城，其中有人叛变。他们证明，只靠口头传话，要容忍 $f$ 个这样的人，总数至少要有 $3f + 1$，还要多转述几轮。如果每句话都带着伪造不了的签名，条件可以放宽。

## 想一想

1. 表决器自己坏了怎么办？把表决器也做成三份，画出连线。
2. 只有两套机器时，结果不一致能说明什么，不能说明什么？
3. 组成表决器的那几个门，你在这一周的哪张图里已经见过？
`,
  },
]

/** 通识课和思政、英语、体育的资料，按课程号 */
export const MORE: Record<string, Paper[]> = {
  MARX1001: [
    {
      name: 'topic-form.txt', title: '实践报告选题表',
      text: `实践报告选题表

姓名：            学号：            是否合作（至多三人）：

1. 题目（不超过二十字）：

2. 去哪里，什么时候去：

3. 打算找谁，至少写出三类人：

4. 最想问的三个问题：
   （1）
   （2）
   （3）

5. 为什么你想知道这件事：


往年写得好的题目：
  我们楼的快递为什么总放错
  镇上最后一家理发店的价目表
  十字路口多等的二十秒
  外婆的菜地和物业的草坪
`,
    },
  ],
  ENGL1001: [
    {
      name: 'model-paragraph.txt', title: 'A model paragraph',
      text: `MODEL PARAGRAPH                                   (class of 2025, 108 words)

The loading door behind the East Canteen is the quietest place on campus at
six in the morning. A man in rubber boots drags crates of cabbage across the
wet floor, and each crate makes the same long scrape. The light above the
door is yellow, and it hums. Two cats sit on an upturned basket and pretend
not to watch him. By half past six the smell of cabbage is gone and the smell
of soy milk has taken its place. Students walk past the front of the building
all day, and most of them have never turned the corner. If you want to know
what the canteen sounds like before it speaks, go there early.

WHAT TO NOTICE
1. The first sentence names the place and says one clear thing about it.
2. Every detail can be seen, heard or smelled. Nobody says it is "beautiful".
3. Short sentences and long sentences take turns.
4. The last sentence does not say "In conclusion".
`,
    },
  ],
  PE1001: [
    {
      name: 'taiji24.txt', title: '二十四式太极拳动作名称',
      text: `二十四式太极拳

 1 起势              13 右蹬脚
 2 左右野马分鬃      14 双峰贯耳
 3 白鹤亮翅          15 转身左蹬脚
 4 左右搂膝拗步      16 左下势独立
 5 手挥琵琶          17 右下势独立
 6 左右倒卷肱        18 左右穿梭
 7 左揽雀尾          19 海底针
 8 右揽雀尾          20 闪通臂
 9 单鞭              21 转身搬拦捶
10 云手              22 如封似闭
11 单鞭              23 十字手
12 高探马            24 收势

一套打下来四到六分钟。三分钟打完的，重打。

教学进度
  第 1–3 周    1–3 式
  第 4–6 周    4–8 式
  第 7–9 周    9–14 式
  第 10–12 周  15–20 式
  第 13–14 周  21–24 式，全套
`,
    },
  ],
  HUM1901: [
    {
      name: 'lunyu.txt', title: '第 2 次课：《论语》四则',
      text: `第 2 次课讲义                                       中国古代思想史

一（为政第二）
  子曰：“由，诲女知之乎！知之为知之，不知为不知，是知也。”

二（为政第二）
  子曰：“君子不器。”

三（子罕第九）
  子在川上曰：“逝者如斯夫！不舍昼夜。”

四（颜渊第十二）
  子贡问政。子曰：“足食，足兵，民信之矣。”
  子贡曰：“必不得已而去，于斯三者何先？”曰：“去兵。”
  子贡曰：“必不得已而去，于斯二者何先？”曰：“去食。自古皆有死，民无信不立。”

读的时候想三件事
  1. 他在对谁说？对别人他会不会这样说？
  2. 有没有哪个字，今天的意思和那时候不一样？
  3. 如果把第四则的次序倒过来，子贡会怎么接？
`,
    },
  ],
  HUM1903: [
    {
      name: 'reading-list.txt', title: '读书报告书目',
      text: `科学史  读书报告书目（任选一种，读连续十页以上）

  哥白尼      《天体运行论》第一卷
  伽利略      《星际使者》
  伽利略      《关于两门新科学的对话》第三天
  开普勒      《新天文学》导言
  哈维        《心血运动论》第八、九章
  牛顿        《自然哲学的数学原理》第一编定义与公理
  胡克        《显微图谱》序言
  达尔文      《物种起源》第四章
  麦克斯韦    《论调节器》

报告写法
  1. 第一段抄下那处让你觉得奇怪的原文，注明译本和页码。
  2. 不要介绍作者生平。
  3. 说明奇怪在哪里。奇怪的地方往往是他的时代，不是他的错。
`,
    },
  ],
  LAW1901: [
    {
      name: 'lease.txt', title: '第一次作业：一份租房合同',
      text: `房屋租赁合同（姓名、地址均为虚构）

出租方（甲方）：刘某        承租方（乙方）：陈某

第一条  甲方将南苑小区 7 幢 502 室出租给乙方居住，建筑面积 48 平方米。
第二条  租期自 2026 年 9 月 1 日起至 2027 年 8 月 31 日止。
第三条  月租金 1400 元，每三个月一付，提前十日支付。
第四条  乙方交纳押金 2800 元。租期届满，押金由甲方视房屋情况酌情退还。
第五条  房屋及设施的一切损坏，无论何种原因，均由乙方负责维修并承担费用。
第六条  甲方可随时进入房屋检查，乙方不得拒绝。
第七条  水、电、燃气费由乙方承担，按表计费。
第八条  乙方提前退租的，押金不退，并支付剩余租期全部租金作为违约金。
第九条  甲方提前收回房屋的，应提前七日通知乙方。
第十条  乙方不得转租，不得改变房屋结构。
第十一条 本合同一式两份，双方签字后生效。

甲方签字：                 乙方签字：
`,
    },
  ],
  SEC1903: [
    {
      name: 'letters.txt', title: '英文字母出现的频率',
      text: `英文文章里每一百个字母，大约有

  E 12.7   T 9.1   A 8.2   O 7.5   I 7.0   N 6.7
  S  6.3   H 6.1   R 6.0   D 4.3   L 4.0   C 2.8
  U  2.8   M 2.4   W 2.4   F 2.2   G 2.0   Y 2.0
  P  1.9   B 1.5   V 1.0   K 0.8   J 0.15  X 0.15
  Q  0.10  Z 0.07

短句子不一定照这个来。
最常见的三字母单词是 THE。
只有一个字母的单词，不是 A 就是 I。
`,
    },
  ],
  GEO1901: [
    {
      name: 'targets.txt', title: '九月、十月观测目标',
      text: `九月、十月晴夜观测目标                    南梧，北纬 32 度，20:00 左右

目标            方向    高度    看什么
织女星          头顶偏西 70 度   零等星，蓝白色
牛郎星          南      60 度   两边各有一颗暗星，像挑担子
天津四          头顶    80 度   和上面两颗连成大三角
北极星          正北    32 度   高度就是本地纬度，自己量一量
仙女座大星云    东北    45 度   双筒镜里一团模糊，光走了两百五十万年
土星            东南    30 度   六十倍以上能看见环
昴星团          东北    低，21:30 以后升起   不用望远镜能数出几颗

一个拳头伸直手臂约十度。眼睛要适应黑暗二十分钟，看手机一眼就作废。
`,
    },
  ],
  BIO1907: [
    {
      name: 'sleep-log.csv', title: '睡眠日志表格',
      text: `日期,关灯,睡着,醒来,起床,夜里醒几次,午睡分钟,下午以后喝过咖啡或茶,备注
2026-09-21,,,,,,,,
2026-09-22,,,,,,,,
2026-09-23,,,,,,,,
2026-09-24,,,,,,,,
2026-09-25,,,,,,,,中秋
2026-09-26,,,,,,,,
2026-09-27,,,,,,,,
2026-09-28,,,,,,,,
2026-09-29,,,,,,,,
2026-09-30,,,,,,,,
2026-10-01,,,,,,,,国庆
2026-10-02,,,,,,,,
2026-10-03,,,,,,,,
2026-10-04,,,,,,,,
`,
    },
  ],
  LANG1901: [
    {
      name: 'kana.txt', title: '五十音图',
      text: `五十音图（平假名、片假名、读音）

あ ア a    い イ i    う ウ u    え エ e    お オ o
か カ ka   き キ ki   く ク ku   け ケ ke   こ コ ko
さ サ sa   し シ shi  す ス su   せ セ se   そ ソ so
た タ ta   ち チ chi  つ ツ tsu  て テ te   と ト to
な ナ na   に ニ ni   ぬ ヌ nu   ね ネ ne   の ノ no
は ハ ha   ひ ヒ hi   ふ フ fu   へ ヘ he   ほ ホ ho
ま マ ma   み ミ mi   む ム mu   め メ me   も モ mo
や ヤ ya              ゆ ユ yu              よ ヨ yo
ら ラ ra   り リ ri   る ル ru   れ レ re   ろ ロ ro
わ ワ wa                                    を ヲ o
ん ン n

容易写混的：シ和ツ，ソ和ン，ぬ和め，は和ほ。
`,
    },
  ],
}
