#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <math.h>

int main(void)
{
    int a, b;

    /* 大多数题目没有说有几组数据，读到没有为止 */
    while (scanf("%d%d", &a, &b) == 2)
        printf("%d\n", a + b);
    return 0;
}
