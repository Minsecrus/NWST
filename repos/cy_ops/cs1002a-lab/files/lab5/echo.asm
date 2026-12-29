; echo.asm - 按什么显示什么，按 q 退出

        .ORIG x3000
WAIT    LDI  R0, KBSR
        BRzp WAIT               ; 最高位是 0，还没有按键
        LDI  R0, KBDR

        ; 在这里写

        BR   WAIT
QUIT    HALT

KBSR    .FILL xFE00
KBDR    .FILL xFE02
DSR     .FILL xFE04
DDR     .FILL xFE06
        .END
