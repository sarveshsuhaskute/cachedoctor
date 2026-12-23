/* A column walk with both loops counting down. Expected: interchange. */
#include <stdio.h>
#define N 1200
int m[N][N];
int main(void) {
    int sum = 0;
    for (int j = N - 1; j >= 0; j--)
        for (int i = N - 1; i >= 0; i--)
            sum += m[i][j];
    printf("%d\n", sum);
}
