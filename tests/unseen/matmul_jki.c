/* Matrix multiply in the worst order, j k i: a and c are both walked down their
 * columns. Expected: interchange with an 8 KB cache. With 128 KB, nothing. */
#include <stdio.h>
#define N 105
double a[N][N], b[N][N], c[N][N], pad[N][N];
int main(void) {
    for (int i = 0; i < N; i++)
        for (int j = 0; j < N; j++)
            a[i][j] = b[i][j] = i + j;
    for (int j = 0; j < N; j++)
        for (int k = 0; k < N; k++)
            for (int i = 0; i < N; i++)
                c[i][j] += a[i][k] * b[k][j];
    printf("%f %f\n", c[3][4], pad[0][0]);
}
