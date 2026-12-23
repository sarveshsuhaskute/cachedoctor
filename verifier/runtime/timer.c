/*
 * Linked into programs being timed. It measures from just before main() to just
 * after it, so the time macOS takes to launch the program is not included.
 */
#include <fcntl.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>

static uint64_t wall_start, cpu_start;

__attribute__((constructor)) static void timer_start(void) {
    /* As in the tracer, the limit starts here so it excludes the launch time. */
    const char *seconds = getenv("CACHEDOCTOR_TIME_LIMIT");
    if (seconds) alarm((unsigned)strtoul(seconds, NULL, 10));

    cpu_start = clock_gettime_nsec_np(CLOCK_PROCESS_CPUTIME_ID);
    wall_start = clock_gettime_nsec_np(CLOCK_UPTIME_RAW);
}

__attribute__((destructor)) static void timer_stop(void) {
    uint64_t wall = clock_gettime_nsec_np(CLOCK_UPTIME_RAW) - wall_start;
    uint64_t cpu = clock_gettime_nsec_np(CLOCK_PROCESS_CPUTIME_ID) - cpu_start;

    const char *path = getenv("CACHEDOCTOR_TIME_FILE");
    FILE *file = path ? fopen(path, "w") : NULL;
    if (!file) return;
    fprintf(file, "%llu %llu\n", (unsigned long long)wall, (unsigned long long)cpu);
    fclose(file);
}
