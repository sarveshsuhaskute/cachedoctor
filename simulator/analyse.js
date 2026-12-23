// Traces a C program, simulates the cache, and totals the misses per line.
import { findPatterns } from "../advisor/patterns.js";
import { buildTraced, runTraced, runWarnings } from "../tracer/build.js";
import { mapLines } from "../tracer/line-map.js";
import { readTrace, traceWarnings } from "../tracer/trace-file.js";
import { simulate } from "./simulate.js";

/** Builds and runs the program once. The result works with any cache settings. */
export function traceProgram(source, { defines, maxRecords, timeLimitSeconds, outRoot } = {}) {
  const build = buildTraced(source, { defines, outRoot });
  const run = runTraced(build, { maxRecords, timeLimitSeconds });
  const trace = readTrace(build.trace);
  const patterns = findPatterns(trace);
  return {
    source: build.source,
    traceFile: build.trace,
    output: run.stdout,
    warnings: [...runWarnings(run), ...traceWarnings(trace)],
    locations: mapLines(trace, build.binary, [...patterns.keys()]),
    patterns,
  };
}

/**
 * Simulates one cache on a traced program. Returns:
 *   totals  counts for the whole program
 *   sites   counts for each load or store instruction, with its location
 *   lines   counts for each source line that touched memory, worst first
 */
export function analyse(traced, config) {
  const { sites: counts, ...totals } = simulate(traced.traceFile, config);
  const sites = counts.map((site) => ({ ...site, ...traced.locations.get(site.pcOffset) }));
  return { totals, sites, lines: totalPerLine(sites) };
}

const COUNTS = ["reads", "writes", "compulsory", "capacity", "conflict", "tlbMisses"];

/** One source line can contain several loads and stores, so add them up. */
function totalPerLine(sites) {
  const lines = new Map();
  for (const site of sites) {
    const { file, line } = site;
    const key = `${file}:${line}`;
    if (!lines.has(key)) lines.set(key, { file, line, ...Object.fromEntries(COUNTS.map((name) => [name, 0])) });
    const total = lines.get(key);
    for (const name of COUNTS) total[name] += site[name];
  }

  return [...lines.values()]
    .map((total) => ({
      ...total,
      lookups: total.reads + total.writes,
      misses: total.compulsory + total.capacity + total.conflict,
    }))
    .sort((a, b) => b.misses - a.misses || a.line - b.line);
}
