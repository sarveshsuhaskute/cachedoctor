// Reads a trace file. The layout is defined in runtime/trace_format.h.
import { readFileSync } from "node:fs";

const HEADER_SIZE = 48;
const RECORD_SIZE = 16;
const FLAG_COMPLETE = 1;
const FLAG_TRUNCATED = 2;
const FLAG_OTHER_THREADS = 4;

export function readTrace(file) {
  const data = readFileSync(file);
  if (data.length < HEADER_SIZE || data.toString("latin1", 0, 8) !== "CDTRACE1") {
    throw new Error(`${file} is not a CacheDoctor trace`);
  }
  if (data.readUInt32LE(44) !== RECORD_SIZE) throw new Error("Trace record size does not match this reader");

  // Addresses fit in 53 bits, so ordinary JavaScript numbers hold them exactly.
  // Reading two halves is much faster than using BigInt, and traces are long.
  const u64 = (offset) => data.readUInt32LE(offset + 4) * 2 ** 32 + data.readUInt32LE(offset);
  const flags = data.readUInt32LE(40);
  const complete = (flags & FLAG_COMPLETE) !== 0;
  // After a crash the header counts were never filled in, so use the file size.
  const count = complete ? u64(24) : Math.floor((data.length - HEADER_SIZE) / RECORD_SIZE);

  return {
    loadAddress: u64(8),
    slide: u64(16),
    count,
    totalAccesses: complete ? u64(32) : null,
    complete,
    truncated: (flags & FLAG_TRUNCATED) !== 0,
    otherThreads: (flags & FLAG_OTHER_THREADS) !== 0,
    record(i) {
      const at = HEADER_SIZE + i * RECORD_SIZE;
      return {
        address: u64(at),
        pcOffset: data.readUInt32LE(at + 8),
        size: data.readUInt8(at + 12),
        isWrite: data.readUInt8(at + 13) === 1,
      };
    },
  };
}

export function traceWarnings(trace) {
  const warnings = [];
  if (trace.truncated) {
    warnings.push(
      `TRACE CUT SHORT: kept the first ${trace.count} of ${trace.totalAccesses} accesses. ` +
        "Results cover only the start of the program. Use a smaller input or raise --max.",
    );
  }
  if (!trace.complete) {
    warnings.push("TRACE INCOMPLETE: the program did not exit normally, so the last accesses are missing.");
  }
  if (trace.otherThreads) {
    warnings.push("The program used extra threads. Only main-thread accesses were recorded.");
  }
  return warnings;
}
