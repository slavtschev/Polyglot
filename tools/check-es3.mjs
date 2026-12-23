/*
  check-es3.mjs - guards the ExtendScript rules in CLAUDE.md.

  host/ and spikes/ run in ExtendScript (ES3): no let/const, no arrow
  functions, no JSON object of its own, no trailing commas. This parses
  each file as a script and then walks the source for the banned forms,
  so a slip is caught before it reaches After Effects.

  Usage: node tools/check-es3.mjs [files...]   (default: host/ and spikes/)
*/
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import vm from "node:vm";

const ROOT = new URL("..", import.meta.url).pathname;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.jsx?$/.test(name)) out.push(p);
  }
  return out;
}

const targets = process.argv.length > 2
  ? process.argv.slice(2)
  : ["host", "spikes"].flatMap((d) => {
      try { return walk(join(ROOT, d)); } catch { return []; }
    });

// Strip strings, template-free, and comments so we only scan real code.
function stripNonCode(src, keepStrings) {
  let out = "";
  let i = 0;
  const n = src.length;
  let state = "code";
  let quote = "";
  while (i < n) {
    const c = src[i];
    const c2 = src[i + 1];
    if (state === "code") {
      if (c === "/" && c2 === "/") { state = "line"; out += "  "; i += 2; continue; }
      if (c === "/" && c2 === "*") { state = "block"; out += "  "; i += 2; continue; }
      if (c === '"' || c === "'") {
        state = "str"; quote = c; out += keepStrings ? c : "S"; i++; continue;
      }
      out += c; i++; continue;
    }
    if (state === "line") {
      if (c === "\n") { state = "code"; out += "\n"; } else out += " ";
      i++; continue;
    }
    if (state === "block") {
      if (c === "*" && c2 === "/") { state = "code"; out += "  "; i += 2; continue; }
      out += c === "\n" ? "\n" : " "; i++; continue;
    }
    if (state === "str") {
      // Collapse the whole literal to the single "S" already emitted, so a
      // list of strings does not read as a trailing comma. ES3 strings
      // cannot span lines unescaped, so line numbers stay put.
      if (c === "\\") { if (keepStrings) { out += src.slice(i, i + 2); } i += 2; continue; }
      if (c === quote) { state = "code"; if (keepStrings) { out += c; } i++; continue; }
      if (c === "\n") { out += "\n"; i++; continue; }
      if (keepStrings) { out += c; }
      i++; continue;
    }
  }
  return out;
}

