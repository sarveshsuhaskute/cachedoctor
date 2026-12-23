// Does the slow work (compiling, tracing, timing) away from the web server.
//
// Messages are handled strictly one at a time. That matters for timing: two
// programs running at once would slow each other down.
import { createHash } from "node:crypto";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parentPort, workerData } from "node:worker_threads";
import { advise } from "../../advisor/advisor.js";
import { analyse, traceProgram } from "../../simulator/analyse.js";
import { buildSimulator } from "../../simulator/simulate.js";
import { verify } from "../../verifier/verify.js";

const { workFolder, timeLimitSeconds } = workerData;
const MAX_KEPT_TRACES = 6; // each can be 80 MB
const MAX_OUTPUT = 5000;

const traces = new Map(); // key -> { traced, folder }, oldest first
let buildError;
try {
  buildSimulator();
} catch (error) {
  buildError = error;
}

/** Saves code to its own folder. The folder name depends on its content. */
function saveCode(code, defines) {
  const key = createHash("sha256").update(JSON.stringify([code, defines])).digest("hex").slice(0, 16);
  const folder = path.join(workFolder, key);
  const file = path.join(folder, "program.c");
  mkdirSync(folder, { recursive: true });
  writeFileSync(file, code);
  return { key, folder, file };
}

/** Traces the code, or reuses the trace if this code was traced before. */
function getTrace(code, defines) {
  const { key, folder, file } = saveCode(code, defines);
  let entry = traces.get(key);
  traces.delete(key);
  if (!entry) entry = { traced: traceProgram(file, { defines, timeLimitSeconds, outRoot: folder }), folder };
  traces.set(key, entry); // most recently used goes last

  if (traces.size > MAX_KEPT_TRACES) {
    const [oldest, { folder: unused }] = traces.entries().next().value;
    traces.delete(oldest);
    rmSync(unused, { recursive: true, force: true });
  }
  return entry.traced;
}

const shorten = (text) => (text.length > MAX_OUTPUT ? `${text.slice(0, MAX_OUTPUT)}\n(output cut short)` : text);

const tasks = {
  analyse({ code, defines, config }) {
    const traced = getTrace(code, defines);
    const analysis = analyse(traced, config);
    const inProgram = ({ file }) => file === traced.source;
    return {
      output: shorten(traced.output),
      warnings: traced.warnings,
      totals: analysis.totals,
      lines: analysis.lines.filter(inProgram),
      advice: advise(analysis, traced.patterns, config).filter(inProgram),
    };
  },

  verify({ before, after, defines }) {
    const files = [before, after].map((code) => saveCode(code, ["timed", ...defines]));
    try {
      const outRoot = path.join(workFolder, "timed");
      const result = verify(files[0].file, files[1].file, { defines, timeLimitSeconds, outRoot });
      return { ...result, outputs: result.outputs.map(shorten) };
    } finally {
      for (const { folder } of files) rmSync(folder, { recursive: true, force: true });
    }
  },
};

parentPort.on("message", ({ id, task, input }) => {
  try {
    if (buildError) throw buildError;
    parentPort.postMessage({ id, result: tasks[task](input) });
  } catch (error) {
    // Show "program.c:3:5: error", not the full path of our work folder.
    const message = error.message.replaceAll(new RegExp(`${RegExp.escape(workFolder)}/\\w+/`, "g"), "");
    parentPort.postMessage({ id, error: message });
  }
});
