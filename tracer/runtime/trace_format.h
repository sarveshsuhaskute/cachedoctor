/*
 * Layout of a CacheDoctor trace file: one header, then one record per access.
 * tracer/trace-file.js reads the same layout, so change both together. The C++
 * simulator includes this file directly.
 */
#ifndef CD_TRACE_FORMAT_H
#define CD_TRACE_FORMAT_H

#include <assert.h>
#include <stdint.h>

#define CD_MAGIC "CDTRACE1"

#define CD_FLAG_COMPLETE      1u /* the program ended normally */
#define CD_FLAG_TRUNCATED     2u /* the record limit was reached */
#define CD_FLAG_OTHER_THREADS 4u /* accesses from extra threads were skipped */

typedef struct {
    char     magic[8];
    uint64_t load_address;   /* where macOS placed the program this run */
    uint64_t slide;          /* the random ASLR shift added this run */
    uint64_t records;        /* records stored in this file */
    uint64_t total_accesses; /* accesses that happened, stored or not */
    uint32_t flags;
    uint32_t record_size;
} cd_header;                 /* 48 bytes */

typedef struct {
    uint64_t address;   /* memory address being read or written */
    uint32_t pc_offset; /* code address, as a distance from load_address */
    uint8_t  size;      /* bytes accessed: 1, 2, 4, 8 or 16 */
    uint8_t  is_write;  /* 0 = read, 1 = write */
    uint16_t unused;
} cd_record;            /* 16 bytes */

static_assert(sizeof(cd_header) == 48, "trace header layout changed");
static_assert(sizeof(cd_record) == 16, "trace record layout changed");

#endif
