/* 看到一片叶子，说明编译器、make 和终端都没问题，可以去做 lab1 了。
 *
 * 函数的写法是 1978 年的，编译器会抱怨几句，不影响。
 * 实验里请不要这样写。
 */
#include <stdio.h>

static char *leaf[] = {
    "            |",
    "       /\\   |   /\\",
    "  /\\  | \\  |  / |  /\\",
    "  \\ \\_|  \\ | /  |_/ /",
    "   \\_   \\ \\|/ /   _/",
    "     \\___\\ | /___/",
    "         \\_|_/",
    "           |",
    "           |",
    "",
    0
};

print_leaf(p)
    char **p;
{
    while (*p)
        puts(*p++);
}

main()
{
    print_leaf(leaf);
    printf("Hello, Class of %d.\n", CLASS_YEAR);
    return 0;
}
