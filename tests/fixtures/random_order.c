/* Visits an array in a scrambled order, so there is no pattern to fix. */
#include <stdio.h>
#define N 4096
unsigned a[N];
int main(void) {
    unsigned at = 1, sum = 0;
    for (int i = 0; i < 20000; i++) {
        at = at * 1103515245u + 12345u;
        sum += a[(at >> 16) % N];
    }
    printf("%u\n", sum);
    return 0;
}
