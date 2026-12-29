CC     = gcc
CFLAGS = -std=gnu89 -Wall -O1

asm: asm.c
	$(CC) $(CFLAGS) -o $@ asm.c

# 汇编 tests 里的例子，再交给 lab2 的模拟器跑
run: asm
	for f in tests/*.asm; do ./asm $$f > a.hex && ../lab2/sim a.hex; done

clean:
	rm -f asm a.hex

.PHONY: run clean
