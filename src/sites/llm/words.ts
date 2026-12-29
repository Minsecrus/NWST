// 中英对照：课上和报错里碰得到的词。整段翻译做不到，碰到就老实说。
const TEXT = `
limit 极限|sequence 数列|series 级数|convergence 收敛|converge 收敛|divergence 发散，在场论里是散度|diverge 发散|bounded 有界的|monotone 单调的|supremum 上确界|infimum 下确界|continuous 连续的|continuity 连续性|derivative 导数|differentiable 可导的，可微的|integral 积分|definite integral 定积分|theorem 定理|lemma 引理|corollary 推论|proof 证明|proposition 命题|definition 定义|axiom 公理|necessary and sufficient 充分必要的|if and only if 当且仅当|without loss of generality 不失一般性|contradiction 矛盾|by contradiction 用反证法|induction 归纳法|subset 子集|neighborhood 邻域|matrix 矩阵|determinant 行列式|eigenvalue 特征值|eigenvector 特征向量|rank 秩|linear independence 线性无关|vector space 线性空间，向量空间|basis 基|orthogonal 正交的|transpose 转置|inverse 逆，反的|identity matrix 单位矩阵|probability 概率|variance 方差|expectation 期望|random variable 随机变量|distribution 分布
velocity 速度（有方向）|speed 速率，速度的大小|acceleration 加速度|momentum 动量|angular momentum 角动量|torque 力矩|inertia 惯性|moment of inertia 转动惯量|friction 摩擦力|conservation 守恒|kinetic energy 动能|potential energy 势能|oscillation 振动|resonance 共振|damping 阻尼|frame of reference 参考系|rigid body 刚体|center of mass 质心|uncertainty 不确定度|significant figures 有效数字
compiler 编译器|linker 链接器|variable 变量|pointer 指针|array 数组|string 字符串，也有绳子的意思|recursion 递归|loop 循环|overflow 溢出|underflow 下溢|two's complement 补码|floating point 浮点数|bit 比特，位|byte 字节|register 寄存器|instruction 指令|instruction set 指令集|opcode 操作码|operand 操作数|stack 栈|heap 堆|queue 队列|cache 高速缓存|interrupt 中断|assembly 汇编|assembler 汇编器|gate 门电路，门|adder 加法器|flip-flop 触发器|latch 锁存器|finite state machine 有限状态机|undefined behavior 未定义行为|memory leak 内存泄漏|dangling pointer 悬空指针|breakpoint 断点|debug 调试|repository 仓库|branch 分支|commit 提交|merge 合并|revert 撤回，新加一次反向的提交|deprecated 已不推荐使用|latency 延迟|throughput 吞吐量|bandwidth 带宽|checksum 校验和|redundancy 冗余|fault tolerance 容错|consensus 共识|feedback 反馈|cybernetics 控制论|occupancy 占用，在场人数|quorum 法定人数，够数才能作决定的人数|override 覆盖，越过原来的设定|legacy 遗留的，老的|deadline 截止时间|syllabus 课程大纲|prerequisite 先修课|office hour 答疑时间|credit 学分|transcript 成绩单|extension 延期，也有扩展的意思|plagiarism 抄袭|academic integrity 学术诚信|dormitory 宿舍|canteen 食堂|scholarship 奖学金
`
export const WORDS: [en: string, zh: string][] = TEXT.trim().split(/[|\n]/).map((x) => { const at = x.search(/ [\u4e00-\u9fff]/); return [x.slice(0, at), x.slice(at + 1)] })

