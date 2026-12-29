# LC-3 指令表

16 位一条，高 4 位是操作码。PC 一律是**加过一**的。

| 指令 | 编码 | 做什么 |
| :--- | :--- | :--- |
| ADD | `0001 DR SR1 0 00 SR2` | DR = SR1 + SR2 |
| ADD | `0001 DR SR1 1 imm5` | DR = SR1 + imm5 |
| AND | `0101 DR SR1 0 00 SR2` | DR = SR1 & SR2 |
| AND | `0101 DR SR1 1 imm5` | DR = SR1 & imm5 |
| NOT | `1001 DR SR 111111` | DR = ~SR |
| BR | `0000 n z p PCoffset9` | 条件满足就跳 |
| LD | `0010 DR PCoffset9` | DR = mem[PC + 偏移] |
| LDI | `1010 DR PCoffset9` | DR = mem[mem[PC + 偏移]] |
| LDR | `0110 DR BaseR offset6` | DR = mem[BaseR + 偏移] |
| LEA | `1110 DR PCoffset9` | DR = PC + 偏移，只算地址，不读内存 |
| ST | `0011 SR PCoffset9` | mem[PC + 偏移] = SR |
| JSR | `0100 1 PCoffset11` | R7 = PC，跳 |
| JMP | `1100 000 BaseR 000000` | PC = BaseR。BaseR 是 R7 时写作 RET |
| TRAP | `1111 0000 trapvect8` | 系统调用，x25 是停机 |

没有减法：`NOT` 再 `ADD #1` 再 `ADD`。

没有乘法：循环加。

清零：`AND R0, R0, #0`。
