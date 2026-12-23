/* 12 arrays, each exactly 16 KB long. Element i of every array therefore maps
 * to the same cache set, and 12 blocks compete for its 8 places. Only 24 KB of
 * data is in use, so the cache is nowhere near full.
 * Fixed version: particles_padded.c */
#include <stdio.h>
#ifndef STEPS
#define STEPS 10
#endif
#define COUNT 512 /* particles in use */
#define MAX 4096  /* 4096 x 4 bytes = 16 KB per array */

struct {
    unsigned x[MAX], y[MAX], z[MAX], vx[MAX], vy[MAX], vz[MAX];
    unsigned ax[MAX], ay[MAX], az[MAX], mass[MAX], charge[MAX], id[MAX];
} p;

int main(void) {
    unsigned sum = 0;
    for (int i = 0; i < COUNT; i++) {
        p.x[i] = i; p.vx[i] = i * 2; p.ax[i] = i * 3; p.mass[i] = i * 4;
        p.y[i] = i; p.vy[i] = i * 5; p.ay[i] = i * 6; p.charge[i] = i * 7;
        p.z[i] = i; p.vz[i] = i * 8; p.az[i] = i * 9; p.id[i] = i;
    }

    for (int step = 0; step < STEPS; step++)
        for (int i = 0; i < COUNT; i++)
            sum += p.x[i] + p.y[i] + p.z[i] + p.vx[i] + p.vy[i] + p.vz[i] +
                   p.ax[i] + p.ay[i] + p.az[i] + p.mass[i] + p.charge[i] + p.id[i];

    printf("sum = %u\n", sum);
}
