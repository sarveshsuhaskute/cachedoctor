/* A column walk over memory from malloc, with the index worked out by hand.
 * Expected: interchange. */
#include <stdio.h>
#include <stdlib.h>
int main(void) {
    int rows = 1300, cols = 700;
    long *m = calloc(rows * cols, sizeof *m), sum = 0;
    for (int c = 0; c < cols; c++)
        for (int r = 0; r < rows; r++)
            sum += m[r * cols + c];
    printf("%ld\n", sum);
    free(m);
}
