// Sends work to worker.js and returns promises for the results.
import { Worker } from "node:worker_threads";

export function startJobs(workerData) {
  const waiting = new Map(); // id -> { resolve, reject }
  let nextId = 1;
  let worker;

  function start() {
    worker = new Worker(new URL("./worker.js", import.meta.url), { workerData });
    worker.on("message", ({ id, result, error }) => {
      const { resolve, reject } = waiting.get(id);
      waiting.delete(id);
      if (error === undefined) resolve(result);
      else reject(new Error(error));
    });
    worker.on("error", (error) => {
      for (const { reject } of waiting.values()) reject(error);
      waiting.clear();
      start();
    });
  }
  start();

  return {
    run(task, input) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        waiting.set(id, { resolve, reject });
        worker.postMessage({ id, task, input });
      });
    },
    stop: () => worker.terminate(),
  };
}
