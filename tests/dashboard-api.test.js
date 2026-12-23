import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { projectRoot } from "../tracer/build.js";
import { SMALL_CACHE, startDashboard } from "./dashboard-server.js";

const THREE_MISSES = readFileSync(path.join(projectRoot, "programs/stage3/three_misses.c"), "utf8");
const dashboard = startDashboard("dashboard-api");
const { send, analyse } = dashboard;

test("refuses requests from other websites", async () => {
  const from = (headers) => send("GET", "/api/setup", { headers }).then((res) => res.status);
  const port = dashboard.port();
  assert.equal(await from({ Origin: "https://evil.example" }), 403);
  assert.equal(await from({ Host: "evil.example" }), 403); // a domain name pointed at 127.0.0.1
  assert.equal(await from({ Origin: "http://localhost:9999" }), 403); // another local app
  assert.equal(await from({ Host: `localhost:${port}`, Origin: `http://localhost:${port}` }), 200);
});

test("code not sent as JSON is ignored", async () => {
  // A plain HTML form on another site can send text/plain, but never JSON.
  const body = { code: THREE_MISSES, defines: [], config: SMALL_CACHE };
  const res = await send("POST", "/api/analyse", { body, headers: { "Content-Type": "text/plain" } });
  assert.equal(res.status, 400);
});

test("returns the same per-line counts as the command line", async () => {
  const { status, body } = await analyse({ code: THREE_MISSES });
  assert.equal(status, 200);
  assert.deepEqual(body.lines.map((l) => [l.line, l.compulsory, l.capacity, l.conflict]), [
    [23, 3, 0, 297],
    [14, 64, 0, 0],
    [18, 0, 64, 0],
  ]);
  assert.equal(body.advice[0].fix, "array padding");

  const bigger = await analyse({ code: THREE_MISSES, config: { ...SMALL_CACHE, sizeBytes: 131072, ways: 8 } });
  assert.equal(bigger.body.totals.misses, 67);
});

test("compile errors are shown without the server's folder names", async () => {
  const { status, body } = await analyse({ code: "int main(void) { return x; }" });
  assert.equal(status, 422);
  assert.match(body.error, /^program\.c:1:25: error: use of undeclared identifier 'x'/);
});

test("bad settings are refused", async () => {
  const status = async (input) => (await analyse({ code: THREE_MISSES, ...input })).status;
  assert.equal(await status({ code: "" }), 400);
  assert.equal(await status({ defines: ["N=1; rm"] }), 400);
  assert.equal(await status({ defines: "N=1" }), 400);
  assert.equal(await status({ config: { ...SMALL_CACHE, policy: "best" } }), 400);
  assert.equal(await status({ config: { ...SMALL_CACHE, sizeBytes: 1e12 } }), 400);
  assert.equal(await status({ config: undefined }), 400);
  assert.equal(await status({ config: { ...SMALL_CACHE, blockBytes: 100 } }), 422); // the simulator's own check
});
