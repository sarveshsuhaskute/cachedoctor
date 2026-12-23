import assert from "node:assert/strict";
import path from "node:path";
import { test } from "node:test";
import { projectRoot } from "../tracer/build.js";
import { compare, summarise } from "../verifier/statistics.js";
import { formatVerification, verify } from "../verifier/verify.js";
import { setup } from "./helpers.js";

const { outRoot } = setup("verifier");
const fixture = (name) => path.join(projectRoot, "tests/fixtures", name);

test("median and quartiles, worked out by hand", () => {
  // Sorted: 1 2 3 4 5. The quartiles sit at positions 1, 2 and 3.
  assert.deepEqual(summarise([5, 1, 4, 2, 3]), { runs: 5, median: 3, q1: 2, q3: 4, min: 1, max: 5 });
  // Sorted: 1 2 3 10. Median (2+3)/2. q1 = 1 + 0.75. q3 = 3 + 0.25 x 7.
  assert.deepEqual(summarise([10, 2, 1, 3]), { runs: 4, median: 2.5, q1: 1.75, q3: 4.75, min: 1, max: 10 });
});

test("a change only counts if it is over 5% and stands clear of the noise", () => {
  const times = (q1, median, q3) => ({ q1, median, q3 });
  assert.equal(compare(times(99, 100, 101), times(49, 50, 51)), "faster");
  assert.equal(compare(times(49, 50, 51), times(99, 100, 101)), "slower");
  assert.equal(compare(times(99, 100, 101), times(96, 97, 98)), "no clear difference"); // only 3%
  assert.equal(compare(times(70, 100, 130), times(60, 80, 110)), "no clear difference"); // overlapping
});

test("a fix that changes the output is rejected and never timed", () => {
  const result = verify(fixture("prints_two.c"), fixture("prints_three.c"), { outRoot });
  assert.equal(result.sameOutput, false);
  assert.equal(result.before, undefined);
  assert.match(formatVerification(result), /OUTPUTS DIFFER/);
});

test("each version is timed 10 times, and very short runs give a warning", () => {
  const result = verify(fixture("prints_two.c"), fixture("prints_two.c"), { outRoot });
  assert.equal(result.before.runs, 10);
  assert.equal(result.after.runs, 10);
  assert.ok(result.warnings.some((warning) => /too short/.test(warning)));
  assert.throws(() => verify(fixture("prints_two.c"), fixture("prints_two.c"), { runs: 3 }), /at least 10/);
});
