// 看代码：真的编译、真的跑一遍，再一行行说在干什么。
import { check, CError, execute, preprocess } from '@/kernel/sh/cc'
import { python } from '@/sites/hpc/py'

export type Lang = 'c' | 'python'
/** 从提问里把代码拣出来 */
export function codeIn(q: string): { code: string; lang: Lang; rest: string } | null {
  const fence = /```(\w*)\n?([\s\S]*?)```/.exec(q)
  const code = (fence ? fence[2] : q).replace(/\r/g, '')
  const isC = /#include\s*[<"]|\bint\s+main\s*\(|\bprintf\s*\(|\bscanf\s*\(|^\s*(?:int|double|char|float|void|long|unsigned)\s+\*?\w+\s*(?:\(|=|;|\[)/m.test(code) || /;\s*$/m.test(code) && /[{}]/.test(code)
  const isPy = /^\s*(?:def |import |from \w+ import|for .+ in .+:|while .+:|if .+:|class \w+.*:|print\()/m.test(code) && !/;\s*$/m.test(code)
  const lang: Lang | undefined = fence?.[1] === 'c' || (isC && !isPy) ? 'c' : /^py/.test(fence?.[1] ?? '') || isPy ? 'python' : fence && isC ? 'c' : undefined
  if (!lang) return null
  if (fence) return { code: code.trim(), lang, rest: q.replace(fence[0], ' ').trim() }
  // 没有用反引号包起来：开头和结尾的中文算提问
  const rows = code.split('\n')
  const talk = (l: string) => /[\u4e00-\u9fff]/.test(l) && !/["'#/]|printf|print/.test(l)
  let [a, b] = [0, rows.length]
  while (a < b && (talk(rows[a]) || !rows[a].trim())) a++
  while (b > a && (talk(rows[b - 1]) || !rows[b - 1].trim())) b--
  if (a >= b) return null
  return { code: rows.slice(a, b).join('\n'), lang, rest: [...rows.slice(0, a), ...rows.slice(b)].join(' ').trim() }
}

interface Ran {
  ok: boolean
  /** 编译器或解释器的话 */
  complaint: string
  output: string
  code: number
  wait?: boolean
}
function runC(src: string): Ran {
  const full = /#include/.test(src) ? src : `#include <stdio.h>\n#include <stdlib.h>\n#include <string.h>\n#include <math.h>\n${src}`
  const shift = full === src ? 0 : 4
  const has = /\bmain\s*\(/.test(src)
  try {
    const unit = preprocess('a.c', full, () => null, {})
    const r = check([unit], { wall: true, std: 'gnu17' } as Parameters<typeof check>[1])
    const says = r.diags.map((d) => `第 ${d.line - shift} 行，${d.kind === 'warning' ? '警告' : '错误'}：${d.msg}${why(d.msg)}`)
    const bad = r.diags.some((d) => d.kind !== 'warning')
    if (bad || !has) return { ok: !bad, complaint: says.join('\n'), output: '', code: 0 }
    const x = execute([unit], ['./a'], '', true, { read: () => null, write: () => false, now: () => new Date(2026, 8, 21) })
    return { ok: true, complaint: says.join('\n'), output: x.log.map(([, t]) => t).join(''), code: x.code, wait: x.wait }
  } catch (e) {
    if (e instanceof CError) return { ok: false, complaint: `第 ${e.d.line - shift} 行，错误：${e.d.msg}${why(e.d.msg)}`, output: '', code: 1 }
    throw e
  }
}
function runPy(src: string): Ran {
  let output = ''
  let complaint = ''
  let wait = false
  const code = python(src, 'a.py', {
    read: () => null, write: () => false, exists: () => false, out: (t) => void (output += t), err: (t) => void (complaint += t), sleep() {}, time: () => 1790000000, env: {}, argv: ['a.py'],
    stdin: { get text() { wait = true; return '' }, set text(_: string) {} }, load: () => null,
  })
  return { ok: !complaint, complaint: complaint.trim(), output, code, wait: wait && /EOFError/.test(complaint) }
}

/** 编译器的话翻成人话 */
const WHY: [RegExp, string][] = [
  [/expected [‘'];[’'] before/, '。前一行末尾少了分号'],
  [/undeclared/, '。这个名字没有声明过，看看是不是拼错了，或者声明写在了后面'],
  [/implicit declaration of function/, '。用了没有声明的函数，多半是少写了头文件'],
  [/suggest parentheses around assignment/, '。条件里写成了一个等号，是赋值，不是比较'],
  [/unused variable/, '。声明了没有用'],
  [/makes pointer from integer|incompatible/, '。类型对不上'],
  [/format [‘']%\w+[’'] expects/, '。printf 或 scanf 的格式和后面的变量类型对不上，scanf 记得加 &'],
  [/expected declaration or statement at end/, '。花括号没有配对，少了一个 }'],
  [/control reaches end of non-void/, '。有的分支没有 return'],
  [/comparison (of|between)|different signedness/, '。有符号数和无符号数放在一起比，负数会变成很大的正数'],
  [/may be used uninitialized|is used uninitialized/, '。还没赋值就用了'],
]
const why = (m: string) => WHY.find(([re]) => re.test(m))?.[1] ?? ''
const PYWHY: [RegExp, string][] = [
  [/NameError/, '用了一个没有定义过的名字，先看是不是拼错了。'],
  [/IndentationError/, '缩进不对。同一层的语句要对齐，冒号后面的下一行要往里缩。'],
  [/expected ':'/, 'if、for、while、def 这一行末尾要有冒号。'],
  [/SyntaxError/, '语法不对，看报出来的那一行，也看它的上一行。'],
  [/can only concatenate str|unsupported operand/, '字符串和数字不能直接相加，用 str() 或 int() 转一下，或者写成 f 字符串。'],
  [/IndexError/, '下标超出了范围。长度为 n 的列表，最后一个下标是 n − 1。'],
  [/KeyError/, '字典里没有这个键，用 d.get(k) 可以避免报错。'],
  [/ZeroDivisionError/, '除数是零。'],
  [/ModuleNotFoundError/, '没有装这个包。我这里只有标准库。'],
  [/invalid literal for int/, 'int() 只认纯数字的字符串，先 strip()，或者检查输入。'],
  [/RecursionError/, '递归没有停下来，检查出口条件。'],
  [/Killed/, '跑了很久没有停，多半是死循环。'],
]

const say = (l: string): string | null => {
  const s = l.trim().replace(/\s*\/\/.*$|\s+#\s.*$/g, '')
  const m = (re: RegExp) => re.exec(s)
  let x: RegExpExecArray | null
  if ((x = m(/^#include\s*[<"]([\w.]+)[>"]/))) return `引入 ${x[1]}，${({ 'stdio.h': 'printf、scanf 在里面', 'stdlib.h': 'malloc、atoi、rand 在里面', 'string.h': '处理字符串的函数在里面', 'math.h': 'sqrt、sin 在里面，编译时要加 -lm' } as Record<string, string>)[x[1]] ?? '用到其中的声明'}。`
  if ((x = m(/^#define\s+(\w+)\s+(.+)/))) return `以后写 ${x[1]} 就等于写 ${x[2]}。`
  if (m(/^int\s+main\s*\(/)) return '程序从这里开始执行。'
  if ((x = m(/^(?:static\s+)?([\w ]+?[ *]+)(\w+)\s*\(([^)]*)\)\s*\{?$/)) && !/^(return|else|if|while|for)/.test(s)) return `定义函数 ${x[2]}，${x[3].trim() && x[3].trim() !== 'void' ? `收 ${x[3].trim()}` : '不收参数'}，${/void\s*$/.test(x[1]) ? '不返回值' : `返回 ${x[1].trim()}`}。`
  if ((x = m(/^for\s*\(\s*(?:int\s+)?(\w+)\s*=\s*([^;]+);\s*\1\s*(<=?|>=?)\s*([^;]+);\s*(.+?)\)\s*\{?$/))) { const down = x[3][0] === '>'; return `循环，${x[1]} 从 ${x[2].trim()} ${down ? '往下' : ''}走到 ${x[4].trim()}${x[3].length === 1 ? (down ? ' 之前' : ' 之前（取不到它）') : '（包括它）'}，每次 ${x[5].trim()}。` }
  if ((x = m(/^while\s*\((.+)\)\s*\{?$/))) return x[1] === '1' ? '一直循环，靠里面的 break 出来。' : `只要 ${x[1]} 成立就继续循环。`
  if ((x = m(/^(?:\}\s*)?else\s+if\s*\((.+)\)\s*\{?$/))) return `否则，如果 ${x[1]}。`
  if ((x = m(/^if\s*\((.+)\)\s*(.*)$/))) return `如果 ${x[1]}${x[2] && x[2] !== '{' ? `，就执行 ${x[2]}` : '，执行下面这块'}。`
  if (m(/^(?:\}\s*)?else\s*\{?$|^else:$/)) return '上面的条件都不成立时，走这里。'
  if ((x = m(/^scanf\s*\(\s*(".*?")\s*,\s*(.+)\)\s*;/))) return `从输入读，按 ${x[1]} 的格式存进 ${x[2].replace(/&/g, '')}。`
  if ((x = m(/^printf\s*\(\s*(".*?")\s*(?:,\s*(.+))?\)\s*;/))) return x[2] ? `按 ${x[1]} 的格式打印 ${x[2]}。` : `打印 ${x[1]}。`
  if ((x = m(/^return\s*(.*?);?$/))) return x[1] ? `返回 ${x[1]}。` : '从这里返回。'
  if ((x = m(/^def\s+(\w+)\s*\((.*)\).*:$/))) return `定义函数 ${x[1]}，${x[2] ? `参数是 ${x[2]}` : '没有参数'}。`
  if ((x = m(/^for\s+(.+?)\s+in\s+range\((.+)\)\s*:$/))) { const a = x[2].split(',').map((t) => t.trim()); return `循环，${x[1]} 从 ${a.length > 1 ? a[0] : '0'} 走到 ${a.length > 1 ? a[1] : a[0]} 之前${a[2] ? `，每次加 ${a[2]}` : ''}。` }
  if ((x = m(/^for\s+(.+?)\s+in\s+(.+):$/))) return `依次取出 ${x[2]} 里的每一个，叫它 ${x[1]}。`
  if ((x = m(/^while\s+(.+):$/))) return `只要 ${x[1]} 成立就继续循环。`
  if ((x = m(/^elif\s+(.+):$/))) return `否则，如果 ${x[1]}。`
  if ((x = m(/^if\s+(.+):$/))) return `如果 ${x[1]}，执行下面缩进的这块。`
  if ((x = m(/^import\s+(.+)$|^from\s+(\S+)\s+import\s+(.+)$/))) return x[1] ? `引入 ${x[1]}。` : `从 ${x[2]} 里拿出 ${x[3]}。`
  if ((x = m(/^print\((.*)\)$/))) return x[1] ? `打印 ${x[1]}。` : '空一行。'
  if ((x = m(/^(?:int|double|float|char|long long|long|unsigned)\s+(\w+)\s*=\s*(.+);$/))) return `${x[1]} 一开始是 ${x[2]}。`
  if ((x = m(/^(?:int|double|float|char|long long|long|unsigned)\s+(.+);$/))) return `准备好变量 ${x[1]}${/\[/.test(x[1]) ? '' : '，这时里面的值还不确定'}。`
  if ((x = m(/^(\w+(?:\[.+?\])?)\s*(\+|-|\*|\/|%)=\s*(.+?);?$/))) return `${x[1]} ${{ '+': '加上', '-': '减去', '*': '乘以', '/': '除以', '%': '对它取余：' }[x[2]]} ${x[3]}。`
  if ((x = m(/^(\w+)(\+\+|--);$/))) return `${x[1]} ${x[2] === '++' ? '加' : '减'} 1。`
  if ((x = m(/^([\w[\], ]+?)\s*=\s*(.+?);?$/))) return `把 ${x[2]} 记到 ${x[1].trim()}。`
  if (m(/^break;?$/)) return '跳出循环。'
  if (m(/^continue;?$/)) return '这一轮到此为止，直接进下一轮。'
  return null
}

const clip = (s: string, rows = 12) => { const l = s.trimEnd().split('\n'); return l.slice(0, rows).join('\n') + (l.length > rows ? '\n…' : '') }

export function explain(code: string, lang: Lang, rest: string): string {
  const r = lang === 'c' ? runC(code) : runPy(code)
  const out: string[] = []
  if (!r.ok && !r.wait) {
    if (lang === 'c') out.push(`编译不过去。\n\n${r.complaint}`)
    else out.push(`跑不通：\n\`\`\`\n${clip(r.complaint, 8)}\n\`\`\`\n${PYWHY.find(([re]) => re.test(r.complaint))?.[1] ?? ''}`)
    if (/改|错|为什么|怎么回事|bug|报错/i.test(rest) || r.complaint) return out.join('\n\n')
  }
  if (r.wait) out.push('它要等输入，我没有往下跑。')
  else if (r.output) out.push(`我照着跑了一遍，输出是：\n\`\`\`\n${clip(r.output)}\n\`\`\``)
  if (r.code === 139) out.push('然后段错误了。多半是数组越界，或者用了空指针。')
  if (r.code === 137) out.push('然后一直没有停，被我终止了。看看循环的条件会不会变成假。')
  if (lang === 'c' && r.complaint) out.push(`能编译，不过有几句要看：\n\n${r.complaint}`)

  const rows = code.split('\n').map((l, i) => [i + 1, say(l)] as const).filter((x): x is readonly [number, string] => !!x[1])
  if (!rows.length) return out.join('\n\n') || '这一段太碎了，看不出在做什么。把整个函数贴过来。'
  out.push(`从上往下看：\n${rows.slice(0, 16).map(([i, t]) => `第 ${i} 行，${t}`).join('\n')}${rows.length > 16 ? '\n后面的写法和前面差不多，想问哪一行单独贴给我。' : ''}`)
  return out.join('\n\n')
}

// ————— 常用的小程序，都编译过、跑过

interface Piece {
  re: RegExp
  name: string
  c: string
  py: string
  tip: string
}
const main = (body: string, head = '') => `#include <stdio.h>\n${head}\nint main(void)\n{\n${body}\n    return 0;\n}`
export const PIECES: Piece[] = [
  { re: /hello ?world|你好世界/i, name: 'hello world', c: main('    printf("hello, world\\n");'), py: 'print("hello, world")', tip: 'C 的要先编译再运行：`gcc -Wall -o hello hello.c && ./hello`。' },
  { re: /冒泡/, name: '冒泡排序', c: main('    int a[] = {5, 2, 8, 1, 9};\n    int n = sizeof a / sizeof a[0];\n    for (int i = 0; i < n - 1; i++)\n        for (int j = 0; j < n - 1 - i; j++)\n            if (a[j] > a[j + 1]) {\n                int t = a[j];\n                a[j] = a[j + 1];\n                a[j + 1] = t;\n            }\n    for (int i = 0; i < n; i++)\n        printf("%d ", a[i]);\n    printf("\\n");'), py: 'a = [5, 2, 8, 1, 9]\nn = len(a)\nfor i in range(n - 1):\n    for j in range(n - 1 - i):\n        if a[j] > a[j + 1]:\n            a[j], a[j + 1] = a[j + 1], a[j]\nprint(a)', tip: '每一轮把剩下的里面最大的推到最后，所以内层循环每轮少走一步。' },
  { re: /选择排序/, name: '选择排序', c: main('    int a[] = {5, 2, 8, 1, 9};\n    int n = 5;\n    for (int i = 0; i < n - 1; i++) {\n        int k = i;\n        for (int j = i + 1; j < n; j++)\n            if (a[j] < a[k])\n                k = j;\n        int t = a[i];\n        a[i] = a[k];\n        a[k] = t;\n    }\n    for (int i = 0; i < n; i++)\n        printf("%d ", a[i]);\n    printf("\\n");'), py: 'a = [5, 2, 8, 1, 9]\nfor i in range(len(a) - 1):\n    k = min(range(i, len(a)), key=lambda j: a[j])\n    a[i], a[k] = a[k], a[i]\nprint(a)', tip: '每一轮找出剩下的里面最小的，换到前面。' },
  { re: /二分/, name: '二分查找', c: main('    int a[] = {1, 3, 5, 7, 9, 11};\n    int x = 7, lo = 0, hi = 5, at = -1;\n    while (lo <= hi) {\n        int mid = lo + (hi - lo) / 2;\n        if (a[mid] == x) {\n            at = mid;\n            break;\n        }\n        if (a[mid] < x)\n            lo = mid + 1;\n        else\n            hi = mid - 1;\n    }\n    printf("%d\\n", at);'), py: 'a, x = [1, 3, 5, 7, 9, 11], 7\nlo, hi, at = 0, len(a) - 1, -1\nwhile lo <= hi:\n    mid = (lo + hi) // 2\n    if a[mid] == x:\n        at = mid\n        break\n    if a[mid] < x:\n        lo = mid + 1\n    else:\n        hi = mid - 1\nprint(at)', tip: '前提是已经排好序。每次扔掉一半，一百万个数最多看二十次。' },
  { re: /素数|质数/, name: '找素数', c: main('    for (int n = 2; n <= 50; n++) {\n        int ok = 1;\n        for (int d = 2; d * d <= n; d++)\n            if (n % d == 0) {\n                ok = 0;\n                break;\n            }\n        if (ok)\n            printf("%d ", n);\n    }\n    printf("\\n");'), py: 'for n in range(2, 51):\n    if all(n % d for d in range(2, int(n ** 0.5) + 1)):\n        print(n, end=" ")\nprint()', tip: '试除只要试到平方根。比它大的因子，一定配着一个比它小的，前面已经试过了。' },
  { re: /斐波那契|fib/i, name: '斐波那契数列', c: main('    long long a = 0, b = 1;\n    for (int i = 0; i < 20; i++) {\n        printf("%lld ", a);\n        long long t = a + b;\n        a = b;\n        b = t;\n    }\n    printf("\\n");'), py: 'a, b = 0, 1\nfor _ in range(20):\n    print(a, end=" ")\n    a, b = b, a + b\nprint()', tip: '用递归也能写，但会把同样的东西算很多遍，算到第四十几个就明显慢了。' },
  { re: /最大公约数|gcd|辗转相除/i, name: '最大公约数', c: main('    printf("%d\\n", gcd(48, 36));', '\nint gcd(int a, int b)\n{\n    while (b != 0) {\n        int r = a % b;\n        a = b;\n        b = r;\n    }\n    return a;\n}\n'), py: 'def gcd(a, b):\n    while b:\n        a, b = b, a % b\n    return a\n\nprint(gcd(48, 36))', tip: '能同时整除 a 和 b 的数，也能同时整除 b 和余数，所以换过去答案不变。' },
  { re: /阶乘/, name: '阶乘', c: main('    long long r = 1;\n    for (int i = 2; i <= 20; i++)\n        r *= i;\n    printf("%lld\\n", r);'), py: 'r = 1\nfor i in range(2, 21):\n    r *= i\nprint(r)', tip: 'C 里用 int 算到 13 就溢出了，long long 能撑到 20。Python 的整数没有上限。' },
  { re: /九九|乘法表/, name: '九九乘法表', c: main('    for (int i = 1; i <= 9; i++) {\n        for (int j = 1; j <= i; j++)\n            printf("%d*%d=%-3d", j, i, i * j);\n        printf("\\n");\n    }'), py: 'for i in range(1, 10):\n    for j in range(1, i + 1):\n        print(f"{j}*{i}={i * j:<3}", end="")\n    print()', tip: '内层走到 i 为止，所以是个三角形。' },
  { re: /闰年/, name: '判断闰年', c: main('    int y = 2026;\n    int leap = (y % 4 == 0 && y % 100 != 0) || y % 400 == 0;\n    printf("%s\\n", leap ? "yes" : "no");'), py: 'y = 2026\nprint("yes" if (y % 4 == 0 and y % 100 != 0) or y % 400 == 0 else "no")', tip: '能被 4 整除又不能被 100 整除，或者能被 400 整除。' },
  { re: /反转|倒序|倒过来|回文/, name: '反转字符串', c: main('    char s[] = "nwst";\n    int n = strlen(s);\n    for (int i = 0; i < n / 2; i++) {\n        char t = s[i];\n        s[i] = s[n - 1 - i];\n        s[n - 1 - i] = t;\n    }\n    printf("%s\\n", s);', '#include <string.h>\n'), py: 's = "nwst"\nprint(s[::-1])', tip: '两头对换，走到中间为止。走到底会换回原样。' },
  { re: /统计|出现次数|计数|词频/, name: '数每个字母出现几次', c: main('    char s[] = "banana";\n    int n[26] = {0};\n    for (int i = 0; s[i]; i++)\n        n[s[i] - \'a\']++;\n    for (int i = 0; i < 26; i++)\n        if (n[i])\n            printf("%c %d\\n", i + \'a\', n[i]);'), py: 'n = {}\nfor c in "banana":\n    n[c] = n.get(c, 0) + 1\nfor c in sorted(n):\n    print(c, n[c])', tip: '拿字母减去 \'a\' 当下标，正好是 0 到 25。' },
]
/** “帮我写一个冒泡排序” */
export function write(q: string): string | null {
  if (!/写|实现|代码|程序|怎么(编|做)|示例|例子/.test(q)) return null
  const p = PIECES.find((x) => x.re.test(q))
  if (!p) return null
  const py = /python|py\b/i.test(q)
  return `\`\`\`\n${py ? p.py : p.c}\n\`\`\`\n${py && /编译/.test(p.tip) ? '存成 `a.py`，`python3 a.py`。' : p.tip}${py ? '' : '要 Python 的话说一声。'}\n\n是作业的话自己再写一遍，这种题查重一查一个准。`
}
export { runC, runPy }
