// Measures this Mac's L1 associativity, TLB and load times, and saves them for
// the simulator to use. Usage: npm run measure-cache
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { projectRoot, runTool } from "../tracer/build.js";
import { MEASURED_FILE, readMacCache } from "./mac-cache.js";

const mac = readMacCache();
const core = mac.cores[0];
const folder = path.join(projectRoot, "build", "measure");
const probe = path.join(folder, "cache-probe");

mkdirSync(folder, { recursive: true });
runTool("clang", ["-O2", "-Wall", "-Wextra", path.join(projectRoot, "measure", "cache-probe.c"), "-o", probe]);
console.log("Measuring. This takes a few seconds...\n");
const run = spawnSync(probe, [core.l1dBytes, core.l2Bytes, mac.blockBytes, mac.pageBytes].map(String), { encoding: "utf8" });
if (run.status !== 0) throw new Error("The measurement failed");
const result = JSON.parse(run.stdout);
result.l1Cycles = Math.round(result.l1Cycles * 10) / 10; // 3.99 is really 4

console.log("Blocks spaced this far apart:   How many stay fast");
for (const { bytes, fit } of result.spacings) console.log(`  ${String(bytes / 1024).padStart(3)} KB                         ${fit}`);

// Blocks a whole number of ways apart all share one set, so the widest spacings
// must agree. Closer blocks are spread over several sets, so more must fit.
const ways = result.spacings.at(-1).fit;
const wayBytes = core.l1dBytes / ways;
const consistent = result.spacings.every(({ bytes, fit }) => (bytes >= wayBytes ? fit === ways : fit > ways));

console.log(`\nL1 associativity: ${ways}-way`);
console.log(`Time for one load: L1 ${result.l1Cycles} cycles, L2 ${result.l2Cycles} cycles, memory ${result.memoryCycles} cycles`);
console.log(`TLB: remembers ${result.tlbEntries} pages. Missing it costs ${result.tlbMissCycles} extra cycles.`);
console.log("(The memory time includes looking up the page address, because the reads are spread out.)");

if (!consistent || !(result.l1Cycles < result.l2Cycles && result.l2Cycles < result.memoryCycles && result.tlbMissCycles > 0)) {
  console.log(`\nNOT SAVED: these numbers do not fit together. With ${ways} ways, one way is ${wayBytes / 1024} KB.`);
  console.log("Another program probably disturbed the measurement. Close heavy apps and try again.");
  process.exitCode = 1;
} else {
  const saved = {
    chip: mac.chip,
    l1Ways: ways,
    tlbEntries: result.tlbEntries,
    cycles: { l1: result.l1Cycles, l2: result.l2Cycles, memory: result.memoryCycles, tlbMiss: result.tlbMissCycles },
    spacings: result.spacings,
  };
  writeFileSync(MEASURED_FILE, `${JSON.stringify(saved, null, 2)}\n`);
  console.log(`\nSaved to ${path.relative(projectRoot, MEASURED_FILE)}. The simulator now uses these values.`);
}
