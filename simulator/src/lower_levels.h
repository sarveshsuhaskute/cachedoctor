// What happens beyond the L1 cache: an optional prefetcher and an optional L2.
#ifndef CACHEDOCTOR_LOWER_LEVELS_H
#define CACHEDOCTOR_LOWER_LEVELS_H

#include <cstdint>
#include <optional>

#include "cache.h"

struct LowerStats {
    // Only blocks the program asked for. Prefetches are counted separately.
    uint64_t l2_hits = 0;
    uint64_t l2_misses = 0;
    uint64_t prefetches = 0;
};

class LowerLevels {
public:
    LowerLevels(const std::optional<CacheConfig> &l2, bool prefetch) : prefetch_(prefetch) {
        if (l2) l2_.emplace(*l2);
    }

    // Call this right after each L1 lookup.
    void after_lookup(Cache &l1, uint64_t block, bool l1_hit);

    const LowerStats &stats() const { return stats_; }
    const std::optional<Cache> &l2() const { return l2_; }

private:
    void save_evicted_block(const Cache &l1);

    std::optional<Cache> l2_;
    bool prefetch_;
    LowerStats stats_;
};

#endif
