/*
 * One loop for each type of cache miss. Best seen with a small cache:
 *   --size 4K --block 128 --assoc 2    (32 blocks: 16 sets of 2)
 */
#include <stdio.h>
_Alignas(4096) int big[2048];     /* 8 KB, twice the size of the cache */
_Alignas(4096) int spread[1536];  /* only 3 elements, 2 KB apart, are used */

int main(void) {
    int sum = 0;

    /* Compulsory: nothing has been loaded yet. */
    for (int i = 0; i < 2048; i++)
        sum += big[i];

    /* Capacity: by the time we come back, the start has been evicted. */
    for (int i = 0; i < 2048; i++)
        sum += big[i];

    /* Conflict: 3 blocks that all map to one set, which holds only 2. */
    for (int round = 0; round < 100; round++)
        for (int k = 0; k < 3; k++)
            sum += spread[k * 512];

    printf("sum = %d\n", sum);
}
