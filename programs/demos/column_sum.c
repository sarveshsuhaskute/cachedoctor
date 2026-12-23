/* Adds up a matrix column by column. C stores it row by row, so each step
 * jumps a whole row ahead in memory. Fixed version: row_sum.c */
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

    for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++)
            sum += m[i][j];

    printf("sum = %u\n", sum);
}
