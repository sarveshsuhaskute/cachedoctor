/*
 * Measures this Mac's L1 associativity, its TLB size, and how long L1, L2,
 * memory and a TLB miss take.
 * Run by measure-cache.js. Prints JSON.
 *
 * The method is a "pointer chase": each block holds the address of the next one
 * to visit, so the CPU cannot start a load before the previous one finishes.
 * Total time / number of loads is then the time of one load.
 *
 * Associativity: blocks spaced one way apart (cache size / ways) all map to the
 * same set. While they fit in the set, loads are fast. One block too many, and
 * they evict each other. The most blocks that stay fast is the associativity.
 *
 * TLB size: visit one block on each of many pages. The blocks all fit in L1, so
 * loads only slow down when there are more pages than the TLB can remember.
 */
#include <pthread.h>
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>

#define MAX_SPACING_COUNT 5

static uint64_t now_ns(void) { return clock_gettime_nsec_np(CLOCK_UPTIME_RAW); }

/* CPU cycles per nanosecond. An add that depends on the previous add takes one
 * cycle, so 8 of them take exactly 8. */
static double cycles_per_ns(void) {
    double best = 0;
    for (int attempt = 0; attempt < 30; attempt++) {
        uint64_t loops = 1000000, x = 0, start = now_ns();
        __asm__ volatile("1: add %1, %1, #1\n add %1, %1, #1\n add %1, %1, #1\n add %1, %1, #1\n"
                         "   add %1, %1, #1\n add %1, %1, #1\n add %1, %1, #1\n add %1, %1, #1\n"
                         "   subs %0, %0, #1\n b.ne 1b"
                         : "+r"(loops), "+r"(x)::"cc");
        double rate = 8e6 / (double)(now_ns() - start);
        if (rate > best) best = rate;
    }
    return best;
}

/* Where the n-th block goes. */
typedef struct {
    size_t spacing; /* bytes from one block to the next */
    size_t block;   /* if not 0, also shift each one by a block, so that blocks
                     * on different pages use different cache sets */
} layout;

static void **place(char *memory, size_t n, layout at) {
    size_t shift = at.block ? n * at.block % at.spacing : 0;
    return (void **)(memory + n * at.spacing + shift);
}

/* Links blocks into one loop, in random order so the prefetcher can't guess. */
static void **make_chain(char *memory, size_t blocks, layout at) {
    size_t *order = malloc(blocks * sizeof *order);
    for (size_t i = 0; i < blocks; i++) order[i] = i;
    for (size_t i = blocks - 1; i > 0; i--) {
        size_t j = arc4random_uniform((uint32_t)(i + 1)), swap = order[i];
        order[i] = order[j];
        order[j] = swap;
    }
    for (size_t i = 0; i < blocks; i++)
        *place(memory, order[i], at) = place(memory, order[(i + 1) % blocks], at);
    void **first = place(memory, order[0], at);
    free(order);
    return first;
}

/* Nanoseconds per load. Other programs can only make a run slower, so the
 * fastest of several attempts is the most accurate. */
static double ns_per_load(char *memory, size_t blocks, layout at, size_t loads, int attempts) {
    void **p = make_chain(memory, blocks, at);
    for (size_t i = 0; i < blocks; i++) p = *p; /* warm up */
    double best = 1e9;
    for (int attempt = 0; attempt < attempts; attempt++) {
        uint64_t start = now_ns();
        for (size_t i = 0; i < loads; i++) p = *p;
        double ns = (double)(now_ns() - start) / (double)loads;
        if (ns < best) best = ns;
    }
    __asm__ volatile("" : : "r"(p)); /* stop the compiler removing the loop */
    return best;
}

int main(int argc, char **argv) {
    if (argc != 5) return 2;
    size_t l1 = strtoull(argv[1], NULL, 10), l2 = strtoull(argv[2], NULL, 10);
    size_t block = strtoull(argv[3], NULL, 10), page = strtoull(argv[4], NULL, 10);
    layout side_by_side = {block, 0};
    size_t total = l2 * 8;

    /* Ask macOS for a Performance core. */
    pthread_set_qos_class_self_np(QOS_CLASS_USER_INTERACTIVE, 0);
    char *memory;
    if (posix_memalign((void **)&memory, 1 << 21, total) != 0) return 1;
    for (size_t i = 0; i < total; i += 4096) memory[i] = 1; /* get real memory */

    double cycles = cycles_per_ns();
    double l1_ns = ns_per_load(memory, 4, side_by_side, 200000, 50);

    printf("{\"ghz\":%.2f,\"l1Cycles\":%.2f,\"spacings\":[", cycles, l1_ns * cycles);
    for (int s = 0; s < MAX_SPACING_COUNT; s++) {
        size_t spacing = (l1 / 32) << s;
        size_t fit = 0;
        for (size_t blocks = 2; blocks <= 40; blocks++) {
            if (ns_per_load(memory, blocks, (layout){spacing, 0}, 20000, 60) > l1_ns * 1.15) break;
            fit = blocks;
        }
        printf("%s{\"bytes\":%zu,\"fit\":%zu}", s ? "," : "", spacing, fit);
    }
    /* 4 x L1 is too big for L1 but far smaller than L2. 8 x L2 is mostly memory. */
    printf("],\"l2Cycles\":%.1f", cycles * ns_per_load(memory, l1 * 4 / block, side_by_side, 200000, 200));
    printf(",\"memoryCycles\":%.0f", cycles * ns_per_load(memory, total / block, side_by_side, 2000000, 5));

    layout one_per_page = {page, block};
    size_t entries = 0;
    for (size_t pages = 16; pages * block <= l1 / 2; pages += 16) {
        if (ns_per_load(memory, pages, one_per_page, 20000, 100) > l1_ns * 1.2) break;
        entries = pages;
    }
    double miss_ns = ns_per_load(memory, entries * 2, one_per_page, 50000, 100) - l1_ns;
    printf(",\"tlbEntries\":%zu,\"tlbMissCycles\":%.1f}\n", entries, cycles * miss_ns);
    free(memory);
}
