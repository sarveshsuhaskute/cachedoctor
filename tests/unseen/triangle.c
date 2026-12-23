/* Walks only the upper triangle, by column, so every inner loop has a different
 * length. Expected: interchange. */
#include <stdio.h>
#define N 1800
int m[N][N];
int main(void) {
    int sum = 0;
    for (int j = 0; j < N; j++)
        for (int i = 0; i <= j; i++)
            sum += m[i][j];
    printf("%d\n", sum);
}
