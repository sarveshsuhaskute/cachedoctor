import assert from "node:assert/strict";
import path from "node:path";
import { advise } from "../advisor/advisor.js";
import { analyse, traceProgram as traceForAnalysis } from "../simulator/analyse.js";
import { buildTraced, projectRoot, runTraced } from "../tracer/build.js";
import { distinctPcs, mapLines } from "../tracer/line-map.js";
import { readTrace } from "../tracer/trace-file.js";

/**
 * Test files run at the same time, so each one builds in its own folder.
 * Otherwise two files tracing sum.c would overwrite each other's results.
 */
export function setup(testFile) {
  const outRoot = path.join(projectRoot, "build", "tests", testFile);

  const build = (file) => buildTraced(path.join(projectRoot, file), { outRoot });

  function load(built) {
    const trace = readTrace(built.trace);
    const lines = mapLines(trace, built.binary, distinctPcs(trace));
    const accesses = Array.from({ length: trace.count }, (_, i) => {
      const access = trace.record(i);
      return { ...access, ...lines.get(access.pcOffset) };
    });
    return { trace, accesses };
  }

  function traceProgram(file, options) {
    const built = build(file);
    const result = runTraced(built, options);
    return { build: built, result, ...load(built) };
  }

  /** Traces and simulates a program, then asks the advisor about it. */
  function diagnose(file, config, defines) {
    const traced = traceForAnalysis(path.join(projectRoot, file), { defines, outRoot });
    assert.deepEqual(traced.warnings, []); // the input must be small enough to trace fully
    const analysis = analyse(traced, config);
    return { totals: analysis.totals, output: traced.output, advice: advise(analysis, traced.patterns, config) };
  }

  const summary = (accesses) => accesses.map((a) => `${a.isWrite ? "W" : "R"}${a.size} line ${a.line}`);

  return { outRoot, build, load, traceProgram, diagnose, summary };
}
