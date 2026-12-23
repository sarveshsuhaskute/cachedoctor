// Expected values were worked out by hand.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { analyse, traceProgram } from "../simulator/analyse.js";
import { amat } from "../simulator/amat.js";
import { buildSimulator } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { setup } from "./helpers.js";

const { outRoot } = setup("tlb");
buildSimulator();
const L1 = { sizeBytes: 131072, blockBytes: 128, ways: 8, tlb: { entries: 160, pageBytes: 16384 } };
const trace = (file) => traceProgram(path.join(projectRoot, "programs/demos", file), { defines: ["N=1100"], outRoot });
const tlbMissesOnLine = (traced, config, number) =>
  analyse(traced, config).lines.find(({ line }) => line === number).tlbMisses;

const columns = trace("column_sum.c");

test("column walks miss the TLB once per page, on every column", () => {
  // 1100 x 1100 x 4 bytes / 16384 = 295.4, so the matrix covers 296 pages (or
  // 297, depending on where it starts). The TLB remembers only 160.
  assert.ok([296, 297].some((pages) => tlbMissesOnLine(columns, L1, 17) === 1100 * pages));
});

test("a TLB big enough for every page misses only once per page", () => {
  const bigTlb = { ...L1, tlb: { entries: 400, pageBytes: 16384 } };
  assert.equal(tlbMissesOnLine(columns, bigTlb, 17), 0); // line 13 already visited them
});

test("row walks miss once per page in total", () => {
  assert.ok([296, 297].includes(tlbMissesOnLine(trace("row_sum.c"), L1, 16)));
});

test("AMAT adds up the hit time, cache misses and TLB misses", () => {
  // 100 accesses: 20 miss L1, 5 of those miss L2, and 10 miss the TLB.
  // penalty = (20 - 4) + 5/20 x (420 - 20) = 116
  // AMAT = 4 + 20% x 116 + 10% x 6 = 27.8
  const totals = { hits: 80, misses: 20, l2: { hits: 15, misses: 5 }, accesses: 100, tlbMisses: 10 };
  const result = amat(totals, { l1: 4, l2: 20, memory: 420, tlbMiss: 6 });
  assert.equal(result.penalty, 116);
  assert.ok(Math.abs(result.cycles - 27.8) < 1e-9);
});
