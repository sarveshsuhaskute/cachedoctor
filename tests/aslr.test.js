// Expected values were worked out by hand from the C source.
import assert from "node:assert/strict";
import { test } from "node:test";
import { runTraced } from "../tracer/build.js";
import { setup } from "./helpers.js";

const { build, load } = setup("aslr");

test("lines stay correct when ASLR moves the program", () => {
  const built = build("programs/stage1/sum.c");
  const slides = new Set();
  for (let run = 0; run < 10; run++) {
    runTraced(built);
    const { trace, accesses } = load(built);
    slides.add(trace.slide);
    assert.deepEqual(accesses.map((a) => a.line), [...Array(8).fill(6), ...Array(8).fill(8)]);
  }
  assert.ok(slides.size > 1, "the slide never changed, so this test proved nothing");
});
