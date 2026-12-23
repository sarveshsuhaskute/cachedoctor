// Proves (or disproves) a fix: same output, then real timings.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CODE_FLAGS, defineFlags, findSource, projectRoot, runProgram, runTool } from "../tracer/build.js";
import { compare, summarise } from "./statistics.js";

const TIMER = path.join(path.dirname(fileURLToPath(import.meta.url)), "runtime", "timer.c");
export const MIN_RUNS = 10;
const TOO_SHORT_MS = 10;

/** Same code generation as the traced build, but with no tracing. */
export function buildTimed(source, label, { defines, outRoot }) {
  const sourcePath = findSource(source);
  const outDir = path.join(outRoot, label);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const out = (file) => path.join(outDir, file);

  runTool("clang", [...CODE_FLAGS, ...defineFlags(defines), "-c", sourcePath, "-o", out("target.o")]);
  runTool("clang", ["-O2", "-Wall", "-Wextra", "-c", TIMER, "-o", out("timer.o")]);
  runTool("clang", [out("target.o"), out("timer.o"), "-o", out("program")]);
  return { source, binary: out("program"), timeFile: out("time.txt") };
}

function runOnce({ source, binary, timeFile }, timeLimitSeconds) {
  rmSync(timeFile, { force: true });
  const result = runProgram(binary, { CACHEDOCTOR_TIME_FILE: timeFile }, timeLimitSeconds);
  const name = path.basename(source);
  if (result.timedOut) throw new Error(`${name} took longer than ${timeLimitSeconds} s`);
  if (result.signal) throw new Error(`${name} was killed by ${result.signal}`);

  const [wallNs, cpuNs] = readFileSync(timeFile, "utf8").trim().split(" ").map(Number);
  return { output: result.stdout, exitCode: result.exitCode, wallMs: wallNs / 1e6, cpuMs: cpuNs / 1e6 };
}

/**
 * Returns { sameOutput, outputs, warnings } and, only if the outputs match,
 * { before, after, speedup, verdict } with times in milliseconds.
 */
export function verify(beforeSource, afterSource, options = {}) {
  const { defines = [], runs = MIN_RUNS, timeLimitSeconds = 30 } = options;
  const outRoot = options.outRoot ?? path.join(projectRoot, "build", "verify");
  if (runs < MIN_RUNS) throw new Error(`Use at least ${MIN_RUNS} runs`);

  const programs = [
    buildTimed(beforeSource, "before", { defines, outRoot }),
    buildTimed(afterSource, "after", { defines, outRoot }),
  ];

  // The first run is a warm-up. It checks the outputs, and its time is ignored.
  const first = programs.map((program) => runOnce(program, timeLimitSeconds));
  const outputs = first.map((run) => run.output);
  const matches = (run) => run.output === outputs[0] && run.exitCode === first[0].exitCode;
  const warnings = [];
  if (outputs[0] === "") warnings.push("The program prints nothing, so matching output proves nothing.");
  if (!matches(first[1])) return { sameOutput: false, outputs, warnings };

  // Take turns (before, after, before, ...) so that if the Mac slows down
  // halfway through, both versions are affected equally.
  const times = [[], []];
  for (let i = 0; i < runs; i++) {
    programs.forEach((program, which) => {
      const run = runOnce(program, timeLimitSeconds);
      if (!matches(run)) throw new Error("The output changes from run to run, so the versions cannot be compared.");
      times[which].push(run);
    });
  }

  const [before, after] = times.map((list) => {
    const wall = list.map((run) => run.wallMs);
    return { ...summarise(wall), times: wall };
  });
  const cpu = times.map((list) => summarise(list.map((run) => run.cpuMs)).median);
  if (Math.min(before.median, after.median) < TOO_SHORT_MS) {
    warnings.push(`Under ${TOO_SHORT_MS} ms is too short to time reliably. Use a bigger input.`);
  }
  if (before.median > cpu[0] * 1.1 || after.median > cpu[1] * 1.1) {
    warnings.push("The programs often had to wait for the CPU. Close other apps and run this again.");
  }
  return {
    sameOutput: true,
    outputs,
    warnings,
    before,
    after,
    speedup: before.median / after.median,
    verdict: compare(before, after),
  };
}

export function formatVerification(result) {
  const text = result.warnings.map((warning) => `  WARNING: ${warning}`);
  if (!result.sameOutput) {
    const [before, after] = result.outputs.map((output) => output.trim() || "(none)");
    return [...text, "  OUTPUTS DIFFER, so the fix is wrong. Not timed.", `    before: ${before}`, `    after:  ${after}`].join("\n");
  }
  const ms = (n) => n.toFixed(1).padStart(8);
  const row = (name, s) => `  ${name}${ms(s.median)}${ms(s.q1)} -${ms(s.q3)}${ms(s.min)} -${ms(s.max)}`;
  const conclusion = {
    faster: `FASTER: ${result.speedup.toFixed(2)}x`,
    slower: `SLOWER: the "fix" takes ${(1 / result.speedup).toFixed(2)}x as long`,
    "no clear difference": "NO CLEAR DIFFERENCE: the fix gave no measurable speedup",
  }[result.verdict];
  return [
    ...text,
    `  Outputs match: ${result.outputs[0].trim() || "(none)"}`,
    `  ms, ${result.before.runs} runs each   median    middle half          min - max`,
    row("before             ", result.before),
    row("after              ", result.after),
    `  ${conclusion}`,
  ].join("\n");
}
