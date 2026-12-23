// Summarises repeated timings and decides whether a difference is real.

/** Value at a fraction (0 to 1) of the way through the sorted numbers. */
function quantile(sorted, fraction) {
  const position = (sorted.length - 1) * fraction;
  const below = Math.floor(position);
  const above = Math.ceil(position);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

export function summarise(times) {
  const sorted = [...times].sort((a, b) => a - b);
  return {
    runs: sorted.length,
    median: quantile(sorted, 0.5),
    q1: quantile(sorted, 0.25),
    q3: quantile(sorted, 0.75),
    min: sorted[0],
    max: sorted.at(-1),
  };
}

const SMALLEST_REAL_CHANGE = 1.05;

/**
 * Returns "faster", "slower" or "no clear difference".
 *
 * Timings always vary a little. So a change only counts if the medians differ
 * by at least 5% AND the middle halves of the two sets of runs do not overlap.
 */
export function compare(before, after) {
  if (before.median >= after.median * SMALLEST_REAL_CHANGE && before.q1 > after.q3) return "faster";
  if (after.median >= before.median * SMALLEST_REAL_CHANGE && after.q1 > before.q3) return "slower";
  return "no clear difference";
}
