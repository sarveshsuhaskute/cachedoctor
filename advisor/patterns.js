// Describes how each load or store moves through memory.
//
// Two nested loops over an array produce two strides (steps in bytes). For
//   for (j...) for (i...) sum += m[i][j];
// the inner loop jumps one row each time (inner stride = row size), and each
// new pass of the inner loop starts one element later (outer stride = 4).

/** The most common number, if it makes up at least half of all of them. */
function dominant(counts, total) {
  let best = null;
  for (const [value, count] of counts) if (best === null || count > counts.get(best)) best = value;
  return best !== null && counts.get(best) >= total / 2 ? best : null;
}

const add = (counts, value) => counts.set(value, (counts.get(value) ?? 0) + 1);

/** Returns a Map from pcOffset to that instruction's access pattern. */
export function findPatterns(trace) {
  // Pass 1: the step between consecutive accesses gives the inner stride.
  const sites = new Map();
  for (let i = 0; i < trace.count; i++) {
    const { pcOffset, address } = trace.record(i);
    let site = sites.get(pcOffset);
    if (!site) {
      site = { count: 0, first: i, last: i, firstAddress: address, previous: address, passes: 0, steps: new Map() };
      sites.set(pcOffset, site);
    }
    if (site.count > 0) add(site.steps, address - site.previous);
    if (address === site.firstAddress) site.passes++; // back at the start
    site.previous = address;
    site.last = i;
    site.count++;
  }
  for (const site of sites.values()) {
    site.inner = dominant(site.steps, site.count - 1);
    Object.assign(site, { previous: null, runStart: null, runs: 0, steps: new Map() });
  }

  // Pass 2: any other step begins a new run of the inner loop. The distance
  // between the starts of two runs gives the outer stride.
  for (let i = 0; i < trace.count; i++) {
    const { pcOffset, address } = trace.record(i);
    const site = sites.get(pcOffset);
    if (site.previous === null || address - site.previous !== site.inner) {
      if (site.runStart !== null) add(site.steps, address - site.runStart);
      site.runStart = address;
      site.runs++;
    }
    site.previous = address;
  }

  const patterns = new Map();
  for (const [pcOffset, site] of sites) {
    patterns.set(pcOffset, {
      count: site.count,
      first: site.first, // position in the trace of its first and last access
      last: site.last,
      firstAddress: site.firstAddress,
      inner: site.inner, // null = no regular step
      outer: site.runs > 1 ? dominant(site.steps, site.runs - 1) : null,
      runLength: site.count / site.runs,
      passes: site.passes, // times it returned to its first address
    });
  }
  return patterns;
}
