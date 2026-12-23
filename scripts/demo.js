// Usage: node scripts/demo.js [name ...]     (no names = all demos)
// For each demo: simulate, advise, then time the original and fixed versions.
import path from "node:path";
import { advise, formatAdvice } from "../advisor/advisor.js";
import { DEMOS } from "../programs/demos/demos.js";
import { analyse, traceProgram } from "../simulator/analyse.js";
import { buildSimulator, macL1Config } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { formatVerification, verify } from "../verifier/verify.js";

const programs = path.join(projectRoot, "programs", "demos");

function runDemo(demo) {
  const outRoot = path.join(projectRoot, "build", "demos", demo.name);
  const config = { ...macL1Config(), ...demo.cache };
  const [before, after] = [demo.before, demo.after].map((file) => {
    const traced = traceProgram(path.join(programs, file), { defines: demo.trace, outRoot });
    for (const warning of traced.warnings) console.log(`  WARNING: ${file}: ${warning}`);
    return { file, traced, ...analyse(traced, config) };
  });

  console.log(`\n${"=".repeat(78)}\n${demo.title}   [${demo.name}]\n${"=".repeat(78)}`);
  const scaled = demo.cache ? "scaled down to suit the small input" : "this Mac's L1 size";
  console.log(`\nSIMULATED with ${demo.trace.join(", ")}`);
  console.log(`  Cache: ${config.sizeBytes / 1024} KB (${scaled}), ${config.blockBytes}-byte blocks, ${config.ways}-way (assumed), LRU`);
  console.log("                             Misses  Compulsory  Capacity  Conflict  Hit rate");
  for (const { file, totals, lines } of [before, after]) {
    const sum = (type) => String(lines.reduce((total, line) => total + line[type], 0));
    console.log(
      `  ${file.padEnd(23)}${String(totals.misses).padStart(10)}${sum("compulsory").padStart(12)}` +
        `${sum("capacity").padStart(10)}${sum("conflict").padStart(10)}${((100 * totals.hits) / totals.lookups).toFixed(2).padStart(9)}%`,
    );
  }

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
  console.log("\nSimulated and measured results will not match exactly. Real hardware also has");
  console.log("prefetching (loading blocks before they are asked for) and an L2 cache.");
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
