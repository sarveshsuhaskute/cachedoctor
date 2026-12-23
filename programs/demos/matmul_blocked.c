/* matmul_ikj.c working on one small tile of b at a time (blocking), so the tile
 * is still in the cache when the next row of a needs it. */
#include <stdio.h>
#ifndef N
#define N 64
#endif
#ifndef TILE
#define TILE 16
#endif
#define MIN(x, y) ((x) < (y) ? (x) : (y))
unsigned a[N][N], b[N][N], c[N][N];

int main(void) {
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++) {
            a[i][j] = i + j;
            b[i][j] = i * j + 1;
        }

    for (int kk = 0; kk < N; kk += TILE)
        for (int jj = 0; jj < N; jj += TILE)
            for (int i = 0; i < N; i++)
                for (int k = kk; k < MIN(kk + TILE, N); k++) {
                    unsigned r = a[i][k];
                    for (int j = jj; j < MIN(jj + TILE, N); j++)
                        c[i][j] += r * b[k][j];
                }

    unsigned check = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            check = check * 31 + c[i][j];
    printf("checksum = %u\n", check);
}
