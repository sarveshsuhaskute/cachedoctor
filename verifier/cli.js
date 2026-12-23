// Usage: node verifier/cli.js before.c after.c [-D N=512] [--runs 10]
import { parseArgs } from "node:util";
import { formatVerification, verify } from "./verify.js";

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { define: { type: "string", short: "D", multiple: true }, runs: { type: "string", default: "10" } },
  });
  if (positionals.length !== 2) throw new Error("Usage: npm run verify -- before.c after.c [-D N=512] [--runs 10]");
  if (!/^\d+$/.test(values.runs)) throw new Error(`--runs needs a whole number, got "${values.runs}"`);

  console.log("MEASURED on this Mac");
  console.log(formatVerification(verify(...positionals, { defines: values.define, runs: Number(values.runs) })));
} catch (error) {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
}
