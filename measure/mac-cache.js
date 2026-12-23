// This Mac's real cache details: some from sysctl, some measured by us.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const MEASURED_FILE = fileURLToPath(new URL("./measured.json", import.meta.url));

const sysctl = (key) => execFileSync("sysctl", ["-n", key], { encoding: "utf8" }).trim();

export function readMacCache() {
  // Apple Silicon has different core types, each with its own caches.
  // Level 0 is the fastest type.
  const cores = Array.from({ length: Number(sysctl("hw.nperflevels")) }, (_, level) => {
    const read = (name) => sysctl(`hw.perflevel${level}.${name}`);
    return {
      name: read("name"),
      count: Number(read("physicalcpu")),
      l1dBytes: Number(read("l1dcachesize")),
      l2Bytes: Number(read("l2cachesize")),
      coresPerL2: Number(read("cpusperl2")),
    };
  });
  return {
    chip: sysctl("machdep.cpu.brand_string"),
    blockBytes: Number(sysctl("hw.cachelinesize")),
    pageBytes: Number(sysctl("hw.pagesize")),
    cores,
  };
}

/** Results saved by measure-cache.js, or null if there are none for this chip. */
export function readMeasured() {
  if (!existsSync(MEASURED_FILE)) return null;
  const measured = JSON.parse(readFileSync(MEASURED_FILE, "utf8"));
  return measured.chip === readMacCache().chip ? measured : null;
}
