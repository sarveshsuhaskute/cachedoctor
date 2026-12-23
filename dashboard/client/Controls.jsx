import { size } from "./format.js";

const KB = 1024;
const SIZES = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512].map((n) => n * KB);
const BLOCKS = [16, 32, 64, 128, 256];
const WAYS = [1, 2, 4, 8, 16, "full"];
const POLICIES = { lru: "LRU", fifo: "FIFO", random: "Random" };

const wayName = (ways) => (ways === 1 ? "1-way (direct mapped)" : ways === "full" ? "Fully associative" : `${ways}-way`);

function Choice({ label, value, options, onChange }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(options.find(([v]) => String(v) === event.target.value)[0])}>
        {options.map(([v, name]) => (
          <option key={v} value={v}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}

export default function Controls({ setup, example, onExample, cache, onCache, defines, onDefines, onRun, busy, stale }) {
  const change = (name) => (value) => onCache({ ...cache, [name]: value });
  const l2Size = size(cache.sizeBytes * setup.l2Ratio);
  const mine = (value, real) => (value === real ? `${size(value)} (this Mac)` : size(value));
  return (
    <section className="controls" aria-label="Settings">
      <Choice
        label="Program"
        value={example}
        options={[...setup.examples.map((e) => [e.name, e.title]), ["own", "My own code"]]}
        onChange={onExample}
      />
      <label className="field narrow">
        <span>Input size (simulation)</span>
        <input value={defines} onChange={(event) => onDefines(event.target.value)} placeholder="e.g. N=64" spellCheck={false} />
      </label>
      <Choice label="Cache size" value={cache.sizeBytes} options={SIZES.map((n) => [n, mine(n, setup.config.sizeBytes)])} onChange={change("sizeBytes")} />
      <Choice label="Block size" value={cache.blockBytes} options={BLOCKS.map((n) => [n, mine(n, setup.config.blockBytes)])} onChange={change("blockBytes")} />
      <Choice label="Associativity" value={cache.ways} options={WAYS.map((n) => [n, wayName(n)])} onChange={change("ways")} />
      <Choice label="Replacement" value={cache.policy} options={Object.entries(POLICIES)} onChange={change("policy")} />
      <Choice label="L2 cache" value={cache.l2} options={[[true, l2Size], [false, "None"]]} onChange={change("l2")} />
      <Choice label="Prefetching" value={cache.prefetch} options={[[false, "Off"], [true, "Next block"]]} onChange={change("prefetch")} />
      <Choice label="Loads" value={cache.overlap} options={[[0, "One at a time"], [setup.fetchLookups, "Overlapping"]]} onChange={change("overlap")} />
      <button className="primary" onClick={onRun} disabled={busy}>
        {busy ? "Simulating…" : stale ? "Run changes" : "Run"}
      </button>
    </section>
  );
}
