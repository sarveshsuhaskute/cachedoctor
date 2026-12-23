#include <stdlib.h>
int a[8];
int main(void) {
    for (int i = 0; i < 8; i++)
        a[i] = i;
    abort();
}
