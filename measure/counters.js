// Counts REAL L1 cache misses while a program runs, using the chip's own
// counters. Needs the full Xcode app, because it uses Apple's xctrace tool.
//
// Usage: npm run counters -- program.c [more.c ...] [-D N=512]
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildTimed } from "../verifier/verify.js";

// Instruments has a built-in mode that counts L1 data cache misses.
// These settings came from: xctrace record --template "CPU Counters" --show-recording-options
const RECORDING_OPTIONS = {
  "CPU Counters": {
    allEventsAndFormulas: [],
    configurationType: { guided: {} },
    countingLevel: "EL0", // the program itself, not macOS
    pmiEventAliasOrMnemonic: "",
    pmiThreshold: 1000000,
    processBucketSize: 10,
    sampleByTime: true,
    selectedCountingMode: { analysisMode: "bottleneck", countingMode: "l1d_miss_sampling" },
    selectedCountingModeDisplayName: "L1D Miss Sampling",
    useDebuggingInformation: false,
    useHighFrequencyForGuidedMode: false,
    useHighFrequencyForManualMode: false,
  },
};

const temporaryFiles = () => readdirSync(tmpdir()).filter((name) => /^instruments.*\.ktrace$/.test(name));

function xctrace(args) {
  const options = { encoding: "utf8", timeout: 60_000, killSignal: "SIGKILL", maxBuffer: 256 * 1024 * 1024 };
  let result = spawnSync("xcrun", ["xctrace", ...args], options);
  // Recording sometimes hangs for no clear reason. Trying again usually works.
  for (let retry = 0; retry < 2 && result.error?.code === "ETIMEDOUT"; retry++) {
    console.error("  (the recorder got stuck, trying again)");
    const output = args.indexOf("--output");
    if (output !== -1) rmSync(args[output + 1], { recursive: true, force: true });
    result = spawnSync("xcrun", ["xctrace", ...args], options);
  }
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`xctrace failed. It needs the full Xcode app.\n${result.stderr || result.stdout}`);
  return result.stdout;
}

/** Adds up each counter over the whole run. Returns { "Cycles": n, ... }. */
export function sumCounters(xml) {
  // A repeated value is written once with an id, and later only as a reference.
  const values = new Map();
  for (const [, id, value] of xml.matchAll(/<(?:string|fixed-decimal) id="(\d+)"[^>]*>([^<]*)</g)) values.set(id, value);

  const totals = {};
  for (const [, row] of xml.matchAll(/<row>(.*?)<\/row>/gs)) {
    const texts = [...row.matchAll(/<string (?:id|ref)="(\d+)"/g)].map((match) => values.get(match[1]));
    const number = /<fixed-decimal (?:id|ref)="(\d+)"/.exec(row);
    const name = texts[1]; // the columns are: event, name, ...
    if (name !== undefined && number) totals[name] = (totals[name] ?? 0) + Number(values.get(number[1]));
  }
  return totals;
}

export function countMisses(source, defines) {
  // xctrace hangs if the program's path contains a space, so work elsewhere.
  const folder = mkdtempSync(path.join(tmpdir(), "cachedoctor-"));
  const existing = new Set(temporaryFiles());
  try {
    const { binary } = buildTimed(source, "timed", { defines, outRoot: folder });
    const recording = path.join(folder, "recording.trace");
    const options = path.join(folder, "options.json");
    writeFileSync(options, JSON.stringify(RECORDING_OPTIONS));

    const record = ["record", "--template", "CPU Counters", "--recording-options", options, "--output", recording];
    xctrace([...record, "--time-limit", "10s", "--no-prompt", "--launch", "--", binary]);
    const table = '/trace-toc/run[@number="1"]/data/table[@schema="MetricTable"]';
    const totals = sumCounters(xctrace(["export", "--input", recording, "--xpath", table]));
    return {
      loadMisses: totals["L1D Cache Load Misses"],
      storeMisses: totals["L1D Cache Store Misses"],
      tlbMisses: totals["L1D TLB Misses"],
    };
  } finally {
    rmSync(folder, { recursive: true, force: true });
    // xctrace records the whole system, and leaves behind temporary files that
    // can be over 1 GB each. Delete only the ones this recording made.
    for (const name of temporaryFiles()) if (!existing.has(name)) rmSync(path.join(tmpdir(), name));
  }
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { define: { type: "string", short: "D", multiple: true } },
  });
  if (positionals.length === 0) throw new Error("Usage: npm run counters -- program.c [more.c ...] [-D N=512]");

  console.log(`MEASURED by this Mac's hardware counters${values.define ? ` with ${values.define.join(", ")}` : ""}`);
  console.log("Each program takes about 25 seconds to record.\n");
  console.log("                        L1 load misses  L1 store misses    TLB misses");
  for (const file of positionals) {
    const counts = countMisses(file, values.define);
    const cell = (n, width) => Math.round(n).toLocaleString("en-US").padStart(width);
    console.log(`${path.basename(file).padEnd(24)}${cell(counts.loadMisses, 14)}${cell(counts.storeMisses, 17)}${cell(counts.tlbMisses, 14)}`);
  }
}

if (import.meta.main) {
  try {
    main();
  } catch (error) {
    console.error(`Error: ${error.message}`);
    process.exitCode = 1;
  }
}
