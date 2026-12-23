/*
 * CacheDoctor tracing runtime.
 *
 * clang inserts a call to one of the __sanitizer_cov_* functions below just
 * before each load and store in the target program. Each call saves one record.
 *
 * This file must be compiled WITHOUT the coverage flags. Otherwise its own
 * memory accesses would be traced, and each callback would call itself forever.
 */
#include <fcntl.h>
#include <mach-o/dyld.h>
#include <mach-o/ldsyms.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

#include "trace_format.h"

#define BUFFER_RECORDS  4096
#define DEFAULT_LIMIT   5000000ull /* 5 million records = 80 MB */
#define ARM64_INSN_SIZE 4

#ifndef __arm64__
#error "The runtime assumes 4-byte arm64 instructions (Apple Silicon)."
#endif

static cd_record buffer[BUFFER_RECORDS];
static size_t    buffered;
static cd_header header;
static uint64_t  limit = DEFAULT_LIMIT;
static int       trace_fd = -1;

static void fail(const char *what) {
    perror(what);
    _exit(120);
}

static void write_all(const void *data, size_t bytes) {
    const char *p = data;
    while (bytes > 0) {
        ssize_t n = write(trace_fd, p, bytes);
        if (n <= 0) fail("CacheDoctor: cannot write the trace");
        p += n;
        bytes -= (size_t)n;
    }
}

static void flush_buffer(void) {
    write_all(buffer, buffered * sizeof buffer[0]);
    buffered = 0;
}

/* Runs before main(). */
__attribute__((constructor)) static void trace_start(void) {
    const char *path = getenv("CACHEDOCTOR_TRACE");
    const char *max = getenv("CACHEDOCTOR_MAX_RECORDS");
    const char *seconds = getenv("CACHEDOCTOR_TIME_LIMIT");
    if (!path) return; /* no output file given: run without recording */
    if (max) limit = strtoull(max, NULL, 10);

    memcpy(header.magic, CD_MAGIC, sizeof header.magic);
    header.record_size = sizeof(cd_record);

    /* _mh_execute_header sits at the very start of the loaded program. */
    header.load_address = (uint64_t)&_mh_execute_header;
    for (uint32_t i = 0; i < _dyld_image_count(); i++)
        if ((uint64_t)_dyld_get_image_header(i) == header.load_address)
            header.slide = (uint64_t)_dyld_get_image_vmaddr_slide(i);

    trace_fd = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
    if (trace_fd < 0) fail("CacheDoctor: cannot create the trace file");
    write_all(&header, sizeof header); /* placeholder, rewritten at the end */

    /* Start the clock here, not in Node: macOS can take over a second to check
     * a newly built program before it starts running. SIGALRM then stops it. */
    if (seconds) alarm((unsigned)strtoul(seconds, NULL, 10));
}

/* Runs after main() returns or exit() is called, but not after a crash. */
__attribute__((destructor)) static void trace_stop(void) {
    if (trace_fd < 0) return;
    flush_buffer();
    header.flags |= CD_FLAG_COMPLETE;
    if (lseek(trace_fd, 0, SEEK_SET) < 0) fail("CacheDoctor: lseek");
    write_all(&header, sizeof header);
    close(trace_fd);
    trace_fd = -1;
}

static void record(const void *address, uint8_t size, uint8_t is_write,
                   const void *return_address) {
    if (trace_fd < 0) return;
    if (!pthread_main_np()) { /* the buffer is not safe to share */
        header.flags |= CD_FLAG_OTHER_THREADS;
        return;
    }
    header.total_accesses++;
    if (header.records >= limit) {
        header.flags |= CD_FLAG_TRUNCATED;
        return;
    }

    /* The return address is the instruction AFTER the call to us. Step back
     * one instruction so the PC belongs to the right source line. */
    uint64_t pc = (uint64_t)return_address - ARM64_INSN_SIZE;

    buffer[buffered++] = (cd_record){
        .address = (uint64_t)address,
        .pc_offset = (uint32_t)(pc - header.load_address),
        .size = size,
        .is_write = is_write,
    };
    header.records++;
    if (buffered == BUFFER_RECORDS) flush_buffer();
}

/* One load and one store callback per size, with the names clang expects. */
#define CALLBACKS(bytes)                                                \
    void __sanitizer_cov_load##bytes(void *address) {                   \
        record(address, bytes, 0, __builtin_return_address(0));         \
    }                                                                   \
    void __sanitizer_cov_store##bytes(void *address) {                  \
        record(address, bytes, 1, __builtin_return_address(0));         \
    }

CALLBACKS(1)
CALLBACKS(2)
CALLBACKS(4)
CALLBACKS(8)
CALLBACKS(16)
