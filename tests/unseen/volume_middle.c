/* A 3D array of doubles with only its last two loops swapped. Expected:
 * interchange with an 8 KB cache. With 128 KB, each 97 KB layer fits, so nothing. */
#include <stdio.h>
#define N 110
double v[N][N][N];
int main(void) {
    double sum = 0;
    for (int i = 0; i < N; i++)
        for (int k = 0; k < N; k++)
            for (int j = 0; j < N; j++)
                sum += v[i][j][k];
    printf("%f\n", sum);
}
