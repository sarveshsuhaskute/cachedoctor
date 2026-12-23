// Starts a dashboard server for a test file, on any free port.
import { request } from "node:http";
import path from "node:path";
import { after, before } from "node:test";
import { createApp } from "../dashboard/server/app.js";
import { projectRoot } from "../tracer/build.js";

export const SMALL_CACHE = { sizeBytes: 4096, blockBytes: 128, ways: 2, policy: "lru" };

export function startDashboard(name) {
  let server, stop;
  before(async () => {
    const created = createApp({ workFolder: path.join(projectRoot, "build/tests", name), timeLimitSeconds: 1 });
    stop = created.stop;
    await new Promise((ready) => (server = created.app.listen(0, "127.0.0.1", ready)));
  });
  after(async () => {
    server.close();
    await stop();
  });

  // Uses node:http because fetch does not allow a custom Host header.
  function send(method, url, { body, headers = {} } = {}) {
    return new Promise((resolve, reject) => {
      const text = body === undefined ? undefined : JSON.stringify(body);
      const type = text === undefined ? {} : { "Content-Type": "application/json" };
      const options = { method, path: url, port: server.address().port, host: "127.0.0.1", headers: { ...type, ...headers } };
      const req = request(options, (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        res.on("end", () => resolve({ status: res.statusCode, body: JSON.parse(data) }));
      });
      req.on("error", reject).end(text);
    });
  }
  const analyse = (input) => send("POST", "/api/analyse", { body: { defines: [], config: SMALL_CACHE, ...input } });
  return { send, analyse, port: () => server.address().port };
}