const RULES = [
  { name: "let/const", re: /(^|[^.\w$])(let|const)\s+[A-Za-z_$]/g,
    why: "ES3 has only var" },
  { name: "arrow function", re: /=>/g, why: "ES3 has no arrow functions" },
  { name: "template literal", re: /`/g, why: "ES3 has no template literals" },
  { name: "class", re: /(^|[^.\w$])class\s+[A-Za-z_$]/g, why: "ES3 has no class" },
  { name: "for..of", re: /\bfor\s*\(\s*(var\s+)?[A-Za-z_$][\w$]*\s+of\b/g,
    why: "ES3 has no for..of" },
  { name: "trailing comma", re: /,(\s*[\]}])/g, why: "CLAUDE.md: no trailing commas" },
  { name: "spread/rest", re: /\.\.\./g, why: "ES3 has no spread" },
];

/* Rules that need to see inside string literals, so they run over a copy
   with the comments gone but the strings intact.

   ExtendScript puts operator-overloading methods named "-", "+", "*" and
   "/" on Object.prototype, so map["*"] is a truthy native function on
   any object - a plain literal included. Reading one of those keys off a
   map is almost always a bug; use PGHas(map, key). See SPIKES.md. */
const STRING_RULES = [
  { name: "operator key read off a map",
    re: /\[\s*(["'])[-+*\/]\1\s*\]/g,
    why: 'ExtendScript answers map["-"], map["+"], map["*"] and map["/"] ' +
         "with an inherited function - use PGHas(map, key)" },
];

/* ES3 reserved and future-reserved words. ExtendScript refuses a whole
   file that uses one as a name - "Illegal use of reserved word" - and the
   message names the line but not the word, and the failure surfaces as a
   script that simply never runs. `var final = ...` cost an afternoon. */
const RESERVED = [
  "abstract", "boolean", "byte", "char", "class", "const", "debugger",
  "double", "enum", "export", "extends", "final", "float", "goto",
  "implements", "import", "int", "interface", "long", "native", "package",
  "private", "protected", "public", "short", "static", "super",
  "synchronized", "throws", "transient", "volatile"
];
const RESERVED_RE = new RegExp(
  "(^|[^.\\w$])(?:var\\s+|function\\s+)?(" + RESERVED.join("|") + ")\\s*(?=[=;,)(]|$)", "gm");

/* The same words, and the ordinary keywords, are refused as property
   names too: `{ short: 1 }` and `x.short` both stop the file. The parser
   here is a modern one and allows them. */
const KEYWORDS = RESERVED.concat([
  "break", "case", "catch", "continue", "default", "delete", "do", "else",
  "false", "finally", "for", "function", "if", "in", "instanceof", "new",
  "null", "return", "switch", "this", "throw", "true", "try", "typeof",
  "var", "void", "while", "with"
]).join("|");
const PROPERTY_RE = new RegExp(`\\.\\s*(${KEYWORDS})(?![\\w$])|[{,]\\s*(${KEYWORDS})\\s*:`, "g");

let problems = 0;
let checked = 0;

for (const file of targets) {
  const raw = readFileSync(file, "utf8");
  const rel = relative(ROOT, file);
  checked++;

  // ExtendScript preprocessor directives (#target, #include, #script...) are
  // not JavaScript. Blank them, keeping the line, before parsing.
  const parseable = raw.replace(/^\s*#(target|include|includepath|script|strict|engine)\b.*$/gm,
    (m) => " ".repeat(m.length));

  // 1. Does it parse at all? Parse as a classic script, not a module.
  try {
    new vm.Script(parseable, { filename: rel });
  } catch (e) {
    console.log(`${rel}: SYNTAX ${e.message}`);
    problems++;
    continue;
  }

  // 2. Banned ES5+ forms, in code only.
  const code = stripNonCode(parseable);

  // 2a. A reserved word used as a name.
  RESERVED_RE.lastIndex = 0;
  let r;
  while ((r = RESERVED_RE.exec(code))) {
    const lead = r[0].match(/^\s*/)[0].length;
    const line = code.slice(0, r.index + lead).split("\n").length;
    console.log(`${rel}:${line}: reserved word "${r[2]}" used as a name - ` +
      `ExtendScript refuses the whole file, and the script then never runs`);
    problems++;
  }

  // 2b. Or as a property.
  PROPERTY_RE.lastIndex = 0;
  while ((r = PROPERTY_RE.exec(code))) {
    const word = r[1] || r[2];
    const line = code.slice(0, r.index + r[0].indexOf(word)).split("\n").length;
    console.log(`${rel}:${line}: reserved word "${word}" used as a property - ` +
      `ExtendScript refuses the whole file, and the script then never runs`);
    problems++;
  }

  const withStrings = stripNonCode(parseable, true);
  for (const rule of STRING_RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(withStrings))) {
      const line = withStrings.slice(0, m.index).split("\n").length;
      console.log(`${rel}:${line}: ${rule.name} - ${rule.why}`);
      problems++;
    }
  }

  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(code))) {
      // Some rules match the character before the keyword, which can be the
      // newline ending the previous line. Skip that lead before counting.
      const lead = m[0].match(/^\s*/)[0].length;
      const line = code.slice(0, m.index + lead).split("\n").length;
      console.log(`${rel}:${line}: ${rule.name} - ${rule.why}`);
      problems++;
    }
  }
}

console.log(
  problems === 0
    ? `ES3 check: ${checked} file(s) clean`
    : `ES3 check: ${problems} problem(s) in ${checked} file(s)`
);
process.exit(problems === 0 ? 0 : 1);
