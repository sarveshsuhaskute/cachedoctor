// Converts code addresses (PCs) from a trace into file, line and column.
import { execFileSync } from "node:child_process";
import { llvmTool } from "./build.js";

/**
 * macOS loads the program at a random address each run (ASLR), but the debug
 * info uses the fixed addresses chosen at link time. So, undo the shift:
 *
 *   linked address = running address - slide
 */
export function linkedAddress(trace, pcOffset) {
  return trace.loadAddress + pcOffset - trace.slide;
}

/** Every different PC in the trace, as an offset from the load address. */
export function distinctPcs(trace) {
  const offsets = new Set();
  for (let i = 0; i < trace.count; i++) offsets.add(trace.record(i).pcOffset);
  return [...offsets];
}

/** Returns a Map from pcOffset to { file, line, column, function }. */
export function mapLines(trace, binary, pcOffsets) {
  const lines = new Map();
  if (pcOffsets.length === 0) return lines;

  const output = execFileSync(llvmTool("llvm-symbolizer"), [`--obj=${binary}`, "--output-style=JSON"], {
    input: pcOffsets.map((offset) => `0x${linkedAddress(trace, offset).toString(16)}\n`).join(""),
    encoding: "utf8",
  });

  output.trim().split("\n").forEach((text, i) => {
    // For inlined code there are several frames. The first is the real line.
    const frame = JSON.parse(text).Symbol?.[0];
    lines.set(pcOffsets[i], {
      file: frame?.FileName || "??",
      line: frame?.Line ?? 0,
      column: frame?.Column ?? 0,
      function: frame?.FunctionName || "??",
    });
  });
  return lines;
}
