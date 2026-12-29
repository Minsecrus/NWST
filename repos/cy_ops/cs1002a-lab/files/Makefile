# make        看看环境装好没有
# make lab1   编译 lab1，其余同理
# make clean  清掉所有编译产物

CC     = gcc
CFLAGS = -std=gnu89 -Wall -O1

CLASS_YEAR := $(shell date +%Y)

LABS = lab1

all: hello
	@./hello

# hello 是 .PHONY，每次都重编，年份才对
hello: hello.c
	$(CC) $(CFLAGS) -DCLASS_YEAR=$(CLASS_YEAR) hello.c -o hello

$(LABS):
	$(MAKE) -C $@

clean:
	rm -f hello
	for d in $(LABS); do $(MAKE) -C $$d clean; done

.PHONY: all hello clean $(LABS)
