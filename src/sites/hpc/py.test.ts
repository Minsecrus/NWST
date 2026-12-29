import { describe, expect, it } from 'vitest'
import { python } from './py'

function py(src: string, stdin = '') {
  let out = ''
  const files: Record<string, string> = { 'data.txt': '3\n4\n5\n' }
  const code = python(src, 'a.py', {
    read: (p) => files[p] ?? null, write: (p, t) => ((files[p] = t), true), exists: (p) => p in files, out: (t) => void (out += t), err: (t) => void (out += t),
    sleep() {}, time: () => 1790000000, env: { SLURM_CPUS_ON_NODE: '4' }, argv: ['a.py', '7'], stdin: { text: stdin }, load: (n) => (n === 'mine' ? 'def twice(x):\n    return 2 * x\n' : null),
  })
  return { out, code, files }
}
const CASES: [string, string][] = [
  ['print(1, 1.0, 7/2, 7//2, -7//2, -7%3, 2**100)', '1 1.0 3.5 3 -4 2 1267650600228229401496703205376\n'],
  ['print(0.1+0.2, 1e20, 1e-5, 3.0*2, round(2.5), round(3.14159, 2), int(3.9))', '0.30000000000000004 1e+20 1e-05 6.0 2 3.14 3\n'],
  ['x = [i*i for i in range(5) if i % 2]\nprint(x, len(x), sum(x), x[-1], x[::-1])', '[1, 9] 2 10 9 [9, 1]\n'],
  ['d = {"a": 1}\nd["b"] = 2\nfor k, v in d.items():\n    print(k, v, end=";")\nprint(d)', "a 1;b 2;{'a': 1, 'b': 2}\n"],
  ['print(f"{3.14159:.2f}|{42:>6}|{42:05d}|{1234567:,}|{0.256:.1%}|{\'ab\':^6}|{255:#x}")', '3.14|    42|00042|1,234,567|25.6%|  ab  |0xff\n'],
  ['print("%d %5.2f %s" % (3, 2.5, "x"), "{} {1}".replace("1", "") if False else "{0}-{1}".format(1, 2))', '3  2.50 x 1-2\n'],
  ['def fib(n):\n    return n if n < 2 else fib(n-1) + fib(n-2)\nprint([fib(i) for i in range(10)])', '[0, 1, 1, 2, 3, 5, 8, 13, 21, 34]\n'],
  ['def f(a, b=2, *c, **d):\n    return a, b, c, d\nprint(f(1), f(1, 3, 4, x=5))', "(1, 2, (), {}) (1, 3, (4,), {'x': 5})\n"],
  ['class A:\n    def __init__(self, n):\n        self.n = n\n    def __str__(self):\n        return f"A{self.n}"\nclass B(A):\n    def __init__(self):\n        super().__init__(9)\nprint(B(), isinstance(B(), A))', 'A9 True\n'],
  ['try:\n    1/0\nexcept ZeroDivisionError as e:\n    print("got", e)\nfinally:\n    print("done")', 'got division by zero\ndone\n'],
  ['import random\nrandom.seed(1)\nprint(random.random(), random.randint(1, 100))', '0.13436424411240122 98\n'],
  ['import math\nprint(math.pi, math.sqrt(2), math.floor(-1.5), math.gcd(12, 18), math.factorial(20))', '3.141592653589793 1.4142135623730951 -2 6 2432902008176640000\n'],
  ['a, *b = [1, 2, 3]\na, c = c0 = (5, 6)\nprint(a, b, c, c0)', '5 [2, 3] 6 (5, 6)\n'],
  ['i = 0\nwhile True:\n    i += 1\n    if i == 3: continue\n    if i > 5: break\n    print(i, end=" ")\nelse:\n    print("no")\nprint()', '1 2 4 5 \n'],
  ['with open("data.txt") as f:\n    print(sum(int(x) for x in f))', '12\n'],
  ['from collections import Counter\nprint(Counter("abracadabra").most_common(2))', "[('a', 5), ('b', 2)]\n"],
  ['import mine, sys, os\nprint(mine.twice(4), sys.argv[1], os.cpu_count(), os.environ["SLURM_CPUS_ON_NODE"])', '8 7 4 4\n'],
  ['s = {3, 1, 2} | {4}\nprint(sorted(s, reverse=True), 1 in s, not s)', '[4, 3, 2, 1] True False\n'],
  ['print("a,b,,c".split(","), " x ".strip(), "-".join(map(str, [1, 2])), "abc".upper().center(7, "*"))', "['a', 'b', '', 'c'] x 1-2 **ABC**\n"],
  ['x = 5\ndef g():\n    global x\n    x += 1\ng()\nprint(x, 1 < x <= 6, None is None, [1, 2] == [1, 2])', '6 True True True\n'],
  ['print(range(3), list(range(10, 0, -3)), type(1).__name__, bool([]))', 'range(0, 3) [10, 7, 4, 1] int False\n'],
]
describe('小 Python', () => {
  it.each(CASES)('%s', (src, want) => expect(py(src).out).toBe(want))
  it('报错和真的一样', () => {
    expect(py('def f(x):\n    return x + "a"\n\nf(1)\n')).toMatchObject({ code: 1, out: 'Traceback (most recent call last):\n  File "a.py", line 4, in <module>\n    f(1)\n  File "a.py", line 2, in f\n    return x + "a"\nTypeError: unsupported operand type(s) for +: \'int\' and \'str\'\n' })
    expect(py('import numpy as np').out).toContain("ModuleNotFoundError: No module named 'numpy'")
    expect(py('for i in range(3)\n    print(i)').out).toContain("line 1\n    for i in range(3)\nSyntaxError: expected ':'")
    expect(py('pritn(1)').out).toContain("NameError: name 'pritn' is not defined. Did you mean")
    expect(py('print([1][3])').out).toContain('IndexError: list index out of range')
    expect(py('if True:\nprint(1)').out).toContain('IndentationError')
  })
  it('写文件、读输入、死循环', () => {
    const r = py('with open("o.csv", "w") as f:\n    f.write("n,sq\\n")\n    for i in range(2):\n        print(i, i*i, sep=",", file=f)\nprint(input() + "!")', 'hey\n')
    expect(r.files['o.csv']).toBe('n,sq\n0,0\n1,1\n')
    expect(r.out).toBe('hey!\n')
    expect(py('while True: pass')).toMatchObject({ code: 137, out: 'Killed\n' })
  })
})
