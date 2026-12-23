/* matmul_ijk.c with the j and k loops swapped (loop interchange). The inner
 * loop now walks ALONG the rows of b and c. */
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
        for (int k = 0; k < N; k++) {
            unsigned r = a[i][k];
            for (int j = 0; j < N; j++)
                c[i][j] += r * b[k][j];
        }

    unsigned check = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            check = check * 31 + c[i][j];
    printf("checksum = %u\n", check);
}
