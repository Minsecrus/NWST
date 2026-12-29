; 在 LIST 里找最大的数，放进 R0。LIST 以 0 结尾，里面都是正数。
; 停机时 R0 应当是 x0063

        .ORIG x3000
        AND  R0, R0, #0
        LEA  R1, LIST
NEXT    LDR  R2, R1, #0
        BRz  DONE
        NOT  R3, R0
        ADD  R3, R3, #1
        ADD  R3, R3, R2         ; R3 = R2 - R0
        BRnz SKIP
        ADD  R0, R2, #0
SKIP    ADD  R1, R1, #1
        BR   NEXT
DONE    HALT

LIST    .FILL #17
        .FILL #42
        .FILL #99
        .FILL #8
        .FILL #0
        .END
