/* Like demos/particles.c, but with 10 arrays sharing each cache set instead of
 * 12. Used to test the simulator's model of overlapping loads. */
#include <stdio.h>
#ifndef STEPS
#define STEPS 11718 /* about 60 million loads */
#endif
#define COUNT 512
#define MAX 4096 /* 16 KB per array */

struct {
    unsigned a0[MAX], a1[MAX], a2[MAX], a3[MAX], a4[MAX], a5[MAX], a6[MAX], a7[MAX], a8[MAX], a9[MAX];
} p;

int main(void) {
    unsigned sum = 0;
    for (int i = 0; i < COUNT; i++) {
        p.a0[i] = i; p.a1[i] = i; p.a2[i] = i; p.a3[i] = i; p.a4[i] = i; p.a5[i] = i; p.a6[i] = i;
        p.a7[i] = i; p.a8[i] = i; p.a9[i] = i;
    }

    for (int step = 0; step < STEPS; step++)
        for (int i = 0; i < COUNT; i++)
            sum += p.a0[i] + p.a1[i] + p.a2[i] + p.a3[i] + p.a4[i] + p.a5[i] + p.a6[i] + p.a7[i] + p.a8[i] +
                   p.a9[i];

    printf("sum = %u\n", sum);
}
