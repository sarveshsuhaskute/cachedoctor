// Every expected result here was worked out by hand. The working is in the
// comments, so each one can be checked on paper. M = miss, H = hit.
#include <cstdio>
#include <stdexcept>
#include <string>
#include <vector>

#include "../src/cache.h"
#include "../src/classifier.h"
#include "../src/lower_levels.h"
#include "../src/tlb.h"

static int failures = 0;

template <typename T>
static void check(const char *what, const T &actual, const T &expected) {
    bool ok = actual == expected;
    if (!ok) failures++;
    std::printf("%s  %s\n", ok ? "ok  " : "FAIL", what);
    if constexpr (std::is_same_v<T, std::string>) {
        if (!ok) std::printf("      expected %s\n      actual   %s\n", expected.c_str(), actual.c_str());
    } else {
        if (!ok) std::printf("      expected %llu, actual %llu\n", (unsigned long long)expected, (unsigned long long)actual);
    }
}

// Reads 1 byte at each address and returns a string such as "MHM".
static std::string reads(Cache &cache, const std::vector<uint64_t> &addresses) {
    std::string result;
    for (uint64_t address : addresses) result += cache.access(address, 1, false) ? 'M' : 'H';
    return result;
}

static std::string reads(const CacheConfig &config, const std::vector<uint64_t> &addresses) {
    Cache cache(config);
    return reads(cache, addresses);
}

static uint64_t misses(const CacheConfig &config, const std::vector<uint64_t> &addresses) {
    Cache cache(config);
    reads(cache, addresses);
    return cache.stats().misses();
}

static void test_blocks_and_sets() {
    // 64 B cache, 16 B blocks, direct mapped = 4 sets.
    // 0, 4, 12 share block 0. 16 is block 1, in another set, so 0 stays.
    check("neighbours in one block hit", reads({64, 16, 1}, {0, 4, 12, 16, 0}), std::string("MHHMH"));

    // Addresses 0 and 64 are blocks 0 and 4. Both map to set 0 (4 mod 4 = 0).
    // Direct mapped: they keep evicting each other.
    check("direct mapped: two blocks fight over a set", reads({64, 16, 1}, {0, 64, 0, 64}), std::string("MMMM"));
    // 2-way, same size: set 0 has room for both.
    check("2-way: the same two blocks fit", reads({64, 16, 2}, {0, 64, 0, 64}), std::string("MMHH"));

    // Classic textbook sequence: 8 one-byte blocks, direct mapped.
    // Sets (mod 8): 22->6 26->2 22->6 26->2 16->0 3->3 16->0 18->2 16->0
    // 18 replaces 26 in set 2. The rest are first uses or repeats.
    check("textbook direct-mapped sequence", reads({8, 1, 1}, {22, 26, 22, 26, 16, 3, 16, 18, 16}),
          std::string("MMHHMMHMH"));

    // Blocks 0 8 0 6 8 in a 4-block cache, with more ways each time.
    // Direct: 0 and 8 share set 0, so every access misses.
    // 2-way: 0, 8, 6 share set 0. 6 evicts 8 (least recent), so 8 misses again.
    // Full: 0, 8 and 6 all fit.
    std::vector<uint64_t> sequence = {0, 8, 0, 6, 8};
    check("associativity: direct mapped", reads({4, 1, 1}, sequence), std::string("MMMMM"));
    check("associativity: 2-way", reads({4, 1, 2}, sequence), std::string("MMHMM"));
    check("associativity: fully associative", reads({4, 1, 4}, sequence), std::string("MMHMH"));
}

