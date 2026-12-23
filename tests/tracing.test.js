// Expected values were worked out by hand from the C source.
import assert from "node:assert/strict";
import { test } from "node:test";
import { traceWarnings } from "../tracer/trace-file.js";
import { setup } from "./helpers.js";

const { summary, traceProgram } = setup("tracing");

test("sum.c: 8 writes on line 6, then 8 reads on line 8, in array order", () => {
  const { build, result, trace, accesses } = traceProgram("programs/stage1/sum.c");

  assert.equal(result.stdout, "sum = 140\n"); // 0+1+4+9+16+25+36+49
  assert.deepEqual(summary(accesses), [...Array(8).fill("W4 line 6"), ...Array(8).fill("R4 line 8")]);

  const start = accesses[0].address;
  const expected = [0, 4, 8, 12, 16, 20, 24, 28]; // int is 4 bytes
  assert.deepEqual(accesses.slice(0, 8).map((a) => a.address - start), expected);
  assert.deepEqual(accesses.slice(8).map((a) => a.address - start), expected);

  assert.ok(accesses.every((a) => a.file === build.source));
  assert.equal(trace.totalAccesses, 16);
  assert.deepEqual(traceWarnings(trace), []);
});

test("recorded addresses and sizes match what the program itself prints", () => {
  const { result, accesses } = traceProgram("tests/fixtures/sizes.c");
  const printed = result.stdout.trim().split(" ").map(Number);
  assert.deepEqual(accesses.map((a) => a.address), printed);
  // Line 6 is inside put(), which clang copies into main (inlining).
  assert.deepEqual(summary(accesses), ["W1 line 10", "W2 line 11", "W8 line 6"]);
});
