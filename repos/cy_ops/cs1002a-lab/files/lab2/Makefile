CC     = gcc
CFLAGS = -std=gnu89 -Wall -O1

sim: sim.c lc3.h
	$(CC) $(CFLAGS) -o $@ sim.c

clean:
	rm -f sim

.PHONY: clean
