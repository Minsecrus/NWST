import { beforeAll, describe, expect, it } from 'vitest'
import { cloneInto } from '@/kernel/git/cmd'
import { machine, terminal } from './testkit'

const YEAR = new Date().getFullYear()
const run1 = async (src: string, argv = '', stdin = '') => {
  const m = machine({ '/home/xz_lu/a.c': src, '/home/xz_lu/in': stdin })
  const cc = await m.run('gcc a.c')
  return cc + (await m.run(`./a.out ${argv} < in`))
}

describe('gcc', () => {
  it('跑得动小程序', async () => {
    expect(await run1('#include <stdio.h>\nint main(void){ printf("hello %d %s\\n", 3 * 4, "x"); return 0; }')).toBe('hello 12 x\n')
    expect(await run1('#include <stdio.h>\nint main(void){ int i, s = 0; for (i = 1; i <= 100; i++) s += i; printf("%d\\n", s); return 0; }')).toBe('5050\n')
    expect(await run1('#include <stdio.h>\nint main(){ int a, b; while (scanf("%d %d", &a, &b) == 2) printf("%d\\n", a + b); }', '', '1 2\n30 40\n')).toBe('3\n70\n')
    expect(
      await run1(`#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#define MAX(a, b) ((a) > (b) ? (a) : (b))
typedef struct node { int v; struct node *next; } Node;
static int fib(int n) { return n < 2 ? n : fib(n - 1) + fib(n - 2); }
int cmp(const void *a, const void *b) { return *(int *)a - *(int *)b; }
int main(int argc, char **argv) {
  Node *head = NULL;
  int a[] = { 5, 3, 9, 1 }, m[2][3] = { { 1, 2, 3 }, { 4, 5, 6 } };
  char buf[32] = "ab";
  unsigned char c = 250;
  unsigned u = -1;
  for (int i = 0; i < 3; i++) { Node *n = malloc(sizeof *n); n->v = i; n->next = head; head = n; }
  for (Node *n = head; n; n = n->next) printf("%d ", n->v);
  qsort(a, sizeof a / sizeof a[0], sizeof(int), cmp);
  printf("| %d %d | %d | %d\\n", a[0], a[3], m[1][2], fib(15));
  strcat(buf, argv[1]);
  c += 10;
  printf("%s %zu %d %u %x %.2f %c %5d|%-5d| %d\\n", buf, strlen(buf), c, u, u >> 28, 1 / 3.0, 'z', 42, 42, MAX(3, 7));
  printf("%d %d %d %ld\\n", -7 / 2, -7 % 3, 2147483647 + 1, (long)2147483647 + 1);
  switch (argc) { case 1: puts("one"); break; case 2: puts("two"); default: puts("fall"); }
  do { argc--; } while (argc > 0);
  return a[2];
}`, 'cd'),
    ).toBe('2 1 0 | 1 9 | 6 | 610\nabcd 4 4 4294967295 f 0.33 z    42|42   | 7\n-3 -1 -2147483648 2147483648\ntwo\nfall\n')
  })
  it('边问边答', async () => {
    const t = terminal(machine({ '/home/xz_lu/a.c': '#include <stdio.h>\nint main(void) { int n, s = 0; printf("? "); while (scanf("%d", &n) == 1) { s += n; printf("= %d\\n? ", s); } printf("bye\\n"); return 0; }' }))
    await t.type('gcc a.c && ./a.out')
    expect(await t.type('3', '', '4')).toBe('3\n= 3\n? \n4\n= 7\n? ')
    t.con.eof()
    await t.settle()
    expect(t.text()).toContain('? bye\n')
  })
  it('出错的程序', async () => {
    expect(await run1('int main(void){ int *p = 0; *p = 1; return 0; }')).toBe('Segmentation fault (core dumped)\n')
    expect(await run1('int f(int n){ return f(n + 1) + 1; } int main(void){ return f(0); }')).toBe('Segmentation fault (core dumped)\n')
    expect(await run1('int main(void){ int z = 0; return 1 / z; }')).toBe('Floating point exception (core dumped)\n')
    expect(await run1('int main(void){ for (;;) ; }')).toBe('Killed\n')
  })
  it('报错写法与 gcc 一致', async () => {
    const m = machine({ '/home/xz_lu/a.c': '#include <stdio.h>\nint main(void)\n{\n    int x = 1\n    printf("%d\\n", y);\n}\n', '/home/xz_lu/b.c': '#include "none.h"\n', '/home/xz_lu/c.c': 'int f(void);\nint main(void) { return f(); }\n' })
    expect(await m.run('gcc a.c; echo $?')).toBe("a.c: In function ‘main’:\na.c:4:14: error: expected ‘;’ before ‘printf’\n    4 |     int x = 1\n      |              ^\n1\n")
    await m.run("sed -i 's/= 1$/= 1;/' a.c")
    expect(await m.run('gcc a.c')).toBe("a.c: In function ‘main’:\na.c:5:20: error: ‘y’ undeclared (first use in this function)\n    5 |     printf(\"%d\\n\", y);\n      |                    ^\n")
    expect(await m.run('gcc b.c')).toBe('b.c:1:10: fatal error: none.h: No such file or directory\n    1 | #include "none.h"\n      |          ^~~~~~~~\ncompilation terminated.\n')
    expect(await m.run('gcc c.c')).toMatch(/in function `main':\nc\.c:\(\.text\+0x\w+\): undefined reference to `f'\ncollect2: error: ld returned 1 exit status\n$/)
    expect(await m.run('gcc nope.c')).toBe('cc1: fatal error: nope.c: No such file or directory\ncompilation terminated.\n')
    expect(await m.run('gcc')).toBe('gcc: fatal error: no input files\ncompilation terminated.\n')
  })
})

describe('make', () => {
  it('依赖、变量与新旧判断', async () => {
    const m = machine({
      '/home/xz_lu/Makefile': 'CC = gcc\nOBJS := main.o util.o\nprog: $(OBJS)\n\t$(CC) -o $@ $^\n%.o: %.c\n\t$(CC) -c $<\nclean:\n\t-rm $(OBJS) prog\n\t@echo cleaned $(words $(OBJS))\n.PHONY: clean\n',
      '/home/xz_lu/main.c': 'int put(void);\nint main(void) { put(); return 0; }\n',
      '/home/xz_lu/util.c': '#include <stdio.h>\nint put(void) { return puts("linked"); }\n',
    })
    expect(await m.run('make -n')).toBe('gcc -c main.c\ngcc -c util.c\ngcc -o prog main.o util.o\n')
    expect(await m.run('make && ./prog')).toBe('gcc -c main.c\ngcc -c util.c\ngcc -o prog main.o util.o\nlinked\n')
    expect(await m.run('make')).toBe("make: 'prog' is up to date.\n")
    expect(await m.run('touch util.c; make')).toBe('gcc -c util.c\ngcc -o prog main.o util.o\n')
    expect(await m.run('rm util.o; make clean')).toBe("rm main.o util.o prog\nrm: cannot remove 'util.o': No such file or directory\nmake: [Makefile:8: clean] Error 1 (ignored)\ncleaned 2\n")
    expect(await m.run('make nope')).toBe("make: *** No rule to make target 'nope'.  Stop.\n")
    expect(await machine().run('make')).toBe('make: *** No targets specified and no makefile found.  Stop.\n')
  })

  describe('cs1002a-lab', () => {
    const m = machine()
    beforeAll(async () => {
      await cloneInto(m.vfs, 'cy_ops/cs1002a-lab', '/home/xz_lu/cs1002a-lab', 'xz_lu')
      m.sh.cwd = '/home/xz_lu/cs1002a-lab'
    })
    it('make 打出叶子', async () => {
      const out = await m.run('make')
      expect(out).toContain(`gcc -std=gnu89 -Wall -O1 -DCLASS_YEAR=${YEAR} hello.c -o hello\n`)
      expect(out.match(/warning: return type defaults to ‘int’ \[-Wimplicit-int\]/g)).toHaveLength(2)
      expect(out).toContain('hello.c: In function ‘print_leaf’:')
      expect(out).not.toContain('error')
      expect(out).toContain('\n                 ^\n                / \\\n')
      expect(out.endsWith(`Hello, Class of ${YEAR}.\n`)).toBe(true)
    })
    it('各个 lab 都编得过，也跑得起来', async () => {
      const out = await m.run('make lab1 lab2 lab3')
      expect(out).not.toMatch(/error|\*\*\*/)
      expect(out).toContain("make[1]: Entering directory '/home/xz_lu/cs1002a-lab/lab1'")
      expect(await m.run('cd lab1; ./btest; cd ..')).toMatch(/bit_and\(0x0, 0x0\) 返回 0x2，应为 0x0\n[^]*\n0 \/ 20\n$/)
      expect(await m.run('./lab2/sim lab2/tests/count.hex')).toContain('没有实现的指令')
      expect(await m.run('./lab2/sim')).toBe('用法：sim [-t] prog.hex\n')
      expect(await m.run('./lab3/asm lab3/tests/max.asm')).toMatch(/^lab3\/tests\/max\.asm:\d+: 还不认识 /)
      expect(await m.run('cd lab4; make hanoi; ./hanoi; cd ..')).toBe('cc     hanoi.c   -o hanoi\n31\n')
    })
    it('做对的 lab1 能拿分', async () => {
      await m.run(`cat > lab1/bits.c <<'EOF'
int bit_and(int x, int y) { return ~(~x | ~y); }
int get_byte(int x, int n) { return (x >> (n << 3)) & 0xff; }
int is_tmax(int x) { int y = x + 1; return !(y ^ ~x) & !!y; }
int sign_extend(int x, int n) { int s = 32 + ~n + 1; return (x << s) >> s; }
int add_ok(int x, int y) { int s = x + y; return !(((s ^ x) & (s ^ y)) >> 31); }
int bit_count(int x) { unsigned u = x; int c = 0; while (u) { c += u & 1; u >>= 1; } return c; }
unsigned float_half(unsigned uf) {
  unsigned s = uf & 0x80000000, e = uf & 0x7f800000, r = uf & 0x7fffffff;
  if (e == 0x7f800000) return uf;
  if (e > 0x00800000) return uf - 0x00800000;
  return s | ((r >> 1) + ((r & 3) == 3));
}
EOF`)
      expect(await m.run('cd lab1; make >/dev/null; ./btest; cd ..')).toBe('20 / 20\n')
    })
    it('clean 与脚本循环', async () => {
      expect(await m.run('make clean >/dev/null; ls lab1')).toBe('Makefile  README.md  bits.c  btest.c\n')
    })
  })
})

describe('printf 的整数宽度', () => {
  const run = async (body: string, flags = '') => (await machine({ '/home/xz_lu/a.c': `#include <stdio.h>\nint main(void) {\n  ${body}\n  return 0;\n}\n` }).run(`gcc ${flags} a.c && ./a.out`))
  it('%d 只看低 32 位', async () => {
    expect(await run('long long x = 8589934597LL; printf("%d %lld %u\\n", x, x, -1);')).toBe('5 8589934597 4294967295\n')
    expect(await run('long long x = 3000000000LL; printf("%d %ld\\n", x, 1L << 40);')).toBe('-1294967296 1099511627776\n')
    expect(await run('printf("%hhd %hu %x %lx %#x %.3d\\n", 300, 70000, -1, -1L, 255, 7);')).toBe('44 4464 ffffffff ffffffffffffffff 0xff 007\n')
    expect(await run('printf("%g %g %g %g\\n", 1e20, 0.00001, 100000.0, 2.50);')).toBe('1e+20 1e-05 100000 2.5\n')
  })
  it('警告里写 long long int', async () => {
    expect(await run('long long x = 1; printf("%d\\n", x);', '-Wall')).toContain('format ‘%d’ expects argument of type ‘int’, but argument 2 has type ‘long long int’')
    expect(await run('int x = 1; printf("%lld\\n", x);', '-Wall')).toContain('format ‘%lld’ expects argument of type ‘long long int’, but argument 2 has type ‘int’')
    expect(await run('long x = 1; printf("%ld %zu\\n", x, sizeof x);', '-Wall')).toBe('1 8\n')
  })
})
