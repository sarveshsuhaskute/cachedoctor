// Prints this Mac's real cache details.
import { readMacCache } from "./mac-cache.js";

const mac = readMacCache();
console.log(`Chip:             ${mac.chip}`);
console.log(`Cache block size: ${mac.blockBytes} bytes`);
for (const core of mac.cores) {
  console.log(`\n${core.name} cores (${core.count})`);
  console.log(`  L1 data cache:  ${core.l1dBytes / 1024} KB per core`);
  console.log(`  L2 cache:       ${core.l2Bytes / 1024} KB shared by ${core.coresPerL2} cores`);
}
console.log("\nmacOS does not report associativity, replacement policy or hit times.");
