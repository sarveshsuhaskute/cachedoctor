/* Walks a small table down its columns many times. It all fits in the cache, so
 * nothing needs fixing. Expected: no suggestion. */
#include <stdio.h>
int t[64][64];
int main(void) {
    int sum = 0;
    for (int again = 0; again < 100; again++)
        for (int j = 0; j < 64; j++)
            for (int i = 0; i < 64; i++)
                sum += t[i][j];
    printf("%d\n", sum);
}
