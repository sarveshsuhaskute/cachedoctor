import { useEffect, useRef, useState } from "react";
import { analyse, getSetup } from "./api.js";
import CodePanel from "./CodePanel.jsx";
import { Measured, Simulated } from "./Comparison.jsx";
import Controls from "./Controls.jsx";
import Diagnosis from "./Diagnosis.jsx";
import { parseDefines, size } from "./format.js";
import { TooltipProvider } from "./Tooltip.jsx";

const STARTER = `#include <stdio.h>

int main(void) {
    printf("hello\\n");
    return 0;
}
`;

const NAMES = { before: "original", after: "fixed version" };

/** On this page the L2 is only on or off. Its size always follows the L1 size. */
const simplify = (config) => ({ ...config, l2: true, overlap: 0 });

function Dashboard({ setup }) {
  const [example, setExample] = useState(null);
  const [code, setCode] = useState({ before: "", after: "" });
  const [defines, setDefines] = useState("");
  const [cache, setCache] = useState(simplify(setup.config));
  const [presets, setPresets] = useState([[]]);

  const [version, setVersion] = useState("before");
  const [editing, setEditing] = useState(false);
  const [results, setResults] = useState({ before: null, after: null });
  const [errors, setErrors] = useState({ before: null, after: null });
  const [ran, setRan] = useState({ code, defines }); // what the results belong to
  const [busy, setBusy] = useState(false);
  const latestRun = useRef(0);

  async function run(input) {
    const thisRun = ++latestRun.current;
    setBusy(true);
    setEditing(false);
    const { sizeBytes, blockBytes, ways } = input.cache;
    const config = {
      ...input.cache,
      ways: ways === "full" ? sizeBytes / blockBytes : ways,
      l2: input.cache.l2 ? { sizeBytes: sizeBytes * setup.l2Ratio, ways: setup.config.l2.ways } : null,
    };
    const found = { before: null, after: null };
    const failed = { before: null, after: null };
    for (const key of ["before", "after"]) {
      if (key === "after" && input.code.after.trim() === "") continue;
      try {
        found[key] = await analyse(input.code[key], parseDefines(input.defines), config);
      } catch (error) {
        failed[key] = error.message;
      }
      if (thisRun !== latestRun.current) return; // a newer run has replaced this one
    }
    setResults(found);
    setErrors(failed);
    setRan({ code: input.code, defines: input.defines });
    setBusy(false);
  }

  function chooseExample(name) {
    const chosen = setup.examples.find((e) => e.name === name) ?? {
      before: STARTER,
      after: "",
      trace: [],
      time: [[]],
      cache: setup.config,
    };
    const next = {
      code: { before: chosen.before, after: chosen.after },
      defines: chosen.trace.join(", "),
      cache: simplify(chosen.cache),
    };
    setExample(name);
    setCode(next.code);
    setDefines(next.defines);
    setCache(next.cache);
    setPresets(chosen.time);
    setVersion("before");
    setResults({ before: null, after: null });
    run(next);
  }

  // Load the first example once, when the page opens.
  useEffect(() => chooseExample(setup.examples[0].name), []);

  function changeCache(next) {
    setCache(next);
    run({ code, defines, cache: next }); // fast: the program is not traced again
  }

  const stale = code.before !== ran.code.before || code.after !== ran.code.after || defines !== ran.defines;
  const scaled = cache.sizeBytes < setup.config.sizeBytes && setup.examples.find((e) => e.name === example)?.scaled;
  const result = results[version];

  return (
    <>
      <Controls
        setup={setup}
        example={example ?? ""}
        onExample={chooseExample}
        cache={cache}
        onCache={changeCache}
        defines={defines}
        onDefines={setDefines}
        onRun={() => run({ code, defines, cache })}
        busy={busy}
        stale={stale}
      />
      <p className="muted note">
        {scaled && "This example uses a small input, so its cache is scaled down to match. "}
        {setup.times.measured
          ? "L1 associativity and load times were measured on this Mac. "
          : "L1 associativity and load times are assumed. Run npm run measure-cache to measure them. "}
        L2 associativity and replacement policy are assumed.
        {stale && !busy && <strong> You changed the code or input size. Press Run to update the results.</strong>}
      </p>
      <main className={busy ? "busy" : ""}>
        <CodePanel
          version={version}
          onVersion={setVersion}
          code={code[version]}
          onCode={(text) => setCode({ ...code, [version]: text })}
          editing={editing}
          onEditing={setEditing}
          result={result}
          error={errors[version]}
          stale={stale}
        />
        <div className="side">
          {result && <Diagnosis name={NAMES[version]} result={result} times={setup.times} stale={stale} />}
          {!result && <section className="card muted">{busy ? "Compiling and tracing the program…" : "Nothing to show yet."}</section>}
        </div>
        {results.before && results.after && <Simulated results={results} stale={stale} />}
        {code.before.trim() && code.after.trim() && (
          <Measured key={`${example}\n${code.before}\n${code.after}`} code={code} presets={presets} />
        )}
      </main>
    </>
  );
}

export default function App() {
  const [setup, setSetup] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    getSetup().then(setSetup, (problem) => setError(problem.message));
  }, []);

  return (
    <TooltipProvider>
      <header className="page-header">
        <h1>CacheDoctor</h1>
        {setup && (
          <p className="muted">
            {setup.mac.chip}: {setup.mac.cores.map((c) => `${size(c.l1dBytes)} L1 and ${size(c.l2Bytes)} L2 (${c.name} cores)`).join(", ")},{" "}
            {setup.mac.blockBytes}-byte blocks
          </p>
        )}
      </header>
      {error && <p className="message error">{error}</p>}
      {setup && <Dashboard setup={setup} />}
      <footer className="muted">
        <p>
          <strong>Limits.</strong> The simulator is a simplified model, so its counts will not exactly match this Mac. The real prefetcher
          is smarter, and the real replacement policy is not true LRU. Prefetching and overlapping loads start switched off, to match the
          textbook. Timings are real, and include the whole program.
        </p>
        <p>This page compiles and runs the C code you enter, on this Mac, with your permissions. Only run code you trust.</p>
      </footer>
    </TooltipProvider>
  );
}
