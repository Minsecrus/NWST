/* btest.c - 检查 bits.c 的结果对不对。不检查用了几个运算符，那个我来数。
 *
 * 用法：./btest [函数名]
 */
#include <stdio.h>
#include <string.h>

int bit_and(int x, int y);
int get_byte(int x, int n);
int is_tmax(int x);
int sign_extend(int x, int n);
int add_ok(int x, int y);
int bit_count(int x);
unsigned float_half(unsigned uf);

/* 下面是参考答案。写得笨，抄了也没用，运算符早就超了。 */

static int r_bit_and(int x, int y) { return x & y; }
static int r_get_byte(int x, int n) { return (x >> (8 * n)) & 0xff; }
static int r_is_tmax(int x) { return x == 0x7fffffff; }

static int r_sign_extend(int x, int n)
{
    int i, s = (x >> (n - 1)) & 1;

    for (i = n; i < 32; i++)
        x = s ? x | (1 << i) : x & ~(1 << i);
    return x;
}

static int r_add_ok(int x, int y)
{
    long s = (long)x + y;

    return s == (int)s;
}

static int r_bit_count(int x)
{
    int i, c = 0;

    for (i = 0; i < 32; i++)
        c += (x >> i) & 1;
    return c;
}

static unsigned r_float_half(unsigned uf)
{
    float f;

    if ((uf & 0x7f800000) == 0x7f800000)
        return uf;
    memcpy(&f, &uf, sizeof f);
    f *= 0.5f;
    memcpy(&uf, &f, sizeof f);
    return uf;
}

static int edge[] = {
    0, 1, 2, 3, 5, 0x1f, 0x55, 0xff, 0x100, 0x12345678, 0x3fffffff,
    0x40000000, 0x7ffffffe, 0x7fffffff, 0x80000000, 0x80000001,
    0xaaaaaaaa, 0xdeadbeef, 0xfffffffe, 0xffffffff,
    /* 给 float_half 准备的 */
    0x00000003, 0x007fffff, 0x00800000, 0x00800001, 0x00ffffff,
    0x01000000, 0x3f800000, 0x7f7fffff, 0x7f800000, 0x7fc00000
};
#define N ((int)(sizeof edge / sizeof edge[0]))

/* kind：1 一个参数；2 两个参数；'b' 第二个参数是字节号；'w' 第二个参数是宽度 */
static struct {
    char *name;
    int kind;
    int score;
    int (*yours)();
    int (*ref)();
} tests[] = {
    { "bit_and",     2,   1, bit_and,     r_bit_and },
    { "get_byte",    'b', 2, get_byte,    r_get_byte },
    { "is_tmax",     1,   2, is_tmax,     r_is_tmax },
    { "sign_extend", 'w', 3, sign_extend, r_sign_extend },
    { "add_ok",      2,   3, add_ok,      r_add_ok },
    { "bit_count",   1,   4, bit_count,   r_bit_count },
    { "float_half",  1,   5, (int (*)())float_half, (int (*)())r_float_half },
};
#define T ((int)(sizeof tests / sizeof tests[0]))

static int check(int t, int x, int y)
{
    int one = tests[t].kind == 1;
    int a = one ? tests[t].yours(x) : tests[t].yours(x, y);
    int b = one ? tests[t].ref(x) : tests[t].ref(x, y);

    if (a == b)
        return 1;
    if (one)
        printf("%s(0x%x)", tests[t].name, x);
    else
        printf("%s(0x%x, 0x%x)", tests[t].name, x, y);
    printf(" 返回 0x%x，应为 0x%x\n", a, b);
    return 0;
}

static int run(int t)
{
    int i, j;

    for (i = 0; i < N; i++)
        switch (tests[t].kind) {
        case 1:
            if (!check(t, edge[i], 0))
                return 0;
            break;
        case 2:
            for (j = 0; j < N; j++)
                if (!check(t, edge[i], edge[j]))
                    return 0;
            break;
        case 'b':
            for (j = 0; j < 4; j++)
                if (!check(t, edge[i], j))
                    return 0;
            break;
        case 'w':
            for (j = 1; j <= 32; j++)
                if (!check(t, edge[i], j))
                    return 0;
            break;
        }
    return tests[t].score;
}

int main(int argc, char **argv)
{
    int t, got = 0, all = 0;

    for (t = 0; t < T; t++) {
        if (argc > 1 && strcmp(argv[1], tests[t].name))
            continue;
        all += tests[t].score;
        got += run(t);
    }
    if (!all) {
        printf("没有叫 %s 的函数\n", argv[1]);
        return 1;
    }
    printf("%d / %d\n", got, all);
    return got != all;
}
