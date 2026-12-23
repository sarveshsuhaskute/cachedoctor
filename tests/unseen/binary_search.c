/* Many binary searches in a big sorted array. Expected: no suggestion. */
#include <stdio.h>
#define N 300000
int a[N];
int main(void) {
    int found = 0;
    unsigned r = 7;
    for (int i = 0; i < N; i++)
        a[i] = 2 * i;
    for (int q = 0; q < 20000; q++) {
        r = r * 1664525u + 1013904223u;
        int want = (r >> 8) % (2 * N), low = 0, high = N;
        while (low < high) {
            int mid = (low + high) / 2;
            if (a[mid] < want) low = mid + 1;
            else high = mid;
        }
        found += low < N && a[low] == want;
    }
    printf("%d\n", found);
}
