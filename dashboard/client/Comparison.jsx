import { useState } from "react";
import { verify } from "./api.js";
import { count, ms, parseDefines, percent } from "./format.js";
import MissBars from "./MissBars.jsx";
import TimeChart from "./TimeChart.jsx";

function SimulatedChange({ before, after }) {
  const [old, now] = [before.totals.misses, after.totals.misses];
  const change =
    now === old
      ? "Both versions have the same number of misses."
      : now < old
        ? `${percent(old - now, old)} fewer misses: ${count(old)} → ${count(now)}`
        : `${(now / old).toFixed(1)}x as many misses: ${count(old)} → ${count(now)}`;
  return (
    <>
      <p className="headline">{change}</p>
      <MissBars
        rows={[
          { name: "Original", result: before },
          { name: "Fixed", result: after },
        ]}
      />
      <p className="muted">
        Hit rate {percent(before.totals.hits, before.totals.lookups, 2)} → {percent(after.totals.hits, after.totals.lookups, 2)}
      </p>
      {before.output !== after.output && <p className="message warning">⚠ The two versions print different output, so the fix may be wrong.</p>}
    </>
  );
}

const VERDICTS = {
  faster: ({ speedup }) => ["good", `✓ ${speedup.toFixed(2)}x faster`],
  slower: ({ speedup }) => ["critical", `▲ Slower: takes ${(1 / speedup).toFixed(2)}x as long`],
  "no clear difference": () => ["neutral", "= No clear difference: no measurable speedup"],
};

function Timing({ label, result }) {
  if (!result.sameOutput) {
    return (
      <div className="timing">
        <p className="verdict critical">✕ The outputs differ, so the fix is wrong. It was not timed.</p>
        <pre>{`Original: ${result.outputs[0]}\nFixed:    ${result.outputs[1]}`}</pre>
      </div>
    );
  }
  const [style, text] = VERDICTS[result.verdict](result);
  return (
    <div className="timing">
      <p className={`verdict ${style}`}>{text}</p>
      <p className="muted">
        {label}, {result.before.runs} runs each, outputs match
      </p>
      <TimeChart rows={[["Original", result.before], ["Fixed", result.after]]} />
      <table className="numbers">
        <thead>
          <tr>
            <th />
            <th scope="col">Median</th>
            <th scope="col">Middle half</th>
            <th scope="col">Min – max</th>
          </tr>
        </thead>
        <tbody>
          {[["Original", result.before], ["Fixed", result.after]].map(([name, s]) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td className="number">{ms(s.median)}</td>
              <td className="number">{`${s.q1.toFixed(1)} – ${ms(s.q3)}`}</td>
              <td className="number">{`${s.min.toFixed(1)} – ${ms(s.max)}`}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {result.warnings.map((warning) => (
        <p key={warning} className="message warning">
          ⚠ {warning}
        </p>
      ))}
    </div>
  );
}

/** The parent gives this a new key when the code changes, which clears old timings. */
export function Measured({ code, presets }) {
  const [defines, setDefines] = useState(presets[0].join(", "));
  const [timings, setTimings] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function time() {
    setBusy(true);
    setError(null);
    try {
      const result = await verify(code.before, code.after, parseDefines(defines));
      const label = defines.trim() || "Default input size";
      setTimings((old) => [{ label, result }, ...old.filter((timing) => timing.label !== label)]);
    } catch (problem) {
      setError(problem.message);
    }
    setBusy(false);
  }

  return (
    <section className="card">
      <header>
        <h2>Before and after: real time</h2>
        <span className="tag measured">Measured on this Mac</span>
      </header>
      <div className="time-form">
        <label className="field">
          <span>Input size (timing)</span>
          <input value={defines} onChange={(event) => setDefines(event.target.value)} placeholder="e.g. N=1000" spellCheck={false} />
        </label>
        <button className="primary" onClick={time} disabled={busy}>
          {busy ? "Timing 10 runs of each…" : "Time both versions"}
        </button>
        {presets.length > 1 &&
          presets.map((preset) => (
            <button key={preset.join()} onClick={() => setDefines(preset.join(", "))}>
              Use {preset.join(", ")}
            </button>
          ))}
      </div>
      <p className="muted">Built without tracing. Timing needs a bigger input than simulation. Close heavy apps first.</p>
      {error && <pre className="message error">{error}</pre>}
      {timings.map((timing) => (
        <Timing key={timing.label} {...timing} />
      ))}
    </section>
  );
}

export function Simulated({ results, stale }) {
  return (
    <section className={`card ${stale ? "stale" : ""}`}>
      <header>
        <h2>Before and after: misses</h2>
        <span className="tag simulated">Simulated</span>
      </header>
      <SimulatedChange {...results} />
    </section>
  );
}
