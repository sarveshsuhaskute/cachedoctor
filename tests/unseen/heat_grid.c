/* A heat simulation: each step needs the finished result of the last one, so
 * plain tiling would give wrong answers. Expected: no suggestion. */
#include <stdio.h>
#define N 400
double now[N][N], next[N][N];
int main(void) {
    now[N / 2][N / 2] = 1000;
    for (int step = 0; step < 2; step++) {
        for (int i = 1; i < N - 1; i++)
            for (int j = 1; j < N - 1; j++)
                next[i][j] = (now[i - 1][j] + now[i + 1][j] + now[i][j - 1] + now[i][j + 1]) / 4;
        for (int i = 1; i < N - 1; i++)
            for (int j = 1; j < N - 1; j++)
                now[i][j] = next[i][j];
    }
    printf("%f\n", now[N / 2][N / 2]);
}
