/*
  check-js.mjs - guards the panel's own JavaScript (js/).

  One rule so far, learned the hard way: two function declarations of the
  same name at the same indentation inside one module silently replace each
  other. app.js had currentStep() returning the step object; a second
  currentStep() returning its id was added below it and won, so the step
  rendered as "Not built yet" with no error anywhere.

  Second rule, learned the same way: a call to a function the module does
  not have. The rewrite that added groups to variables.js deleted
  emptyList() and left the line that calls it, so every project with no
  variables yet opened a blank tab - the view threw halfway through
  painting, after it had cleared the body. Nothing said a word.

  Also checks every file parses.

  Usage: node tools/check-js.mjs
*/
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import vm from "node:vm";

const KEYWORDS = new Set([
  "if", "for", "while", "switch", "catch", "return", "typeof", "function",
  "await", "new", "delete", "void", "in", "of", "do", "else", "yield"
]);

/* What a panel module may call without declaring it: the other modules,
   and what the browser and the language give it. */
const GLOBALS = [
  "TextEncoder", "App", "UI", "Bridge", "Pics", "Host", "Sample", "Markets", "Groups",
  "Organise", "Outputs", "Variables", "Connect", "Settings", "Localise",
  "Content", "Footage", "Check", "Export", "CSInterface", "CSEvent",
  "document", "window", "console", "setTimeout", "setInterval",
  "clearTimeout", "clearInterval", "fetch", "alert", "require",
  "parseInt", "parseFloat", "isNaN", "isFinite", "encodeURIComponent",
  "decodeURIComponent", "String", "Number", "Boolean", "Array", "Object",
  "Math", "JSON", "Date", "Set", "Map", "Promise", "Error", "RegExp",
  "Intl", "escape", "unescape", "queueMicrotask", "requestAnimationFrame",
  "structuredClone", "Symbol", "Proxy", "Reflect", "WeakMap", "WeakSet",
  "URL", "URLSearchParams", "IntersectionObserver", "Uint8Array", "Blob", "FileReader", "TextDecoder"
];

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

  problems += missingCalls(name, src);
}

/* Calls to plain names - foo(...), not a.foo(...) - that the module
   neither declares nor imports. Deliberately narrow: only names this
   file could plausibly own, with everything it could have come from
   subtracted first. */
/* The code with its comments and string bodies blanked out, newlines
   kept so line numbers still line up. */
function bare(src) {
  let out = "";
  let at = 0;
  const blank = (text) => text.replace(/[^\n]/g, " ");

  while (at < src.length) {
    const c = src[at];
    const two = src.substr(at, 2);

    if (two === "//") {
      const end = src.indexOf("\n", at);
      const stop = end === -1 ? src.length : end;
      out += blank(src.slice(at, stop));
      at = stop;
    } else if (two === "/*") {
      const end = src.indexOf("*/", at + 2);
      const stop = end === -1 ? src.length : end + 2;
      out += blank(src.slice(at, stop));
      at = stop;
    } else if (c === "/" && regexHere(src, at, out)) {
      let j = at + 1;
      let inClass = false;
      while (j < src.length) {
        if (src[j] === "\\") { j += 2; continue; }
        if (src[j] === "[") inClass = true;
        else if (src[j] === "]") inClass = false;
        else if (src[j] === "/" && !inClass) break;
        else if (src[j] === "\n") break;
        j++;
      }
      out += "/" + blank(src.slice(at + 1, j)) + (src[j] || "");
      at = j + 1;
    } else if (c === '"' || c === "'" || c === "`") {
      let j = at + 1;
      while (j < src.length && src[j] !== c) {
        if (src[j] === "\\") j++;
        j++;
      }
      out += c + blank(src.slice(at + 1, j)) + (src[j] || "");
      at = j + 1;
    } else {
      out += c;
      at++;
    }
  }
  return out;
}

/* Is the slash at `at` the start of a regex literal rather than a
   division? What came before it decides: an operator or an opening
   bracket means a value is expected, so it is a regex. */
function regexHere(src, at, done) {
  const before = done.replace(/\s+$/, "");
  if (!before) return true;
  const last = before[before.length - 1];
  if ("(=,:[!&|?{};+-*%<>~^".indexOf(last) !== -1) return true;
  return /\b(return|typeof|case|in|of|new|delete|void)$/.test(before);
}

function missingCalls(name, src) {
  const known = new Set(GLOBALS);
  let found = 0;

  /* function foo() */
  for (const m of src.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)) known.add(m[1]);
  /* const foo = ... , let foo = ... , var foo = ... */
  for (const m of src.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=/g)) known.add(m[1]);
  /* const { el, gap } = UI;  and  function f({ a, b }) */
  for (const m of src.matchAll(/[{,]\s*([A-Za-z_$][\w$]*)\s*(?=[,}:])/g)) known.add(m[1]);
  /* parameters: (a, b) => and function f(a, b) */
  for (const m of src.matchAll(/\(([^()]*)\)\s*(?:=>|\{)/g)) {
    for (const part of m[1].split(",")) {
      const bare = part.trim().replace(/^\.\.\./, "").split(/[=:\s]/)[0];
      if (/^[A-Za-z_$][\w$]*$/.test(bare)) known.add(bare);
    }
  }
  /* catch (e), for (const x of ...) */
  for (const m of src.matchAll(/catch\s*\(\s*([A-Za-z_$][\w$]*)/g)) known.add(m[1]);
  for (const m of src.matchAll(/for\s*\(\s*(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) known.add(m[1]);

  /* Comments and strings are full of prose with brackets in it, and
     of CSS - var(--lime) is not a call. They go first. */
  bare(src).split("\n").forEach((line, i) => {
    for (const m of line.matchAll(/(^|[^\w$.])([A-Za-z_$][\w$]*)\s*\(/g)) {
      const called = m[2];
      if (known.has(called) || KEYWORDS.has(called)) continue;
      console.log(`${name}:${i + 1}: calls ${called}(), which this module does not have`);
      found++;
    }
  });
  return found;
}

console.log(problems === 0
  ? `js check: ${files.length} file(s) clean`
  : `js check: ${problems} problem(s) in ${files.length} file(s)`);
process.exit(problems === 0 ? 0 : 1);