static void test_replacement() {
    // One set, 2 ways. Blocks A=0 B=1 C=2, in the order A B A C A B.
    // LRU:  C evicts B (A was just used). A hits. B misses.
    // FIFO: C evicts A (loaded first, the hit doesn't matter). A misses,
    //       evicting B. B misses.
    std::vector<uint64_t> sequence = {0, 1, 0, 2, 0, 1};
    check("LRU keeps the recently used block", reads({2, 1, 2, Policy::LRU}, sequence), std::string("MMHMHM"));
    check("FIFO ignores hits", reads({2, 1, 2, Policy::FIFO}, sequence), std::string("MMHMMM"));

    // Belady's anomaly: with FIFO, a BIGGER cache can miss MORE. LRU never does.
    std::vector<uint64_t> belady = {1, 2, 3, 4, 1, 2, 5, 1, 2, 3, 4, 5};
    check("Belady: FIFO, 3 blocks", misses({3, 1, 3, Policy::FIFO}, belady), uint64_t{9});
    check("Belady: FIFO, 4 blocks", misses({4, 1, 4, Policy::FIFO}, belady), uint64_t{10});
    check("Belady: LRU, 3 blocks", misses({3, 1, 3, Policy::LRU}, belady), uint64_t{10});
    check("Belady: LRU, 4 blocks", misses({4, 1, 4, Policy::LRU}, belady), uint64_t{8});

    // Random must still fill empty ways first: 4 blocks fit in 4 ways.
    check("Random fills empty ways first", reads({4, 1, 4, Policy::Random}, {0, 1, 2, 3, 0, 1, 2, 3}),
          std::string("MMMMHHHH"));
    // 1000 reads cycling over 5 blocks in 4 ways, so evictions must happen.
    std::vector<uint64_t> cycle;
    for (uint64_t i = 0; i < 1000; i++) cycle.push_back(i % 5);
    check("Random: the same seed repeats exactly", reads({4, 1, 4, Policy::Random, 7}, cycle),
          reads({4, 1, 4, Policy::Random, 7}, cycle));
    check("Random: another seed differs",
          reads({4, 1, 4, Policy::Random, 7}, cycle) != reads({4, 1, 4, Policy::Random, 8}, cycle), true);
    // LRU always evicts the block needed next, so this cycle never hits.
    check("LRU misses every time on this cycle", misses({4, 1, 4, Policy::LRU}, cycle), uint64_t{1000});
}

static void test_writes() {
    // One 16 B block in total, so any other block evicts it.
    Cache cache({16, 16, 1});
    cache.access(0, 4, true);
    check("write-allocate: a missed write loads the block", reads(cache, {4}), std::string("H"));
    check("write-back: nothing written to memory yet", cache.stats().writebacks, uint64_t{0});
    check("one dirty block in the cache", cache.dirty_blocks(), uint64_t{1});
    reads(cache, {16}); // evicts block 0, which is dirty
    check("evicting a dirty block writes it back", cache.stats().writebacks, uint64_t{1});
    reads(cache, {0}); // evicts block 1, which is clean
    check("evicting a clean block does not", cache.stats().writebacks, uint64_t{1});
    cache.access(0, 4, true); // a write HIT must also mark the block dirty
    reads(cache, {16});
    check("a write hit makes the block dirty", cache.stats().writebacks, uint64_t{2});

    // In order: W0 miss, R4 hit, R16 miss, R0 miss, W0 hit, R16 miss.
    check("read hits", cache.stats().read_hits, uint64_t{1});
    check("read misses", cache.stats().read_misses, uint64_t{3});
    check("write hits", cache.stats().write_hits, uint64_t{1});
    check("write misses", cache.stats().write_misses, uint64_t{1});
    check("evictions", cache.stats().evictions, uint64_t{3});
}

static void test_splits() {
    // 16 B blocks. 8 bytes at 12 cover 12..19: blocks 0 and 1.
    Cache cache({64, 16, 1});
    check("a split access misses in both blocks", cache.access(12, 8, false), 2u);
    check("both halves are now cached", reads(cache, {15, 16}), std::string("HH"));
    // 8 bytes at 8 cover 8..15: just inside block 0.
    check("ending on the boundary is not a split", cache.access(8, 8, false), 0u);
    // 8 bytes at 28 cover 28..35: block 1 (cached) and block 2 (new).
    check("a split can half hit", cache.access(28, 8, false), 1u);
    check("splits counted", cache.stats().splits, uint64_t{2});
    check("accesses counted once each", cache.stats().accesses, uint64_t{5});
    check("lookups counted per block", cache.stats().lookups(), uint64_t{7});

    // 4 B blocks: 16 bytes at 2 cover 2..17, which is blocks 0 to 4.
    Cache tiny({64, 4, 1});
    check("one access can touch many blocks", tiny.access(2, 16, false), 5u);
}

static void test_array_traversal() {
    // int m[64][64]: a row is 64 x 4 = 256 B = 2 blocks of 128 B.
    // Cache: 4 KB, 8-way, LRU = 32 blocks in 4 sets.
    // Row by row: one miss per block. 16384 B / 128 B = 128 misses.
    // Column by column: consecutive accesses are 256 B apart, so one column
    // uses 64 blocks. Only 32 fit, and LRU has always evicted the block by the
    // time the next column needs it. All 4096 accesses miss.
    CacheConfig config{4096, 128, 8};
    Cache rows(config), columns(config);
    for (uint64_t i = 0; i < 64; i++)
        for (uint64_t j = 0; j < 64; j++) {
            rows.access((i * 64 + j) * 4, 4, false);
            columns.access((j * 64 + i) * 4, 4, false);
        }
    check("row order: one miss per block", rows.stats().misses(), uint64_t{128});
    check("column order: every access misses", columns.stats().misses(), uint64_t{4096});
}

