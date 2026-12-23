/* Compares every query with every item in a list too big for the cache. The list
 * never changes, so it can be handled in chunks. Expected: blocking. */
#include <stdio.h>
#define ITEMS 60000
int item[ITEMS], best[40];
int main(void) {
    for (int i = 0; i < ITEMS; i++)
        item[i] = i * 31 % 1009;
    for (int q = 0; q < 40; q++)
        for (int i = 0; i < ITEMS; i++)
            if (item[i] % (q + 2) == 0)
                best[q]++;
    printf("%d\n", best[7]);
}
