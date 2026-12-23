/* A 3D array walked with its loops in exactly the wrong order. Expected: interchange. */
#include <stdio.h>
#define N 120
int v[N][N][N];
int main(void) {
    int sum = 0;
    for (int k = 0; k < N; k++)
        for (int j = 0; j < N; j++)
            for (int i = 0; i < N; i++)
                sum += v[i][j][k];
    printf("%d\n", sum);
}
