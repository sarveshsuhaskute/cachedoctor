/* Matrix transpose. One matrix is walked along its rows, the other down its
 * columns. Swapping the loops only swaps which one suffers.
 * Fixed version: transpose_blocked.c */
#include <stdio.h>
#ifndef N
#define N 1200
#endif
unsigned from[N][N], to[N][N];

int main(void) {
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            from[i][j] = i * 7 + j;

    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            to[j][i] = from[i][j];

    unsigned check = 0;
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            check = check * 31 + to[i][j];
    printf("checksum = %u\n", check);
}
