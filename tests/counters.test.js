import assert from "node:assert/strict";
import { test } from "node:test";
import { sumCounters } from "../measure/counters.js";

test("adds up the counters, following references to repeated values", () => {
  const xml = `
    <row><string id="1" fmt="a">cycle</string><string id="2" fmt="Cycles">Cycles</string><fixed-decimal id="3" fmt="1,000.0">1000.0</fixed-decimal></row>
    <row><string ref="1"/><string ref="2"/><fixed-decimal ref="3"/></row>
    <row><string id="4" fmt="b">miss</string><string id="5" fmt="Misses">Misses</string><fixed-decimal id="6" fmt="7.0">7.0</fixed-decimal></row>`;
  assert.deepEqual(sumCounters(xml), { Cycles: 2000, Misses: 7 });
});
