// Programs written to test the advisor AFTER its rules were made, with the right
// answers decided first. They are split over several files to run in parallel.
import assert from "node:assert/strict";
import { test } from "node:test";
import { macConfig } from "../simulator/mac-config.js";
import { buildSimulator } from "../simulator/simulate.js";
import { setup } from "./helpers.js";

/** cases: [[program, expected fix or null, cache size (default: this Mac's)]] */
export function checkUnseen(name, cases) {
  const { diagnose } = setup(`unseen-${name}`);
  buildSimulator();
  for (const [program, expected, sizeBytes] of cases) {
    const cache = sizeBytes ? ` with a ${sizeBytes / 1024} KB cache` : "";
    test(`${program}${cache}: ${expected ?? "no suggestion"}`, () => {
      const config = { ...macConfig(), l2: undefined, ...(sizeBytes && { sizeBytes }) };
      const { advice } = diagnose(`tests/unseen/${program}.c`, config);
      assert.equal(advice[0].fix, expected, advice[0].why);
    });
  }
}
