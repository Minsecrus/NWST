/* kbd.c - 让终端按一个键就给一个键
 *
 *   kbd_init()    程序开头调用一次，退出时会自动恢复终端
 *   kbd_ready()   现在有没有按键，有返回 1
 *   kbd_getc()    取走一个按键，没有就等
 */
#include <stdio.h>
#include <stdlib.h>
#include <sys/select.h>
#include <termios.h>
#include <unistd.h>

static struct termios saved;

static void restore(void)
{
    tcsetattr(0, TCSANOW, &saved);
}

void kbd_init(void)
{
    struct termios t;

    tcgetattr(0, &saved);
    atexit(restore);
    t = saved;
    t.c_lflag &= ~(ICANON | ECHO);
    t.c_cc[VMIN] = 1;
    t.c_cc[VTIME] = 0;
    tcsetattr(0, TCSANOW, &t);
    setbuf(stdout, NULL);
}

int kbd_ready(void)
{
    fd_set fds;
    struct timeval tv = { 0, 0 };

    FD_ZERO(&fds);
    FD_SET(0, &fds);
    return select(1, &fds, NULL, NULL, &tv) > 0;
}

int kbd_getc(void)
{
    char c;

    if (read(0, &c, 1) != 1)
        exit(0);
    return (unsigned char)c;
}
