/* Smooths an array in place, several times over. Every pass uses the values left
 * by the one before. Expected: no suggestion. */
#include <stdio.h>
#define N 100000
float a[N];
int main(void) {
    a[500] = 100;
    for (int pass = 0; pass < 6; pass++)
        for (int i = 1; i < N - 1; i++)
            a[i] = (a[i - 1] + a[i] + a[i + 1]) / 3;
    printf("%f\n", a[501]);
}
