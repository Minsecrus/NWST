import { describe, expect, it } from 'vitest'
import { machine, terminal } from './testkit'

const py = async (src: string, stdin = '') => {
  const m = machine({ '/home/xz_lu/a.py': src, '/home/xz_lu/in': stdin })
  return m.run('python3 a.py < in')
}
describe('python3', () => {
  it('作业里常见的写法', async () => {
    expect(await py('n = int(input())\nprint(sum(int(x) for x in input().split()) / n)', '3\n1 2 4\n')).toBe('2.3333333333333335\n')
    expect(await py('import sys\nfor line in sys.stdin:\n    print(line.strip()[::-1])', 'ab\ncd\n')).toBe('ba\ndc\n')
    expect(await py('import hashlib\nprint(hashlib.sha256(b"hello").hexdigest()[:16], hashlib.md5("hello".encode()).hexdigest())')).toBe('2cf24dba5fb0a30e 5d41402abc4b2a76b9719d911017c592\n')
    expect(await py('import re\nprint(re.findall(r"(\\d+)-(\\d+)", "1-2, 33-44"), re.sub(r"\\s+", " ", "a   b"), re.search(r"b+", "abbc").span())')).toBe("[('1', '2'), ('33', '44')] a b (1, 3)\n")
    expect(await py('from datetime import datetime, timedelta, date\nd = datetime(2026, 9, 24, 19, 30)\nprint(d + timedelta(days=7), (date(2026, 10, 1) - date(2026, 9, 21)).days, d.strftime("%Y/%m/%d %H:%M %a"), d.weekday())')).toBe('2026-10-01 19:30:00 10 2026/09/24 19:30 Thu 3\n')
    expect(await py('print(datetime.now())')).toContain("NameError: name 'datetime' is not defined")
  })
  it('出错时的样子和退出码', async () => {
    const m = machine({ '/home/xz_lu/a.py': 'def f(x):\n    return 1 / x\nf(0)\n' })
    expect(await m.run('python3 a.py; echo $?')).toBe('Traceback (most recent call last):\n  File "a.py", line 3, in <module>\n    f(0)\n  File "a.py", line 2, in f\n    return 1 / x\nZeroDivisionError: division by zero\n1\n')
    expect(await m.run('python3 nope.py; echo $?')).toBe("python3: can't open file '/home/xz_lu/nope.py': [Errno 2] No such file or directory\n2\n")
    expect(await m.run('python3 -c "import sys; print(sys.argv); sys.exit(3)" a b; echo $?')).toBe("['-c', 'a', 'b']\n3\n")
    expect(await m.run('echo "print(1+1)" | python3')).toBe('2\n')
    expect(await m.run('pip install numpy')).toContain('error: externally-managed-environment')
    expect(await m.run("printf '#!/usr/bin/env python3\\nprint(7)\\n' > x; chmod +x x; ./x")).toBe('7\n')
  })
  it('读写文件、引用旁边的模块、跑编译好的程序', async () => {
    const m = machine({
      '/home/xz_lu/lib.py': 'def twice(x):\n    return x * 2\n',
      '/home/xz_lu/a.py': 'import lib, subprocess, os\nwith open("o.txt", "w") as f:\n    f.write(str(lib.twice(21)))\nr = subprocess.run(["./a.out"], input="5\\n", capture_output=True, text=True)\nprint(r.stdout.strip(), r.returncode, os.path.exists("o.txt"))\n',
      '/home/xz_lu/a.c': '#include <stdio.h>\nint main(void) { int n; scanf("%d", &n); printf("%d\\n", n * n); return 2; }\n',
    })
    expect(await m.run('gcc a.c && python3 a.py && cat o.txt')).toBe('25 2 True\n42')
  })
  it('坐在键盘前：input、>>>、Ctrl+C', async () => {
    const t = terminal(machine({ '/home/xz_lu/a.py': 'name = input("叫什么: ")\nage = int(input("几岁: "))\nprint(f"{name} 明年 {age + 1}")\n', '/home/xz_lu/loop.py': 'import time\nwhile True:\n    print("tick")\n    time.sleep(1)\n' }))
    await t.type('python3 a.py')
    expect(await t.type('小陆', '18')).toBe('小陆\n几岁: 18\n小陆 明年 19\n')
    await t.type('python3')
    expect(await t.type('x = 6')).toBe('>>> x = 6\n')
    expect(await t.type('x * 7')).toBe('>>> x * 7\n42\n')
    expect(await t.type('for i in range(2):', '    print(i)', '')).toBe('>>> for i in range(2):\n...     print(i)\n... \n0\n1\n')
    expect(await t.type('y')).toContain("NameError: name 'y' is not defined")
    expect(await t.type('"a" + "b"')).toBe('>>> "a" + "b"\n\'ab\'\n')
    t.con.eof()
    await t.settle()
    t.con.submit('python3 loop.py')
    await t.wait(60)
    expect(t.text()).toContain('tick\n')
    t.con.interrupt()
    await t.settle()
    expect(t.text()).toContain('KeyboardInterrupt\n')
    expect(await t.type('echo $?')).toContain('echo $?\n130\n')
  })
})