// Reads each block and labels it: H = hit, 1 = compulsory (first use),
// A = capacity, X = conflict.
static std::string labels(const CacheConfig &config, const std::vector<uint64_t> &blocks) {
    Cache cache(config);
    MissClassifier classifier(config);
    std::string result;
    for (uint64_t block : blocks)
        cache.access(block * config.block_bytes, 1, false, [&](uint64_t b, bool hit) {
            result += "H1AX"[static_cast<int>(classifier.classify(b, hit))];
        });
    return result;
}

static void test_miss_types() {
    // 4 blocks, direct mapped. Blocks 0 and 8 share set 0, and 6 is in set 2.
    // Only 3 different blocks are used, so an ideal 4-block cache keeps them
    // all. Every repeated miss is therefore a conflict.
    check("conflict: the cache has room, the set doesn't", labels({4, 1, 1}, {0, 8, 0, 6, 8}), std::string("11X1X"));

    // One set of 2 blocks, cycling over 3 blocks. Even an ideal cache fails.
    check("capacity: too much data for the cache", labels({2, 1, 2}, {0, 1, 2, 0, 1, 2}), std::string("111AAA"));

    // 2 blocks, direct mapped: even blocks use set 0, odd blocks use set 1.
    // block  set 0/1 before  result    ideal cache before (oldest first)
    //   0      -  -          first     -
    //   2      0  -          first     0
    //   0      2  -          conflict  0 2   (0 is there)
    //   1      0  -          first     2 0
    //   2      0  1          capacity  0 1   (2 is gone)
    //   1      2  1          hit       1 2
    //   0      2  1          capacity  2 1   (0 is gone)
    check("all types in one sequence", labels({2, 1, 1}, {0, 2, 0, 1, 2, 1, 0}), std::string("11X1AHA"));

    // The hit on 0 makes 1 the oldest block in the ideal cache, so 3 evicts 1
    // and the last miss is capacity. Ignoring hits would wrongly say conflict.
    check("hits also update the ideal cache", labels({2, 1, 1}, {0, 1, 0, 3, 1}), std::string("11H1A"));

    // A real cache can beat the ideal LRU one: block 1 is alone in set 1 and
    // hits, although LRU would have evicted it. A hit is never relabelled.
    check("a hit stays a hit", labels({2, 1, 1}, {0, 1, 2, 0, 1}), std::string("111AH"));

    // 8 bytes at 12 cover blocks 0 and 1. Block 0 was used before.
    Cache cache({64, 16, 1});
    MissClassifier classifier({64, 16, 1});
    std::string split;
    auto label = [&](uint64_t b, bool hit) { split += "H1AX"[static_cast<int>(classifier.classify(b, hit))]; };
    cache.access(0, 4, false, label);
    cache.access(12, 8, false, label);
    check("each half of a split gets its own label", split, std::string("1H1"));

    // By definition, a fully associative LRU cache has no conflict misses.
    std::mt19937 random(1);
    std::vector<uint64_t> blocks;
    for (int i = 0; i < 5000; i++) blocks.push_back(random() % 40);
    check("fully associative LRU never has conflicts",
          labels({16, 1, 16}, blocks).find('X') == std::string::npos, true);
}

// Reads whole blocks through L1 and whatever is below it.
static std::string reads_below(Cache &l1, LowerLevels &lower, const std::vector<uint64_t> &blocks, bool write = false) {
    std::string result;
    for (uint64_t block : blocks) {
        bool hit = l1.access_block(block, write);
        lower.after_lookup(l1, block, hit);
        result += hit ? 'H' : 'M';
    }
    return result;
}

