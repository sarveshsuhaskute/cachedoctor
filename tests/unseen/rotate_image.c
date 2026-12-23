/* Rotates an image by 90 degrees: reads rows, writes columns. Expected: blocking. */
#include <stdio.h>
#define W 1300
#define H 1200
unsigned in[H][W], out[W][H];
int main(void) {
    for (int y = 0; y < H; y++)
        for (int x = 0; x < W; x++)
            out[x][H - 1 - y] = in[y][x];
    printf("%u\n", out[5][6]);
}
