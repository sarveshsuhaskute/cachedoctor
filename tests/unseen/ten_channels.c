/* Mixes 10 sound channels held in one block of memory, 32 KB apart, so the same
 * sample of each lands in one cache set. Expected: array padding. */
#include <stdio.h>
#define LENGTH 16384
short s[10][LENGTH];
int main(void) {
    int total = 0;
    for (int again = 0; again < 20; again++)
        for (int t = 0; t < 1500; t++)
            total += s[0][t] + s[1][t] + s[2][t] + s[3][t] + s[4][t] + s[5][t] + s[6][t] + s[7][t] + s[8][t] + s[9][t];
    printf("%d\n", total);
}
