#include "cache.h"

#include <stdexcept>

static bool is_power_of_two(uint64_t n) { return n != 0 && (n & (n - 1)) == 0; }

void CacheConfig::validate() const {
    if (!is_power_of_two(block_bytes))
        throw std::invalid_argument("block size must be a power of two");
    if (ways == 0)
        throw std::invalid_argument("associativity must be at least 1");
    if (size_bytes == 0 || size_bytes % block_bytes != 0)
        throw std::invalid_argument("cache size must be a multiple of the block size");

    uint64_t blocks = size_bytes / block_bytes;
    if (ways > blocks)
        throw std::invalid_argument("associativity is larger than the number of blocks");
    if (blocks % ways != 0 || !is_power_of_two(blocks / ways))
        throw std::invalid_argument("size / (block size x associativity) must be a power of two");
}

static const CacheConfig &validated(const CacheConfig &config) {
    config.validate();
    return config;
}

Cache::Cache(const CacheConfig &config)
    : config_(validated(config)), lines_(config.sets() * config.ways), random_(config.seed) {}

unsigned Cache::access(uint64_t address, uint64_t size, bool is_write) {
    unsigned misses = 0;
    access(address, size, is_write, [&](uint64_t, bool hit) { misses += !hit; });
    return misses;
}

bool Cache::access_block(uint64_t block, bool is_write) {
    // address = [ tag | set index | offset in block ], and the offset is
    // already gone because we are working with block numbers.
    uint64_t index = block % config_.sets();
    uint64_t tag = block / config_.sets();
    Line *set = &lines_[index * config_.ways];
    clock_++;

    for (uint64_t way = 0; way < config_.ways; way++) {
        Line &line = set[way];
        if (!line.valid || line.tag != tag) continue;

        if (config_.policy == Policy::LRU) line.stamp = clock_;
        if (is_write) line.dirty = true; // write-back: memory is updated later
        (is_write ? stats_.write_hits : stats_.read_hits)++;
        return true;
    }

    (is_write ? stats_.write_misses : stats_.read_misses)++;

    Line &victim = choose_victim(set);
    if (victim.valid) {
        stats_.evictions++;
        if (victim.dirty) stats_.writebacks++;
    }

    // Write-allocate: a missed write loads the block too, just like a read.
    victim.valid = true;
    victim.dirty = is_write;
    victim.tag = tag;
    victim.stamp = clock_;
    return false;
}

Cache::Line &Cache::choose_victim(Line *set) {
    for (uint64_t way = 0; way < config_.ways; way++)
        if (!set[way].valid) return set[way];

    if (config_.policy == Policy::Random) return set[random_() % config_.ways];

    // LRU and FIFO both evict the oldest stamp. They differ only in whether a
    // hit refreshes the stamp (see access_block).
    Line *oldest = &set[0];
    for (uint64_t way = 1; way < config_.ways; way++)
        if (set[way].stamp < oldest->stamp) oldest = &set[way];
    return *oldest;
}

uint64_t Cache::dirty_blocks() const {
    uint64_t count = 0;
    for (const Line &line : lines_)
        if (line.valid && line.dirty) count++;
    return count;
}
