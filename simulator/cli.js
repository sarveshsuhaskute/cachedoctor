// Usage: node simulator/cli.js program.c [--size 128K] [--block 128]
//          [--assoc 8|full] [--policy lru|fifo|random] [--seed 1]
//          [--l2 16M|none] [--prefetch] [--overlap] [--max RECORDS] [-D N=64]
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { advise, formatAdvice, SAFETY_NOTE } from "../advisor/advisor.js";
import { amat } from "./amat.js";
import { analyse, traceProgram } from "./analyse.js";
import { fetchLookups, loadTimes, macConfig, matchingL2 } from "./mac-config.js";
import { buildSimulator } from "./simulate.js";

const USAGE =
  "Usage: npm run simulate -- program.c [--size 128K] [--block 128] [--assoc 8|full] " +
  "[--policy lru|fifo|random] [--seed 1] [--l2 16M|none] [--prefetch] [--overlap] [--max RECORDS] [-D N=64]";

/** Accepts plain bytes, or K and M suffixes: "32K" is 32768. */
function parseBytes(text, name) {
  const match = /^(\d+)([KM]?)B?$/i.exec(text);
  if (!match) throw new Error(`${name} needs a size such as 512, 32K or 1M, got "${text}"`);
  const bytes = Number(match[1]) * { "": 1, K: 1024, M: 1024 * 1024 }[match[2].toUpperCase()];
  if (bytes === 0) throw new Error(`${name} must be more than 0`);
  return bytes;
}

function wholeNumber(text, name) {
  if (!/^\d+$/.test(text)) throw new Error(`${name} needs a whole number, got "${text}"`);
  return Number(text);
}

const percent = (part, whole) => (whole === 0 ? "n/a" : `${((100 * part) / whole).toFixed(2)}%`);

function printAmat(totals, { cycles, measured }) {
  const { missRate, penalty, tlbMissRate, cycles: average } = amat(totals, cycles);
  const tlb = `${(100 * tlbMissRate).toFixed(2)}% x ${cycles.tlbMiss}`;
  console.log(`  AMAT = ${cycles.l1} + ${(100 * missRate).toFixed(2)}% x ${penalty.toFixed(1)} + ${tlb} (TLB) = ${average.toFixed(2)} cycles`);
  console.log(`    (simulated miss rates, ${measured ? "load times measured on this Mac" : "ASSUMED load times"})`);
}

const MAX_LINES = 20;

function printLines(lines, sourceFile, totalMisses) {
  const source = readFileSync(sourceFile, "utf8").split("\n");
  console.log("\nMisses by source line, worst first (SIMULATED)");
  console.log("  Line   Lookups    Misses  Miss rate  Share   Compulsory  Capacity  Conflict       TLB  Source");
  for (const l of lines.slice(0, MAX_LINES)) {
    const text =
      l.line === 0
        ? "(no single line: the compiler merged code from several)"
        : l.file === sourceFile
          ? source[l.line - 1].trim()
          : `(in ${path.basename(l.file)})`;
    console.log(
      `  ${String(l.line).padStart(4)}${String(l.lookups).padStart(10)}${String(l.misses).padStart(10)}` +
        `${percent(l.misses, l.lookups).padStart(11)}${percent(l.misses, totalMisses).padStart(8)}` +
        `${String(l.compulsory).padStart(12)}${String(l.capacity).padStart(10)}${String(l.conflict).padStart(10)}${String(l.tlbMisses).padStart(10)}  ${text}`,
    );
  }
  if (lines.length > MAX_LINES) console.log(`  ... and ${lines.length - MAX_LINES} more lines with fewer misses`);
}

const MISS_TYPES = {
  compulsory: "first use of a block, so it cannot be in the cache yet.",
  capacity: "the program uses more data than the cache can hold before coming back to it.",
  conflict: "the data would fit, but too many blocks share the same set.",
};

