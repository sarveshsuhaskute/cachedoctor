/* transpose_simple.c working on one small square tile at a time (blocking). */
#include <stdio.h>
#ifndef N
#define N 1200
#endif
#ifndef TILE
#define TILE 32
#endif
#define MIN(x, y) ((x) < (y) ? (x) : (y))
unsigned from[N][N], to[N][N];

int main(void) {
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            from[i][j] = i * 7 + j;

    for (int ii = 0; ii < N; ii += TILE)
        for (int jj = 0; jj < N; jj += TILE)
            for (int i = ii; i < MIN(ii + TILE, N); i++)
                for (int j = jj; j < MIN(jj + TILE, N); j++)
                    to[j][i] = from[i][j];

    unsigned check = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            check = check * 31 + to[i][j];
    printf("checksum = %u\n", check);
}
