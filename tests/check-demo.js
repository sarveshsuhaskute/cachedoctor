// Each demo has its own small test file, so that they all run at the same time.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMOS } from "../programs/demos/demos.js";
import { buildSimulator, macL1Config } from "../simulator/simulate.js";
import { setup } from "./helpers.js";

export function checkDemo(name, expected) {
  const demo = DEMOS.find((d) => d.name === name);
  const { diagnose } = setup(`demo-${name}`);
  buildSimulator();

  test(`${name}: finds the right line and fix, and the fix removes misses`, () => {
    const config = { ...macL1Config(), ...demo.cache };
    const before = diagnose(`programs/demos/${demo.before}`, config, demo.trace);
    const after = diagnose(`programs/demos/${demo.after}`, config, demo.trace);

    const { line, fix } = before.advice[0];
    assert.deepEqual({ line, fix }, expected);
    assert.ok(after.totals.misses < before.totals.misses / 2);
    assert.equal(after.output, before.output);
  });
}
