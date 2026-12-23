/* Matrix times vector, with the column loop outside. Expected: interchange. */
#include <stdio.h>
#define N 1100
double a[N][N], x[N], y[N];
int main(void) {
    for (int i = 0; i < N; i++) {
        x[i] = i % 7;
        for (int j = 0; j < N; j++)
            a[i][j] = (i + j) % 5;
    }
    for (int j = 0; j < N; j++)
        for (int i = 0; i < N; i++)
            y[i] += a[i][j] * x[j];
    printf("%f\n", y[3]);
}
