// Expected values were worked out by hand from the C source.
import assert from "node:assert/strict";
import { test } from "node:test";
import { traceWarnings } from "../tracer/trace-file.js";
import { setup } from "./helpers.js";

const { traceProgram } = setup("limits");

test("the record limit keeps the first accesses and warns", () => {
  const { trace, accesses } = traceProgram("programs/stage1/sum.c", { maxRecords: 5 });
  assert.equal(accesses.length, 5);
  assert.equal(trace.totalAccesses, 16);
  assert.match(traceWarnings(trace)[0], /first 5 of 16/);
});

test("a crash is reported as an incomplete trace", () => {
  const { result, trace } = traceProgram("tests/fixtures/crash.c");
  assert.equal(result.signal, "SIGABRT");
  assert.match(traceWarnings(trace)[0], /INCOMPLETE/);
});

test("an endless program is stopped, and its trace stays within the limit", () => {
  const { result, trace } = traceProgram("tests/fixtures/forever.c", { maxRecords: 10_000, timeLimitSeconds: 1 });
  assert.equal(result.timedOut, true);
  assert.ok(trace.count <= 10_000);
  assert.match(traceWarnings(trace)[0], /INCOMPLETE/);
});
