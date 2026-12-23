import { count, MISS_TYPES, missesByType, percent } from "./format.js";
import { useTooltip } from "./Tooltip.jsx";

/** Stacked bars of miss types. rows: [{ name, result }], all on one scale. */
export default function MissBars({ rows }) {
  const tooltip = useTooltip();
  const largest = Math.max(...rows.map(({ result }) => result.totals.misses), 1);
  return (
    <div>
      {rows.map(({ name, result }) => {
        const parts = MISS_TYPES.map((type) => ({ ...type, misses: missesByType(result.lines, type.key) })).filter((p) => p.misses > 0);
        return (
          <div className="bar-row" key={name}>
            {rows.length > 1 && <span className="bar-name">{name}</span>}
            <div className="bar-track">
              <div className="bar" style={{ width: `${(100 * result.totals.misses) / largest}%` }}>
                {parts.map((part) => (
                  <div
                    key={part.key}
                    className={`segment ${part.key}`}
                    style={{ flexGrow: part.misses }}
                    tabIndex={0}
                    aria-label={`${name}, ${part.name}: ${count(part.misses)} misses`}
                    {...tooltip(
                      <>
                        <strong>
                          {part.name}: {count(part.misses)}
                        </strong>
                        <p>
                          {percent(part.misses, result.totals.misses)} of misses. {part.meaning}
                        </p>
                      </>,
                    )}
                  />
                ))}
              </div>
              <span className="bar-value">{count(result.totals.misses)}</span>
            </div>
          </div>
        );
      })}
      <p className="legend">
        {MISS_TYPES.map(({ key, name }) => (
          <span key={key}>
            <i className={`swatch ${key}`} /> {name}
          </span>
        ))}
      </p>
    </div>
  );
}
