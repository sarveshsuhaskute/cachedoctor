// The Express API behind the dashboard.
import { readFileSync } from "node:fs";
import path from "node:path";
import express from "express";
import { DEMOS } from "../../programs/demos/demos.js";
import { readMacCache } from "../../measure/mac-cache.js";
import { demoConfig, fetchLookups, loadTimes, macConfig, matchingL2 } from "../../simulator/mac-config.js";
import { projectRoot } from "../../tracer/build.js";
import { BadInput, checkCode, checkConfig, checkDefines } from "./check-input.js";
import { startJobs } from "./jobs.js";

const LOCAL_NAMES = new Set(["localhost", "127.0.0.1"]);

/**
 * This server runs C code, so other websites must not be able to use it.
 * Listening on localhost keeps other computers out, but a web page open in this
 * Mac's browser could still send requests here. So, refuse any request that
 * did not come from the dashboard's own page.
 */
function onlyFromDashboard(req, res, next) {
  const host = req.headers.host ?? "";
  const { origin } = req.headers;
  const localHost = LOCAL_NAMES.has(host.replace(/:\d+$/, ""));
  const sameOrigin = origin === undefined || origin === `http://${host}`;
  if (localHost && sameOrigin) return next();
  res.status(403).json({ error: "Only the local dashboard page can use this server." });
}

function loadExamples() {
  const read = (folder, file) => readFileSync(path.join(projectRoot, "programs", folder, file), "utf8");
  const demos = DEMOS.map(({ name, title, before, after, trace, time, cache }) => ({
    name,
    title,
    before: read("demos", before),
    after: read("demos", after),
    trace,
    time,
    cache: demoConfig({ cache }),
    scaled: cache !== undefined,
  }));
  demos.push({
    name: "three-misses",
    title: "One loop for each miss type (no fix)",
    before: read("stage3", "three_misses.c"),
    after: "",
    trace: [],
    time: [[]],
    cache: { ...macConfig(), sizeBytes: 4096, ways: 2, l2: matchingL2(4096) },
    scaled: true,
  });
  return demos;
}

export function createApp({ workFolder, timeLimitSeconds = 10 }) {
  const jobs = startJobs({ workFolder, timeLimitSeconds });
  const app = express();
  app.disable("x-powered-by");
  app.use(onlyFromDashboard);
  app.use(express.json({ limit: "300kb" })); // ignores anything not sent as JSON

  app.get("/api/setup", (req, res) => {
    const config = macConfig();
    const l2Ratio = config.l2.sizeBytes / config.sizeBytes;
    res.json({ mac: readMacCache(), config, l2Ratio, fetchLookups: fetchLookups(), times: loadTimes(), timeLimitSeconds, examples: loadExamples() });
  });

  // Simulated results for one program.
  app.post("/api/analyse", async (req, res) => {
    const { code, defines, config } = req.body ?? {};
    const input = { code: checkCode(code, "The program"), defines: checkDefines(defines), config: checkConfig(config) };
    res.json(await jobs.run("analyse", input));
  });

  // Measured timings of two programs.
  app.post("/api/verify", async (req, res) => {
    const { before, after, defines } = req.body ?? {};
    const input = {
      before: checkCode(before, "The original program"),
      after: checkCode(after, "The fixed program"),
      defines: checkDefines(defines),
    };
    res.json(await jobs.run("verify", input));
  });

  app.use(express.static(path.join(projectRoot, "build", "dashboard")));

  // Compile errors, crashes and bad settings all end up here.
  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = error instanceof BadInput ? 400 : (error.status ?? 422);
    res.status(status).json({ error: error.message });
  });

  return { app, stop: jobs.stop };
}
