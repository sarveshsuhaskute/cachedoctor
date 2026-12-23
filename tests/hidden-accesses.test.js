// Expected values were worked out by hand from the C source.
import assert from "node:assert/strict";
import { test } from "node:test";
import { setup } from "./helpers.js";

const { traceProgram } = setup("hidden-accesses");

test("zeroing and copying loops are not hidden inside memset or memcpy", () => {
  const { accesses } = traceProgram("tests/fixtures/zero_and_copy.c");
  const count = (line, isWrite) => accesses.filter((a) => a.line === line && a.isWrite === isWrite).length;
  assert.equal(count(4, true), 64);
  assert.equal(count(6, false), 64);
  assert.equal(count(6, true), 64);
  assert.equal(accesses.length, 192);
});

test("known limit: whole-struct copies are not traced", () => {
  const { accesses } = traceProgram("tests/fixtures/struct_copy.c");
  assert.equal(accesses.length, 0);
});
