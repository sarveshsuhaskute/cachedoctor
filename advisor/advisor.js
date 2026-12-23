// Suggests a fix for the lines with the most misses.
//
// Each rule matches one known access pattern. If no rule matches, the answer is
// "no confident suggestion" rather than a guess.

const MIN_SHARE = 0.1; // ignore lines with under 10% of all misses

const bytes = (n) => `${Math.abs(n)} bytes`;
const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
const missesOf = (site) => site.compulsory + site.capacity + site.conflict;

/** Fraction of accesses that must load a new block, for a given stride. */
const newBlockRate = (stride, blockBytes) => Math.min(1, Math.abs(stride) / blockBytes);

/** True if the site misses about as often as if it never found old data. */
function cacheIsNotHelping(site, blockBytes) {
  return missesOf(site) >= 0.5 * newBlockRate(site.inner, blockBytes) * site.count;
}

/** Instructions in the same innermost loop run equally often, at the same time. */
function sameLoop(site, all) {
  return all
    .filter(
      (other) =>
        other.function === site.function &&
        other.count === site.count &&
        other.first < site.last &&
        site.first < other.last &&
        other.inner !== null,
    )
    .map((other) => {
      // Matrix rows sit back to back in memory, so walking along every row
      // looks like one long run. Use the other array to see how long a row is.
      const oneLongRun = other.runLength === other.count && site.runLength < site.count;
      return oneLongRun ? { ...other, outer: [other.inner * site.runLength] } : other;
    });
}

/**
 * If the inner loop skips over whole blocks but another loop takes small steps,
 * returns which outer loop that is (0 = the next one out). Otherwise -1.
 */
function smallStepLoop(site, blockBytes) {
  if (Math.abs(site.inner) < blockBytes) return -1;
  return site.outer.findIndex((stride) => stride !== 0 && Math.abs(stride) < blockBytes);
}

/** Swapping two loops swaps their strides, for every array in the loop. */
function interchange(site, loop, { blockBytes }) {
  const which = smallStepLoop(site, blockBytes);
  if (which === -1) return null;
  if (loop.some((s) => s.outer[which] === undefined)) return null;
  const now = loop.reduce((sum, s) => sum + newBlockRate(s.inner, blockBytes), 0);
  const swapped = loop.reduce((sum, s) => sum + newBlockRate(s.outer[which], blockBytes), 0);
  if (swapped > now / 2) return null; // it would only move the problem

  return {
    fix: "loop interchange",
    why:
      `The inner loop jumps ${bytes(site.inner)} each step, which skips past the rest of every ` +
      `${blockBytes}-byte block it loads. ${which === 0 ? "The next loop out" : "A loop further out"} moves only ` +
      `${bytes(site.outer[which])}.`,
    how: "Swap these two loops, so that the inner loop makes the small steps.",
  };
}

function padding(site, loop, { blockBytes, ways }, sets) {
  if (site.conflict < missesOf(site) / 2) return null;
  const setOf = (address) => Math.floor(address / blockBytes) % sets;

  // Several arrays walked together, with matching elements in the same set.
  const rivals = loop.filter(
    (s) => s.inner === site.inner && setOf(s.firstAddress) === setOf(site.firstAddress),
  );
  const blocks = new Set(rivals.map((s) => Math.floor(s.firstAddress / blockBytes)));
  if (blocks.size > ways) {
    return {
      fix: "array padding",
      why:
        `${blocks.size} arrays are used together and their matching elements all map to the same set, ` +
        `which holds only ${ways} blocks. They keep evicting each other while other sets sit idle.`,
      how: `Add ${blockBytes} unused bytes (one block) to the end of each array, so each one maps to a different set.`,
    };
  }

  // One array walked with a step that keeps landing on the same few sets.
  const stepBlocks = Math.abs(site.inner) / blockBytes;
  if (stepBlocks < 1 || !Number.isInteger(stepBlocks)) return null;
  const setsUsed = sets / gcd(sets, stepBlocks);
  if (site.runLength <= setsUsed * ways) return null;
  return {
    fix: "array padding",
    why:
      `Each step is ${bytes(site.inner)}, which reaches only ${setsUsed} of the ${sets} sets. ` +
      `The ${Math.round(site.runLength)} blocks it uses do not fit there.`,
    how: `Make each row ${blockBytes} bytes (one block) longer, so the steps spread over more sets.`,
  };
}

