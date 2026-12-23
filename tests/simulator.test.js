import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { test } from "node:test";
import { buildSimulator, simulate } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { setup } from "./helpers.js";

const { traceProgram } = setup("simulator");
buildSimulator();
const { build, accesses } = traceProgram("programs/stage1/sum.c");

test("the C++ hand-worked cache checks pass", () => {
  const result = spawnSync(path.join(projectRoot, "build/simulator/cache_test"), { encoding: "utf8" });
  assert.equal(result.status, 0, result.stdout + result.stderr);
});

test("sum.c: only the first touch of each block misses", () => {
  const s = simulate(build.trace, { sizeBytes: 4096, blockBytes: 128, ways: 8 });

  // 8 ints are 32 bytes: 1 block, or 2 if the array happens to cross a
  // boundary. So work out the number of blocks from the real addresses.
  const blocks = new Set(accesses.map((a) => Math.floor(a.address / 128))).size;
  assert.ok(blocks === 1 || blocks === 2);
  assert.deepEqual(
    { accesses: s.accesses, misses: s.misses, hits: s.hits, readMisses: s.readMisses, evictions: s.evictions },
    { accesses: 16, misses: blocks, hits: 16 - blocks, readMisses: 0, evictions: 0 },
  );
  assert.equal(s.dirtyAtEnd, blocks); // written by line 6, never evicted
});

test("impossible settings give a clear error", () => {
  const attempt = (config) => () => simulate(build.trace, { sizeBytes: 4096, blockBytes: 128, ways: 8, ...config });
  assert.throws(attempt({ blockBytes: 100 }), /block size must be a power of two/);
  assert.throws(attempt({ ways: 64 }), /larger than the number of blocks/);
  assert.throws(attempt({ policy: "mru" }), /policy must be lru, fifo or random/);
});
