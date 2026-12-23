/* Like demos/particles.c, but with 24 arrays sharing each cache set instead of
 * 12. Used to test the simulator's model of overlapping loads. */
#include <stdio.h>
#ifndef STEPS
#define STEPS 4882 /* about 60 million loads */
#endif
#define COUNT 512
#define MAX 4096 /* 16 KB per array */

struct {
    unsigned a0[MAX], a1[MAX], a2[MAX], a3[MAX], a4[MAX], a5[MAX], a6[MAX], a7[MAX], a8[MAX], a9[MAX],
        a10[MAX], a11[MAX], a12[MAX], a13[MAX], a14[MAX], a15[MAX], a16[MAX], a17[MAX], a18[MAX],
        a19[MAX], a20[MAX], a21[MAX], a22[MAX], a23[MAX];
} p;

int main(void) {
    unsigned sum = 0;
    for (int i = 0; i < COUNT; i++) {
        p.a0[i] = i; p.a1[i] = i; p.a2[i] = i; p.a3[i] = i; p.a4[i] = i; p.a5[i] = i; p.a6[i] = i;
        p.a7[i] = i; p.a8[i] = i; p.a9[i] = i; p.a10[i] = i; p.a11[i] = i; p.a12[i] = i; p.a13[i] =
        i; p.a14[i] = i; p.a15[i] = i; p.a16[i] = i; p.a17[i] = i; p.a18[i] = i; p.a19[i] = i;
        p.a20[i] = i; p.a21[i] = i; p.a22[i] = i; p.a23[i] = i;
    }

    for (int step = 0; step < STEPS; step++)
        for (int i = 0; i < COUNT; i++)
            sum += p.a0[i] + p.a1[i] + p.a2[i] + p.a3[i] + p.a4[i] + p.a5[i] + p.a6[i] + p.a7[i] + p.a8[i] +
                   p.a9[i] + p.a10[i] + p.a11[i] + p.a12[i] + p.a13[i] + p.a14[i] + p.a15[i] + p.a16[i] +
                   p.a17[i] + p.a18[i] + p.a19[i] + p.a20[i] + p.a21[i] + p.a22[i] + p.a23[i];

    printf("sum = %u\n", sum);
}
