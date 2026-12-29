/* bits.c - Lab 1
 *
 * 姓名：
 * 学号：
 *
 * 规则见 README。现在每个函数都返回 2，全都是错的。
 */

/* bit_and - 只用 ~ 和 | 实现 x & y
 *   例：bit_and(6, 5) = 4
 *   允许：~ |
 *   上限：8
 */
int bit_and(int x, int y)
{
    return 2;
}

/* get_byte - 取第 n 个字节，0 <= n <= 3
 *   例：get_byte(0x12345678, 1) = 0x56
 *   允许：! ~ & ^ | + << >>
 *   上限：6
 */
int get_byte(int x, int n)
{
    return 2;
}

/* is_tmax - x 是最大的补码数时返回 1，否则返回 0
 *   允许：! ~ & ^ | +
 *   上限：10
 */
int is_tmax(int x)
{
    return 2;
}

/* sign_extend - 把 x 的低 n 位看成补码数，扩展到 32 位，1 <= n <= 32
 *   例：sign_extend(0x1f, 5) = -1
 *       sign_extend(0x0f, 5) = 15
 *   允许：! ~ & ^ | + << >>
 *   上限：10
 */
int sign_extend(int x, int n)
{
    return 2;
}

/* add_ok - x + y 不溢出时返回 1，否则返回 0
 *   例：add_ok(0x80000000, 0x80000000) = 0
 *       add_ok(0x80000000, 0x70000000) = 1
 *   允许：! ~ & ^ | + << >>
 *   上限：20
 */
int add_ok(int x, int y)
{
    return 2;
}

/* bit_count - x 的二进制里 1 的个数
 *   例：bit_count(5) = 2，bit_count(-1) = 32
 *   允许：! ~ & ^ | + << >>
 *   上限：40
 */
int bit_count(int x)
{
    return 2;
}

/* float_half - 返回 0.5*f 的位表示，参数 uf 是 f 的位表示
 *   f 是 NaN 时原样返回 uf。
 *   允许：整数的任何运算，包括 || && == < 和 if while
 *   上限：30
 */
unsigned float_half(unsigned uf)
{
    return 2;
}
