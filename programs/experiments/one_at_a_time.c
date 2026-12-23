/* demos/particles.c, but forced to finish each load before starting the next.
 * Shows how much the CPU gains from overlapping its loads. */
#include <stdio.h>
#ifndef STEPS
#define STEPS 10000 /* about 60 million loads */
#endif
#define COUNT 512 /* particles in use */
#define MAX 4096  /* 4096 x 4 bytes = 16 KB per array */

/* value ^ value is always 0, but the CPU still waits for value before using it.
 * So each load has to finish before the next one can work out its address. */
#define LOAD(field)                                                        \
    value = p.field[i + zero];                                             \
    __asm__ volatile("eor %w0, %w1, %w1" : "=r"(zero) : "r"(value));       \
    sum += value;

struct {
    unsigned x[MAX], y[MAX], z[MAX], vx[MAX], vy[MAX], vz[MAX];
    unsigned ax[MAX], ay[MAX], az[MAX], mass[MAX], charge[MAX], id[MAX];
} p;

int main(void) {
    unsigned sum = 0, value, zero = 0;
    for (int i = 0; i < COUNT; i++) {
        p.x[i] = i; p.vx[i] = i * 2; p.ax[i] = i * 3; p.mass[i] = i * 4;
        p.y[i] = i; p.vy[i] = i * 5; p.ay[i] = i * 6; p.charge[i] = i * 7;
        p.z[i] = i; p.vz[i] = i * 8; p.az[i] = i * 9; p.id[i] = i;
    }

    for (int step = 0; step < STEPS; step++)
        for (int i = 0; i < COUNT; i++) {
            LOAD(x)
            LOAD(y)
            LOAD(z)
            LOAD(vx)
            LOAD(vy)
            LOAD(vz)
            LOAD(ax)
            LOAD(ay)
            LOAD(az)
            LOAD(mass)
            LOAD(charge)
            LOAD(id)
        }

    printf("sum = %u\n", sum);
}
