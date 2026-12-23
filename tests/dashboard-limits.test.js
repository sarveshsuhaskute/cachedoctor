import assert from "node:assert/strict";
import { test } from "node:test";
import { startDashboard } from "./dashboard-server.js";

const { send, analyse } = startDashboard("dashboard-limits");
const prints = (n) => `#include <stdio.h>\nint main(void) { printf("${n}\\n"); return 0; }\n`;

test("endless programs are stopped", async () => {
  const traced = await analyse({ code: "volatile int x; int main(void) { for (;;) x = 1; }" });
  assert.match(traced.body.warnings.join(" "), /time limit/);

  const endless = "int main(void) { for (;;) ; }";
  const timed = await send("POST", "/api/verify", { body: { before: endless, after: endless, defines: [] } });
  assert.equal(timed.status, 422);
  assert.match(timed.body.error, /longer than 1 s/);
});

test("a program that prints far too much is stopped", async () => {
  const { body } = await analyse({ code: '#include <stdio.h>\nint main(void) { for (;;) puts("spam"); }' });
  assert.match(body.error, /more than 1 MB/);
});

test("a fix that changes the output is rejected", async () => {
  const { body } = await send("POST", "/api/verify", { body: { before: prints(2), after: prints(3), defines: [] } });
  assert.equal(body.sameOutput, false);
  assert.equal(body.speedup, undefined);
});
