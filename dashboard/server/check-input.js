// Checks everything the browser sends before it is used.
import { defineFlags } from "../../tracer/build.js";

export class BadInput extends Error {}

const MAX_CODE = 100_000;
const MAX_CACHE = 32 * 1024 * 1024;

export function checkCode(code, name) {
  if (typeof code !== "string" || code.trim() === "") throw new BadInput(`${name} is empty`);
  if (code.length > MAX_CODE) throw new BadInput(`${name} is longer than ${MAX_CODE} characters`);
  return code;
}

export function checkDefines(defines) {
  if (!Array.isArray(defines) || defines.length > 10 || !defines.every((d) => typeof d === "string")) {
    throw new BadInput("Input sizes must be a short list, such as N=64");
  }
  try {
    defineFlags(defines);
  } catch (error) {
    throw new BadInput(error.message);
  }
  return defines;
}

export function checkConfig(config) {
  const { sizeBytes, blockBytes, ways, policy, l2 = null, prefetch = false, tlb = null, overlap = 0 } = config ?? {};
  const inRange = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
  if (!inRange(sizeBytes, 1, MAX_CACHE)) throw new BadInput("Cache size must be between 1 byte and 32 MB");
  if (!inRange(blockBytes, 4, 65536)) throw new BadInput("Block size must be between 4 and 65536 bytes");
  if (!inRange(ways, 1, MAX_CACHE)) throw new BadInput("Associativity must be at least 1");
  if (!["lru", "fifo", "random"].includes(policy)) throw new BadInput("Unknown replacement policy");
  if (l2 !== null && !(inRange(l2.sizeBytes, 1, 4 * MAX_CACHE) && inRange(l2.ways, 1, 1024))) {
    throw new BadInput("The L2 cache must be at most 128 MB and 1024-way");
  }
  if (tlb !== null && !(inRange(tlb.entries, 1, 65536) && inRange(tlb.pageBytes, 256, 1 << 30))) {
    throw new BadInput("The TLB settings are out of range");
  }
  if (!inRange(overlap, 0, 100_000)) throw new BadInput("The overlap is out of range");
  if (typeof prefetch !== "boolean") throw new BadInput("Prefetching must be on or off");
  return {
    ...{ sizeBytes, blockBytes, ways, policy, seed: 1, prefetch, overlap },
    l2: l2 && { sizeBytes: l2.sizeBytes, ways: l2.ways },
    tlb: tlb && { entries: tlb.entries, pageBytes: tlb.pageBytes },
  };
}
