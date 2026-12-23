/* column_sum.c with its two loops swapped (loop interchange). */
#include <stdio.h>
#ifndef N
#define N 1200
#endif
unsigned m[N][N];

int main(void) {
    unsigned sum = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            m[i][j] = i + j;

    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            sum += m[i][j];

    printf("sum = %u\n", sum);
}
