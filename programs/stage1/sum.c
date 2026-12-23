#include <stdio.h>
int a[8];
int main(void) {
    int sum = 0;
    for (int i = 0; i < 8; i++)
        a[i] = i * i;
    for (int i = 0; i < 8; i++)
        sum += a[i];
    printf("sum = %d\n", sum);
}
