; hanoi.asm - 停机时 R0 = hanoi(N)，R6 回到 xFE00

        .ORIG x3000
        LD   R6, BOTTOM
        LD   R0, N
        ADD  R6, R6, #-1
        STR  R0, R6, #0         ; 参数压栈
        JSR  HANOI
        LDR  R0, R6, #0         ; 取返回值
        ADD  R6, R6, #2         ; 弹掉返回值和参数
        HALT

N       .FILL #5
BOTTOM  .FILL xFE00

; int hanoi(int n)
HANOI   ADD  R6, R6, #-1        ; 返回值的位置
        ADD  R6, R6, #-1
        STR  R7, R6, #0         ; 返回地址
        ADD  R6, R6, #-1
        STR  R1, R6, #0

        ; 在这里写。此刻参数 n 在 R6 + 3

        LDR  R1, R6, #0
        ADD  R6, R6, #1
        LDR  R7, R6, #0
        ADD  R6, R6, #1
        RET
        .END
