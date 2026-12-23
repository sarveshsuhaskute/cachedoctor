// Expected values were worked out by hand from the C source.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { analyse, traceProgram } from "../simulator/analyse.js";
import { buildSimulator } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { setup } from "./helpers.js";

const { outRoot } = setup("analyse");
buildSimulator();

const traced = traceProgram(path.join(projectRoot, "programs/stage3/three_misses.c"), { outRoot });
const run = (config) => analyse(traced, { sizeBytes: 4096, blockBytes: 128, ways: 2, ...config });
const table = ({ lines }) => lines.map((l) => [l.line, l.lookups, l.compulsory, l.capacity, l.conflict]);

const small = run();

test("each loop produces the miss type it was written for", () => {
  // Line 14: 8 KB / 128 B = 64 blocks, all new.
  // Line 18: 64 blocks cycling through a 32-block cache, all evicted in time.
  // Line 23: 3 blocks in a 2-way set miss on all 300 reads. The first 3 are
  //          first uses. An ideal cache would have kept them, so 297 conflict.
  assert.deepEqual(table(small), [
    [23, 300, 3, 0, 297],
    [14, 2048, 64, 0, 0],
    [18, 2048, 0, 64, 0],
  ]);
});

test("line totals add up to the overall totals", () => {
  const sum = (name) => small.lines.reduce((total, l) => total + l[name], 0);
  assert.equal(sum("misses"), small.totals.misses);
  assert.equal(sum("lookups"), small.totals.lookups);
  assert.equal(small.totals.lookups, 2048 + 2048 + 300);
});

test("one more way removes the conflicts, but not the capacity misses", () => {
  // 6 KB 3-way = the same 16 sets, now with room for all 3 blocks.
  // big is 64 blocks and the cache holds 48, so line 18 still misses.
  assert.deepEqual(table(run({ sizeBytes: 6144, ways: 3 })), [
    [14, 2048, 64, 0, 0],
    [18, 2048, 0, 64, 0],
    [23, 300, 3, 0, 0],
  ]);
});

test("a big enough cache leaves only compulsory misses", () => {
  const { totals } = run({ sizeBytes: 131072, ways: 8 });
  assert.equal(totals.misses, 64 + 3);
});
