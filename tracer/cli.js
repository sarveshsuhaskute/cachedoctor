// Usage: node tracer/cli.js program.c [--max RECORDS] [--show N]
import { readFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { buildTraced, runTraced, runWarnings } from "./build.js";
import { distinctPcs, linkedAddress, mapLines } from "./line-map.js";
import { readTrace, traceWarnings } from "./trace-file.js";

const hex = (n) => `0x${n.toString(16)}`;

function wholeNumber(text, name) {
  if (!/^\d+$/.test(text)) throw new Error(`${name} needs a whole number, got "${text}"`);
  return Number(text);
}

function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { max: { type: "string" }, show: { type: "string", default: "10" } },
  });
  if (positionals.length !== 1) throw new Error("Usage: npm run trace -- program.c [--max RECORDS] [--show N]");
  const maxRecords = values.max === undefined ? undefined : wholeNumber(values.max, "--max");
  const show = wholeNumber(values.show, "--show");

  const build = buildTraced(positionals[0]);
  const result = runTraced(build, { maxRecords });
  const trace = readTrace(build.trace);
  const lines = mapLines(trace, build.binary, distinctPcs(trace));

  console.log(`Program output: ${result.stdout.trim() || "(none)"}`);
  for (const warning of [...runWarnings(result), ...traceWarnings(trace)]) console.log(`WARNING: ${warning}`);

  console.log(`\nAccesses recorded: ${trace.count}`);
  console.log(`ASLR slide this run: ${hex(trace.slide)}`);

  const perLine = new Map();
  for (let i = 0; i < trace.count; i++) {
    const { pcOffset, isWrite } = trace.record(i);
    const { file, line } = lines.get(pcOffset);
    const key = `${file}:${line}`;
    const row = perLine.get(key) ?? { file, line, reads: 0, writes: 0 };
    row[isWrite ? "writes" : "reads"]++;
    perLine.set(key, row);
  }

  const source = readFileSync(build.source, "utf8").split("\n");
  console.log("\nLine   Reads  Writes  Source");
  for (const row of [...perLine.values()].sort((a, b) => a.line - b.line)) {
    const text = row.file === build.source ? source[row.line - 1].trim() : `(${row.file})`;
    console.log(`${String(row.line).padStart(4)}  ${String(row.reads).padStart(6)}  ${String(row.writes).padStart(6)}  ${text}`);
  }

  const shown = Math.min(show, trace.count);
  if (shown > 0) console.log(`\nFirst ${shown} accesses:\n  #  R/W  Size  Address         Running PC      Linked PC       Line`);
  for (let i = 0; i < shown; i++) {
    const { address, pcOffset, size, isWrite } = trace.record(i);
    const { file, line } = lines.get(pcOffset);
    console.log(
      [
        String(i + 1).padStart(3),
        (isWrite ? "W" : "R").padEnd(3),
        String(size).padEnd(4),
        hex(address).padEnd(14),
        hex(trace.loadAddress + pcOffset).padEnd(14),
        hex(linkedAddress(trace, pcOffset)).padEnd(14),
        `${path.basename(file)}:${line}`,
      ].join("  "),
    );
  }
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
