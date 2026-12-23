/* Reads an array once from start to end. Expected: no suggestion. */
#include <stdio.h>
short a[400000];
int main(void) {
    int sum = 0;
    for (int i = 0; i < 400000; i++)
        sum += a[i];
    printf("%d\n", sum);
}