function printMissTypes(lines, totalMisses, policy) {
  if (totalMisses === 0) return;
  console.log("\nWhy they missed");
  for (const [type, meaning] of Object.entries(MISS_TYPES)) {
    const count = lines.reduce((sum, l) => sum + l[type], 0);
    if (count === 0) continue;
    const worst = lines.reduce((a, b) => (b[type] > a[type] ? b : a));
    console.log(`  ${type}: ${count} (${percent(count, totalMisses)}), mostly line ${worst.line}`);
    console.log(`    ${meaning}`);
  }
  if (policy !== "lru") {
    console.log("  Note: types are judged against an ideal LRU cache, so with this policy");
    console.log("  'conflict' also includes misses caused by poor replacement choices.");
  }
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      size: { type: "string" },
      block: { type: "string" },
      assoc: { type: "string" },
      policy: { type: "string", default: "lru" },
      seed: { type: "string", default: "1" },
      l2: { type: "string" },
      prefetch: { type: "boolean", default: false },
      overlap: { type: "boolean", default: false },
      max: { type: "string" },
      define: { type: "string", short: "D", multiple: true },
    },
  });
  if (positionals.length !== 1) throw new Error(USAGE);

  // Without options, copy the L1 data cache of this Mac's fastest cores.
  const mac = macConfig();
  const sizeBytes = values.size ? parseBytes(values.size, "--size") : mac.sizeBytes;
  const blockBytes = values.block ? parseBytes(values.block, "--block") : mac.blockBytes;
  const ways =
    values.assoc === "full" ? sizeBytes / blockBytes : values.assoc ? wholeNumber(values.assoc, "--assoc") : mac.ways;
  let l2 = matchingL2(sizeBytes);
  if (values.l2 === "none") l2 = null;
  else if (values.l2) l2.sizeBytes = parseBytes(values.l2, "--l2");
  const seed = wholeNumber(values.seed, "--seed");
  const config = { sizeBytes, blockBytes, ways, policy: values.policy, seed, l2, prefetch: values.prefetch, tlb: mac.tlb };
  if (values.overlap) config.overlap = fetchLookups();
  const maxRecords = values.max === undefined ? undefined : wholeNumber(values.max, "--max");

  const times = loadTimes();
  buildSimulator();
  const traced = traceProgram(positionals[0], { defines: values.define, maxRecords });
  const analysis = analyse(traced, config);
  const { totals: s, lines } = analysis;

  console.log(`Program output: ${traced.output.trim() || "(none)"}`);
  for (const warning of traced.warnings) console.log(`WARNING: ${warning}`);

  const source = (given) => (given ? "chosen" : "read from this Mac");
  console.log("\nSimulated cache");
  console.log(`  Size:           ${sizeBytes} bytes (${source(values.size)})`);
  console.log(`  Block size:     ${blockBytes} bytes (${source(values.block)})`);
  console.log(`  Associativity:  ${ways}-way, ${s.sets} sets (${values.assoc ? "chosen" : times.measured ? "measured on this Mac" : "ASSUMED: run npm run measure-cache"})`);
  console.log(`  Replacement:    ${values.policy.toUpperCase()} (a setting, not this Mac's real policy)`);
  console.log("  Writes:         write-back, write-allocate");
  const l2Text = l2 ? `${l2.sizeBytes / 1024} KB, ${l2.ways}-way (associativity assumed), LRU` : "none";
  console.log(`  L2 cache:       ${l2Text}`);
  console.log(`  TLB:            ${config.tlb.entries} pages of ${config.tlb.pageBytes / 1024} KB, LRU`);
  console.log(`  Prefetching:    ${values.prefetch ? "next block" : "off"}`);
  console.log(`  Loads:          ${values.overlap ? `overlapping, a fetch lasts ${config.overlap} lookups` : "one at a time"}`);

  const row = (name, hits, misses) =>
    console.log(
      `  ${name.padEnd(8)}${String(hits + misses).padStart(9)}${String(hits).padStart(9)}` +
        `${String(misses).padStart(9)}${percent(hits, hits + misses).padStart(10)}`,
    );
  console.log("\nSIMULATED results (not measured on real hardware)");
  console.log("            Lookups     Hits   Misses  Hit rate");
  row("Reads", s.readHits, s.readMisses);
  row("Writes", s.writeHits, s.writeMisses);
  row("Total", s.hits, s.misses);
  console.log(`\n  Accesses crossing a block boundary: ${s.splits} (each counts as one lookup per block)`);
  console.log(`  Blocks evicted: ${s.evictions}, of which written back to memory: ${s.writebacks}`);
  console.log(`  Modified blocks still in the cache at the end: ${s.dirtyAtEnd}`);
  if (s.l2) console.log(`  L1 misses found in L2: ${s.l2.hits}, fetched from memory: ${s.l2.misses}`);
  if (values.prefetch) console.log(`  Blocks prefetched: ${s.prefetches}`);
  console.log(`  TLB misses: ${s.tlbMisses} (${percent(s.tlbMisses, s.accesses)} of accesses)`);
  printAmat(s, times);

  printLines(lines, traced.source, s.misses);
  printMissTypes(lines, s.misses, values.policy);

  const advice = advise(analysis, traced.patterns, config);
  console.log(`\nAdvice\n${formatAdvice(advice)}`);
  if (advice.some(({ fix }) => fix)) console.log(SAFETY_NOTE);
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
