# Lab 2 LC-3 模拟器

写一个程序，让它假装自己是一台 LC-3。

书上第 4、5 章讲了 LC-3 每条指令做什么，这次把它们翻译成 C。写完之后你会发现，一台计算机的核心就是一个 `while` 循环：取指令，看看是哪一条，照做，然后取下一条。

## 文件

- `sim.c`，要改、要交的只有它。读文件、打印寄存器已经写好，`ADD` 也写好了，照着它写别的
- `lc3.h`，常量和宏
- `tests/`，几个编好的小程序

```
make
./sim tests/count.hex
./sim -t tests/count.hex    # 每执行一条指令打印一次寄存器
```

## 要实现的指令

| 指令 | 编码（15 到 0 位） | 做什么 |
| :--- | :--- | :--- |
| ADD | `0001 DR SR1 000 SR2` 或 `0001 DR SR1 1 imm5` | DR = SR1 + SR2（或 imm5） |
| AND | `0101 DR SR1 000 SR2` 或 `0101 DR SR1 1 imm5` | DR = SR1 & SR2（或 imm5） |
| NOT | `1001 DR SR 111111` | DR = ~SR |
| BR | `0000 n z p PCoffset9` | 条件满足就跳 |
| JMP | `1100 000 BaseR 000000` | PC = BaseR，BaseR 是 R7 时就是 RET |
| JSR | `0100 1 PCoffset11` 或 `0100 000 BaseR 000000` | R7 = PC，然后跳 |
| LD | `0010 DR PCoffset9` | DR = mem[PC + offset] |
| LDI | `1010 DR PCoffset9` | DR = mem[mem[PC + offset]] |
| LDR | `0110 DR BaseR offset6` | DR = mem[BaseR + offset] |
| LEA | `1110 DR PCoffset9` | DR = PC + offset |
| ST | `0011 SR PCoffset9` | mem[PC + offset] = SR |
| STI | `1011 SR PCoffset9` | mem[mem[PC + offset]] = SR |
| STR | `0111 SR BaseR offset6` | mem[BaseR + offset] = SR |
| TRAP | `1111 0000 trapvect8` | 见下 |

所有的 offset 和 imm5 都是补码，用之前要符号扩展。这个函数你在 lab1 写过。

写寄存器的指令要顺便更新条件码：ADD、AND、NOT、LD、LDI、LDR、LEA。

真的 LC-3 执行 TRAP 会跳进操作系统，这里先由模拟器代劳：

| 向量 | 名字 | 做什么 |
| :--- | :--- | :--- |
| x20 | GETC | 读一个字符到 R0，不回显 |
| x21 | OUT | 输出 R0 低 8 位对应的字符 |
| x22 | PUTS | 从 mem[R0] 开始输出，一个字一个字符，遇到 x0000 停 |
| x23 | IN | 打印提示，读一个字符到 R0，并回显 |
| x25 | HALT | 停机 |

## 程序文件

`.hex` 是纯文本，每行一个 16 位数，十六进制。第一行是起始地址，后面依次放进内存。分号后面是注释。

## 建议的顺序

1. `sext`。不写它，`ADD` 的立即数是错的。
2. AND、NOT、BR，然后 `count.hex` 就能跑了，它算 1 加到 10，停机时 R0 应当是 x0037。
3. LEA 和 PUTS，然后跑 `hello.hex`。
4. 剩下的读写内存指令。写完自己编几条指令测，不要等着助教给测试。

## 报告里回答

1. LC-3 的 `JMP R7` 和 `RET` 编码完全一样，为什么还要给它起两个名字？
2. 把一段数据当成指令来执行会怎么样？让 PC 跑进 `hello.hex` 的字符串里试一试，把 `-t` 的输出贴上来解释。
