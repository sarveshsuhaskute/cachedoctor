/* Reads one field of large records. The real fix is splitting the struct, which
 * the advisor does not know. Expected: no suggestion. */
#include <stdio.h>
struct record { int price; int other[31]; } records[4000];
int main(void) {
    int sum = 0;
    for (int day = 0; day < 20; day++)
        for (int i = 0; i < 4000; i++)
            sum += records[i].price;
    printf("%d\n", sum);
}
