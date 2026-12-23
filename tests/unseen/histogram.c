/* Counts values into a big table in random order. Expected: no suggestion. */
#include <stdio.h>
#define BINS 200000
unsigned bins[BINS];
int main(void) {
    unsigned r = 1;
    for (int i = 0; i < 500000; i++) {
        r ^= r << 13; r ^= r >> 17; r ^= r << 5;
        bins[r % BINS]++;
    }
    printf("%u\n", bins[5]);
}
