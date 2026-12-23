import { ms } from "./format.js";
import { useTooltip } from "./Tooltip.jsx";

/** Rounds up to 1, 2, 3, 4, 6, 8 or 10 times a power of ten, so the axis reads cleanly. */
function roundUp(value) {
  const power = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 3, 4, 6, 8, 10].find((step) => step * power >= value) * power;
}

/** One dot per run, with a line at the median. rows: [[name, summary]] */
export default function TimeChart({ rows }) {
  const tooltip = useTooltip();
  const end = roundUp(Math.max(...rows.map(([, summary]) => summary.max)));
  const at = (value) => ({ left: `${(100 * value) / end}%` });
  return (
    <div className="time-chart">
      {rows.map(([name, summary]) => (
        <div className="time-row" key={name}>
          <span className="bar-name">{name}</span>
          <div
            className="time-track"
            tabIndex={0}
            aria-label={`${name}: median ${ms(summary.median)}`}
            {...tooltip(
              <>
                <strong>
                  {name}: median {ms(summary.median)}
                </strong>
                <p>
                  {summary.runs} runs, from {ms(summary.min)} to {ms(summary.max)}
                </p>
              </>,
            )}
          >
            {summary.times.map((time, i) => (
              <i key={i} className="dot" style={at(time)} />
            ))}
            <i className="median" style={at(summary.median)} />
          </div>
        </div>
      ))}
      <div className="time-axis">
        {[0, end / 2, end].map((tick) => (
          <span key={tick} style={at(tick)}>
            {tick}
          </span>
        ))}
      </div>
      <p className="legend">
        <span>
          <i className="dot-key" /> one run (ms)
        </span>
        <span>
          <i className="median-key" /> median
        </span>
      </p>
    </div>
  );
}
