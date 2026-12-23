export const count = (n) => n.toLocaleString("en-US");

export function percent(part, whole, digits = 1) {
  if (whole === 0) return "n/a";
  const value = (100 * part) / whole;
  const smallest = 10 ** -digits;
  return value > 0 && value < smallest ? `<${smallest}%` : `${value.toFixed(digits)}%`;
}

export const ms = (n) => `${n.toFixed(1)} ms`;
export const size = (bytes) => {
  if (bytes >= 1024 * 1024) return `${bytes / 1024 / 1024} MB`;
  return bytes >= 1024 ? `${bytes / 1024} KB` : `${bytes} B`;
};

/** "N=64, TILE=16" becomes ["N=64", "TILE=16"]. */
export const parseDefines = (text) => text.split(/[\s,]+/).filter(Boolean);

export const MISS_TYPES = [
  { key: "compulsory", name: "Compulsory", meaning: "First use of a block, so it cannot be in the cache yet." },
  { key: "capacity", name: "Capacity", meaning: "More data is in use than the cache can hold." },
  { key: "conflict", name: "Conflict", meaning: "It would fit, but too many blocks share one set." },
];

export const missesByType = (lines, key) => lines.reduce((sum, line) => sum + line[key], 0);
