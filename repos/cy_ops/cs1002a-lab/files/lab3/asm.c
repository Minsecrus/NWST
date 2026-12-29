/* asm.c - LC-3 汇编器
 *
 * 用法：./asm prog.asm > prog.hex
 *
 * 拆行和认数已经写好。要写的是 pass1、pass2，还有 pass2 里各条指令的编码。
 */
#include <ctype.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#define MAXTOK 8
#define MAXSYM 512

static char *file;
static int lineno;

static struct { char name[32]; int addr; } sym[MAXSYM];
static int nsym;

static void die(char *msg, char *what)
{
    fprintf(stderr, "%s:%d: %s %s\n", file, lineno, msg, what);
    exit(1);
}

/* 去掉注释，按空白和逗号拆开，返回拆出几个。双引号里的东西算一整个，引号留着。 */
static int split(char *s, char **tok)
{
    int n = 0;

    while (*s && n < MAXTOK) {
        while (isspace((unsigned char)*s) || *s == ',')
            s++;
        if (!*s || *s == ';')
            break;
        tok[n++] = s;
        if (*s == '"') {
            for (s++; *s && *s != '"'; s++)
                if (*s == '\\' && s[1])
                    s++;
            if (*s)
                s++;
        } else {
            while (*s && *s != ',' && *s != ';' && !isspace((unsigned char)*s))
                s++;
        }
        if (*s == ';') {
            *s = 0;
            break;
        }
        if (*s)
            *s++ = 0;
    }
    return n;
}

/* 认数：#10 #-3 x1F x-5 都行，成功返回 1 */
static int number(char *s, int *v)
{
    char *end;

    if (*s == '#')
        *v = strtol(s + 1, &end, 10);
    else if (*s == 'x' || *s == 'X')
        *v = strtol(s + 1, &end, 16);
    else
        return 0;
    return end != s + 1 && *end == 0;
}

/* 认寄存器 R0 到 R7，不是就报错退出 */
static int regno(char *s)
{
    if ((s[0] != 'R' && s[0] != 'r') || s[1] < '0' || s[1] > '7' || s[2])
        die("这里应该是寄存器：", s);
    return s[1] - '0';
}

/* 检查 v 能不能放进 n 位补码，能就返回低 n 位 */
static int fit(int v, int n, char *what)
{
    if (v < -(1 << (n - 1)) || v >= 1 << (n - 1))
        die("放不下：", what);
    return v & ((1 << n) - 1);
}

static int lookup(char *name)
{
    int i;

    for (i = 0; i < nsym; i++)
        if (!strcmp(sym[i].name, name))
            return sym[i].addr;
    die("没有定义的标号：", name);
    return 0;
}

/* 助记符、伪指令都算；标号就是一行开头那个不在表里的词 */
static char *ops[] = {
    "ADD", "AND", "NOT", "JMP", "RET", "JSR", "JSRR",
    "LD", "LDI", "LDR", "LEA", "ST", "STI", "STR",
    "TRAP", "GETC", "OUT", "PUTS", "IN", "HALT",
    "BR", "BRn", "BRz", "BRp", "BRnz", "BRnp", "BRzp", "BRnzp",
    ".ORIG", ".FILL", ".BLKW", ".STRINGZ", ".END", 0
};

static int is_op(char *s)
{
    int i;

    for (i = 0; ops[i]; i++)
        if (!strcmp(ops[i], s))
            return 1;
    return 0;
}

static void emit(int word)
{
    printf("%04X\n", word & 0xffff);
}

/* 第一遍：只数地址，把标号记进 sym */
static void pass1(FILE *fp)
{
    /* TODO */
}

/* 第二遍：翻译 */
static void pass2(FILE *fp)
{
    char line[256], *tok[MAXTOK], **t;
    int n, v;

    lineno = 0;
    while (fgets(line, sizeof line, fp)) {
        lineno++;
        n = split(line, tok);
        t = tok;
        if (n && !is_op(*t)) {
            t++;
            n--;
        }
        if (!n)
            continue;
        if (!strcmp(*t, "ADD") && n == 4) {
            if (number(t[3], &v))
                emit(0x1020 | regno(t[1]) << 9 | regno(t[2]) << 6 | fit(v, 5, t[3]));
            else
                emit(0x1000 | regno(t[1]) << 9 | regno(t[2]) << 6 | regno(t[3]));
        } else if (!strcmp(*t, ".END")) {
            return;
        } else {
            /* TODO: 用 lookup 查标号，偏移是相对下一条指令算的 */
            die("还不认识", *t);
        }
    }
}

int main(int argc, char **argv)
{
    FILE *fp;

    if (argc != 2) {
        fprintf(stderr, "用法：asm prog.asm > prog.hex\n");
        return 1;
    }
    file = argv[1];
    if (!(fp = fopen(file, "r"))) {
        perror(file);
        return 1;
    }
    pass1(fp);
    rewind(fp);
    pass2(fp);
    fclose(fp);
    (void)lookup;
    return 0;
}
