// Compiles a C program with tracing switched on, then runs it.
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
export const projectRoot = path.dirname(here);

const llvmBin = path.join(process.env.CACHEDOCTOR_LLVM ?? "/opt/homebrew/opt/llvm", "bin");

export function llvmTool(name) {
  const tool = path.join(llvmBin, name);
  if (!existsSync(tool)) {
    throw new Error(`${tool} not found. Install it with "brew install llvm", or set CACHEDOCTOR_LLVM.`);
  }
  return tool;
}

// How the target's machine code is generated. The verifier times programs built
// with these same flags, so both tools look at the same loads and stores.
export const CODE_FLAGS = [
  "-O1", // keeps loop counters in registers, so they don't flood the trace
  "-fno-vectorize", // one array element per access
  "-fno-slp-vectorize",
  "-fno-unroll-loops",
  // Without this, clang turns simple loops into memset/memcpy calls, and the
  // accesses inside those library functions cannot be traced.
  "-fno-builtin",
];

const TRACE_FLAGS = [
  "-g", // line numbers
  // "func" is required: without it this clang silently inserts no callbacks.
  "-fsanitize-coverage=func,trace-loads,trace-stores",
];

export function runTool(tool, args) {
  const result = spawnSync(llvmTool(tool), args, { encoding: "utf8", timeout: 60_000 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || `${tool} failed`);
  process.stderr.write(result.stderr); // compiler warnings
}

/** Turns ["N=64"] into ["-DN=64"], so input sizes can be set without editing. */
export function defineFlags(defines = []) {
  return defines.map((define) => {
    if (!/^[A-Za-z_]\w*(=\w+)?$/.test(define)) throw new Error(`Expected a setting such as N=64, got "${define}"`);
    return `-D${define}`;
  });
}

export function findSource(source) {
  const sourcePath = path.resolve(source);
  if (!existsSync(sourcePath)) throw new Error(`No such file: ${source}`);
  return sourcePath;
}

/** Compiles the tracing runtime, without coverage flags, if its source changed. */
function buildRuntime() {
  const object = path.join(projectRoot, "build", "runtime.o");
  const source = path.join(here, "runtime", "runtime.c");
  const inputs = [source, path.join(here, "runtime", "trace_format.h")];
  const unfinished = `${object}.${process.pid}`;
  const modified = (file) => statSync(file).mtimeMs;

  if (!existsSync(object) || inputs.some((file) => modified(file) > modified(object))) {
    runTool("clang", ["-O2", "-Wall", "-Wextra", "-c", source, "-o", unfinished]);
    renameSync(unfinished, object); // so parallel tests never see half a file
  }
  return object;
}

export function buildTraced(source, { defines, outRoot = path.join(projectRoot, "build", "programs") } = {}) {
  const sourcePath = findSource(source);
  const name = path.basename(sourcePath, ".c");
  const outDir = path.join(outRoot, name);
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  const out = (file) => path.join(outDir, file);

  const runtime = buildRuntime();
  runTool("clang", [...CODE_FLAGS, ...TRACE_FLAGS, ...defineFlags(defines), "-c", sourcePath, "-o", out("target.o")]);
  runTool("clang", [out("target.o"), runtime, "-o", out(name)]);
  runTool("dsymutil", [out(name)]); // collects the line numbers into <name>.dSYM

  return { source: sourcePath, binary: out(name), trace: out("trace.bin") };
}

/**
 * Runs a built program. Our C runtimes read CACHEDOCTOR_TIME_LIMIT and stop the
 * program themselves, so the limit does not include the time macOS takes to
 * launch it. The longer Node timeout is a backup, in case that timer fails.
 */
export function runProgram(binary, env, timeLimitSeconds) {
  const result = spawnSync(binary, [], {
    env: { ...process.env, ...env, CACHEDOCTOR_TIME_LIMIT: String(timeLimitSeconds) },
    encoding: "utf8",
    timeout: timeLimitSeconds * 1000 + 20_000,
    killSignal: "SIGKILL",
  });
  if (result.error?.code === "ENOBUFS") throw new Error("The program prints more than 1 MB of text. Print less.");
  const killedByNode = result.error?.code === "ETIMEDOUT";
  if (result.error && !killedByNode) throw result.error;
  return {
    stdout: result.stdout,
    stderr: result.stderr,
    exitCode: result.status,
    signal: result.signal,
    timedOut: killedByNode || result.signal === "SIGALRM",
  };
}

export function runTraced(build, { maxRecords, timeLimitSeconds = 10 } = {}) {
  const env = { CACHEDOCTOR_TRACE: build.trace };
  if (maxRecords !== undefined) env.CACHEDOCTOR_MAX_RECORDS = String(maxRecords);

  rmSync(build.trace, { force: true }); // never read results from an earlier run
  const result = runProgram(build.binary, env, timeLimitSeconds);
  if (!existsSync(build.trace)) throw new Error("The program did not start, so there is no trace.");
  return result;
}

export function runWarnings({ timedOut, signal }) {
  if (timedOut) return ["Stopped: the program went over the time limit."];
  if (signal) return [`The program was killed by ${signal}.`];
  return [];
}
