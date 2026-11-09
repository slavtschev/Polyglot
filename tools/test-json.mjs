/*
  test-json.mjs - exercises host/json2.jsx under ExtendScript's rules.

  ExtendScript gives every object inherited operator-overloading methods
  named "-", "+", "*" and "/". A map tested with truthiness therefore
  reports a hit for those four characters, which is how JSON.stringify
  came to escape them and fail on any string containing a hyphen or a
  slash - every file path, in other words.

  Node has no such methods, so the bug is invisible here unless we put
  them back. They have to go on the prototype of the sandbox realm, not
  this one: an object literal evaluated inside vm uses the sandbox's own
  Object.prototype, so setting them out here would prove nothing.
*/
import { readFileSync } from "node:fs";
import vm from "node:vm";

let fails = 0;
const ok = (name, cond, got) => {
  if (!cond) { fails++; console.log(`  FAIL ${name}` + (got !== undefined ? ` (got ${JSON.stringify(got)})` : "")); }
};

const src = readFileSync(new URL("../host/json2.jsx", import.meta.url), "utf8");
const ctx = vm.createContext({});

// ExtendScript's operator methods, on the sandbox's own prototype, and
// no native JSON, so json2 installs itself the way it does in the host.
vm.runInContext(`
  var OPERATORS = ["-", "+", "*", "/", "<", "<=", "==", "==="];
  for (var i = 0; i < OPERATORS.length; i++) {
    Object.prototype[OPERATORS[i]] = function () { return 0; };
  }
  this.JSON = undefined;
  var SELFTEST = (typeof ({})["-"] === "function");
`, ctx);
ok("sandbox reproduces ExtendScript's operator methods", ctx.SELFTEST === true, ctx.SELFTEST);

vm.runInContext(src, ctx);
const J = ctx.JSON;
ok("json2 installed", typeof J?.stringify === "function" && typeof J?.parse === "function");
if (!J || typeof J.stringify !== "function") {
  console.log("\njson2.jsx: could not load"); process.exit(1);
}

const strings = [
  "polyglot-test.aep",
  "/Users/someone/Dev/polyglot/spikes/test-project/polyglot-test.aep",
  "a-b", "a+b", "a*b", "a/b",
  "Black-Friday_16x9",
  "50% off * today",
  "plain", "", "tab\there", "quote\"inside", "back\\slash",
  "Bis zu fuenfzig Prozent Rabatt",
  "über", "日本語"
];

for (const s of strings) {
  let out;
  try { out = J.stringify({ v: s }); }
  catch (e) { ok(`stringify ${JSON.stringify(s)}`, false, "threw " + e.message); continue; }
  ok(`round-trips ${JSON.stringify(s)}`, J.parse(out).v === s, out);
  let viaNode;
  try { viaNode = JSON.parse(out).v; } catch (e) { viaNode = "UNPARSEABLE: " + e.message; }
  ok(`valid JSON for ${JSON.stringify(s)}`, viaNode === s, out);
}

const plain = J.stringify({ v: "a-b+c*d/e" });
ok("operator characters left alone", plain === '{"v":"a-b+c*d/e"}', plain);

const deep = { "a-b": [1, "x/y"], "c+d": { "e*f": "g-h" } };
let nested;
try { nested = J.parse(J.stringify(deep))?.["c+d"]?.["e*f"]; }
catch (e) { nested = "threw " + e.message; }
ok("nested round-trip", nested === "g-h", nested);

console.log(fails ? `\njson2.jsx: ${fails} failure(s)` : "\njson2.jsx: all assertions passed");
process.exit(fails ? 1 : 0);
