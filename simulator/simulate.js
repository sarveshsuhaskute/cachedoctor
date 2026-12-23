// Runs the C++ simulator on a trace file and returns its counts.
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projectRoot } from "../tracer/build.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const simulator = path.join(projectRoot, "build", "simulator", "cachesim");

/** Compiles the simulator if its source has changed. */
export function buildSimulator() {
  execFileSync("make", ["-s", "-C", here], { stdio: ["ignore", "inherit", "inherit"] });
}

/**
 * config: { sizeBytes, blockBytes, ways, policy, seed, l2, prefetch, tlb, overlap }
 * l2 is { sizeBytes, ways } and tlb is { entries, pageBytes }. Without them,
 * those parts are not simulated. overlap is how many lookups a fetch takes,
 * or 0 to finish each load before starting the next.
 */
export function simulate(traceFile, config) {
  const { sizeBytes, blockBytes, ways, policy = "lru", seed = 1, l2, prefetch = false, tlb, overlap = 0 } = config;
  const settings = { size: sizeBytes, block: blockBytes, ways, policy, seed, prefetch: prefetch ? 1 : 0, overlap };
  if (l2) Object.assign(settings, { l2: l2.sizeBytes, l2ways: l2.ways });
  if (tlb) Object.assign(settings, { tlb: tlb.entries, page: tlb.pageBytes });
  const args = [traceFile, ...Object.entries(settings).map(([name, value]) => `${name}=${value}`)];
  const result = spawnSync(simulator, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Simulator: ${result.stderr.trim()}`);
  return JSON.parse(result.stdout);
}
