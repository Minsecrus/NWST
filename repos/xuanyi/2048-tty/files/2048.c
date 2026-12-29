/* 终端里的 2048。w a s d 然后回车，q 退出 */
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

int b[4][4], score;

/* 把一行往左推，合并相邻的同一个数。动了返回 1 */
int push(int *a[4]) {
    int i, n = 0, moved = 0, merged = 0;
    for (i = 0; i < 4; i++) {
        int v = *a[i];
        if (!v) continue;
        *a[i] = 0;
        if (n && !merged && *a[n - 1] == v) {
            *a[n - 1] *= 2;
            score += *a[n - 1];
            merged = 1;
            moved = 1;
        } else {
            *a[n] = v;
            if (n != i) moved = 1;
            merged = 0;
            n++;
        }
    }
    return moved;
}

int move(char c) {
    int i, j, moved = 0;
    for (i = 0; i < 4; i++) {
        int *a[4];
        for (j = 0; j < 4; j++) {
            if (c == 'a') a[j] = &b[i][j];
            if (c == 'd') a[j] = &b[i][3 - j];
            if (c == 'w') a[j] = &b[j][i];
            if (c == 's') a[j] = &b[3 - j][i];
        }
        moved |= push(a);
    }
    return moved;
}

void spawn(void) {
    int i, j;
    do {
        i = rand() % 4;
        j = rand() % 4;
    } while (b[i][j]);
    b[i][j] = rand() % 10 ? 2 : 4;
}

int stuck(void) {
    int i, j;
    for (i = 0; i < 4; i++)
        for (j = 0; j < 4; j++) {
            if (!b[i][j]) return 0;
            if (i < 3 && b[i][j] == b[i + 1][j]) return 0;
            if (j < 3 && b[i][j] == b[i][j + 1]) return 0;
        }
    return 1;
}

void show(void) {
    int i, j;
    printf("\n分数 %d\n", score);
    for (i = 0; i < 4; i++) {
        for (j = 0; j < 4; j++)
            if (b[i][j]) printf("%6d", b[i][j]);
            else printf("     .");
        printf("\n");
    }
}

int main(void) {
    int c;
    srand((unsigned)time(NULL));
    spawn();
    spawn();
    show();
    while (!stuck()) {
        c = getchar();
        if (c == 'q' || c == EOF) break;
        if (c != 'w' && c != 'a' && c != 's' && c != 'd') continue;
        if (move(c)) spawn();
        show();
    }
    printf("最后 %d 分\n", score);
    return 0;
}
