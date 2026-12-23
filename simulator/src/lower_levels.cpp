#include "lower_levels.h"

void LowerLevels::after_lookup(Cache &l1, uint64_t block, bool l1_hit) {
    bool used_prefetch = l1.used_prefetch();

    if (!l1_hit) {
        save_evicted_block(l1);
        if (l2_) (l2_->access_block(block, false) ? stats_.l2_hits : stats_.l2_misses)++;
    }

    // Next-block prefetching. A miss fetches the following block as well. When
    // the program reaches that block, fetch the one after it, so that a walk
    // through memory in order keeps finding its data ready.
    if (prefetch_ && (!l1_hit || used_prefetch) && l1.prefetch(block + 1)) {
        stats_.prefetches++;
        save_evicted_block(l1);
        if (l2_) l2_->access_block(block + 1, false);
    }
}

// Write-back: a modified block evicted from L1 is written to L2.
void LowerLevels::save_evicted_block(const Cache &l1) {
    if (l2_ && l1.written_back()) l2_->access_block(*l1.written_back(), true);
}