static void test_l2() {
    // L1 holds 1 block and L2 holds 2, so 0 1 0 1 always misses in L1.
    // L2 misses on the first 0 and 1, then has both.
    Cache l1({16, 16, 1});
    LowerLevels lower(CacheConfig{32, 16, 2}, false);
    check("L1 misses every time", reads_below(l1, lower, {0, 1, 0, 1}), std::string("MMMM"));
    check("L2 catches the repeats", lower.stats().l2_hits, uint64_t{2});
    check("L2 misses first uses", lower.stats().l2_misses, uint64_t{2});
    reads_below(l1, lower, {1, 1});
    check("L2 is not asked when L1 hits", lower.stats().l2_hits + lower.stats().l2_misses, uint64_t{4});

    // Writing block 0 then reading block 1 pushes modified block 0 out of L1.
    Cache small({16, 16, 1});
    LowerLevels below(CacheConfig{64, 16, 4}, false);
    reads_below(small, below, {0}, true);
    check("L2's copy is not modified yet", below.l2()->dirty_blocks(), uint64_t{0});
    reads_below(small, below, {1});
    check("a modified block from L1 is written to L2", below.l2()->dirty_blocks(), uint64_t{1});

    // 4 sets, direct mapped. Blocks 5 and 9 both map to set 1 (5 mod 4 = 9 mod 4).
    Cache sets({64, 16, 1});
    sets.access_block(5, true);
    sets.access_block(9, false);
    check("the evicted block number is rebuilt from its tag", sets.written_back().value_or(0), uint64_t{5});
}

static void test_prefetching() {
    // In order: only block 0 misses. Every later block was fetched early.
    Cache in_order({128, 16, 8});
    LowerLevels first(std::nullopt, true);
    check("in-order reads miss once", reads_below(in_order, first, {0, 1, 2, 3, 4, 5}), std::string("MHHHHH"));
    check("one block fetched ahead for each used", first.stats().prefetches, uint64_t{6});

    // Skipping blocks: the next block is fetched each time but never used.
    Cache skipping({128, 16, 8});
    LowerLevels second(std::nullopt, true);
    check("prefetching does not help when skipping", reads_below(skipping, second, {0, 2, 4, 6}), std::string("MMMM"));
    check("wasted prefetches are still counted", second.stats().prefetches, uint64_t{4});
}

static void test_overlapping_loads() {
    // One place in the cache, and a fetch takes 3 lookups. Blocks 0 1 0 1 ...
    // lookup  block  result
    //   1       0    miss (its fetch also covers lookups 2 to 4)
    //   2       1    miss, evicts 0 (covers lookups 3 to 5)
    //   3       0    evicted, but its fetch is still arriving: hit
    //   4       1    hit, for the same reason
    //   5       0    its fetch ended at lookup 4: miss
    //   6       1    its fetch ended at lookup 5: miss
    CacheConfig config{1, 1, 1};
    check("one load at a time: every one misses", reads(config, {0, 1, 0, 1, 0, 1}), std::string("MMMMMM"));
    config.fetch_lookups = 3;
    check("overlapping: one fetch serves several loads", reads(config, {0, 1, 0, 1, 0, 1}), std::string("MMHHMM"));
    // Repeats that come later than the fetch time are not helped.
    check("overlapping: distant repeats still miss", reads(config, {0, 1, 2, 3, 0, 1}), std::string("MMMMMM"));
}

static void test_tlb() {
    // Room for 2 pages of 100 bytes. Addresses 0, 50 and 99 are all on page 0.
    Tlb tlb(2, 100);
    std::string result;
    for (uint64_t address : {0, 50, 99, 100, 0, 200, 0, 100})
        result += tlb.access(address, 1) ? 'M' : 'H';
    // Pages 0 0 0 1 0 2 0 1. Page 2 replaces 1, because 0 was used more
    // recently. So 0 still hits, and then 1 misses.
    check("TLB remembers the pages used most recently", result, std::string("MHHMHMHM"));

    // 8 bytes at 396 cover 396..403, on pages 3 and 4.
    check("an access can cross into another page", tlb.access(396, 8), 2u);
}

static bool rejected(const CacheConfig &config) {
    try {
        Cache cache(config);
        return false;
    } catch (const std::invalid_argument &) {
        return true;
    }
}

static void test_bad_settings() {
    check("rejects a block size of 48", rejected({96, 48, 1}), true);
    check("rejects a block size of 0", rejected({64, 0, 1}), true);
    check("rejects 0 ways", rejected({64, 16, 0}), true);
    check("rejects a size of 0", rejected({0, 16, 1}), true);
    check("rejects a size that is not whole blocks", rejected({70, 16, 1}), true);
    check("rejects more ways than blocks", rejected({64, 16, 8}), true);
    check("rejects 3 sets", rejected({48, 16, 1}), true);
    check("accepts 3 ways in 1 set", rejected({48, 16, 3}), false);
}

int main() {
    test_blocks_and_sets();
    test_replacement();
    test_writes();
    test_splits();
    test_array_traversal();
    test_miss_types();
    test_l2();
    test_prefetching();
    test_overlapping_loads();
    test_tlb();
    test_bad_settings();
    std::printf("\n%s\n", failures ? "SOME CHECKS FAILED" : "All hand-worked checks passed");
    return failures ? 1 : 0;
}
