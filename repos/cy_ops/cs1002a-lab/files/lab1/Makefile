CC     = gcc
CFLAGS = -std=gnu89 -Wall -O1 -fwrapv

btest: btest.c bits.c
	$(CC) $(CFLAGS) -o $@ btest.c bits.c

clean:
	rm -f btest

.PHONY: clean
