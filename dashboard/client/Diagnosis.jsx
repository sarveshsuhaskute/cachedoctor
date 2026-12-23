import { useState } from "react";
import { amat } from "../../simulator/amat.js";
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

const LEVELS = { l1: "L1", l2: "L2", memory: "Memory", tlbMiss: "TLB miss +" };

/** AMAT = hit time + miss rate x miss penalty + TLB miss rate x TLB miss time */
function Amat({ totals, times }) {
  const [cycles, setCycles] = useState(times.cycles);
  const { missRate, penalty, tlbMissRate, cycles: average } = amat(totals, cycles);
  const levels = Object.entries(LEVELS).filter(([level]) => level !== "l2" || totals.l2);
  const changed = levels.some(([level]) => cycles[level] !== times.cycles[level]);
  return (
    <div className="tile wide">
      <span className="label">AMAT (average memory access time)</span>
      <span className="value">{totals.lookups === 0 ? "n/a" : `${average.toFixed(2)} cycles`}</span>
      <span className="muted">
        {totals.lookups === 0
          ? "No memory accesses"
          : `hit time ${cycles.l1} + miss rate ${(100 * missRate).toFixed(2)}% × miss penalty ${penalty.toFixed(1)} + TLB ${(100 * tlbMissRate).toFixed(2)}% × ${cycles.tlbMiss}`}
      </span>
      <span className="assumed">
        {levels.map(([level, name]) => (
          <CycleInput key={level} label={name} value={cycles[level]} onChange={(value) => setCycles({ ...cycles, [level]: value })} />
        ))}
        <span className="muted">
          {changed ? "You changed these load times." : times.measured ? "Load times measured on this Mac." : "Assumed load times."}
        </span>
      </span>
    </div>
  );
}

export default function Diagnosis({ name, result, times, stale }) {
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
        <Tile label="Misses" value={count(totals.misses)} note={totals.l2 ? `${count(totals.l2.misses)} had to go to memory` : `${count(totals.writebacks)} blocks written back`} />
        <Tile label="TLB misses" value={count(totals.tlbMisses)} note={`${percent(totals.tlbMisses, totals.accesses)} of accesses`} />
        <Amat totals={totals} times={times} />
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
