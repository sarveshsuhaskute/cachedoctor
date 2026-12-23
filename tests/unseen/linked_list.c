/* A linked list whose nodes are scattered in memory. Expected: no suggestion. */
#include <stdio.h>
#define N 20000
struct node { struct node *next; long value; long unused[14]; } nodes[N];
int main(void) {
    long sum = 0;
    for (long i = 0; i < N; i++) {
        nodes[i * 7919 % N].next = &nodes[(i + 1) * 7919 % N];
        nodes[i].value = i;
    }
    struct node *p = &nodes[0];
    for (int i = 0; i < 5 * N; i++) {
        sum += p->value;
        p = nodes[(p->value * p->value + i) % N].next;
    }
    printf("%ld\n", sum);
}
