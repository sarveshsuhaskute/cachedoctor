import { count, MISS_TYPES, percent } from "./format.js";
import { useTooltip } from "./Tooltip.jsx";

// Lower edge of each shade, as a share of all misses.
const SHADES = [0, 0.01, 0.05, 0.15, 0.35, 0.65];
const shadeOf = (share) => SHADES.findLastIndex((edge) => share >= edge);

function LineDetails({ line, total }) {
  return (
    <>
      <strong>Line {line.line}</strong>
      <dl>
        <dt>Lookups</dt>
        <dd>{count(line.lookups)}</dd>
        <dt>Misses</dt>
        <dd>
          {count(line.misses)} ({percent(line.misses, line.lookups)} of its lookups)
        </dd>
        <dt>TLB misses</dt>
        <dd>{count(line.tlbMisses)}</dd>
        <dt>Share of all misses</dt>
        <dd>{percent(line.misses, total)}</dd>
        {MISS_TYPES.map(({ key, name }) => (
          <div key={key} className="pair">
            <dt>
              <i className={`swatch ${key}`} /> {name}
            </dt>
            <dd>{count(line[key])}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Heatmap({ code, result }) {
  const tooltip = useTooltip();
  const byLine = new Map(result.lines.map((line) => [line.line, line]));
  const total = result.totals.misses;
  return (
    <>
      <div className="code-scroll">
        <table className="heatmap">
          <thead>
            <tr>
              <th scope="col">Line</th>
              <th scope="col">Share</th>
              <th scope="col">Misses</th>
              <th scope="col" className="code-head">
                Source
              </th>
            </tr>
          </thead>
          <tbody>
            {code.trimEnd().split("\n").map((text, i) => {
              const line = byLine.get(i + 1);
              const share = line && total > 0 ? line.misses / total : 0;
              return (
                <tr key={i}>
                  <td className="number muted">{i + 1}</td>
                  {line ? (
                    <td className={`heat shade-${shadeOf(share)}`} tabIndex={0} {...tooltip(<LineDetails line={line} total={total} />)}>
                      {percent(line.misses, total)}
                    </td>
                  ) : (
                    <td />
                  )}
                  <td className="number">{line && count(line.misses)}</td>
                  <td className="source">{text}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="legend">
        Share of all misses:
        {SHADES.map((edge, i) => (
          <span key={edge}>
            <i className={`swatch shade-${i}`} /> {i === 0 ? "under 1%" : `${edge * 100}%+`}
          </span>
        ))}
      </p>
    </>
  );
}

const TABS = { before: "Original", after: "Fixed version" };

export default function CodePanel({ version, onVersion, code, onCode, editing, onEditing, result, error, stale }) {
  const showEditor = editing || stale || !result;
  return (
    <section className="card code-panel">
      <header>
        <div role="tablist" className="tabs">
          {Object.entries(TABS).map(([key, name]) => (
            <button key={key} role="tab" aria-selected={version === key} onClick={() => onVersion(key)}>
              {name}
            </button>
          ))}
        </div>
        {!stale && result && <button onClick={() => onEditing(!editing)}>{editing ? "Show heatmap" : "Edit code"}</button>}
      </header>
      {error && <pre className="message error">{error}</pre>}
      {showEditor ? (
        <textarea
          aria-label={`${TABS[version]} C code`}
          value={code}
          onChange={(event) => onCode(event.target.value)}
          placeholder={version === "after" ? "Paste the fixed version here to compare it (optional)." : "Paste a small C program here."}
          spellCheck={false}
        />
      ) : (
        <Heatmap code={code} result={result} />
      )}
    </section>
  );
}
