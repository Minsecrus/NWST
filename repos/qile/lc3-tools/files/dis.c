/* LC-3 反汇编。用法：./dis prog.hex
 * 格式和 lab2 的模拟器一样：第一行是起始地址，后面每行一个 16 位的十六进制数，分号后面是注释 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

/* 取 w 的低 n 位，按补码扩展 */
int sext(int w, int n) {
    int v = w & ((1 << n) - 1);
    return v >> (n - 1) & 1 ? v - (1 << n) : v;
}

void trap(int v) {
    switch (v) {
    case 0x20: printf("GETC"); break;
    case 0x21: printf("OUT"); break;
    case 0x22: printf("PUTS"); break;
    case 0x23: printf("IN"); break;
    case 0x25: printf("HALT"); break;
    default: printf("TRAP x%02X", v);
    }
}

void dis(int pc, int w) {
    static char *mem[] = {"BR", "ADD", "LD", "ST", "JSR", "AND", "LDR", "STR",
                          "RTI", "NOT", "LDI", "STI", "JMP", "?", "LEA", "TRAP"};
    int op = w >> 12 & 15, a = w >> 9 & 7, b = w >> 6 & 7;
    switch (op) {
    case 0:
        printf("BR%s%s%s x%04X", w & 0x800 ? "n" : "", w & 0x400 ? "z" : "", w & 0x200 ? "p" : "", (pc + 1 + sext(w, 9)) & 0xffff);
        break;
    case 1: case 5:
        if (w & 0x20) printf("%s R%d, R%d, #%d", mem[op], a, b, sext(w, 5));
        else printf("%s R%d, R%d, R%d", mem[op], a, b, w & 7);
        break;
    case 2: case 3: case 10: case 11: case 14:
        printf("%s R%d, x%04X", mem[op], a, (pc + 1 + sext(w, 9)) & 0xffff);
        break;
    case 4:
        if (w & 0x800) printf("JSR x%04X", (pc + 1 + sext(w, 11)) & 0xffff);
        else printf("JSRR R%d", b);
        break;
    case 6: case 7:
        printf("%s R%d, R%d, #%d", mem[op], a, b, sext(w, 6));
        break;
    case 9: printf("NOT R%d, R%d", a, b); break;
    case 12: b == 7 ? printf("RET") : printf("JMP R%d", b); break;
    case 15: trap(w & 255); break;
    default: printf("%s", mem[op]);
    }
}

int main(int argc, char **argv) {
    char line[256];
    int pc = -1;
    FILE *fp = argc > 1 ? fopen(argv[1], "r") : stdin;
    if (!fp) {
        fprintf(stderr, "打不开 %s\n", argv[1]);
        return 1;
    }
    while (fgets(line, sizeof line, fp)) {
        char *end;
        int w = (int)strtol(line, &end, 16);
        if (end == line) continue;
        if (pc < 0) {
            pc = w;
            continue;
        }
        printf("x%04X  %04X  ", pc, w);
        dis(pc++, w);
        printf("\n");
    }
    return 0;
}
