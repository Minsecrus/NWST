/* sim.c - LC-3 模拟器
 *
 * 用法：./sim [-t] prog.hex
 */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include "lc3.h"

u16 mem[65536];
u16 reg[8];
u16 pc;

static char cc = 'Z';       /* 'N' 'Z' 'P'，任何时候只有一个成立 */
static int running = 1;
static int trace = 0;

/* 把低 n 位看成补码数，扩展到 16 位 */
static u16 sext(u16 x, int n)
{
    /* TODO */
    return x;
}

static void setcc(u16 v)
{
    if (v == 0)
        cc = 'Z';
    else if (v & 0x8000)
        cc = 'N';
    else
        cc = 'P';
}

static void trap(int vec)
{
    switch (vec) {
    case T_OUT:
        putchar(reg[0] & 0xff);
        break;
    case T_HALT:
        running = 0;
        break;
    /* TODO: GETC PUTS IN */
    default:
        fprintf(stderr, "x%04X: 没有实现的 TRAP x%02X\n", (u16)(pc - 1), vec);
        exit(1);
    }
}

static void step(void)
{
    u16 ir = mem[pc];
    int dr = BITS(ir, 11, 9);       /* ST STI STR 里它是 SR */
    int sr1 = BITS(ir, 8, 6);       /* 也是 BaseR */
    int sr2 = BITS(ir, 2, 0);

    pc++;
    switch (BITS(ir, 15, 12)) {
    case OP_ADD:
        if (BITS(ir, 5, 5))
            reg[dr] = reg[sr1] + sext(BITS(ir, 4, 0), 5);
        else
            reg[dr] = reg[sr1] + reg[sr2];
        setcc(reg[dr]);
        break;
    case OP_TRAP:
        trap(BITS(ir, 7, 0));
        break;
    /* TODO: 其余的指令 */
    default:
        fprintf(stderr, "x%04X: 没有实现的指令 x%04X\n", (u16)(pc - 1), ir);
        exit(1);
    }
}

static void dump(void)
{
    int i;

    printf("PC x%04X  CC %c ", pc, cc);
    for (i = 0; i < 8; i++)
        printf(" R%d x%04X", i, reg[i]);
    printf("\n");
}

static void load(char *name)
{
    FILE *fp = fopen(name, "r");
    char line[256];
    unsigned v;
    int addr = -1;

    if (!fp) {
        perror(name);
        exit(1);
    }
    while (fgets(line, sizeof line, fp)) {
        line[strcspn(line, ";")] = 0;
        if (sscanf(line, "%x", &v) != 1)
            continue;
        if (addr < 0)
            pc = addr = v;
        else
            mem[addr++ & 0xffff] = v;
    }
    fclose(fp);
}

int main(int argc, char **argv)
{
    if (argc > 1 && !strcmp(argv[1], "-t")) {
        trace = 1;
        argc--;
        argv++;
    }
    if (argc != 2) {
        fprintf(stderr, "用法：sim [-t] prog.hex\n");
        return 1;
    }
    load(argv[1]);
    while (running) {
        step();
        if (trace)
            dump();
    }
    printf("\n");
    dump();
    return 0;
}
