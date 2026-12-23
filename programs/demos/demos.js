// The demo pairs, and the input sizes used for each.
//
// Tracing needs small inputs (at most 5 million accesses), but timing needs
// bigger ones, so each demo has separate sizes. "cache" overrides the simulated
// cache, which is otherwise this Mac's L1. Matrix multiplication does N x N x N
// steps, so its traced matrices are tiny, and the cache is scaled down to match.

export const DEMOS = [
  {
    name: "traversal",
    title: "Adding up a matrix: by column, then by row",
    before: "column_sum.c",
    after: "row_sum.c",
    trace: ["N=1100"],
    time: [["N=4000"]],
  },
  {
    name: "matmul",
    title: "Matrix multiplication: ijk, then ikj",
    before: "matmul_ijk.c",
    after: "matmul_ikj.c",
    trace: ["N=96"],
    cache: { sizeBytes: 8192 },
    // Two similar sizes on purpose. 512 is a power of two, so the elements of a
    // column fall into only a few cache sets.
    time: [["N=500"], ["N=512"]],
  },
  {
    name: "matmul-blocked",
    title: "Matrix multiplication: ikj, then blocked",
    before: "matmul_ikj.c",
    after: "matmul_blocked.c",
    trace: ["N=96", "TILE=16"],
    cache: { sizeBytes: 8192 },
    time: [["N=512", "TILE=64"]],
  },
  {
    name: "transpose",
    title: "Matrix transpose: simple, then blocked",
    before: "transpose_simple.c",
    after: "transpose_blocked.c",
    trace: ["N=1100", "TILE=32"],
    time: [["N=4000", "TILE=32"]],
  },
  {
    name: "padding",
    title: "12 arrays that share a cache set, then padded",
    before: "particles.c",
    after: "particles_padded.c",
    trace: ["STEPS=10"],
    time: [["STEPS=50000"]],
  },
];
