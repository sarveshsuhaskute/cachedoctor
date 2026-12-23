// Usage: node scripts/demo.js [name ...]     (no names = all demos)
// For each demo: simulate, advise, then time the original and fixed versions.
import path from "node:path";
import { advise, formatAdvice } from "../advisor/advisor.js";
import { DEMOS } from "../programs/demos/demos.js";
import { analyse, traceProgram } from "../simulator/analyse.js";
import { amat } from "../simulator/amat.js";
import { demoConfig, loadTimes, realCpu } from "../simulator/mac-config.js";
import { buildSimulator } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { formatVerification, verify } from "../verifier/verify.js";

const programs = path.join(projectRoot, "programs", "demos");

function runDemo(demo) {
  const outRoot = path.join(projectRoot, "build", "demos", demo.name);
  const config = demoConfig(demo);
  const { cycles, measured } = loadTimes();
  const [before, after] = [demo.before, demo.after].map((file) => {
    const traced = traceProgram(path.join(programs, file), { defines: demo.trace, outRoot });
    for (const warning of traced.warnings) console.log(`  WARNING: ${file}: ${warning}`);
    return { file, traced, ...analyse(traced, config) };
  });

  console.log(`\n${"=".repeat(78)}\n${demo.title}   [${demo.name}]\n${"=".repeat(78)}`);
  const scaled = demo.cache ? "scaled down to suit the small input" : "this Mac's L1 size";
  console.log(`\nSIMULATED with ${demo.trace.join(", ")}`);
  console.log(`  Cache: ${config.sizeBytes / 1024} KB (${scaled}), ${config.blockBytes}-byte blocks, ${config.ways}-way, LRU, with a ${config.l2.sizeBytes / 1024} KB L2`);
  console.log(`  AMAT uses ${measured ? "load times measured on this Mac" : "ASSUMED load times"}`);
  console.log("                             Misses  Compulsory  Capacity  Conflict  Hit rate  From memory  TLB misses      AMAT");
  for (const { file, totals, lines } of [before, after]) {
    const sum = (type) => String(lines.reduce((total, line) => total + line[type], 0));
    console.log(
      `  ${file.padEnd(23)}${String(totals.misses).padStart(10)}${sum("compulsory").padStart(12)}` +
        `${sum("capacity").padStart(10)}${sum("conflict").padStart(10)}${((100 * totals.hits) / totals.lookups).toFixed(2).padStart(9)}%` +
        `${String(totals.l2.misses).padStart(13)}${String(totals.tlbMisses).padStart(12)}${amat(totals, cycles).cycles.toFixed(2).padStart(10)}`,
    );
  }

  const [old, fixed] = [before, after].map(({ traced }) => analyse(traced, { ...config, ...realCpu() }).totals.misses);
  console.log(`  With prefetching and overlapping loads, misses go from ${old} to ${fixed}`);

  console.log(`\nADVICE for ${demo.before}`);
  console.log(formatAdvice(advise(before, before.traced.patterns, config)));

  for (const defines of demo.time) {
    console.log(`\nMEASURED on this Mac with ${defines.join(", ")} (no tracing)`);
    console.log(formatVerification(verify(before.traced.source, after.traced.source, { defines, outRoot })));
  }
}

try {
  const names = process.argv.slice(2);
  const unknown = names.filter((name) => !DEMOS.some((demo) => demo.name === name));
  if (unknown.length > 0) {
    throw new Error(`Unknown demo: ${unknown.join(", ")}. Choose from: ${DEMOS.map((demo) => demo.name).join(", ")}`);
  }
  buildSimulator();
  for (const demo of DEMOS) if (names.length === 0 || names.includes(demo.name)) runDemo(demo);
  console.log("\nSimulated and measured results will not match exactly. The simulator is a simplified");
  console.log("model: the real chip has a smarter prefetcher and does not use true LRU replacement.");
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
