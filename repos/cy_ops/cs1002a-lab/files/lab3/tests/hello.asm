; 输出 Hello, LC-3! 三遍

        .ORIG x3000
        AND  R1, R1, #0
        ADD  R1, R1, #3
LOOP    LEA  R0, MSG
        PUTS
        ADD  R1, R1, #-1
        BRp  LOOP
        HALT

MSG     .STRINGZ "Hello, LC-3!\n"
        .END
