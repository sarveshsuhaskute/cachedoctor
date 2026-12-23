// Describes how each load or store moves through memory.
//
// Each loop around an array access has its own stride: the step in bytes from
// one turn of that loop to the next. For
//   for (j...) for (i...) sum += m[i][j];
// the inner loop jumps one row each time, and each new pass of the inner loop
// starts one element later, so the strides are [row size, 4].

const MAX_LOOPS = 4;

/** The most common number, if it makes up at least half of all of them. */
function dominant(counts, total) {
  let best = null;
  for (const [value, count] of counts) if (best === null || count > counts.get(best)) best = value;
  return best !== null && counts.get(best) >= total / 2 ? best : null;
}

const add = (counts, value) => counts.set(value, (counts.get(value) ?? 0) + 1);

/** The strides of the outer loops, given the address where each inner run began. */
function outerStrides(starts) {
  const strides = [];
  while (starts.length > 1 && strides.length < MAX_LOOPS - 1) {
    const steps = new Map();
    for (let i = 1; i < starts.length; i++) add(steps, starts[i] - starts[i - 1]);
    const stride = dominant(steps, starts.length - 1);
    if (stride === null) break;
    strides.push(stride);
    // Keep only the places where this loop started again: the next loop out.
    starts = starts.filter((address, i) => i === 0 || address - starts[i - 1] !== stride);
  }
  return strides;
}

/** Returns a Map from pcOffset to that instruction's access pattern. */
export function findPatterns(trace) {
  // Pass 1: the step between consecutive accesses gives the inner stride.
  const sites = new Map();
  for (let i = 0; i < trace.count; i++) {
    const { pcOffset, address, isWrite } = trace.record(i);
    let site = sites.get(pcOffset);
    if (!site) {
      site = { isWrite, count: 0, first: i, last: i, firstAddress: address, lowest: address, highest: address };
      Object.assign(site, { previous: address, passes: 0, steps: new Map(), starts: [] });
      sites.set(pcOffset, site);
    }
    if (site.count > 0) add(site.steps, address - site.previous);
    if (address === site.firstAddress) site.passes++; // back at the start
    if (address < site.lowest) site.lowest = address;
    if (address > site.highest) site.highest = address;
    site.previous = address;
    site.last = i;
    site.count++;
  }
  for (const site of sites.values()) {
    site.inner = dominant(site.steps, site.count - 1);
    site.previous = null;
  }

  // Pass 2: any other step means the inner loop has started a new run.
  for (let i = 0; i < trace.count; i++) {
    const { pcOffset, address } = trace.record(i);
    const site = sites.get(pcOffset);
    if (site.inner === null) continue;
    if (site.previous === null || address - site.previous !== site.inner) site.starts.push(address);
    site.previous = address;
  }

  const patterns = new Map();
  for (const [pcOffset, site] of sites) {
    patterns.set(pcOffset, {
      isWrite: site.isWrite,
      count: site.count,
      first: site.first, // position in the trace of its first and last access
      last: site.last,
      firstAddress: site.firstAddress,
      lowest: site.lowest,
      highest: site.highest,
      inner: site.inner, // null = no regular step
      outer: outerStrides(site.starts), // from the next loop out to the outermost
      runLength: site.inner === null ? null : site.count / site.starts.length,
      passes: site.passes, // times it returned to its first address
    });
  }
  return patterns;
}
