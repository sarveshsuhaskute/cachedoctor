import assert from "node:assert/strict";
import { test } from "node:test";
import { macConfig } from "../simulator/mac-config.js";
import { buildSimulator } from "../simulator/simulate.js";
import { setup } from "./helpers.js";

const { diagnose } = setup("advisor");
buildSimulator();

test("no suggestion for code that is already efficient", () => {
  const { advice } = diagnose("programs/demos/row_sum.c", macConfig(), ["N=1100"]);
  assert.deepEqual(advice.map((a) => a.fix), [null, null]);
});

test("no suggestion for a random access order", () => {
  const { advice } = diagnose("tests/fixtures/random_order.c", { ...macConfig(), sizeBytes: 4096 });
  assert.equal(advice[0].fix, null);
  assert.match(advice[0].why, /no regular pattern/);
});
