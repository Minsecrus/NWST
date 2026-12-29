import { describe, expect, it } from 'vitest'
import { judge } from './judge'
import { BITS } from './papers'
import { PAST, problem, PROBLEMS } from './problems'
import { scoreOf } from './runjudge'

const run = (id: string, code: string) => {
  const p = problem(id)!
  return judge(p.harness ? `${code}\n${p.harness}` : code, p.cases, p.strict)
}
const main = (body: string, head = '') => `#include <stdio.h>\n${head}\nint main(void)\n{\n${body}\n}\n`

const FACTOR = main(`    int n, first = 1;
    scanf("%d", &n);
    printf("%d=", n);
    for (int p = 2; (long long)p * p <= n; p++) {
        int k = 0;
        while (n % p == 0) { n /= p; k++; }
        if (!k) continue;
        if (!first) printf("*");
        first = 0;
        printf("%d", p);
        if (k > 1) printf("^%d", k);
    }
    if (n > 1) printf(first ? "%d" : "*%d", n);
    printf("\\n");
    return 0;`)
const COLLATZ = main(`    long long n, top;
    int steps = 0;
    scanf("%lld", &n);
    top = n;
    while (n != 1) {
        n = n % 2 ? 3 * n + 1 : n / 2;
        if (n > top) top = n;
        steps++;
    }
    printf("%d %lld\\n", steps, top);
    return 0;`)
const CALENDAR = (last: string) => `#include <stdio.h>
static int leap(int y) { return (y % 4 == 0 && y % 100 != 0) || y % 400 == 0; }
static int days(int y, int m) {
    if (m == 2) return leap(y) ? 29 : 28;
    return m == 4 || m == 6 || m == 9 || m == 11 ? 30 : 31;
}
int main(void)
{
    int y, m, n = 0;
    scanf("%d%d", &y, &m);
    for (int i = 1900; i < y; i++) n += leap(i) ? 366 : 365;
    for (int i = 1; i < m; i++) n += days(y, i);
    int c = n % 7;
    printf("Mo Tu We Th Fr Sa Su\\n");
    for (int i = 0; i < c; i++) printf("   ");
    for (int d = 1; d <= days(y, m); d++, c++) {
        printf("%2d", d);
        if (d == days(y, m) || c % 7 == 6) printf("${last}\\n");
        else printf(" ");
    }
    return 0;
}
`

describe('评测', () => {
  it('第 3 周三道题的正确写法都通过', () => {
    expect(run('3-1', FACTOR).v).toBe('通过')
    expect(run('3-2', COLLATZ).v).toBe('通过')
    expect(run('3-3', CALENDAR('')).v).toBe('通过')
  })
  it('行末多一个空格是格式错误', () => {
    const r = run('3-3', CALENDAR(' '))
    expect(r.v).toBe('格式错误')
    expect(scoreOf(problem('3-3')!, r)).toBe(0)
  })
  it('用 int 会溢出成负数，再也回不到 1', () => {
    const r = run('3-2', COLLATZ.replace('long long n, top', 'int n, top').replace('%lld", &n', '%d", &n').replace('%d %lld', '%d %d'))
    expect(r.cases.slice(4, 7).map((c) => c.v)).toEqual(['通过', '超时', '未测'])
  }, 10000)
  it('死循环是超时，后面的点不再测', () => {
    const r = run('1-1', main('    while (1) ;\n    return 0;'))
    expect(r.cases.map((c) => c.v)).toEqual(['超时', '未测', '未测', '未测', '未测', '未测'])
  }, 10000)
  it('崩溃和返回非零都是运行错误', () => {
    expect(run('1-1', main('    int a = 0;\n    printf("%d", 3 / a);\n    return 0;')).cases[0].note).toContain('Floating point')
    expect(run('1-1', main('    return 1;')).cases[0]).toMatchObject({ v: '运行错误', note: '返回值 1' })
  })
  it('编译错误给出行号，没有 main 也编译不过', () => {
    const r = run('1-1', 'int main(void)\n{\n    int s\n    return 0;\n}\n')
    expect([r.v, r.cases.length]).toEqual(['编译错误', 0])
    expect(r.log).toMatch(/main\.c:3:\d+: error/)
    expect(run('1-1', 'int f(void) { return 0; }').log).toContain('undefined reference')
  })
  it('有警告打九折', () => {
    const r = run('1-2', main('    int n, unused;\n    scanf("%d", &n);\n    printf("%d\\n", n % 10 * 100 + n / 10 % 10 * 10 + n / 100);\n    return 0;'))
    expect([r.v, r.warnings, scoreOf(problem('1-2')!, r)]).toEqual(['通过', 1, 31.5])
  })
  it('框架本身能编译，但得不到满分', () => {
    for (const p of PROBLEMS) {
      const r = run(p.id, p.starter)
      expect(r.v, p.id).not.toBe('编译错误')
      expect(r.v, p.id).not.toBe('通过')
    }
  })
  it('开学头两周的旧提交，评测结果和记录一致', () => {
    for (const o of PAST) {
      const r = run(o.problem, o.code)
      const p = problem(o.problem)!
      expect([r.v, scoreOf(p, r), r.log], o.problem + o.at).toEqual([o.v, o.score, o.log ?? ''])
      expect(r.cases.flatMap((c, i) => (c.v === '通过' ? [] : [[i, c.got]]))).toEqual(Object.entries(o.fail ?? {}).map(([i, g]) => [+i, g]))
    }
  })
  it('bits.c 填对了是 15 / 15', () => {
    const fill = ['return x & (~x + 1);', 'int s = 32 + (~n + 1); return (x << s) >> s;', 'return x > 0 && !(x & (x - 1));', 'int s = (int)((unsigned)x + (unsigned)y); return !(((x ^ s) & (y ^ s)) >> 31);', 'int c = 0; for (int i = 0; i < 32; i++) c += (x >> i) & 1; return c;']
    let i = 0
    expect(run('0-1', BITS.replace(/return 2;/g, () => fill[i++])).v).toBe('通过')
  })
})
