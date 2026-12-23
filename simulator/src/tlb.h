// The TLB: a small cache of page addresses.
//
// Programs use virtual addresses. Before each access, the CPU must find where
// that page really is in memory, and the TLB remembers the pages used recently.
// Touching many pages in turn causes TLB misses, even when the data is cached.
#ifndef CACHEDOCTOR_TLB_H
#define CACHEDOCTOR_TLB_H

#include <cstdint>

#include "classifier.h"

class Tlb {
public:
    Tlb(uint64_t entries, uint64_t page_bytes) : page_bytes_(page_bytes), pages_(entries) {}

    // Returns how many of the pages touched by this access were not in the TLB.
    unsigned access(uint64_t address, uint64_t size) {
        uint64_t first = address / page_bytes_, last = (address + size - 1) / page_bytes_;
        unsigned misses = 0;
        for (uint64_t page = first; page <= last; page++) misses += !pages_.access(page);
        return misses;
    }

private:
    uint64_t page_bytes_;
    FullyAssociativeLru pages_; // the same structure as the ideal cache
};

#endif
