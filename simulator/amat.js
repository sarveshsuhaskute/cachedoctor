// Average memory access time. Also used by the dashboard page.

const rate = (part, whole) => (whole === 0 ? 0 : part / whole);

/**
 * AMAT = hit time + miss rate x miss penalty + TLB miss rate x TLB miss time
 *
 * The penalty is the EXTRA time a miss takes. With an L2 cache, every L1 miss
 * waits for L2, and some of those then wait for memory as well.
 * times, in cycles: l1, l2, memory = how long a load takes at each level, and
 * tlbMiss = the extra time to look up a page address the TLB doesn't have.
 */
export function amat({ hits, misses, l2, accesses, tlbMisses }, times) {
  const missRate = rate(misses, hits + misses);
  const penalty = l2
    ? times.l2 - times.l1 + rate(l2.misses, l2.hits + l2.misses) * (times.memory - times.l2)
    : times.memory - times.l1;
  const tlbMissRate = rate(tlbMisses, accesses);
  return { missRate, penalty, tlbMissRate, cycles: times.l1 + missRate * penalty + tlbMissRate * times.tlbMiss };
}
