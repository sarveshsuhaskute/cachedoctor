import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMOS } from "../programs/demos/demos.js";
import { demoConfig, realCpu } from "../simulator/mac-config.js";
import { checkDemo } from "./check-demo.js";
import { setup } from "./helpers.js";

checkDemo("matmul-blocked", { line: 20, fix: "blocking" });

test("with prefetching, blocking makes matmul worse, as the real hardware shows", () => {
  // Without a prefetcher blocking looks like a good fix. But ikj walks along
  // whole rows, which a prefetcher handles almost perfectly, while small tiles
  // keep interrupting it. docs/hardware.txt has the real miss counts.
  const demo = DEMOS.find(({ name }) => name === "matmul-blocked");
  const { diagnose } = setup("demo-matmul-blocked");
  const misses = (file) => diagnose(`programs/demos/${file}`, { ...demoConfig(demo), ...realCpu() }, demo.trace).totals.misses;
  assert.ok(misses(demo.after) > 5 * misses(demo.before));
});
