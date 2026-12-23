// Runs the C++ simulator on a trace file and returns its counts.
import { execFileSync, spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readMacCache } from "../scripts/mac-cache.js";
import { projectRoot } from "../tracer/build.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const simulator = path.join(projectRoot, "build", "simulator", "cachesim");

// macOS does not report associativity, so this is a guess, and reports say so.
const ASSUMED_WAYS = 8;

/** Compiles the simulator if its source has changed. */
export function buildSimulator() {
  execFileSync("make", ["-s", "-C", here], { stdio: ["ignore", "inherit", "inherit"] });
}

/** The L1 data cache of this Mac's fastest cores. ways is an assumption. */
export function macL1Config() {
  const mac = readMacCache();
  return { sizeBytes: mac.cores[0].l1dBytes, blockBytes: mac.blockBytes, ways: ASSUMED_WAYS, policy: "lru", seed: 1 };
}

/** config: { sizeBytes, blockBytes, ways, policy, seed } */
export function simulate(traceFile, { sizeBytes, blockBytes, ways, policy = "lru", seed = 1 }) {
  const args = [traceFile, sizeBytes, blockBytes, ways, policy, seed].map(String);
  const result = spawnSync(simulator, args, { encoding: "utf8" });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Simulator: ${result.stderr.trim()}`);
  return JSON.parse(result.stdout);
}
