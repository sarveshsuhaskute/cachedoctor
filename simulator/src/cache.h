// A model of one set-associative data cache.
//
// It tracks only WHICH blocks are in the cache, not the data inside them. That
// is all we need to decide whether an access hits or misses.
#ifndef CACHEDOCTOR_CACHE_H
#define CACHEDOCTOR_CACHE_H

#include <cstdint>
#include <optional>
#include <random>
#include <unordered_map>
#include <vector>

enum class Policy { LRU, FIFO, Random };

struct CacheConfig {
    uint64_t size_bytes;
    uint64_t block_bytes;
    uint64_t ways; // associativity: 1 = direct mapped
    Policy policy = Policy::LRU;
    uint32_t seed = 1; // Random only: the same seed gives the same results

    // Overlapping loads. A real CPU does not wait for a miss: it carries on with
    // later loads, and one fetch serves every load of that block that arrives
    // while it is on its way. This is how many lookups a fetch takes. 0 = off.
    uint64_t fetch_lookups = 0;

    uint64_t sets() const { return size_bytes / (block_bytes * ways); }

    // Throws std::invalid_argument if no real cache could have this shape.
    void validate() const;
};

struct CacheStats {
    uint64_t accesses = 0; // loads and stores made by the program
    uint64_t splits = 0;   // accesses that crossed a block boundary

    // Counted per block touched, so a split access counts once for each block.
    uint64_t read_hits = 0;
    uint64_t read_misses = 0;
    uint64_t write_hits = 0;
    uint64_t write_misses = 0;

    uint64_t evictions = 0;
    uint64_t writebacks = 0; // evicted blocks that had been modified

    uint64_t hits() const { return read_hits + write_hits; }
    uint64_t misses() const { return read_misses + write_misses; }
    uint64_t lookups() const { return hits() + misses(); }
};

class Cache {
public:
    explicit Cache(const CacheConfig &config);

    // One load or store. Calls on_block(block, hit) for each block it touches:
    // usually one, or more if the access crosses a block boundary.
    template <typename OnBlock>
    void access(uint64_t address, uint64_t size, bool is_write, OnBlock on_block) {
        uint64_t first = address / config_.block_bytes;
        uint64_t last = (address + size - 1) / config_.block_bytes;

        stats_.accesses++;
        if (last != first) stats_.splits++;
        for (uint64_t block = first; block <= last; block++)
            on_block(block, access_block(block, is_write));
    }

    // The same, but just returns how many of the blocks missed.
    unsigned access(uint64_t address, uint64_t size, bool is_write);

    // Looks up a single block. Returns true on a hit.
    bool access_block(uint64_t block, bool is_write);

    // Loads a block nobody has asked for yet. Returns false if already cached.
    bool prefetch(uint64_t block);

    // About the latest access_block() or prefetch():
    // the modified block it evicted, if any
    std::optional<uint64_t> written_back() const { return written_back_; }
    // whether it was the first use of a prefetched block
    bool used_prefetch() const { return used_prefetch_; }

    // Modified blocks still in the cache, not yet written back to memory.
    uint64_t dirty_blocks() const;

    const CacheStats &stats() const { return stats_; }

private:
    struct Line {
        bool valid = false;
        bool dirty = false; // modified since it was loaded
        bool prefetched = false; // loaded early, and not used yet
        uint64_t tag = 0;
        uint64_t stamp = 0; // LRU: time of last use. FIFO: time of loading.
    };

    Line *find_set(uint64_t block);
    Line *find(uint64_t block);
    Line &choose_victim(Line *set);
    void load(uint64_t block, bool dirty, bool prefetched);
    bool still_arriving(uint64_t block) const;

    CacheConfig config_;
    std::vector<Line> lines_; // set 0's ways, then set 1's ways, and so on
    CacheStats stats_;
    uint64_t clock_ = 0;
    std::unordered_map<uint64_t, uint64_t> fetched_at_; // block -> lookup number
    std::optional<uint64_t> written_back_;
    bool used_prefetch_ = false;
    std::mt19937 random_;
};

#endif
