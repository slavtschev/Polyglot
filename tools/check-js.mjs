/*
  check-js.mjs - guards the panel's own JavaScript (js/).

  One rule so far, learned the hard way: two function declarations of the
  same name at the same indentation inside one module silently replace each
  other. app.js had currentStep() returning the step object; a second
  currentStep() returning its id was added below it and won, so the step
  rendered as "Not built yet" with no error anywhere.

  Also checks every file parses.

  Usage: node tools/check-js.mjs
*/
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const ROOT = new URL("..", import.meta.url).pathname;
const DIR = join(ROOT, "js");

const files = readdirSync(DIR).filter((f) => f.endsWith(".js") && f !== "CSInterface.js");
let problems = 0;

for (const name of files) {
  const src = readFileSync(join(DIR, name), "utf8");

  try {
    new vm.Script(src, { filename: name });
  } catch (e) {
    console.log(`${name}: SYNTAX ${e.message}`);
    problems++;
    continue;
  }

  // function declarations, keyed by indentation + name
  const seen = new Map();
  src.split("\n").forEach((line, i) => {
    const m = line.match(/^(\s*)function\s+([A-Za-z_$][\w$]*)\s*\(/);
    if (!m) return;
    const key = `${m[1].length}:${m[2]}`;
    if (seen.has(key)) {
      console.log(
        `${name}:${i + 1}: duplicate function "${m[2]}" at the same level ` +
        `(first at line ${seen.get(key)}) - the later one silently replaces the earlier`);
      problems++;
    } else {
      seen.set(key, i + 1);
    }
  });
}

console.log(problems === 0
  ? `js check: ${files.length} file(s) clean`
  : `js check: ${problems} problem(s) in ${files.length} file(s)`);
process.exit(problems === 0 ? 0 : 1);
