#include <stdio.h>
char c[4];
short s[4];
long l[4];
static void put(long *where, long value) {
    *where = value;
}
int main(void) {
    printf("%p %p %p\n", (void *)&c[1], (void *)&s[2], (void *)&l[3]);
    c[1] = 1;
    s[2] = 2;
    put(&l[3], 3);
    return 0;
}
