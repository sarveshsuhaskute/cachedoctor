// Prints this Mac's real cache details.
import { readMacCache, readMeasured } from "./mac-cache.js";

const mac = readMacCache();
console.log(`Chip:             ${mac.chip}`);
console.log(`Cache block size: ${mac.blockBytes} bytes`);
for (const core of mac.cores) {
  console.log(`\n${core.name} cores (${core.count})`);
  console.log(`  L1 data cache:  ${core.l1dBytes / 1024} KB per core`);
  console.log(`  L2 cache:       ${core.l2Bytes / 1024} KB shared by ${core.coresPerL2} cores`);
}

const measured = readMeasured();
if (measured) {
  console.log(`\nMeasured by npm run measure-cache (${mac.cores[0].name} cores)`);
  console.log(`  L1 associativity: ${measured.l1Ways}-way`);
  const { l1, l2, memory, tlbMiss } = measured.cycles;
  console.log(`  One load takes:   L1 ${l1}, L2 ${l2}, memory ${memory} cycles`);
  console.log(`  TLB:              ${measured.tlbEntries} pages of ${mac.pageBytes / 1024} KB, a miss costs ${tlbMiss} extra cycles`);
} else {
  console.log("\nmacOS does not report associativity or load times. Run: npm run measure-cache");
}