/** 报错的整句 */
const LINES: [RegExp, string][] = [
  [/IndentationError|TabError/i, '缩进不对。冒号后面的下一行要往里缩，同一层的语句要对齐，空格和 Tab 不要混着用。'],
  [/SyntaxError|invalid syntax/i, '语法不对。看报出来的那一行，也看它的上一行，多半是少了括号、引号或者冒号。'],
  [/NameError/i, '用了一个没有定义过的名字，先看是不是拼错了，或者定义写在了后面。'],
  [/ModuleNotFoundError|ImportError|No module named/i, '没有装这个包。先激活虚拟环境，再 `pip install 包名`。'],
  [/TypeError/i, '类型不对，最常见的是字符串和数字直接相加，用 `str()` 或 `int()` 转一下。'],
  [/IndexError/i, '下标超出了范围。长度为 n 的列表，最后一个下标是 n − 1。'],
  [/KeyError/i, '字典里没有这个键，用 `d.get(k)` 可以避免报错。'],
  [/segmentation fault/i, '段错误：程序访问了不属于它的内存。多半是数组越界，或者用了空指针。'],
  [/undefined reference to/i, '链接时找不到这个函数的实现。要么是函数没写，要么是少加了库，用了 sqrt 要在命令末尾加 `-lm`。'],
  [/permission denied/i, '没有权限。自己写的脚本多半是没有执行权限，`chmod +x 文件名`。'],
  [/no such file or directory/i, '没有这个文件或目录。先 `ls` 看看在不在，再看是不是站错了目录。'],
  [/command not found/i, '没有这个命令。先看是不是拼错了；在一〇八上多半是没有 `module load`。'],
  [/connection refused/i, '机器在，但是那个端口没有程序在听。'],
  [/connection timed out|operation timed out/i, '一直没有回应。地址不对、机器没开，或者中间被拦住了。'],
  [/implicit declaration of function/i, '用了没有声明过的函数，多半是少写了头文件。'],
  [/expected .*;.* before/i, '这一行之前少了一个分号，通常在上一行末尾。'],
  [/index out of range/i, '下标超出了范围。长度为 n 时，最后一个下标是 n − 1。'],
  [/cannot allocate memory|out of memory/i, '内存不够了。'],
  [/disk quota exceeded/i, '自己的空间用满了，删掉一些再写。'],
  [/access denied/i, '拒绝访问，你的账号没有这个权限。'],
  [/seed expired/i, '种子已经过期，要用最新的那一个。'],
  [/token mismatch/i, '口令对不上。算口令时用到的几项里至少有一项和对方的不一样。'],
  [/user unknown/i, '没有这个收件人，信退回来了。'],
]
const norm = (s: string) => s.toLowerCase().replace(/[’`]/g, "'").trim()

export function translate(q: string): string | null {
  const err = LINES.find(([re]) => re.test(q))
  const asks = /翻译|英文(怎么说|是什么|叫什么)?|中文(意思|是什么)|用英语|怎么说|什么意思|是啥意思|是什么意思|含义/.test(q)
  if (err && (asks || /怎么|为什么|编译|报/.test(q) || q.trim().length < 60 && /^[\x20-\x7e’‘]+$/.test(q.trim()))) return err[1]
  if (!asks) return null
  const en = norm(q.replace(/翻译(成|为)?(中文|英文)?|是什么意思|什么意思|是啥意思|怎么说|用英语|英文|中文|是什么|意思|叫什么|一下|帮我|把|请|这个词|单词|[“”"：:，,。？?]/g, ' ')).replace(/\s+/g, ' ').trim()
  const latin = en.replace(/[^a-z' -]/g, ' ').replace(/\s+/g, ' ').trim()
  if (latin && latin.length > 1) {
    const hit = WORDS.find(([w]) => w === latin || w === latin.replace(/s$/, ''))
    if (hit) return `${hit[0]}：${hit[1]}。`
    if (latin.split(' ').length < 3) return null
    const got = WORDS.filter(([w]) => new RegExp(`\\b${w.replace(/[^a-z' -]/g, '')}s?\\b`).test(latin))
    return `整句翻译我靠不住，会把话说得很顺但是意思不对。${got.length ? `能帮上的是里面的术语：\n${got.map(([a, b]) => `${a}：${b}`).join('\n')}` : '拆成单词或者短语问我，术语我认得一些。'}`
  }
  const zh = en.replace(/[^\u4e00-\u9fff]/g, '')
  if (!zh || !/英|翻译/.test(q)) return null
  const hit = WORDS.filter(([, z]) => z.split(/[，（]/)[0].replace(/的$/, '') === zh.replace(/的$/, ''))
  if (hit.length) return `${hit.map(([w]) => w).join('，或者 ')}。`
  return zh.length > 6 ? '整句翻成英文我靠不住。先用自己会的词写一版，外语教学中心的写作辅导室在 3C308，周二、周四下午可以一对一改。' : null
}
