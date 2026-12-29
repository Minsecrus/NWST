/** /public/examples 下的示例，只读。文档和提交页的模板都用它们 */
export const EXAMPLES: Record<string, string> = {
  'hello.c': `#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv)
{
    int id = argc > 1 ? atoi(argv[1]) : 0;
    printf("hello from task %d\\n", id);
    return 0;
}
`,
  'pi.c': `/* 往边长为 1 的正方形里撒点，落在四分之一圆里的比例乘 4。用法：./pi 点数 编号 */
#include <stdio.h>
#include <stdlib.h>

int main(int argc, char **argv)
{
    int n = argc > 1 ? atoi(argv[1]) : 100000;
    int seed = argc > 2 ? atoi(argv[2]) : 0;
    int hit = 0;
    srand(2026 + seed);
    for (int i = 0; i < n; i++) {
        double x = rand() / (double)RAND_MAX;
        double y = rand() / (double)RAND_MAX;
        if (x * x + y * y <= 1.0)
            hit++;
    }
    printf("task %d: n = %d, pi = %.6f\\n", seed, n, 4.0 * hit / n);
    return 0;
}
`,
  'primes.py': `# 筛出 n 以内的素数。用法：python3 primes.py 1000
import sys

n = int(sys.argv[1]) if len(sys.argv) > 1 else 1000
ok = [True] * (n + 1)
ok[0:2] = [False, False]
i = 2
while i * i <= n:
    if ok[i]:
        for j in range(i * i, n + 1, i):
            ok[j] = False
    i += 1

p = [i for i in range(n + 1) if ok[i]]
print(f"{n} 以内有 {len(p)} 个素数，最大的是 {p[-1]}")
print("最后十个：", *p[-10:])
`,
  'collatz.py': `# 3n+1：从 n 开始，偶数除以 2，奇数乘 3 加 1，多少步到 1
import csv_out

rows = []
for n in range(1, 31):
    x, steps, top = n, 0, n
    while x != 1:
        x = x // 2 if x % 2 == 0 else 3 * x + 1
        steps += 1
        top = max(top, x)
    rows.append((n, steps, top))
    print(f"{n:>3} {steps:>4} {top:>6} {'#' * (steps // 4)}")

csv_out.save("collatz.csv", ("n", "steps", "top"), rows)
`,
  'csv_out.py': `# 把一张表写成 csv
def save(path, head, rows):
    with open(path, "w") as f:
        f.write(",".join(head) + "\\n")
        for r in rows:
            f.write(",".join(str(x) for x in r) + "\\n")
    print(f"写入 {path}，{len(rows)} 行")
`,
}

export interface Template {
  id: string
  name: string
  script: string
  /** 要先有的文件，从 /public/examples 复制到家目录 */
  needs?: string[]
}
const head = (j: string, p: string, ...more: string[]) => `#!/bin/bash\n#SBATCH -J ${j}\n#SBATCH -p ${p}\n${more.map((m) => `#SBATCH ${m}\n`).join('')}#SBATCH -o %x-%j.out\n`
export const TEMPLATES: Template[] = [
  { id: 'hello', name: '看看分到哪台机器', script: `${head('hello', 'debug', '-n 4', '-t 00:05:00')}\nsrun hostname\n` },
  { id: 'c', name: '编译并运行 C 程序', script: `${head('pi', 'debug', '-n 4', '-t 00:10:00')}\ncp /public/examples/pi.c .\ngcc -Wall -O2 -o pi pi.c\nsrun bash -c './pi 100000 $SLURM_PROCID'\n` },
  { id: 'python', name: 'Python 脚本', script: `${head('primes', 'debug', '-t 00:10:00')}\nmodule load python/3.12\npython /public/examples/primes.py 5000\n` },
  { id: 'sweep', name: '扫一组参数', script: `${head('sweep', 'cpu-epyc', '-c 4', '-t 01:00:00')}\ncp -n /public/examples/pi.c .\ngcc -O2 -o pi pi.c\nfor n in 1000 10000 100000; do\n    ./pi $n\ndone | tee sweep.txt\n` },
  { id: 'gpu', name: '用一张 GPU', script: `${head('mnist', 'gpu-a100', '--gres=gpu:1', '-c 8', '-t 00:30:00')}\nmodule load dl-examples\nnvidia-smi\nmnist_train --epochs 5 --lr 0.05\n` },
]
