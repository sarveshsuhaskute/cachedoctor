// Runs a CacheDoctor trace through the cache model and prints JSON.
// Normally started by simulator/simulate.js.
#include <cinttypes>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <fstream>
#include <map>
#include <stdexcept>
#include <string>
#include <vector>

#include "../../tracer/runtime/trace_format.h"
#include "cache.h"
#include "classifier.h"
#include "lower_levels.h"
#include "tlb.h"

// Counts for one load or store instruction in the program.
struct SiteCounts {
    uint64_t reads = 0, writes = 0;
    uint64_t compulsory = 0, capacity = 0, conflict = 0;
    uint64_t tlb_misses = 0;

    void add(Outcome outcome, bool is_write) {
        (is_write ? writes : reads)++;
        if (outcome == Outcome::Compulsory) compulsory++;
        if (outcome == Outcome::Capacity) capacity++;
        if (outcome == Outcome::Conflict) conflict++;
    }
};

using Sites = std::map<uint32_t, SiteCounts>; // keyed by pc_offset

static uint64_t parse_number(const std::string &text) {
    if (text.empty() || text.size() > 18 || text.find_first_not_of("0123456789") != std::string::npos)
        throw std::invalid_argument("not a whole number: " + text);
    return std::stoull(text);
}

static Policy parse_policy(const std::string &text) {
    if (text == "lru") return Policy::LRU;
    if (text == "fifo") return Policy::FIFO;
    if (text == "random") return Policy::Random;
    throw std::invalid_argument("policy must be lru, fifo or random");
}

static void replay(const char *path, Cache &cache, MissClassifier &classifier, LowerLevels &lower,
                   std::optional<Tlb> &tlb, Sites &sites) {
    std::ifstream file(path, std::ios::binary);
    if (!file) throw std::runtime_error(std::string("cannot open ") + path);

    cd_header header;
    if (!file.read(reinterpret_cast<char *>(&header), sizeof header) ||
        std::memcmp(header.magic, CD_MAGIC, sizeof header.magic) != 0 ||
        header.record_size != sizeof(cd_record))
        throw std::runtime_error(std::string(path) + " is not a CacheDoctor trace");

    // Read to the end of the file instead of trusting the header's count,
    // which is missing if the traced program crashed.
    std::vector<cd_record> chunk(65536);
    while (file) {
        file.read(reinterpret_cast<char *>(chunk.data()),
                  static_cast<std::streamsize>(chunk.size() * sizeof(cd_record)));
        size_t records = static_cast<size_t>(file.gcount()) / sizeof(cd_record);
        for (size_t i = 0; i < records; i++) {
            const cd_record &r = chunk[i];
            bool is_write = r.is_write != 0;
            SiteCounts &site = sites[r.pc_offset];
            if (tlb) site.tlb_misses += tlb->access(r.address, r.size);
            cache.access(r.address, r.size, is_write, [&](uint64_t block, bool hit) {
                site.add(classifier.classify(block, hit), is_write);
                lower.after_lookup(cache, block, hit);
            });
        }
    }
}

static void print_json(const CacheConfig &config, const Cache &cache, const LowerLevels &lower,
                       const Sites &sites) {
    const CacheStats &s = cache.stats();
    auto field = [](const char *name, uint64_t value, const char *end = ",") {
        std::printf("\"%s\":%" PRIu64 "%s", name, value, end);
    };
    std::printf("{");
    field("sets", config.sets());
    field("accesses", s.accesses);
    field("splits", s.splits);
    field("lookups", s.lookups());
    field("hits", s.hits());
    field("misses", s.misses());
    field("readHits", s.read_hits);
    field("readMisses", s.read_misses);
    field("writeHits", s.write_hits);
    field("writeMisses", s.write_misses);
    field("evictions", s.evictions);
    field("writebacks", s.writebacks);
    field("dirtyAtEnd", cache.dirty_blocks());
    field("prefetches", lower.stats().prefetches);
    uint64_t tlb_misses = 0;
    for (const auto &[pc_offset, site] : sites) tlb_misses += site.tlb_misses;
    field("tlbMisses", tlb_misses);
    if (lower.l2()) {
        std::printf("\"l2\":{");
        field("hits", lower.stats().l2_hits);
        field("misses", lower.stats().l2_misses, "},");
    } else {
        std::printf("\"l2\":null,");
    }
    std::printf("\"sites\":[");
    const char *separator = "";
    for (const auto &[pc_offset, site] : sites) {
        std::printf("%s{", separator);
        field("pcOffset", pc_offset);
        field("reads", site.reads);
        field("writes", site.writes);
        field("compulsory", site.compulsory);
        field("capacity", site.capacity);
        field("conflict", site.conflict);
        field("tlbMisses", site.tlb_misses, "}");
        separator = ",";
    }
    std::printf("]}\n");
}

// Settings are given as name=value, in any order.
using Settings = std::map<std::string, std::string>;

static Settings parse_settings(int argc, char **argv) {
    Settings settings = {{"size", ""},   {"block", ""},  {"ways", ""},       {"policy", "lru"},
                         {"seed", "1"},  {"l2", "0"},    {"l2ways", "1"},    {"prefetch", "0"},
                         {"tlb", "0"},   {"page", "0"},  {"overlap", "0"}};
    for (int i = 2; i < argc; i++) {
        std::string text = argv[i];
        size_t equals = text.find('=');
        std::string name = text.substr(0, equals);
        if (equals == std::string::npos || !settings.count(name))
            throw std::invalid_argument("unknown setting: " + text);
        settings[name] = text.substr(equals + 1);
    }
    return settings;
}

int main(int argc, char **argv) {
    if (argc < 2) {
        std::fprintf(stderr, "Usage: cachesim TRACE size=BYTES block=BYTES ways=N [policy=lru|fifo|random] [seed=N]\n"
                             "       [l2=BYTES l2ways=N] [prefetch=0|1] [tlb=ENTRIES page=BYTES] [overlap=LOOKUPS]\n");
        return 2;
    }
    try {
        Settings settings = parse_settings(argc, argv);
        auto number = [&](const char *name) { return parse_number(settings[name]); };

        CacheConfig config{number("size"), number("block"), number("ways"), parse_policy(settings["policy"]),
                           static_cast<uint32_t>(number("seed")), number("overlap")};
        Cache cache(config);
        MissClassifier classifier(config);

        // Optional parts: 0 means not simulated.
        std::optional<CacheConfig> l2;
        if (number("l2")) l2 = CacheConfig{number("l2"), config.block_bytes, number("l2ways")};
        LowerLevels lower(l2, number("prefetch") != 0);
        std::optional<Tlb> tlb;
        if (number("tlb")) {
            if (number("page") == 0) throw std::invalid_argument("page size must be more than 0");
            tlb.emplace(number("tlb"), number("page"));
        }

        Sites sites;
        replay(argv[1], cache, classifier, lower, tlb, sites);
        print_json(config, cache, lower, sites);
    } catch (const std::exception &error) {
        std::fprintf(stderr, "%s\n", error.what());
        return 1;
    }
}
