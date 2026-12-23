// Simulator settings that copy this Mac's fastest cores.
import { readMacCache, readMeasured } from "../measure/mac-cache.js";

// Used only until npm run measure-cache has been run on this Mac.
const ASSUMED_L1_WAYS = 8;
const ASSUMED_TLB_ENTRIES = 160;
const ASSUMED_CYCLES = { l1: 4, l2: 18, memory: 400, tlbMiss: 6 };
// Always assumed. macOS does not report it, and we do not measure it.
const ASSUMED_L2_WAYS = 16;

export function macConfig() {
  const mac = readMacCache();
  const measured = readMeasured();
  return {
    sizeBytes: mac.cores[0].l1dBytes,
    blockBytes: mac.blockBytes,
    ways: measured?.l1Ways ?? ASSUMED_L1_WAYS,
    policy: "lru",
    seed: 1,
    l2: { sizeBytes: mac.cores[0].l2Bytes, ways: ASSUMED_L2_WAYS },
    prefetch: false,
    tlb: { entries: measured?.tlbEntries ?? ASSUMED_TLB_ENTRIES, pageBytes: mac.pageBytes },
  };
}

/** { cycles: { l1, l2, memory, tlbMiss }, measured: true or false } */
export function loadTimes() {
  const measured = readMeasured();
  return { cycles: measured?.cycles ?? ASSUMED_CYCLES, measured: measured !== null };
}

/**
 * How many lookups fit into one fetch from L2, for simulating overlapping loads.
 * Assumes the CPU starts about one load per cycle, so it equals the L2 time.
 */
export const fetchLookups = () => Math.round(loadTimes().cycles.l2);

/** Extra settings that make the simulator behave more like a real CPU. */
export const realCpu = () => ({ prefetch: true, overlap: fetchLookups() });

/** An L2 that is as many times bigger than this L1 as on the real Mac. */
export function matchingL2(sizeBytes) {
  const mac = macConfig();
  const exact = (mac.l2.sizeBytes / mac.sizeBytes) * sizeBytes;
  return { sizeBytes: 2 ** Math.ceil(Math.log2(exact)), ways: mac.l2.ways };
}

/** This Mac's cache settings, scaled down if the demo has its own cache size. */
export function demoConfig(demo) {
  const mac = macConfig();
  return demo.cache ? { ...mac, ...demo.cache, l2: matchingL2(demo.cache.sizeBytes) } : mac;
}
