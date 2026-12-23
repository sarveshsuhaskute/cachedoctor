// Labels every cache miss as compulsory, capacity or conflict (the "3 Cs").
#ifndef CACHEDOCTOR_CLASSIFIER_H
#define CACHEDOCTOR_CLASSIFIER_H

#include <cstdint>
#include <list>
#include <unordered_map>
#include <unordered_set>

#include "cache.h"

enum class Outcome { Hit, Compulsory, Capacity, Conflict };

// A cache where any block can go anywhere, so it never has conflict misses.
// cache.cpp could model this too, but it checks every way on each access. With
// 1024 ways that is slow, so this one uses a hash map and a linked list.
class FullyAssociativeLru {
public:
    explicit FullyAssociativeLru(uint64_t blocks) : capacity_(blocks) {}

    // Returns true on a hit.
    bool access(uint64_t block);

private:
    uint64_t capacity_;
    std::list<uint64_t> recent_; // most recently used block first
    std::unordered_map<uint64_t, std::list<uint64_t>::iterator> where_;
};

class MissClassifier {
public:
    explicit MissClassifier(const CacheConfig &config)
        : ideal_(config.size_bytes / config.block_bytes) {}

    // Must be called for EVERY lookup, hits included. Otherwise the ideal cache
    // would lose track of which blocks were used recently.
    Outcome classify(uint64_t block, bool hit);

private:
    std::unordered_set<uint64_t> seen_;
    FullyAssociativeLru ideal_;
};

#endif
