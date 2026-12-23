import { useState } from "react";
import { count, MISS_TYPES, missesByType, percent } from "./format.js";
import MissBars from "./MissBars.jsx";

function Tile({ label, value, note }) {
  return (
    <div className="tile">
      <span className="label">{label}</span>
      <span className="value">{value}</span>
      <span className="muted">{note}</span>
    </div>
  );
}

function CycleInput({ label, value, onChange }) {
  return (
    <label>
      {label}{" "}
      <input type="number" min="0" value={value} onChange={(event) => onChange(Math.max(0, Number(event.target.value)))} /> cycles
    </label>
  );
}

/** Average memory access time = hit time + miss rate x miss penalty. */
function Amat({ missRate }) {
  const [hitTime, setHitTime] = useState(4);
  const [penalty, setPenalty] = useState(100);
  return (
    <div className="tile wide">
      <span className="label">AMAT (average memory access time)</span>
      <span className="value">{missRate === null ? "n/a" : `${(hitTime + missRate * penalty).toFixed(2)} cycles`}</span>
      <span className="muted">
        {missRate === null ? "No memory accesses" : `${hitTime} + ${(100 * missRate).toFixed(2)}% × ${penalty}`}
      </span>
      <span className="assumed">
        <CycleInput label="Hit time" value={hitTime} onChange={setHitTime} />
        <CycleInput label="Miss penalty" value={penalty} onChange={setPenalty} />
        <span className="muted">Assumed values. macOS does not report them.</span>
      </span>
    </div>
  );
}

export default function Diagnosis({ name, result, stale }) {
  const { totals, lines, advice, warnings, output } = result;
  return (
    <section className={`card ${stale ? "stale" : ""}`}>
      <header>
        <h2>Diagnosis: {name}</h2>
        <span className="tag simulated">Simulated</span>
      </header>
      {warnings.map((warning) => (
        <p key={warning} className="message warning">
          ⚠ {warning}
        </p>
      ))}
      <div className="tiles">
        <Tile label="Hit rate" value={percent(totals.hits, totals.lookups, 2)} note={`${count(totals.lookups)} lookups`} />
        <Tile label="Misses" value={count(totals.misses)} note={`${count(totals.writebacks)} blocks written back`} />
        <Amat missRate={totals.lookups === 0 ? null : totals.misses / totals.lookups} />
      </div>

      <h3>Miss types</h3>
      <MissBars rows={[{ name, result }]} />
      <table className="numbers">
        <tbody>
          {MISS_TYPES.map(({ key, name: type, meaning }) => (
            <tr key={key}>
              <th scope="row">{type}</th>
              <td className="number">{count(missesByType(lines, key))}</td>
              <td className="muted">{meaning}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <h3>Advice</h3>
      {advice.length === 0 && <p>No misses to fix.</p>}
      <ul className="advice">
        {advice.map(({ line, share, fix, why, how }) => (
          <li key={line}>
            <strong>
              Line {line}: {fix ? `try ${fix}` : "no confident suggestion"}
            </strong>{" "}
            <span className="muted">{(100 * share).toFixed(1)}% of misses</span>
            <p>{why}</p>
            {how && <p>{how}</p>}
          </li>
        ))}
      </ul>
      <details>
        <summary>Program output</summary>
        <pre>{output || "(none)"}</pre>
      </details>
    </section>
  );
}