/** True if the program changes this data while the site is still reading it. */
function changesMeanwhile(site, all) {
  return all.some(
    (other) =>
      other.isWrite &&
      other.first < site.last &&
      site.first < other.last &&
      other.lowest <= site.highest &&
      site.lowest <= other.highest,
  );
}

function blocking(site, loop, all, { blockBytes }) {
  if (site.capacity < missesOf(site) / 2) return null;
  const how = "Split the loops into small square tiles, and finish each tile before moving to the next.";

  if (smallStepLoop(site, blockBytes) !== -1) {
    const alongRows = loop.some((s) => Math.abs(s.inner) < blockBytes && Math.abs(s.outer[0] ?? 0) >= blockBytes);
    if (!alongRows) return null;
    return {
      fix: "blocking",
      why:
        "One array is walked along its rows and another down its columns. " +
        "Swapping the loops would only move the problem to the other array.",
      how,
    };
  }
  // If the data changes between passes, each pass may need the previous one to
  // be complete. Tiling would then give wrong results, so say nothing.
  if (Math.abs(site.inner) < blockBytes && site.passes > 1 && !changesMeanwhile(site, all)) {
    return {
      fix: "blocking",
      why: `The same data is walked ${site.passes} times, but it is too big to stay in the cache from one pass to the next.`,
      how,
    };
  }
  return null;
}

function adviseSite(site, all, config, sets) {
  if (site.compulsory > missesOf(site) / 2) {
    return { fix: null, why: "These are mostly first uses of each block, which no reordering can avoid." };
  }
  if (site.inner === null) {
    return { fix: null, why: "The addresses follow no regular pattern." };
  }
  if (cacheIsNotHelping(site, config.blockBytes)) {
    const loop = sameLoop(site, all);
    const match = interchange(site, loop, config) ?? padding(site, loop, config, sets) ?? blocking(site, loop, all, config);
    if (match) return match;
  }
  if (Math.abs(site.inner) < config.blockBytes && site.passes <= 1) {
    return { fix: null, why: "The data is walked once, in order, so every block is loaded once and fully used." };
  }
  return { fix: null, why: "The access pattern matches none of the known problems." };
}

/**
 * Returns one { file, line, share, fix, why, how } per important line. fix is
 * null when there is no confident suggestion.
 */
export function advise({ lines, sites, totals }, patterns, config) {
  const all = sites.map((site) => ({ ...site, ...patterns.get(site.pcOffset) }));
  return lines
    .filter((line) => line.line > 0 && line.misses > 0 && line.misses >= MIN_SHARE * totals.misses)
    .map(({ file, line, misses }) => {
      const onLine = all.filter((site) => site.file === file && site.line === line);
      const worst = onLine.reduce((a, b) => (missesOf(b) > missesOf(a) ? b : a));
      return { file, line, share: misses / totals.misses, ...adviseSite(worst, all, config, totals.sets) };
    });
}

export function formatAdvice(advice) {
  if (advice.length === 0) return "  No misses to fix.";
  return advice
    .map(({ line, share, fix, why, how }) => {
      const heading = `  Line ${line} (${(100 * share).toFixed(1)}% of misses): ${fix ? `try ${fix.toUpperCase()}` : "no confident suggestion"}`;
      return [heading, `    Why: ${why}`, ...(how ? [`    How: ${how}`] : [])].join("\n");
    })
    .join("\n");
}

export const SAFETY_NOTE =
  "  A fix can accidentally change what a program computes. Always run the verifier on the fixed version.";
