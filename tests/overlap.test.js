// Overlapping loads: compares the model with miss rates counted by the real
// chip (docs/hardware.txt). It is a simple model, so it only has to be close.
import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { analyse, traceProgram } from "../simulator/analyse.js";
import { macConfig } from "../simulator/mac-config.js";
import { buildSimulator } from "../simulator/simulate.js";
import { projectRoot } from "../tracer/build.js";
import { setup } from "./helpers.js";

const { outRoot } = setup("overlap");
buildSimulator();

function missRate(file, overlap) {
  const traced = traceProgram(path.join(projectRoot, "programs", file), { defines: ["STEPS=10"], outRoot });
  const { sites } = analyse(traced, { ...macConfig(), overlap });
  const loads = sites.filter((site) => site.reads > 0);
  const sum = (name) => loads.reduce((total, site) => total + site[name], 0);
  return (sum("compulsory") + sum("capacity") + sum("conflict")) / sum("reads");
}

test("one load at a time, 12 arrays in an 8-way set always miss", () => {
  assert.ok(missRate("demos/particles.c", 0) > 0.99);
});

test("with overlapping loads, one fetch serves the loads that arrive with it", () => {
  // A fetch lasts 21 lookups. With 12 arrays, a block is needed again after 12
  // (covered) and 24 (too late), so every second load of it misses.
  assert.ok(Math.abs(missRate("demos/particles.c", 21) - 1 / 2) < 0.02);
  // With 10: needed after 10 and 20 (both covered), so one in three misses.
  assert.ok(Math.abs(missRate("experiments/arrays_10.c", 21) - 1 / 3) < 0.02);
  // With 24, the next use is always too late.
  assert.ok(missRate("experiments/arrays_24.c", 21) > 0.99);
});
