/* Matrix multiplication in the textbook order. The inner loop walks DOWN a
 * column of b, so each step jumps a whole row. Fixed version: matmul_ikj.c */
#include <stdio.h>
#ifndef N
#define N 64
#endif
unsigned a[N][N], b[N][N], c[N][N];

int main(void) {
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++) {
            a[i][j] = i + j;
            b[i][j] = i * j + 1;
        }

    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++) {
            unsigned sum = 0;
            for (int k = 0; k < N; k++)
                sum += a[i][k] * b[k][j];
            c[i][j] = sum;
        }

    unsigned check = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            check = check * 31 + c[i][j];
    printf("checksum = %u\n", check);
}
