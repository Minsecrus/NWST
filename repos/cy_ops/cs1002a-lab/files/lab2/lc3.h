#ifndef LC3_H
#define LC3_H

typedef unsigned short u16;

/* 取 x 的第 hi 位到第 lo 位 */
#define BITS(x, hi, lo) (((x) >> (lo)) & ((1 << ((hi) - (lo) + 1)) - 1))

enum {
    OP_BR, OP_ADD, OP_LD, OP_ST, OP_JSR, OP_AND, OP_LDR, OP_STR,
    OP_RTI, OP_NOT, OP_LDI, OP_STI, OP_JMP, OP_RES, OP_LEA, OP_TRAP
};

enum { T_GETC = 0x20, T_OUT, T_PUTS, T_IN, T_PUTSP, T_HALT };

extern u16 mem[65536];
extern u16 reg[8];
extern u16 pc;

#endif
