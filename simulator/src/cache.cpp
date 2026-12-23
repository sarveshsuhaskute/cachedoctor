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

// address = [ tag | set index | offset in block ]. The offset is already gone,
// because we are working with block numbers.
Cache::Line *Cache::find_set(uint64_t block) {
    uint64_t index = block % config_.sets();
    return &lines_[index * config_.ways];
}

Cache::Line *Cache::find(uint64_t block) {
    uint64_t tag = block / config_.sets();
    Line *set = find_set(block);
    for (uint64_t way = 0; way < config_.ways; way++)
        if (set[way].valid && set[way].tag == tag) return &set[way];
    return nullptr;
}

bool Cache::access_block(uint64_t block, bool is_write) {
    clock_++;
    written_back_.reset();
    used_prefetch_ = false;

    if (Line *line = find(block)) {
        if (config_.policy == Policy::LRU) line->stamp = clock_;
        if (is_write) line->dirty = true; // write-back: memory is updated later
        used_prefetch_ = line->prefetched;
        line->prefetched = false;
        (is_write ? stats_.write_hits : stats_.read_hits)++;
        return true;
    }

    if (still_arriving(block)) {
        (is_write ? stats_.write_hits : stats_.read_hits)++;
        return true;
    }

    (is_write ? stats_.write_misses : stats_.read_misses)++;
    if (config_.fetch_lookups > 0) fetched_at_[block] = stats_.lookups();
    // Write-allocate: a missed write loads the block too, just like a read.
    load(block, is_write, false);
    return false;
}

// Blocks can lose their place in a crowded set before their own fetch is over.
bool Cache::still_arriving(uint64_t block) const {
    auto fetch = fetched_at_.find(block);
    return fetch != fetched_at_.end() && stats_.lookups() - fetch->second < config_.fetch_lookups;
}

bool Cache::prefetch(uint64_t block) {
    clock_++;
    written_back_.reset();
    used_prefetch_ = false;
    if (find(block)) return false;
    load(block, false, true);
    return true;
}

void Cache::load(uint64_t block, bool dirty, bool prefetched) {
    Line &victim = choose_victim(find_set(block));
    if (victim.valid) {
        stats_.evictions++;
        if (victim.dirty) {
            stats_.writebacks++;
            // Same set, so rebuild the old block number from its tag.
            written_back_ = victim.tag * config_.sets() + block % config_.sets();
        }
    }
    victim.valid = true;
    victim.dirty = dirty;
    victim.prefetched = prefetched;
    victim.tag = block / config_.sets();
    victim.stamp = clock_;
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
